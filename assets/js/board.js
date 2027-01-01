/* 인사이트 글쓰기 화면. 비밀번호 확인과 저장은 tools/board/Code.gs(구글 Apps Script)가 한다.
   비밀번호는 이 파일에도 홈페이지에도 없다. */
(function () {
  var root = document.querySelector('.board');
  if (!root) return;
  var URL_ = root.dataset.endpoint;
  var MAX = 15 * 1024 * 1024, MAX_FILES = 10, KEY = 'hy-board';
  var $ = function (id) { return document.getElementById(id); };
  var views = { off: $('bd-off'), login: $('bd-login'), list: $('bd-list'), edit: $('bd-edit'), preview: $('bd-preview') };
  var session = '', posts = [], cats = [], editing = null, files = [], dirty = false, local = {};
  try { session = sessionStorage.getItem(KEY) || ''; } catch (e) { /* 저장소를 못 쓰면 새로고침할 때 다시 로그인한다 */ }

  var show = function (name) {
    Object.keys(views).forEach(function (k) { views[k].hidden = k !== name; });
    window.scrollTo(0, 0);
  };
  var say = function (msg, bad) {
    var s = $('bd-status');
    s.hidden = !msg;
    s.textContent = msg || '';
    s.style.color = bad ? '#B4232A' : 'var(--navy)';
  };
  var keep = function (id) {
    session = id;
    try { if (id) sessionStorage.setItem(KEY, id); else sessionStorage.removeItem(KEY); } catch (e) { /* 위와 같음 */ }
  };

  var call = function (action, data) {
    // text/plain 으로 보내야 Apps Script 가 사전 요청(preflight) 없이 받는다
    return fetch(URL_, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=utf-8' },
      body: JSON.stringify(Object.assign({ action: action, session: session }, data))
    }).then(function (r) { return r.json(); }, function () {
      throw new Error('연결하지 못했습니다. 인터넷 상태를 확인하고 다시 시도해 주세요.');
    }).then(function (r) {
      if (r.ok) return r;
      if (r.code === 'auth') { keep(''); files.forEach(function (f) { delete f.sha; }); show('login'); }
      throw new Error(r.error || '처리하지 못했습니다.');
    });
  };
  /** 처리하는 동안 버튼을 잠그고 결과를 알린다 */
  var busy = function (btn, text, job) {
    if (btn.disabled) return;
    var was = btn.textContent;
    btn.disabled = true;
    if (text) btn.textContent = text;
    say('');
    return job().catch(function (e) { console.error(e); say(e.message, true); }).finally(function () {
      btn.disabled = false;
      btn.textContent = was;
    });
  };

  /* ---------- 반영 확인 ---------- */
  var rev = function () { // tools/build_insights.py 의 rev 와 같은 계산
    var h = 0;
    posts.forEach(function (p) {
      Array.from([p.id, p.cat, p.title, p.body || ''].concat(p.files.map(function (f) { return f.path + (f.name || ''); })).join('\n'))
        .forEach(function (ch) { h = (h * 31 + ch.codePointAt(0)) % 4294967296; });
    });
    return h;
  };
  // 배포가 끝날 때까지 인사이트 페이지를 다시 받는다. cache: 'reload' 라서 브라우저에 남은 예전 화면도 새것으로 바뀐다.
  var watching = 0;
  var watch = function (done, id) {
    var me = ++watching, mark = 'rev:' + rev() + ' ', until = Date.now() + 5 * 60000;
    var tell = function (text, link) {
      if (me !== watching || views.list.hidden) return;
      say(text);
      if (!link) return;
      var a = document.createElement('a');
      a.href = id ? 'column-' + id + '.html' : 'insights.html'; a.textContent = id ? '칼럼 보기' : '목록 보기';
      $('bd-status').append(' ', a);
    };
    var look = function () {
      if (me !== watching) return;
      fetch('insights.html', { cache: 'reload' }).then(function (r) { return r.text(); }).catch(function () { return ''; }).then(function (html) {
        if (html.indexOf(mark) >= 0) {
          // 고친 글은 칼럼 페이지도 예전 화면이 남아 있을 수 있다
          (id ? fetch('column-' + id + '.html', { cache: 'reload' }) : Promise.resolve()).catch(function () {}).then(function () { tell(done, true); });
        }
        else if (Date.now() < until) setTimeout(look, 6000);
        else tell('저장은 되었지만 홈페이지 반영이 늦어지고 있습니다. 잠시 후 인사이트에서 확인해 주세요.', true);
      });
    };
    setTimeout(look, 3000);
  };

  /* ---------- 목록 ---------- */
  var li = function (cls, text) { var n = document.createElement('span'); n.className = cls; n.textContent = text; return n; };
  var button = function (text, label, fn) {
    var b = document.createElement('button');
    b.type = 'button'; b.className = 'bd-link'; b.textContent = text; b.setAttribute('aria-label', label);
    b.addEventListener('click', function () { fn(b); });
    return b;
  };
  var drawList = function () {
    if (!posts.length) { var none = document.createElement('li'); none.append(li('t', '아직 올린 글이 없습니다.')); $('bd-posts').replaceChildren(none); return; }
    $('bd-posts').replaceChildren.apply($('bd-posts'), posts.map(function (p) {
      var row = document.createElement('li');
      row.append(li('c', p.cat), li('t', p.title),
        button('수정', p.title + ' 수정', function () { openEdit(p); }),
        button('삭제', p.title + ' 삭제', function (b) {
          if (!confirm('"' + p.title + '" 글을 삭제할까요?')) return;
          busy(b, '삭제 중…', function () {
            return call('remove', { id: p.id }).then(function (r) { posts = r.posts; drawList(); say('삭제했습니다. 홈페이지에 반영하는 중입니다. 보통 1~2분 걸립니다.'); watch('삭제한 글이 홈페이지에서 사라졌습니다.'); });
          });
        }));
      return row;
    }));
  };
  var load = function () {
    return call('list').then(function (r) { posts = r.posts; cats = r.cats; drawList(); show(dirty ? 'edit' : 'list'); }); // 쓰던 글이 있으면 이어서 쓴다
  };

  /* ---------- 쓰기 ---------- */
  var openEdit = function (p) {
    editing = p;
    files = (p ? p.files : []).map(function (f) { return { path: f.path, name: f.name, kind: /\.pdf$/.test(f.path) ? 'pdf' : 'img', url: local[f.path] || '../' + f.path }; });
    $('bd-mode').textContent = p ? '글 수정' : '새 글';
    $('bd-cat').replaceChildren.apply($('bd-cat'), [new Option('선택해 주세요', '')].concat(cats.map(function (c) { return new Option(c, c); })));
    $('bd-cat').value = p ? p.cat : '';
    $('bd-title').value = p ? p.title : '';
    $('bd-body').value = p ? p.body : '';
    drawFiles();
    dirty = false;
    say('');
    show('edit');
  };
  var drawFiles = function () {
    $('bd-files').replaceChildren.apply($('bd-files'), files.map(function (f, i) {
      var row = document.createElement('li');
      row.append(li('t', f.name), li('s', f.blob ? (f.blob.size < 1048576 ? Math.ceil(f.blob.size / 1024) + 'KB' : (f.blob.size / 1048576).toFixed(1) + 'MB') : '올라가 있음'));
      if (i) row.append(button('위로', f.name + ' 위로', function () { files.splice(i - 1, 0, files.splice(i, 1)[0]); dirty = true; drawFiles(); }));
      row.append(button('빼기', f.name + ' 빼기', function () { files.splice(i, 1); dirty = true; drawFiles(); }));
      return row;
    }));
  };
  // 사진은 긴 변 2000px 로 줄여 다시 저장한다. 촬영 위치 같은 사진 정보도 함께 지워진다.
  var shrink = function (file) {
    if (!/^image\/(jpeg|png|webp)$/.test(file.type)) return Promise.resolve(file);
    return createImageBitmap(file).then(function (b) {
      var k = Math.min(1, 2000 / Math.max(b.width, b.height)), c = document.createElement('canvas');
      c.width = Math.round(b.width * k); c.height = Math.round(b.height * k);
      var g = c.getContext('2d');
      g.imageSmoothingQuality = 'high';
      g.drawImage(b, 0, 0, c.width, c.height);
      var type = file.type === 'image/png' ? 'image/png' : 'image/jpeg';
      if (file.type === 'image/webp') { g.globalCompositeOperation = 'destination-over'; g.fillStyle = '#fff'; g.fillRect(0, 0, c.width, c.height); }
      return new Promise(function (ok, no) { c.toBlob(function (x) { x ? ok(x) : no(new Error('blob')); }, type, 0.88); });
    }).catch(function () { throw new Error('"' + file.name + '" 이미지를 읽지 못했습니다.'); });
  };
  var addFiles = function (picked) {
    say('');
    return Array.prototype.reduce.call(picked, function (chain, file) {
      return chain.then(function () {
        var pdf = file.type === 'application/pdf' || /\.pdf$/i.test(file.name);
        if (!pdf && !/^image\/(jpeg|png|gif|webp)$/.test(file.type)) throw new Error('"' + file.name + '"은 올릴 수 없는 형식입니다. PDF나 이미지로 저장해 주세요.');
        if (files.length >= MAX_FILES) throw new Error('파일은 글 하나에 ' + MAX_FILES + '개까지 올릴 수 있습니다.');
        return (pdf ? Promise.resolve(file) : shrink(file)).then(function (blob) {
          if (blob.size > MAX) throw new Error('"' + file.name + '"은 15MB를 넘습니다. 용량을 줄여 주세요.');
          files.push({ blob: blob, name: file.name.replace(/\.[^.]+$/, ''), kind: pdf ? 'pdf' : 'img', url: URL.createObjectURL(blob) });
          dirty = true;
          drawFiles();
        });
      });
    }, Promise.resolve()).catch(function (e) { say(e.message, true); });
  };

  /* ---------- 미리보기 ---------- */
  var LINK = /\[([^\[\]\n]{1,200})\]\((https?:\/\/[^\s()<>"]+|[a-z0-9-]+\.html(?:#[A-Za-z0-9_-]+)?)\)/g;
  var rich = function (line, to) { // tools/build_insights.py 의 rich 와 같은 규칙
    var at = 0;
    line.replace(LINK, function (all, text, href, i) {
      to.append(line.slice(at, i));
      var a = document.createElement('a');
      a.href = href; a.textContent = text; a.target = '_blank'; a.rel = 'noopener';
      to.append(a);
      at = i + all.length;
    });
    to.append(line.slice(at));
  };
  var preview = function () {
    var make = function (tag, cls) { var n = document.createElement(tag); n.className = cls; return n; };
    var d = make('article', 'column'), head = make('header', 'col-head'), meta = make('p', 'col-meta'), h = document.createElement('h1'), text = make('div', 'col-body');
    meta.append(li('', $('bd-cat').value));
    h.textContent = $('bd-title').value.trim();
    head.append(meta, h);
    d.append(head, text);
    $('bd-body').value.trim().split(/\n\s*\n/).forEach(function (para) {
      if (!para.trim()) return;
      var p = document.createElement('p');
      para.trim().split('\n').forEach(function (line, i) { if (i) p.append(document.createElement('br')); rich(line.trim(), p); });
      text.append(p);
    });
    var atts = files.map(function (f) {
      var a = make('div', 'att');
      a.dataset.kind = f.kind; a.dataset.src = f.url; a.dataset.name = f.name;
      d.append(a);
      return a;
    });
    $('bd-view').replaceChildren(d);
    $('bd-ok').checked = false;
    $('bd-pub').disabled = true;
    show('preview');
    atts.forEach(window.HyAttach.mount);
  };

  var base64 = function (blob) {
    return new Promise(function (ok, no) {
      var r = new FileReader();
      r.onload = function () { ok(r.result.slice(r.result.indexOf(',') + 1)); };
      r.onerror = function () { no(new Error('파일을 읽지 못했습니다.')); };
      r.readAsDataURL(blob);
    });
  };
  var publish = function () {
    var fresh = files.filter(function (f) { return f.blob && !f.sha; });
    return fresh.reduce(function (chain, f, i) {
      return chain.then(function () {
        say('파일을 올리는 중입니다. (' + (i + 1) + '/' + fresh.length + ')');
        return base64(f.blob);
      }).then(function (data) { return call('upload', { data: data }); }).then(function (r) { f.sha = r.sha; });
    }, Promise.resolve()).then(function () {
      say('글을 저장하는 중입니다.');
      return call('save', { post: {
        id: editing ? editing.id : undefined, cat: $('bd-cat').value, title: $('bd-title').value, body: $('bd-body').value,
        files: files.map(function (f) { return f.path ? { path: f.path, name: f.name } : { sha: f.sha, name: f.name }; })
      } });
    }).then(function (r) {
      posts = r.posts;
      var now = posts.find(function (p) { return p.id === r.id; });
      now.files.forEach(function (f, i) { local[f.path] = files[i].url; }); // 배포 전에 다시 고쳐도 미리보기가 된다
      dirty = false;
      drawList();
      show('list');
      say('게시했습니다. 홈페이지에 반영하는 중입니다. 보통 1~2분 걸립니다.');
      watch('인사이트에 반영되었습니다.', r.id);
    });
  };

  /* ---------- 연결 ---------- */
  $('bd-login').addEventListener('submit', function (e) {
    e.preventDefault();
    busy(e.submitter || $('bd-login').querySelector('button'), '확인 중…', function () {
      return call('login', { password: $('bd-pw').value }).then(function (r) { keep(r.session); $('bd-pw').value = ''; return load(); });
    });
  });
  $('bd-new').addEventListener('click', function () { openEdit(null); });
  $('bd-out').addEventListener('click', function () { call('logout').catch(function () {}); keep(''); say(''); show('login'); });
  $('bd-pwopen').addEventListener('click', function () {
    var f = $('bd-pwform');
    f.hidden = !f.hidden;
    this.setAttribute('aria-expanded', String(!f.hidden));
  });
  $('bd-pwform').addEventListener('submit', function (e) {
    e.preventDefault();
    var form = this;
    busy(form.querySelector('button'), '변경 중…', function () {
      return call('password', { current: $('bd-cur').value, next: $('bd-next').value }).then(function (r) {
        keep(r.session); form.reset(); form.hidden = true; $('bd-pwopen').setAttribute('aria-expanded', 'false'); say('비밀번호를 변경했습니다.');
      });
    });
  });
  $('bd-file').addEventListener('change', function () { var input = this; addFiles(Array.from(input.files)).then(function () { input.value = ''; }); });
  var drop = $('bd-drop');
  ['dragenter', 'dragover'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.add('over'); }); });
  ['dragleave', 'drop'].forEach(function (t) { drop.addEventListener(t, function (e) { e.preventDefault(); drop.classList.remove('over'); }); });
  drop.addEventListener('drop', function (e) { addFiles(Array.from(e.dataTransfer.files)); });
  $('bd-edit').addEventListener('input', function () { dirty = true; });
  $('bd-edit').addEventListener('submit', function (e) {
    e.preventDefault();
    if (!$('bd-body').value.trim() && !files.length) { say('본문을 쓰거나 파일을 첨부해 주세요.', true); return; }
    say('');
    preview();
  });
  $('bd-ok').addEventListener('change', function () { $('bd-pub').disabled = !this.checked; });
  $('bd-pub').addEventListener('click', function () { busy(this, '게시 중…', publish); });
  root.querySelectorAll('[data-back]').forEach(function (b) {
    b.addEventListener('click', function () {
      if (b.dataset.back === 'list' && dirty && !confirm('쓰던 내용을 버리고 목록으로 갈까요?')) return;
      if (b.dataset.back === 'list') dirty = false;
      say('');
      show(b.dataset.back);
    });
  });
  window.addEventListener('beforeunload', function (e) { if (dirty) e.preventDefault(); });

  if (!URL_) show('off');
  else if (session) load().catch(function (e) { show('login'); say(e.message, true); });
  else show('login');
})();
