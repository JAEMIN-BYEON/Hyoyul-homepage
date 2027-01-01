/**
 * 효율경영자문 인사이트 게시판 서버 (Google Apps Script 웹앱)
 *
 * 글쓰기 화면(pages/insights-write.html)이 부른다. 비밀번호를 확인하고, 글과 첨부 파일을
 * GitHub 저장소에 커밋한다. 커밋되면 GitHub Actions 가 홈페이지를 다시 배포한다.
 *
 * 스크립트 속성(프로젝트 설정 > 스크립트 속성)에 두 값을 넣는다. 코드에는 적지 않는다.
 *   PASSWORD      글쓰기 비밀번호 (4자 이상). 이후에는 글쓰기 화면에서 바꿀 수 있다.
 *   GITHUB_TOKEN  이 저장소의 Contents 읽기·쓰기 권한만 가진 GitHub 토큰
 *
 * 배포: 웹 앱 / 실행 사용자: 나 / 액세스 권한: 모든 사용자
 */
var REPO = 'JAEMIN-BYEON/Hyoyul-homepage';
var BRANCH = 'main';
var DATA = 'content/insights.json';
var DIR = 'assets/insights/';
/** 분야 목록은 content/insights.json 의 cats 에서 읽는다. 바꿀 때 이 코드를 다시 배포하지 않아도 된다. */
var CATS = ['경영전략', '마케팅', '상권분석', '인사조직', '재무', '정책자금', '기업인증', '자료', '기타'];
var MAX_BYTES = 15 * 1024 * 1024;
var MAX_FILES = 10;
var SESSION_SEC = 21600;
var AUTHOR = { name: '효율 홈페이지', email: 'kmo5738@hyoyul.co.kr' };

function doGet() {
  return json_({ ok: true, name: 'insights-board' });
}

function doPost(e) {
  try {
    var q = JSON.parse(e.postData.contents);
    if (q.action === 'login') return json_(login_(q));
    if (!alive_(q.session)) return json_({ ok: false, code: 'auth', error: '로그인이 만료되었습니다. 비밀번호를 다시 입력해 주세요.' });
    if (q.action === 'list') {
      var d = read_(head_());
      return json_({ ok: true, posts: d.posts, cats: d.cats || CATS });
    }
    if (q.action === 'upload') return json_(upload_(q));
    if (q.action === 'save') return json_(locked_(function () { return commit_(q, saveChange_); }));
    if (q.action === 'remove') return json_(locked_(function () { return commit_(q, removeChange_); }));
    if (q.action === 'password') return json_(password_(q));
    if (q.action === 'logout') { CacheService.getScriptCache().remove('s:' + q.session); return json_({ ok: true }); }
    return json_({ ok: false, error: '알 수 없는 요청입니다.' });
  } catch (err) {
    console.error(err && err.stack || err);
    return json_({ ok: false, error: err && err.user ? err.message : '처리하지 못했습니다. 잠시 후 다시 시도해 주세요.' });
  }
}

function json_(o) {
  return ContentService.createTextOutput(JSON.stringify(o)).setMimeType(ContentService.MimeType.JSON);
}

/** 화면에 그대로 보여 줄 오류 */
function fail_(msg) {
  var e = new Error(msg);
  e.user = true;
  throw e;
}

function props_() { return PropertiesService.getScriptProperties(); }

function locked_(fn) {
  var lock = LockService.getScriptLock();
  if (!lock.tryLock(25000)) fail_('다른 작업이 진행 중입니다. 잠시 후 다시 시도해 주세요.');
  try { return fn(); } finally { lock.releaseLock(); }
}

/* ---------- 비밀번호 ---------- */

/** 연속으로 틀린 횟수에 따른 잠금 시간(분). 짧은 비밀번호를 기계로 맞히지 못하게 한다. */
function lockMinutes_(fails) {
  return fails >= 10 ? 60 : fails >= 5 ? 10 : 0;
}

