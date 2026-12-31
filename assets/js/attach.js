/* 인사이트 첨부 파일을 화면에 바로 보여 준다. PDF 는 pdf.js 로 쪽마다 그린다.
   <div class="att" data-kind="pdf|img" data-src="…" data-name="…"><a href="…">…</a></div>
   글쓰기 화면의 미리보기도 같은 함수를 쓴다(window.HyAttach.mount). */
(function () {
  var BASE = new URL('vendor/pdfjs/', document.currentScript.src).href;
  var FIRST = 3; // 처음에 보여 줄 쪽수
  var lib;

  var el = function (tag, cls, text) {
    var n = document.createElement(tag);
    if (cls) n.className = cls;
    if (text != null) n.textContent = text;
    return n;
  };
  var loadPdf = function () {
    lib = lib || import(BASE + 'pdf.min.mjs').then(function (m) {
      m.GlobalWorkerOptions.workerSrc = BASE + 'pdf.worker.min.mjs';
      return m;
    });
    lib.catch(function () { lib = null; });
    return lib;
  };

  var drawPage = function (pdf, no, box, name) {
    return pdf.getPage(no).then(function (page) {
      var w = box.clientWidth || 800;
      var unit = page.getViewport({ scale: 1 });
      var vp = page.getViewport({ scale: w / unit.width * Math.min(window.devicePixelRatio || 1, 2) });
      var c = el('canvas');
      c.width = Math.floor(vp.width);
      c.height = Math.floor(vp.height);
      c.setAttribute('role', 'img');
      c.setAttribute('aria-label', name + ' ' + no + '쪽');
      return page.render({ canvas: c, viewport: vp }).promise.then(function () {
        box.style.aspectRatio = '';
        box.replaceChildren(c);
        page.cleanup();
      });
    });
  };

  // 화면에 가까워진 쪽만 그린다. 쪽수가 많아도 처음 여는 속도가 같다.
  var addPages = function (pdf, from, to, list, name, ratio) {
    var io = new IntersectionObserver(function (es) {
      es.forEach(function (e) {
        if (!e.isIntersecting) return;
        io.unobserve(e.target);
        drawPage(pdf, Number(e.target.dataset.no), e.target, name).catch(function (err) {
          console.error(err);
          e.target.textContent = e.target.dataset.no + '쪽을 표시하지 못했습니다.';
        });
      });
    }, { rootMargin: '600px 0px' });
    for (var i = from; i <= to; i++) {
      var box = el('div', 'att-page');
      box.dataset.no = i;
      box.style.aspectRatio = ratio;
      list.appendChild(box);
      io.observe(box);
    }
  };

  var mountPdf = function (host, src, name, bar, view) {
    var note = el('p', 'att-note', '문서를 불러오는 중입니다.');
    view.appendChild(note);
    return loadPdf().then(function (m) {
      return m.getDocument({
        url: src, cMapUrl: BASE + 'cmaps/', cMapPacked: true,
        standardFontDataUrl: BASE + 'standard_fonts/', wasmUrl: BASE + 'wasm/', isEvalSupported: false
      }).promise;
    }).then(function (pdf) {
      return pdf.getPage(1).then(function (p1) {
        var v = p1.getViewport({ scale: 1 });
        var ratio = v.width + ' / ' + v.height;
        var n = pdf.numPages;
        var list = el('div', 'att-pages');
        bar.insertBefore(el('span', 'att-count', n + '쪽'), bar.lastChild);
        view.replaceChildren(list);
        var shown = n <= FIRST + 1 ? n : FIRST;
        addPages(pdf, 1, shown, list, name, ratio);
        if (shown < n) {
          var more = el('button', 'att-more', '나머지 ' + (n - shown) + '쪽 펼치기');
          more.type = 'button';
          more.addEventListener('click', function () { more.remove(); addPages(pdf, shown + 1, n, list, name, ratio); });
          view.appendChild(more);
        }
      });
    }).catch(function (err) {
      console.error(err);
      note.textContent = '문서를 화면에 표시하지 못했습니다. 새 창에서 열어 확인해 주세요.';
      view.replaceChildren(note);
    });
  };

  var mount = function (host) {
    if (host.dataset.ready) return;
    host.dataset.ready = '1';
    var src = host.dataset.src, name = host.dataset.name || '첨부 파일';
    var view = el('div', 'att-view');
    if (host.dataset.kind === 'img') {
      var img = el('img');
      img.src = src;
      img.alt = name;
      img.addEventListener('error', function () { view.replaceChildren(el('p', 'att-note', '이미지를 표시하지 못했습니다.')); });
      view.appendChild(img);
      host.replaceChildren(view);
      return;
    }
    var bar = el('div', 'att-bar');
    bar.appendChild(el('span', 'att-name', name));
    var open = el('a', 'att-open', '새 창에서 열기');
    open.href = src;
    open.target = '_blank';
    open.rel = 'noopener';
    bar.appendChild(open);
    host.replaceChildren(bar, view);
    mountPdf(host, src, name, bar, view);
  };
  window.HyAttach = { mount: mount };

  document.querySelectorAll('.notice-list details').forEach(function (d) {
    var run = function () { if (d.open) d.querySelectorAll('.att').forEach(mount); };
    d.addEventListener('toggle', run);
    run();
  });
})();