function login_(q) {
  return locked_(function () {
    var p = props_();
    var saved = p.getProperty('PASSWORD');
    if (!saved || saved.length < 4) fail_('비밀번호가 아직 설정되지 않았습니다.');
    var wait = Number(p.getProperty('LOCK_UNTIL') || 0) - Date.now();
    if (wait > 0) fail_('여러 번 틀려 잠겼습니다. ' + Math.ceil(wait / 60000) + '분 후 다시 시도해 주세요.');
    if (String(q.password || '') !== saved) {
      var fails = Number(p.getProperty('FAILS') || 0) + 1;
      var min = lockMinutes_(fails);
      p.setProperty('FAILS', String(fails));
      if (min) p.setProperty('LOCK_UNTIL', String(Date.now() + min * 60000));
      fail_(min ? '여러 번 틀려 ' + min + '분 동안 잠겼습니다.' : '비밀번호가 맞지 않습니다. (' + fails + '/5)');
    }
    p.deleteProperty('FAILS');
    p.deleteProperty('LOCK_UNTIL');
    return { ok: true, session: open_() };
  });
}

function open_() {
  var id = Utilities.getUuid();
  CacheService.getScriptCache().put('s:' + id, props_().getProperty('EPOCH') || '0', SESSION_SEC);
  return id;
}

function alive_(id) {
  if (!/^[0-9a-f-]{36}$/.test(String(id || ''))) return false;
  var v = CacheService.getScriptCache().get('s:' + id);
  return v !== null && v === (props_().getProperty('EPOCH') || '0');
}

function password_(q) {
  return locked_(function () {
    var p = props_();
    var next = String(q.next || '');
    if (String(q.current || '') !== p.getProperty('PASSWORD')) fail_('현재 비밀번호가 맞지 않습니다.');
    if (next.length < 4 || next.length > 50) fail_('새 비밀번호는 4자 이상 50자 이하로 정해 주세요.');
    p.setProperty('PASSWORD', next);
    p.setProperty('EPOCH', Utilities.getUuid()); // 다른 기기의 로그인을 모두 끊는다
    return { ok: true, session: open_() };
  });
}

/* ---------- 첨부 ---------- */

/** 확장자 대신 파일 앞부분으로 형식을 가린다. */
function kind_(b64) {
  if (b64.indexOf('JVBERi0') === 0) return 'pdf';
  if (b64.indexOf('/9j/') === 0) return 'jpg';
  if (b64.indexOf('iVBORw0KGgo') === 0) return 'png';
  if (b64.indexOf('R0lGOD') === 0) return 'gif';
  if (b64.indexOf('UklGR') === 0) return 'webp';
  return '';
}

function upload_(q) {
  var data = String(q.data || '');
  var ext = kind_(data);
  if (!ext) fail_('PDF와 이미지(JPG, PNG, GIF, WEBP)만 올릴 수 있습니다.');
  if (data.length * 3 / 4 > MAX_BYTES + 3) fail_('파일 하나는 15MB까지 올릴 수 있습니다.');
  var sha = gh_('post', '/git/blobs', { content: data, encoding: 'base64' }).sha;
  CacheService.getScriptCache().put('b:' + sha, ext, SESSION_SEC);
  return { ok: true, sha: sha };
}

/* ---------- 글 ---------- */

function saveChange_(q, data) {
  var p = q.post || {};
  var title = String(p.title || '').replace(/\s+/g, ' ').trim();
  var body = String(p.body || '').replace(/\r\n?/g, '\n').trim();
  var files = p.files || [];
  if ((data.cats || CATS).indexOf(p.cat) < 0) fail_('분야를 선택해 주세요.');
  if (!title || title.length > 100) fail_('제목은 100자 이내로 입력해 주세요.');
  if (body.length > 20000) fail_('본문은 20,000자까지 쓸 수 있습니다.');
  if (!body && !files.length) fail_('본문을 쓰거나 파일을 첨부해 주세요.');
  if (files.length > MAX_FILES) fail_('파일은 글 하나에 ' + MAX_FILES + '개까지 올릴 수 있습니다.');

  var at = -1;
  if (p.id) {
    at = index_(data.posts, p.id);
    if (at < 0) fail_('이미 삭제된 글입니다. 목록을 새로 열어 주세요.');
  }
  var old = at < 0 ? { files: [] } : data.posts[at];
  var id = at < 0 ? newId_() : old.id;
  var tree = [], keep = {};
  var saved = files.map(function (f, i) {
    var name = String(f.name || '').replace(/\s+/g, ' ').trim().slice(0, 120) || '첨부 파일';
    if (f.path) {
      if (!old.files.some(function (o) { return o.path === f.path; })) fail_('첨부 파일 정보가 맞지 않습니다. 목록을 새로 열어 주세요.');
      keep[f.path] = true;
      return { path: f.path, name: name };
    }
    var ext = /^[0-9a-f]{40}$/.test(String(f.sha)) && CacheService.getScriptCache().get('b:' + f.sha);
    if (!ext) fail_('첨부 파일을 다시 올려 주세요.');
    var path = DIR + id + '/' + (i + 1) + '-' + Utilities.getUuid().slice(0, 8) + '.' + ext;
    tree.push({ path: path, mode: '100644', type: 'blob', sha: f.sha });
    return { path: path, name: name };
  });
  old.files.forEach(function (o) { if (!keep[o.path]) tree.push(gone_(o.path)); });

  var post = { id: id, cat: p.cat, title: title, body: body, files: saved, date: old.date || today_('yyyy-MM-dd') };
  if (at < 0) data.posts.unshift(post); else data.posts[at] = post;
  return { tree: tree, message: '인사이트 ' + (at < 0 ? '등록: ' : '수정: ') + title, id: id };
}

function removeChange_(q, data) {
  var at = index_(data.posts, q.id);
  if (at < 0) fail_('이미 삭제된 글입니다.');
  var post = data.posts.splice(at, 1)[0];
  return { tree: post.files.map(function (f) { return gone_(f.path); }), message: '인사이트 삭제: ' + post.title, id: post.id };
}

function gone_(path) { return { path: path, mode: '100644', type: 'blob', sha: null }; }

function index_(posts, id) {
  for (var i = 0; i < posts.length; i++) if (posts[i].id === id) return i;
  return -1;
}

function today_(fmt) { return Utilities.formatDate(new Date(), 'Asia/Seoul', fmt); }

function newId_() { return 'p-' + today_('yyyyMMdd-HHmmss') + '-' + Utilities.getUuid().slice(0, 4); }

/* ---------- GitHub ---------- */

function gh_(method, path, body) {
  var res = UrlFetchApp.fetch('https://api.github.com/repos/' + REPO + path, {
    method: method,
    contentType: 'application/json',
    headers: { Authorization: 'Bearer ' + props_().getProperty('GITHUB_TOKEN'), Accept: 'application/vnd.github+json' },
    payload: body ? JSON.stringify(body) : undefined,
    muteHttpExceptions: true
  });
  var code = res.getResponseCode();
  if (code >= 300) {
    console.error('GitHub ' + method + ' ' + path + ' ' + code + ' ' + res.getContentText().slice(0, 300));
    if (code === 401 || code === 403) fail_('저장소 연결 권한이 만료되었거나 맞지 않습니다. 관리자에게 알려 주세요.');
    var e = new Error('GitHub ' + code);
    e.status = code;
    throw e;
  }
  return JSON.parse(res.getContentText());
}

function head_() { return gh_('get', '/git/ref/heads/' + BRANCH).object.sha; }

function read_(commit) {
  var f = gh_('get', '/contents/' + DATA + '?ref=' + commit);
  return JSON.parse(Utilities.newBlob(Utilities.base64Decode(f.content.replace(/\s/g, ''))).getDataAsString('UTF-8'));
}

/** 글 목록과 첨부 파일을 커밋 하나로 올린다. 그 사이 다른 커밋이 들어오면 다시 한다. */
function commit_(q, change) {
  for (var i = 0; ; i++) {
    var parent = head_();
    var data = read_(parent);
    var c = change(q, data);
    var tree = gh_('post', '/git/trees', {
      base_tree: gh_('get', '/git/commits/' + parent).tree.sha,
      tree: c.tree.concat([{ path: DATA, mode: '100644', type: 'blob', content: JSON.stringify(data, null, 1) + '\n' }])
    });
    var made = gh_('post', '/git/commits', { message: c.message, tree: tree.sha, parents: [parent], author: AUTHOR, committer: AUTHOR });
    try {
      gh_('patch', '/git/refs/heads/' + BRANCH, { sha: made.sha, force: false });
      return { ok: true, id: c.id, posts: data.posts };
    } catch (err) {
      if (err.status !== 422 || i >= 2) throw err;
    }
  }
}

/** 편집기에서 한 번 실행해 권한을 허용하고 연결을 확인한다. */
function setup() {
  var n = read_(head_()).posts.length;
  var pw = props_().getProperty('PASSWORD');
  if (!pw || pw.length < 4) throw new Error('스크립트 속성 PASSWORD 를 4자 이상으로 넣어 주세요.');
  gh_('post', '/git/blobs', { content: 'write check', encoding: 'utf-8' });
  console.log('연결 정상: 글 ' + n + '편, 쓰기 권한 확인');
}
