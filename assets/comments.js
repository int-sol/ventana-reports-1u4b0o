/* Ventana — comentarios en página (ES/EN). Un solo archivo, sin dependencias.
   Backend: Google Apps Script web app (ver /comments/Code.gs). */
(function () {
  'use strict';

  /* ===== CONFIG: la única constante a cambiar tras desplegar Apps Script ===== */
  var ENDPOINT = 'https://script.google.com/macros/s/AKfycbzAr6S6YqE0A9BbRSqOwXtYqJXG1Ff8mKRtAL3G4f5V4EiENC4587BlQOdgoGlTUXGB/exec';
  /* ========================================================================== */

  if (window.VENTANA_COMMENTS_ENDPOINT) ENDPOINT = String(window.VENTANA_COMMENTS_ENDPOINT);
  if (!ENDPOINT || window.__vcLoaded) return;
  window.__vcLoaded = true;

  var SCRIPT = document.currentScript;
  var PAGE = (SCRIPT && SCRIPT.getAttribute('data-page')) ||
    (location.pathname.split('/').pop() || 'index').replace(/\.html?$/, '') || 'index';
  var MODE = (SCRIPT && SCRIPT.getAttribute('data-mode')) || 'full'; // 'full' | 'panel'
  var MAXTEXT = 2000, MAXQUOTE = 1500, MAXUNITS = 12;
  var LS_QUEUE = 'ventana-comments-queue', LS_CACHE = 'ventana-comments-cache:' + PAGE;
  var LANG = 'es';
  var D = document, HTML = D.documentElement;
  var TOUCH = !!(window.matchMedia && (matchMedia('(pointer: coarse)').matches || (navigator.maxTouchPoints > 0 && !matchMedia('(pointer: fine)').matches)));

  /* ---------- textos (redactados de origen en cada idioma) ---------- */
  var S = {
    es: {
      comment: 'Comentar', comments: 'Comentarios', modeBanner: 'Toca una frase para comentarla',
      modeSub: 'También gráficos, cifras y filas de tablas', exit: 'Salir del modo comentario',
      lessS: '− frase', moreS: '+ frase', sentences1: '1 frase', sentencesN: '{n} frases',
      wholeBox: 'Recuadro entero', newComment: 'Nuevo comentario', sectionNote: 'Nota sobre esta sección',
      generalNote: 'Nota general', note: 'Comentario',
      notePh: 'Comentario, duda o corrección…', send: 'Enviar', cancel: 'Cancelar', close: 'Cerrar',
      reply: 'Responder', replyPh: 'Escribir una respuesta…',
      sending: 'Enviando…', notSent: 'No enviado', retry: 'Reintentar', queued: 'Pendiente de envío',
      sent: 'Comentario enviado', savedLocal: 'Guardado en este dispositivo; se enviará en cuanto el servicio responda.',
      unavailable: 'Los comentarios no están disponibles en este momento. Lo que se escriba queda guardado y se enviará más tarde.',
      empty: 'Todavía no hay comentarios en esta página.',
      hintTouch: 'Para comentar un pasaje: «Comentar» y tocar la frase, el gráfico o la fila.',
      hintMouse: 'Para comentar un pasaje, basta con seleccionar el texto o usar «Comentar».',
      tooLong: 'Máximo {n} caracteres.', missing: 'Falta el comentario.', wait: 'Un momento antes de enviar otro.',
      sectionAria: 'Comentarios de la sección «{t}»', otherLang: 'Hecho sobre la versión en inglés',
      orphan: 'El pasaje original ya no aparece; se muestra como nota de la sección.',
      general: 'General', replies1: '1 respuesta', repliesN: '{n} respuestas', now: 'ahora mismo',
      tapHint: 'Toca una frase, un gráfico, una cifra o una fila.',
      chart: 'Gráfico', kpi: 'Cifra', row: 'Fila', logo: 'Logotipo', box: 'Recuadro', event: 'Hito', figure: 'Figura',
      selection: 'Selección', openThread: 'Ver comentarios', addNote: 'Añadir nota'
    },
    en: {
      comment: 'Comment', comments: 'Comments', modeBanner: 'Tap a sentence to comment on it',
      modeSub: 'Charts, figures and table rows work too', exit: 'Leave comment mode',
      lessS: '− sentence', moreS: '+ sentence', sentences1: '1 sentence', sentencesN: '{n} sentences',
      wholeBox: 'Whole box', newComment: 'New comment', sectionNote: 'Note on this section',
      generalNote: 'General note', note: 'Comment',
      notePh: 'Comment, question or correction…', send: 'Send', cancel: 'Cancel', close: 'Close',
      reply: 'Reply', replyPh: 'Write a reply…',
      sending: 'Sending…', notSent: 'Not sent', retry: 'Retry', queued: 'Waiting to send',
      sent: 'Comment sent', savedLocal: 'Saved on this device; it will be sent as soon as the service responds.',
      unavailable: 'Comments are unavailable right now. Anything written is kept and sent later.',
      empty: 'No comments on this page yet.',
      hintTouch: 'To comment on a passage: “Comment”, then tap the sentence, chart or row.',
      hintMouse: 'To comment on a passage, select the text or use “Comment”.',
      tooLong: 'Maximum {n} characters.', missing: 'The comment is empty.', wait: 'One moment before sending another.',
      sectionAria: 'Comments on “{t}”', otherLang: 'Made on the Spanish version',
      orphan: 'The original passage no longer appears; shown as a section note.',
      general: 'General', replies1: '1 reply', repliesN: '{n} replies', now: 'just now',
      tapHint: 'Tap a sentence, chart, figure or row.',
      chart: 'Chart', kpi: 'Figure', row: 'Row', logo: 'Logo', box: 'Box', event: 'Milestone', figure: 'Figure',
      selection: 'Selection', openThread: 'View comments', addNote: 'Add note'
    }
  };
  function T(k, vars) {
    var s = (S[LANG] && S[LANG][k]) || S.es[k] || k;
    if (vars) for (var v in vars) s = s.split('{' + v + '}').join(vars[v]);
    return s;
  }

  /* ---------- utilidades ---------- */
  function h(tag, attrs, kids) {
    var el = D.createElement(tag);
    if (attrs) for (var k in attrs) {
      var v = attrs[k];
      if (v == null || v === false) continue;
      if (k === 'text') el.textContent = v;
      else if (k === 'cls') el.className = v;
      else if (k.slice(0, 2) === 'on') el.addEventListener(k.slice(2), v);
      else el.setAttribute(k, v === true ? '' : v);
    }
    if (kids) (Array.isArray(kids) ? kids : [kids]).forEach(function (c) {
      if (c == null || c === false) return;
      el.appendChild(typeof c === 'string' ? D.createTextNode(c) : c);
    });
    return el;
  }
  var SVGNS = 'http://www.w3.org/2000/svg';
  function icon(name) {
    var paths = {
      bubble: 'M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z',
      pen: 'M4 20h4L19 9a2.1 2.1 0 0 0-3-3L5 17zM14 7l3 3',
      x: 'M6 6l12 12M18 6L6 18',
      plus: 'M12 5v14M5 12h14'
    };
    var s = D.createElementNS(SVGNS, 'svg');
    s.setAttribute('viewBox', '0 0 24 24'); s.setAttribute('aria-hidden', 'true'); s.setAttribute('focusable', 'false');
    var p = D.createElementNS(SVGNS, 'path'); p.setAttribute('d', paths[name]);
    s.appendChild(p); return s;
  }
  function norm(s) { return String(s || '').replace(/\s+/g, ' ').trim(); }
  function slug(s) {
    return norm(s).toLowerCase().normalize('NFD').replace(/[\u0300-\u036f]/g, '')
      .replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '').slice(0, 48) || 'x';
  }
  function noCite(s) { return norm(String(s || '').replace(/\s*\[\s*\d+(?:\s*[,–-]\s*\d+)*\s*\]/g, '')); }
  function clip(s, n) { s = norm(s); return s.length > n ? s.slice(0, n - 1) + '…' : s; }
  function uid() {
    var a = ''; var c = 'abcdefghijklmnopqrstuvwxyz0123456789';
    var r = (window.crypto && crypto.getRandomValues) ? crypto.getRandomValues(new Uint8Array(10)) : null;
    for (var i = 0; i < 10; i++) a += c[(r ? r[i] : Math.floor(Math.random() * 256)) % 36];
    return 'c' + Date.now().toString(36) + a;
  }
  function lsGet(k, d) { try { var v = localStorage.getItem(k); return v == null ? d : JSON.parse(v); } catch (e) { return d; } }
  function lsSet(k, v) { try { localStorage.setItem(k, JSON.stringify(v)); } catch (e) {} }
  function rel(iso) {
    var t = Date.parse(iso); if (!t) return '';
    var s = Math.round((t - Date.now()) / 1000), a = Math.abs(s);
    if (a < 45) return T('now');
    try {
      var f = new Intl.RelativeTimeFormat(LANG, { numeric: 'auto' });
      if (a < 3600) return f.format(Math.round(s / 60), 'minute');
      if (a < 86400) return f.format(Math.round(s / 3600), 'hour');
      if (a < 86400 * 30) return f.format(Math.round(s / 86400), 'day');
      return new Date(t).toLocaleDateString(LANG === 'es' ? 'es-ES' : 'en-GB', { day: 'numeric', month: 'short', year: 'numeric' });
    } catch (e) { return new Date(t).toLocaleString(); }
  }
  function inUI(n) { return !!(n && n.closest && n.closest('.vc-ui')); }

  /* ---------- red: GET con fetch (sigue la redirección de Apps Script) y JSONP de reserva ---------- */
  function tfetch(url, opt, ms) {
    var ctl = window.AbortController ? new AbortController() : null;
    if (ctl) opt.signal = ctl.signal;
    var timer = setTimeout(function () { if (ctl) ctl.abort(); }, ms);
    return fetch(url, opt).then(function (r) { clearTimeout(timer); return r; }, function (e) { clearTimeout(timer); throw e; });
  }
  function getUrl() { return ENDPOINT + (ENDPOINT.indexOf('?') < 0 ? '?' : '&') + 'page=' + encodeURIComponent(PAGE) + '&t=' + Date.now(); }
  function jsonp(url) {
    return new Promise(function (res, rej) {
      var cb = '__vcJsonp' + Date.now().toString(36) + Math.floor(Math.random() * 1e6);
      var sc = D.createElement('script'), done = false;
      var tm = setTimeout(function () { fin(); rej(new Error('timeout')); }, 12000);
      function fin() { done = true; clearTimeout(tm); try { delete window[cb]; } catch (e) { window[cb] = undefined; } if (sc.parentNode) sc.parentNode.removeChild(sc); }
      window[cb] = function (data) { if (done) return; fin(); res(data); };
      sc.onerror = function () { if (done) return; fin(); rej(new Error('jsonp')); };
      sc.src = url + '&callback=' + cb;
      D.head.appendChild(sc);
    });
  }
  function apiGet() {
    var url = getUrl();
    return tfetch(url, { method: 'GET', redirect: 'follow', credentials: 'omit', cache: 'no-store' }, 12000)
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .catch(function (e) { if (e && e.name === 'TypeError') return jsonp(url); throw e; })
      .then(function (j) { if (!j || !j.ok || !Array.isArray(j.comments)) throw new Error('bad'); return j; });
  }
  function apiPost(c) {
    var body = JSON.stringify({ action: 'add', comment: wire(c) });
    var opt = { method: 'POST', redirect: 'follow', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body };
    return tfetch(ENDPOINT, opt, 15000)
      .then(function (r) { if (!r.ok) throw new Error('http ' + r.status); return r.json(); })
      .then(function (j) { if (!j || !j.ok) { var er = new Error((j && j.error) || 'bad'); er.server = true; throw er; } return j.comment || c; })
      .catch(function (e) {
        if (!e || e.name !== 'TypeError') throw e;
        // Respuesta ilegible (CORS/red): envío "a ciegas" y confirmación por GET. El servidor deduplica por id.
        return fetch(ENDPOINT, { method: 'POST', mode: 'no-cors', credentials: 'omit', headers: { 'Content-Type': 'text/plain;charset=utf-8' }, body: body })
          .then(apiGet).then(function (j) {
            var f = j.comments.filter(function (x) { return x.id === c.id; })[0];
            if (!f) throw new Error('unconfirmed'); return f;
          });
      });
  }
  function wire(c) {
    return { id: c.id, page: c.page, section: c.section, sectionTitle: c.sectionTitle || '', anchor: c.anchor || '',
      quote: c.quote || '', prefix: c.prefix || '', suffix: c.suffix || '', name: '', text: c.text,
      parentId: c.parentId || '', lang: c.lang, userAgent: String(navigator.userAgent || '').slice(0, 300), website: '' };
  }

  /* ---------- estado ---------- */
  var st = {
    server: [], local: [], unavailable: false, loaded: false,
    mode: false, sel: null, lastPost: 0, open: null
  };
  function all() {
    var seen = {}, out = [];
    st.server.forEach(function (c) { seen[c.id] = 1; out.push(c); });
    st.local.forEach(function (c) { if (!seen[c.id] && c.page === PAGE) out.push(c); });
    return out;
  }
  function byId(id) { var a = all(); for (var i = 0; i < a.length; i++) if (a[i].id === id) return a[i]; return null; }
  function rootsOf(list) { return list.filter(function (c) { return !c.parentId; }); }
  function repliesTo(id) { return all().filter(function (c) { return c.parentId === id; }).sort(function (a, b) { return Date.parse(a.timestamp) - Date.parse(b.timestamp); }); }
  function loadQueue() { st.local = (lsGet(LS_QUEUE, []) || []).filter(function (c) { return c && c.id && c.text; }); }
  function saveQueue() { lsSet(LS_QUEUE, st.local.filter(function (c) { return c._state !== 'ok'; }).slice(-100)); }

  function refresh() {
    return apiGet().then(function (j) {
      st.server = j.comments; st.unavailable = false; st.loaded = true;
      lsSet(LS_CACHE, j.comments);
      // los que ya están en el servidor salen de la cola
      var ids = {}; j.comments.forEach(function (c) { ids[c.id] = 1; });
      st.local = st.local.filter(function (c) { return !ids[c.id]; }); saveQueue();
      renderAll();
    }, function () { st.unavailable = true; st.loaded = true; renderAll(); });
  }
  var flushing = false;
  function flush() {
    if (flushing) return; var pend = st.local.filter(function (c) { return c._state !== 'sending' && c._state !== 'ok'; });
    if (!pend.length) return; flushing = true;
    (function next(i) {
      if (i >= pend.length) { flushing = false; renderAll(); return; }
      send(pend[i], true).then(function () { next(i + 1); }, function () { flushing = false; renderAll(); });
    })(0);
  }
  function send(c, quiet) {
    c._state = 'sending'; saveQueue(); renderAll();
    return apiPost(c).then(function (srv) {
      st.local = st.local.filter(function (x) { return x.id !== c.id; }); saveQueue();
      var s = {}; for (var k in srv) s[k] = srv[k];
      if (!st.server.some(function (x) { return x.id === s.id; })) st.server.push(s);
      st.unavailable = false; renderAll(); if (!quiet) toast(T('sent'));
    }, function (e) {
      c._state = (e && e.server) ? 'failed' : 'queued'; if (!e || !e.server) st.unavailable = true;
      saveQueue(); renderAll(); if (!quiet) toast(e && e.server ? T('notSent') : T('savedLocal'));
      throw e;
    });
  }
  function submit(c) {
    if (Date.now() - st.lastPost < 4000) { toast(T('wait')); return false; }
    st.lastPost = Date.now();
    c.id = uid(); c.page = PAGE; c.lang = LANG; c.timestamp = new Date().toISOString(); c._state = 'sending';
    st.local.push(c); saveQueue(); renderAll();
    send(c).catch(function () {});
    return true;
  }

  /* ---------- estructura de la página: secciones, bloques de texto, objetivos ---------- */
  var MAIN = null, HEADS = [], BLOCKS = [];
  var BLOCK_SEL = 'p, li, figcaption, blockquote, dd, dt';
  var BLOCK_SKIP = 'nav, table, svg, .vc-ui, .kpi, .lg-strip, .legend, .lang-toggle, .controls, .calc, .tip, template, script, style';
  var TARGETS = [
    ['kpi', '.kpi'],
    ['logo', '.lg-item, .logo-grid > *'],
    ['event', '.ev'],
    ['row', 'table tbody tr:not(.stack-header)'],
    ['chart', '.chart[id], .vc[id], .flow-diagram'],
    ['figure', 'figure.fig']
  ];
  var BOX_SEL = 'aside.box, div.box';

  function scan() {
    MAIN = D.querySelector('main') || D.body;
    HEADS = Array.prototype.slice.call(MAIN.querySelectorAll('h2, h3')).filter(function (x) { return !x.closest('nav, table, figure, .vc-ui, .card'); });
    var used = {};
    HEADS.forEach(function (hd) {
      var sec = hd.closest('section[id]'), key;
      var title = norm(Array.prototype.map.call(hd.childNodes, function (n) { return inUI(n) || (n.classList && n.classList.contains('vc-sec')) ? '' : n.textContent; }).join(''));
      if (hd.id && hd.id.indexOf('vc-') !== 0) key = hd.id;
      else if (hd.tagName === 'H2' && sec && sec.querySelector('h2') === hd) key = sec.id;
      else key = (sec ? sec.id : 'p') + '--' + slug(title);
      while (used[key]) key += '-2';
      used[key] = 1;
      hd.setAttribute('data-vc-key', key); hd.setAttribute('data-vc-title', title);
      if (!hd.id) hd.id = 'vc-' + key;
    });
    BLOCKS = Array.prototype.slice.call(MAIN.querySelectorAll(BLOCK_SEL)).filter(function (b) {
      if (b.closest(BLOCK_SKIP)) return false;
      if (b.querySelector(BLOCK_SEL)) return false; // sólo el más interno
      return norm(b.textContent).length > 1;
    });
    var cnt = {};
    BLOCKS.forEach(function (b, i) {
      var sk = sectionKeyOf(b); cnt[sk] = (cnt[sk] || 0);
      b.setAttribute('data-vc-b', sk + '/b' + cnt[sk]); b.__vcIdx = i; cnt[sk]++;
    });
  }
  function headBefore(node) {
    var best = null;
    for (var i = 0; i < HEADS.length; i++) {
      var hd = HEADS[i];
      if (hd === node || hd.contains(node)) return hd;
      if (hd.compareDocumentPosition(node) & Node.DOCUMENT_POSITION_FOLLOWING) best = hd; else break;
    }
    return best;
  }
  function sectionKeyOf(node) { var hd = headBefore(node); return hd ? hd.getAttribute('data-vc-key') : 'general'; }
  function sectionTitleOf(key) { var hd = headByKey(key); return hd ? hd.getAttribute('data-vc-title') : T('general'); }
  function headByKey(key) { for (var i = 0; i < HEADS.length; i++) if (HEADS[i].getAttribute('data-vc-key') === key) return HEADS[i]; return null; }

  function targetOf(t) {
    if (!t || !t.closest || !MAIN.contains(t)) return null;
    for (var i = 0; i < TARGETS.length; i++) {
      var el = t.closest(TARGETS[i][1]);
      if (el && MAIN.contains(el) && !el.closest('.vc-ui')) return { type: TARGETS[i][0], el: el };
    }
    return null;
  }
  function targetLabel(type, el) {
    if (type === 'row') {
      return clip(Array.prototype.slice.call(el.children, 0, 3).map(function (c) { return norm(c.getAttribute('data-en') && LANG === 'en' ? c.getAttribute('data-en') : c.textContent); }).filter(Boolean).join(' · '), 160);
    }
    if (type === 'chart') {
      var box = el.closest('.fig-scroll-outer') || el, p = box.previousElementSibling, guard = 0;
      while (p && guard++ < 3) { if (/^H[3-6]$/.test(p.tagName) || p.classList.contains('chart-title')) return clip(p.textContent, 160); p = p.previousElementSibling; }
      var lab = el.getAttribute('aria-label') || (el.querySelector('svg title') || {}).textContent || (el.querySelector('svg') && el.querySelector('svg').getAttribute('aria-label'));
      return clip(lab || el.id, 160);
    }
    if (type === 'logo') { var im = el.querySelector('img'); return clip((im && im.getAttribute('alt')) || el.textContent, 120); }
    if (type === 'figure') { var fc = el.querySelector('figcaption'), im2 = el.querySelector('img'); return clip((fc && fc.textContent) || (im2 && im2.alt) || '', 160); }
    return clip(el.textContent, 160);
  }
  function targetKey(type, el) {
    if (el.id) return type + ':' + el.id;
    var sk = sectionKeyOf(el), base = type + ':' + sk + ':' + slug(targetLabel(type, el)).slice(0, 40);
    // desambiguación determinista por orden
    var sameType = TARGETS.filter(function (x) { return x[0] === type; })[0][1];
    var n = 0, list = MAIN.querySelectorAll(sameType);
    for (var i = 0; i < list.length; i++) {
      if (list[i] === el) break;
      if (!list[i].id && sectionKeyOf(list[i]) === sk && slug(targetLabel(type, list[i])).slice(0, 40) === base.split(':').pop()) n++;
    }
    return n ? base + '~' + n : base;
  }
  function boxKey(el) {
    if (el.id) return 'box:' + el.id;
    var sk = sectionKeyOf(el), n = 0, list = MAIN.querySelectorAll(BOX_SEL);
    for (var i = 0; i < list.length; i++) { if (list[i] === el) break; if (sectionKeyOf(list[i]) === sk) n++; }
    return 'box:' + sk + ':' + n;
  }
  function findTarget(anchor) {
    var m = /^e:(.+)$/.exec(anchor || ''); if (!m) return null;
    var key = m[1], type = key.split(':')[0];
    if (type === 'box') {
      var bl = MAIN.querySelectorAll(BOX_SEL);
      for (var j = 0; j < bl.length; j++) if (boxKey(bl[j]) === key) return { type: 'box', el: bl[j] };
      return null;
    }
    var def = TARGETS.filter(function (x) { return x[0] === type; })[0]; if (!def) return null;
    var idm = /^[a-z]+:([^:]+)$/.exec(key);
    if (idm) { var byid = D.getElementById(idm[1]); if (byid && byid.matches(def[1])) return { type: type, el: byid }; }
    var list = MAIN.querySelectorAll(def[1]);
    for (var i = 0; i < list.length; i++) if (targetKey(type, list[i]) === key) return { type: type, el: list[i] };
    return null;
  }
  function outlineEl(t) { return t.type === 'chart' ? (t.el.closest('.fig-scroll-outer') || t.el) : t.el; }

  /* ---------- frases: Intl.Segmenter + reglas para citas, cifras y abreviaturas ---------- */
  var SEG = null;
  function segmenter() { if (SEG === null) { try { SEG = (window.Intl && Intl.Segmenter) ? new Intl.Segmenter(LANG, { granularity: 'sentence' }) : false; } catch (e) { SEG = false; } } return SEG; }
  function rawSegments(text) {
    var out = [], sg = segmenter();
    if (sg) { var it = sg.segment(text)[Symbol.iterator](), r; while (!(r = it.next()).done) out.push([r.value.index, r.value.index + r.value.segment.length]); return out; }
    var re = /([.!?…]+["»”’')\]]*)(\s+)(?=[¿¡"«“(\[]?[A-ZÁÉÍÓÚÑÜ0-9])/g, last = 0, m;
    while ((m = re.exec(text))) { var end = m.index + m[1].length + m[2].length; out.push([last, end]); last = end; }
    if (last < text.length) out.push([last, text.length]);
    return out;
  }
  var ABBR = /(?:^|[\s(])(?:art|arts|núm|nº|n\.º|pág|págs|p|pp|aprox|approx|etc|sr|sra|sres|dña|dª|d|vs|ej|p\. ej|cf|fig|figs|vol|apdo|cap|ud|uds|no|e\.g|i\.e|s\.a|s\.l|s\.l\.u|inc|ltd|co|av|avda|c\/)\.\s*$/i;
  var CITE = /^\s*(?:\[\s*[\d,–\-\s]+\]\s*)+/;
  function sentencesOf(text) {
    var segs = rawSegments(text).map(function (s) { return [s[0], s[1]]; }), out = [];
    segs.forEach(function (s) {
      var prev = out[out.length - 1], piece = text.slice(s[0], s[1]);
      if (prev) {
        var cm = CITE.exec(piece);
        if (cm && cm[0].length) { prev[1] = s[0] + cm[0].length; s[0] += cm[0].length; piece = text.slice(s[0], s[1]); }
        var prevText = text.slice(prev[0], prev[1]);
        if (!norm(piece) || norm(piece).length < 3 || /^\s*[a-záéíóúñü,;:)\]»”]/.test(piece) || ABBR.test(prevText) || /\d[.,]\s*$/.test(prevText) && /^\s*\d/.test(piece)) {
          prev[1] = s[1]; return;
        }
      }
      if (norm(piece)) out.push(s);
    });
    return out.map(function (s) { // recorta espacios
      var a = s[0], b = s[1];
      while (a < b && /\s/.test(text[a])) a++;
      while (b > a && /\s/.test(text[b - 1])) b--;
      return [a, b];
    }).filter(function (s) { return s[1] > s[0]; });
  }
  function textNodes(root) {
    var w = D.createTreeWalker(root, NodeFilter.SHOW_TEXT, { acceptNode: function (n) {
      var p = n.parentNode; if (!p) return NodeFilter.FILTER_REJECT;
      if (p.closest && p.closest('.vc-ui, script, style, template, svg')) return NodeFilter.FILTER_REJECT;
      if (/^(TABLE|TBODY|THEAD|TFOOT|TR|UL|OL|DL|SELECT)$/.test(p.nodeName)) return NodeFilter.FILTER_REJECT;
      return NodeFilter.FILTER_ACCEPT;
    } }), list = [], pos = 0, n;
    while ((n = w.nextNode())) { list.push({ node: n, start: pos }); pos += n.nodeValue.length; }
    return { nodes: list, text: list.map(function (x) { return x.node.nodeValue; }).join('') };
  }
  function blockInfo(b) { var tn = textNodes(b); tn.sents = sentencesOf(tn.text); return tn; }
  function rangeFor(tn, a, b) {
    var r = D.createRange(), sN = null, eN = null;
    for (var i = 0; i < tn.nodes.length; i++) {
      var x = tn.nodes[i], len = x.node.nodeValue.length;
      if (!sN && a >= x.start && a < x.start + len) { sN = x; r.setStart(x.node, a - x.start); }
      if (b > x.start && b <= x.start + len) { eN = x; r.setEnd(x.node, b - x.start); break; }
    }
    return (sN && eN) ? r : null;
  }

  /* ---------- selección por frases (modo comentario) ---------- */
  function unitCmp(u, v) { return u.block === v.block ? u.i - v.i : u.block.__vcIdx - v.block.__vcIdx; }
  function nextUnit(u, dir) {
    var info = blockInfo(u.block), j = u.i + dir;
    if (j >= 0 && j < info.sents.length) return { block: u.block, i: j };
    var k = u.block.__vcIdx + dir, sk = sectionKeyOf(u.block);
    while (k >= 0 && k < BLOCKS.length) {
      var nb = BLOCKS[k];
      if (sectionKeyOf(nb) !== sk) return null;
      var ni = blockInfo(nb); if (ni.sents.length) return { block: nb, i: dir > 0 ? 0 : ni.sents.length - 1 };
      k += dir;
    }
    return null;
  }
  function unitsBetween(a, b) {
    var out = [a], u = a, g = 0;
    while (unitCmp(u, b) < 0 && g++ < 60) { u = nextUnit(u, 1); if (!u) break; out.push(u); }
    return out;
  }
  function unitAtPoint(block, x, y) {
    var info = blockInfo(block), best = -1, bestD = 1e9;
    for (var i = 0; i < info.sents.length; i++) {
      var r = rangeFor(info, info.sents[i][0], info.sents[i][1]); if (!r) continue;
      var rects = r.getClientRects();
      for (var k = 0; k < rects.length; k++) {
        var q = rects[k];
        if (x >= q.left - 3 && x <= q.right + 3 && y >= q.top - 3 && y <= q.bottom + 3) return { block: block, i: i };
        var dy = y < q.top ? q.top - y : (y > q.bottom ? y - q.bottom : 0), dx = x < q.left ? q.left - x : (x > q.right ? x - q.right : 0);
        var d = dy * 4 + dx; if (d < bestD) { bestD = d; best = i; }
      }
    }
    return best >= 0 ? { block: block, i: best } : null;
  }
  function selRanges(sel) {
    if (!sel || sel.kind !== 'text') return [];
    var us = unitsBetween(sel.a, sel.b), groups = [], cur = null;
    us.forEach(function (u) { if (!cur || cur.block !== u.block) { cur = { block: u.block, i0: u.i, i1: u.i }; groups.push(cur); } else cur.i1 = u.i; });
    return groups.map(function (g) { var info = blockInfo(g.block); return rangeFor(info, info.sents[g.i0][0], info.sents[g.i1][1]); }).filter(Boolean);
  }
  function selData(sel) {
    if (sel.kind === 'el') {
      return { section: sectionKeyOf(sel.t.el), anchor: 'e:' + (sel.t.type === 'box' ? boxKey(sel.t.el) : targetKey(sel.t.type, sel.t.el)),
        quote: sel.label, prefix: '', suffix: '', kind: sel.t.type };
    }
    var us = unitsBetween(sel.a, sel.b), ia = blockInfo(sel.a.block), ib = blockInfo(sel.b.block);
    var quote = norm(selRanges(sel).map(function (r) { return r.toString(); }).join(' '));
    var prefix = norm(ia.text.slice(0, ia.sents[sel.a.i][0])).slice(-30);
    var suffix = norm(ib.text.slice(ib.sents[sel.b.i][1])).slice(0, 30);
    return { section: sectionKeyOf(sel.a.block), quote: quote.slice(0, MAXQUOTE), prefix: prefix, suffix: suffix, n: us.length,
      anchor: 't:' + sel.a.block.getAttribute('data-vc-b') + ':' + sel.a.i + '|' + sel.b.block.getAttribute('data-vc-b') + ':' + sel.b.i };
  }
  var HL = !!(window.CSS && CSS.highlights && window.Highlight);
  function paintSel() {
    clearPaint();
    var sel = st.sel; if (!sel) return;
    if (sel.kind === 'el') { outlineEl(sel.t).classList.add('vc-el-sel'); return; }
    var rs = selRanges(sel);
    if (HL) { CSS.highlights.set('vc-sel', new Highlight(rs[0] || new Range())); var hlo = CSS.highlights.get('vc-sel'); rs.slice(1).forEach(function (r) { hlo.add(r); }); }
    else rs.forEach(function (r) { wrapRange(r, 'vc-sel', null); });
  }
  function clearPaint() {
    if (HL) CSS.highlights.delete('vc-sel');
    Array.prototype.forEach.call(D.querySelectorAll('mark.vc-sel'), unwrap);
    Array.prototype.forEach.call(D.querySelectorAll('.vc-el-sel'), function (e) { e.classList.remove('vc-el-sel'); });
  }

  function modeTap(x, y, target) {
    hidePill();
    var t = targetOf(target);
    var block = target && target.closest ? target.closest(BLOCK_SEL) : null;
    if (block && BLOCKS.indexOf(block) < 0) block = null;
    if (t && !(block && t.el.contains(block) && t.type === 'figure')) {
      if (st.sel && st.sel.kind === 'el' && st.sel.t.el === t.el) st.sel = null;
      else st.sel = { kind: 'el', t: t, label: targetLabel(t.type, t.el) };
      paintSel(); renderBar(); return;
    }
    if (!block) { if (!st.sel) flashBar(); return; }
    var u = unitAtPoint(block, x, y); if (!u) return;
    var s = st.sel;
    if (!s || s.kind !== 'text') st.sel = { kind: 'text', a: u, b: u };
    else {
      var ca = unitCmp(u, s.a), cb = unitCmp(u, s.b);
      if (ca === 0 && cb === 0) st.sel = null;
      else if (ca === 0) s.a = nextUnit(s.a, 1);
      else if (cb === 0) s.b = nextUnit(s.b, -1);
      else if (ca > 0 && cb < 0) st.sel = { kind: 'text', a: u, b: u };
      else {
        var pa = nextUnit(s.a, -1), nb = nextUnit(s.b, 1);
        if (pa && unitCmp(pa, u) === 0 && unitsBetween(u, s.b).length <= MAXUNITS) s.a = u;
        else if (nb && unitCmp(nb, u) === 0 && unitsBetween(s.a, u).length <= MAXUNITS) s.b = u;
        else st.sel = { kind: 'text', a: u, b: u };
      }
    }
    if (st.sel && st.sel.kind === 'text') {
      var bx = st.sel.a.block.closest(BOX_SEL); st.sel.box = bx && bx === st.sel.b.block.closest(BOX_SEL) ? bx : null;
    }
    paintSel(); renderBar();
  }
  function grow(dir) {
    var s = st.sel; if (!s || s.kind !== 'text') return;
    if (dir > 0) {
      if (unitsBetween(s.a, s.b).length >= MAXUNITS) return;
      var n = nextUnit(s.b, 1); if (n) s.b = n; else { var p = nextUnit(s.a, -1); if (p) s.a = p; }
    } else if (unitCmp(s.a, s.b) < 0) s.b = nextUnit(s.b, -1);
    paintSel(); renderBar();
  }
  function setMode(on) {
    st.mode = !!on; HTML.classList.toggle('vc-mode', st.mode);
    if (!on) { st.sel = null; clearPaint(); }
    hidePill(); renderBar(); renderDock();
    if (on) {
      var s = window.getSelection && getSelection(); if (s) s.removeAllRanges();
      Array.prototype.forEach.call(D.querySelectorAll('.tip'), function (t) { if (!inUI(t)) t.style.opacity = 0; }); // tooltips de gráficos
    }
  }

  /* ---------- selección nativa (vía secundaria; ratón en escritorio) ---------- */
  var pill = null, pillData = null, pillTimer = null, pillHold = false;
  function nativeSelData() {
    var s = window.getSelection && getSelection(); if (!s || s.isCollapsed || !s.rangeCount) return null;
    var r = s.getRangeAt(0), q = norm(r.toString()); if (q.length < 3) return null;
    var sc = r.startContainer.nodeType === 1 ? r.startContainer : r.startContainer.parentNode;
    if (!MAIN.contains(sc) || inUI(sc) || (sc.closest && sc.closest('nav, svg, .lang-toggle, input, textarea, select, button'))) return null;
    var region = (sc.closest && sc.closest(BLOCK_SEL + ', td, th')) || sc;
    var pre = D.createRange(); pre.setStart(region, 0); try { pre.setEnd(r.startContainer, r.startOffset); } catch (e) {}
    var post = D.createRange(); try { post.setStart(r.endContainer, r.endOffset); post.setEnd(region, region.childNodes.length); } catch (e) {}
    return { section: sectionKeyOf(sc), quote: q.slice(0, MAXQUOTE), prefix: norm(pre.toString()).slice(-30), suffix: norm(post.toString()).slice(0, 30), anchor: 'q', rect: r.getBoundingClientRect() };
  }
  function showPill(d) {
    pillData = d;
    if (!pill) {
      pill = h('button', { type: 'button', cls: 'vc-ui vc-pill', onpointerdown: function (e) { pillHold = true; if (!TOUCH) e.preventDefault(); },
        onclick: function () { var dd = pillData; hidePill(); if (dd) openCompose(dd); var s = getSelection(); if (s) s.removeAllRanges(); } },
        [icon('bubble'), h('span', { text: T('comment') })]);
      D.body.appendChild(pill);
    }
    pill.classList.toggle('vc-pill-fixed', TOUCH);
    if (!TOUCH) {
      var r = d.rect, top = r.top - 46, left = r.left + r.width / 2;
      if (top < 8) top = r.bottom + 10;
      left = Math.max(60, Math.min(innerWidth - 60, left));
      pill.style.top = (top + scrollY) + 'px'; pill.style.left = (left + scrollX) + 'px';
    } else { pill.style.top = ''; pill.style.left = ''; }
    pill.hidden = false; HTML.classList.add('vc-pill-on');
  }
  function hidePill() { if (pill) pill.hidden = true; pillHold = false; HTML.classList.remove('vc-pill-on'); }
  function onSelChange() {
    if (st.mode || st.open) return;
    clearTimeout(pillTimer);
    pillTimer = setTimeout(function () {
      var d = nativeSelData();
      if (d) showPill(d);
      else if (!pillHold) setTimeout(function () { if (!pillHold && !nativeSelData()) hidePill(); }, 250);
    }, TOUCH ? 450 : 120);
  }

  /* ---------- marcas de pasajes comentados ---------- */
  function unwrap(m) { var p = m.parentNode; if (!p) return; while (m.firstChild) p.insertBefore(m.firstChild, m); p.removeChild(m); p.normalize(); }
  function wrapRange(range, cls, cids) {
    var tn = textNodes(range.commonAncestorContainer.nodeType === 1 ? range.commonAncestorContainer : range.commonAncestorContainer.parentNode);
    var made = [];
    tn.nodes.forEach(function (x) {
      var n = x.node; if (!range.intersectsNode(n)) return;
      var s = n === range.startContainer ? range.startOffset : 0, e = n === range.endContainer ? range.endOffset : n.nodeValue.length;
      if (e <= s || !n.nodeValue.slice(s, e).trim()) return;
      if (e < n.nodeValue.length) n.splitText(e);
      var mid = s > 0 ? n.splitText(s) : n;
      var m = D.createElement('mark'); m.className = cls; if (cids) m.setAttribute('data-cids', cids);
      mid.parentNode.insertBefore(m, mid); m.appendChild(mid); made.push(m);
    });
    return made;
  }
  function normIndex(text) { // texto normalizado + mapa a índices originales
    var out = '', map = [], sp = false;
    for (var i = 0; i < text.length; i++) {
      var ch = text[i];
      if (/\s/.test(ch)) { if (!sp && out.length) { out += ' '; map.push(i); } sp = true; }
      else { out += ch; map.push(i); sp = false; }
    }
    return { s: out, map: map };
  }
  function findQuote(root, c) {
    var q = norm(c.quote); if (!q || !root) return null;
    var tn = textNodes(root), ni = normIndex(tn.text), hay = ni.s, best = null, bestScore = -1, idx = hay.indexOf(q), g = 0;
    while (idx >= 0 && g++ < 50) {
      var score = 0, pre = norm(c.prefix || ''), suf = norm(c.suffix || '');
      if (pre && hay.slice(Math.max(0, idx - pre.length - 1), idx).replace(/\s+$/, '').slice(-pre.length) === pre) score += 2;
      if (suf && hay.slice(idx + q.length, idx + q.length + suf.length + 1).replace(/^\s+/, '').slice(0, suf.length) === suf) score += 2;
      if (score > bestScore) { bestScore = score; best = idx; }
      idx = hay.indexOf(q, idx + 1);
    }
    if (best == null) return null;
    var a = ni.map[best], b = ni.map[best + q.length - 1] + 1;
    return rangeFor(tn, a, b);
  }
  function sectionRoot(key) { var hd = headByKey(key); return hd ? (hd.closest('section[id]') || MAIN) : null; }
  function anchorText(c) {
    var m = /^t:(.+):(\d+)\|(.+):(\d+)$/.exec(c.anchor || '');
    if (m) {
      var ba = MAIN.querySelector('[data-vc-b="' + cssEsc(m[1]) + '"]'), bb = MAIN.querySelector('[data-vc-b="' + cssEsc(m[3]) + '"]');
      if (ba && bb) {
        var ia = blockInfo(ba), ib = blockInfo(bb), a = +m[2], b = +m[4];
        if (ia.sents[a] && ib.sents[b]) {
          var sel = { kind: 'text', a: { block: ba, i: a }, b: { block: bb, i: b } }, rs = selRanges(sel);
          if (norm(rs.map(function (r) { return r.toString(); }).join(' ')) === norm(c.quote)) return rs;
        }
      }
    }
    var r = findQuote(sectionRoot(c.section), c) || findQuote(MAIN, c);
    return r ? [r] : null;
  }
  function cssEsc(s) { return window.CSS && CSS.escape ? CSS.escape(s) : String(s).replace(/["\\]/g, '\\$&'); }

  /* ---------- render ---------- */
  var placed = {}; // id -> 'text' | 'el' | 'section' | 'other'
  function renderAll() {
    if (!MAIN) return;
    var list = all();
    if (MODE === 'full') {
      Array.prototype.forEach.call(D.querySelectorAll('mark.vc-hl'), unwrap);
      Array.prototype.forEach.call(D.querySelectorAll('.vc-el-has'), function (e) { e.classList.remove('vc-el-has'); });
      placed = {};
      rootsOf(list).forEach(function (c) {
        if (c.lang && c.lang !== LANG && c.section !== 'general') {
          var tx = /^e:/.test(c.anchor || '') ? findTarget(c.anchor) : null; // gráficos con id: mismo objeto en ambos idiomas
          if (tx) { outlineEl(tx).classList.add('vc-el-has'); placed[c.id] = 'el'; } else placed[c.id] = 'other';
          return;
        }
        if (c.section === 'general') { placed[c.id] = 'general'; return; }
        if (/^e:/.test(c.anchor || '')) { var t = findTarget(c.anchor); if (t) { outlineEl(t).classList.add('vc-el-has'); placed[c.id] = 'el'; return; } }
        else if (c.quote) {
          var rs = null; try { rs = anchorText(c); } catch (e) {}
          if (rs && rs.length) {
            rs.forEach(function (r) {
              wrapRange(r, 'vc-hl', c.id).forEach(function (mk) {
                var par = mk.parentNode && mk.parentNode.closest && mk.parentNode.closest('mark.vc-hl');
                if (par) mk.setAttribute('data-cids', (par.getAttribute('data-cids') + ' ' + c.id).trim());
                mk.setAttribute('tabindex', '0'); mk.setAttribute('role', 'button'); mk.setAttribute('aria-label', T('openThread'));
              });
            });
            placed[c.id] = 'text'; return;
          }
        }
        placed[c.id] = headByKey(c.section) ? 'section' : 'other';
      });
      if (st.mode && st.sel) paintSel();
      renderBadges(list);
    }
    renderDock();
    if (st.open === 'panel') renderPanel();
    else if (st.open && st.open.type === 'thread') renderThread();
  }
  function sectionOfComment(c) { if (c.parentId) { var r = byId(c.parentId); if (r) return r.section; } return c.section; }
  function renderBadges(list) {
    var counts = {};
    list.forEach(function (c) {
      var root = c.parentId ? byId(c.parentId) : c; if (!root || placed[root.id] === 'other' || placed[root.id] === 'general') return;
      var k = sectionOfComment(c); counts[k] = (counts[k] || 0) + 1;
    });
    HEADS.forEach(function (hd) {
      var key = hd.getAttribute('data-vc-key'), b = hd.querySelector(':scope > .vc-sec');
      if (!b) {
        b = h('button', { type: 'button', cls: 'vc-ui vc-sec', onclick: function (e) { e.preventDefault(); e.stopPropagation(); openThread({ section: key }); } },
          [icon('bubble'), h('span', { cls: 'vc-n' })]);
        hd.appendChild(D.createTextNode('\u00a0')); hd.appendChild(b);
      }
      var n = counts[key] || 0;
      b.querySelector('.vc-n').textContent = n ? String(n) : '';
      b.classList.toggle('vc-has', n > 0);
      b.setAttribute('aria-label', T('sectionAria', { t: hd.getAttribute('data-vc-title') }) + (n ? ' (' + n + ')' : ''));
    });
  }

  /* ---------- dock (botones flotantes) ---------- */
  var dock, dockMode, dockList, bar;
  function buildDock() {
    dock = h('div', { cls: 'vc-ui vc-dock', role: 'group' });
    if (MODE === 'full') {
      dockMode = h('button', { type: 'button', cls: 'vc-dock-btn vc-dock-main', onclick: function () { setMode(true); } }, [icon('pen'), h('span', { cls: 'vc-l' })]);
      dock.appendChild(dockMode);
    }
    dockList = h('button', { type: 'button', cls: 'vc-dock-btn vc-dock-list', onclick: openPanel }, [icon('bubble'), h('span', { cls: 'vc-l' }), h('span', { cls: 'vc-c' })]);
    dock.appendChild(dockList);
    D.body.appendChild(dock);
  }
  function renderDock() {
    if (!dock) return;
    var n = all().length;
    if (dockMode) { dockMode.querySelector('.vc-l').textContent = T('comment'); dockMode.setAttribute('aria-pressed', st.mode ? 'true' : 'false'); }
    dockList.querySelector('.vc-l').textContent = MODE === 'full' ? '' : T('comments');
    dockList.querySelector('.vc-c').textContent = String(n);
    dockList.setAttribute('aria-label', T('comments') + ' (' + n + ')');
    dock.hidden = st.mode;
  }

  /* ---------- barra inferior del modo comentario ---------- */
  function buildBar() {
    bar = h('div', { cls: 'vc-ui vc-bar', role: 'region', 'aria-live': 'polite', hidden: true });
    D.body.appendChild(bar);
  }
  function flashBar() { if (!bar) return; bar.classList.remove('vc-flash'); void bar.offsetWidth; bar.classList.add('vc-flash'); }
  function renderBar() {
    if (!bar) return;
    bar.hidden = !st.mode; bar.textContent = '';
    if (!st.mode) return;
    var x = h('button', { type: 'button', cls: 'vc-x', 'aria-label': T('exit'), title: T('exit'), onclick: function () { setMode(false); } }, icon('x'));
    var s = st.sel;
    if (!s) {
      bar.appendChild(h('div', { cls: 'vc-bar-row' }, [
        h('span', { cls: 'vc-bar-ico' }, icon('pen')),
        h('div', { cls: 'vc-bar-txt' }, [h('strong', { text: T('modeBanner') }), h('span', { text: T('modeSub') })]), x]));
      return;
    }
    var d = selData(s), label;
    if (s.kind === 'el') label = T(s.t.type) ;
    else label = d.n === 1 ? T('sentences1') : T('sentencesN', { n: d.n });
    var head = h('div', { cls: 'vc-bar-row' }, [
      h('div', { cls: 'vc-bar-txt' }, [h('span', { cls: 'vc-kicker', text: label }), h('q', { cls: 'vc-excerpt', text: clip(noCite(d.quote), 220) })]), x]);
    var ctr = h('div', { cls: 'vc-bar-ctrls' });
    if (s.kind === 'text') {
      ctr.appendChild(h('button', { type: 'button', cls: 'vc-step', disabled: d.n <= 1, onclick: function () { grow(-1); } , 'aria-label': T('lessS') }, T('lessS')));
      ctr.appendChild(h('button', { type: 'button', cls: 'vc-step', disabled: d.n >= MAXUNITS, onclick: function () { grow(1); }, 'aria-label': T('moreS') }, T('moreS')));
      if (s.box) ctr.appendChild(h('button', { type: 'button', cls: 'vc-step', onclick: function () {
        st.sel = { kind: 'el', t: { type: 'box', el: s.box }, label: clip(s.box.textContent, 160) }; paintSel(); renderBar(); } }, T('wholeBox')));
    }
    ctr.appendChild(h('button', { type: 'button', cls: 'vc-go', onclick: function () { openCompose(selData(st.sel)); } }, [icon('bubble'), h('span', { text: T('comment') })]));
    bar.appendChild(head); bar.appendChild(ctr);
  }

  /* ---------- hoja (bottom sheet en móvil, diálogo en escritorio) ---------- */
  var scrim, sheet, lastFocus;
  function buildSheet() {
    scrim = h('div', { cls: 'vc-ui vc-scrim', hidden: true, onclick: closeSheet });
    sheet = h('div', { cls: 'vc-ui vc-sheet', role: 'dialog', 'aria-modal': 'true', hidden: true });
    D.body.appendChild(scrim); D.body.appendChild(sheet);
    if (window.visualViewport) {
      var fit = function () {
        if (sheet.hidden) return;
        var vv = visualViewport, off = Math.max(0, innerHeight - vv.height - vv.offsetTop);
        sheet.style.setProperty('--vc-kb', off + 'px'); sheet.style.setProperty('--vc-vh', vv.height + 'px');
      };
      visualViewport.addEventListener('resize', fit); visualViewport.addEventListener('scroll', fit);
    }
    D.addEventListener('keydown', function (e) {
      if (e.key === 'Escape') { if (st.open) closeSheet(); else if (st.mode) setMode(false); }
    });
  }
  function showSheet(kind, title, body) {
    lastFocus = D.activeElement;
    sheet.className = 'vc-ui vc-sheet vc-' + kind; sheet.textContent = '';
    var hid = 'vc-t-' + Date.now();
    sheet.setAttribute('aria-labelledby', hid);
    sheet.appendChild(h('div', { cls: 'vc-grip', 'aria-hidden': 'true' }));
    sheet.appendChild(h('div', { cls: 'vc-sheet-head' }, [h('h2', { id: hid, text: title }),
      h('button', { type: 'button', cls: 'vc-x', 'aria-label': T('close'), title: T('close'), onclick: closeSheet }, icon('x'))]));
    var sc = h('div', { cls: 'vc-sheet-body' }, body); sheet.appendChild(sc);
    scrim.hidden = false; sheet.hidden = false; HTML.classList.add('vc-lock');
    requestAnimationFrame(function () { scrim.classList.add('vc-in'); sheet.classList.add('vc-in'); });
    if (window.visualViewport) visualViewport.dispatchEvent(new Event('resize'));
    return sc;
  }
  function closeSheet() {
    if (!st.open) return;
    st.open = null; scrim.classList.remove('vc-in'); sheet.classList.remove('vc-in');
    HTML.classList.remove('vc-lock');
    setTimeout(function () { if (!st.open) { sheet.hidden = true; scrim.hidden = true; } }, 220);
    if (lastFocus && lastFocus.focus) try { lastFocus.focus({ preventScroll: true }); } catch (e) {}
  }
  function form(opts) { // campos nombre + nota + trampa anti-spam
    var ta = h('textarea', { cls: 'vc-in-text', rows: opts.rows || 4, maxlength: MAXTEXT, placeholder: opts.ph || T('notePh'), 'aria-label': T('note') });
    var hp = h('input', { type: 'text', name: 'website', tabindex: '-1', autocomplete: 'off', cls: 'vc-hp', 'aria-hidden': 'true' });
    var err = h('p', { cls: 'vc-err', role: 'alert' });
    var count = h('span', { cls: 'vc-count' });
    ta.addEventListener('input', function () { var l = ta.value.length; count.textContent = l > MAXTEXT - 200 ? (MAXTEXT - l) + '' : ''; err.textContent = ''; });
    var btn = h('button', { type: 'submit', cls: 'vc-send' }, T(opts.sendLabel || 'send'));
    var f = h('form', { cls: 'vc-form', novalidate: true }, [
      h('label', { cls: 'vc-field' }, [h('span', { text: T('note') }), ta]), hp,
      h('div', { cls: 'vc-form-foot' }, [err, count, btn])]);
    f.addEventListener('submit', function (e) {
      e.preventDefault();
      var text = ta.value.replace(/\r\n?/g, '\n').trim();
      if (!text) { err.textContent = T('missing'); ta.focus(); return; }
      if (text.length > MAXTEXT) { err.textContent = T('tooLong', { n: MAXTEXT }); return; }
      if (hp.value) { opts.done(); return; } // bot: se descarta en silencio
      var c = opts.build(); c.name = ''; c.text = text;
      if (submit(c)) opts.done(c);
    });
    return { el: f, focus: function () { ta.focus({ preventScroll: true }); } };
  }
  function quoteBlock(d) {
    if (!d || !d.quote) return null;
    var kind = d.kind ? h('span', { cls: 'vc-kicker', text: T(d.kind) }) : null;
    return h('blockquote', { cls: 'vc-quote' }, [kind, h('span', { text: clip(noCite(d.quote), 400) })]);
  }
  function openCompose(d) {
    st.open = { type: 'compose' };
    var title = d.section === 'general' ? T('generalNote') : (d.quote ? T('newComment') : T('sectionNote'));
    var sub = d.section !== 'general' ? h('p', { cls: 'vc-where', text: sectionTitleOf(d.section) }) : null;
    var f = form({ build: function () { return { section: d.section, sectionTitle: d.section === 'general' ? '' : sectionTitleOf(d.section), anchor: d.anchor || '', quote: d.quote || '', prefix: d.prefix || '', suffix: d.suffix || '', parentId: '' }; },
      done: function () { closeSheet(); if (st.mode) setMode(false); } });
    showSheet('compose', title, [sub, quoteBlock(d), f.el]);
    setTimeout(f.focus, TOUCH ? 30 : 60);
  }

  /* ---------- hilos ---------- */
  function commentCard(c, isReply) {
    var meta = [h('time', { datetime: c.timestamp || '', text: rel(c.timestamp) })];
    if (c._state === 'sending') meta.push(h('span', { cls: 'vc-state', text: T('sending') }));
    if (c._state === 'queued') meta.push(h('span', { cls: 'vc-state vc-warn', text: T('queued') }));
    if (c._state === 'failed') {
      meta.push(h('span', { cls: 'vc-state vc-warn', text: T('notSent') }));
      meta.push(h('button', { type: 'button', cls: 'vc-link', onclick: function () { send(c).catch(function () {}); } }, T('retry')));
    }
    if (c._state === 'queued') meta.push(h('button', { type: 'button', cls: 'vc-link', onclick: function () { send(c).catch(function () {}); } }, T('retry')));
    return h('article', { cls: 'vc-c' + (isReply ? ' vc-reply' : ''), 'data-id': c.id }, [h('div', { cls: 'vc-meta' }, meta), h('p', { cls: 'vc-text', text: c.text })]);
  }
  function threadEl(root) {
    var wrap = h('div', { cls: 'vc-thread' });
    if (root.quote) wrap.appendChild(quoteBlock({ quote: root.quote, kind: /^e:(\w+)/.test(root.anchor || '') ? root.anchor.slice(2).split(':')[0] : null }));
    if (placed[root.id] === 'section' && root.quote) wrap.appendChild(h('p', { cls: 'vc-note', text: T('orphan') }));
    wrap.appendChild(commentCard(root));
    repliesTo(root.id).forEach(function (r) { wrap.appendChild(commentCard(r, true)); });
    var rb = h('button', { type: 'button', cls: 'vc-link vc-reply-btn' }, T('reply'));
    rb.addEventListener('click', function () {
      var f = form({ rows: 2, ph: T('replyPh'), sendLabel: 'reply',
        build: function () { return { section: root.section, sectionTitle: root.sectionTitle || '', anchor: '', quote: '', prefix: '', suffix: '', parentId: root.id }; },
        done: function () { renderThread(); } });
      rb.replaceWith(f.el); f.focus();
    });
    if (!root._state || root._state === 'ok') wrap.appendChild(rb);
    return wrap;
  }
  function openThread(o) { st.open = { type: 'thread', o: o }; renderThread(true); }
  function renderThread(first) {
    var o = st.open && st.open.o; if (!o) return;
    var keepScroll = sheet.querySelector('.vc-sheet-body'), sy = keepScroll ? keepScroll.scrollTop : 0;
    var roots, title, extra = null;
    if (o.ids) { roots = o.ids.map(byId).filter(Boolean); title = T('comments'); if (roots[0] && roots[0].section !== 'general' && headByKey(roots[0].section)) extra = null, roots.__where = sectionTitleOf(roots[0].section); }
    else {
      roots = rootsOf(all()).filter(function (c) { return c.section === o.section && placed[c.id] !== 'other'; });
      title = sectionTitleOf(o.section);
      extra = h('button', { type: 'button', cls: 'vc-go vc-wide', onclick: function () { openCompose({ section: o.section }); } }, [icon('plus'), h('span', { text: T('sectionNote') })]);
    }
    roots.sort(function (a, b) { return Date.parse(a.timestamp) - Date.parse(b.timestamp); });
    var body = roots.length ? roots.map(threadEl) : [h('p', { cls: 'vc-empty', text: T('empty') })];
    if (roots.__where) body.unshift(h('p', { cls: 'vc-where', text: roots.__where }));
    if (extra) body.push(extra);
    if (first || !sheet.classList.contains('vc-thread-sheet')) { showSheet('thread-sheet', title, body); }
    else { var sc = sheet.querySelector('.vc-sheet-body'); sc.textContent = ''; body.forEach(function (b) { sc.appendChild(b); }); sc.scrollTop = sy; }
  }

  /* ---------- panel general ---------- */
  function openPanel() { st.open = 'panel'; renderPanel(true); }
  function renderPanel(first) {
    var roots = rootsOf(all()), list = h('div', { cls: 'vc-list' });
    var order = {}; HEADS.forEach(function (hd, i) { order[hd.getAttribute('data-vc-key')] = i + 1; });
    roots.sort(function (a, b) {
      var oa = a.section === 'general' ? 0 : (order[a.section] || 999), ob = b.section === 'general' ? 0 : (order[b.section] || 999);
      return oa - ob || Date.parse(a.timestamp) - Date.parse(b.timestamp);
    });
    var lastSec = null;
    roots.forEach(function (c) {
      var other = placed[c.id] === 'other' || (MODE !== 'full' && c.lang && c.lang !== LANG && c.section !== 'general');
      var secTitle = c.section === 'general' ? T('general') : (other ? (c.sectionTitle || c.section) : sectionTitleOf(c.section));
      if (secTitle !== lastSec) { list.appendChild(h('h3', { cls: 'vc-sec-title', text: secTitle })); lastSec = secTitle; }
      var reps = repliesTo(c.id).length;
      var meta = [h('time', { text: rel(c.timestamp) })];
      if (reps) meta.push(h('span', { cls: 'vc-dot', text: '·' }), h('span', { text: reps === 1 ? T('replies1') : T('repliesN', { n: reps }) }));
      if (c._state && c._state !== 'ok') meta.push(h('span', { cls: 'vc-state vc-warn', text: c._state === 'sending' ? T('sending') : (c._state === 'failed' ? T('notSent') : T('queued')) }));
      if (other) meta.push(h('span', { cls: 'vc-tag', text: T('otherLang') }));
      var item = h('button', { type: 'button', cls: 'vc-item', onclick: function () { goTo(c); } }, [
        c.quote ? h('span', { cls: 'vc-item-q', text: clip(noCite(c.quote), 140) }) : null,
        h('span', { cls: 'vc-item-t', text: clip(c.text, 220) }), h('span', { cls: 'vc-meta' }, meta)]);
      list.appendChild(item);
    });
    var body = [];
    if (st.unavailable) body.push(h('p', { cls: 'vc-banner', text: T('unavailable') }));
    if (!roots.length) body.push(h('p', { cls: 'vc-empty', text: T('empty') }));
    if (MODE === 'full') body.push(h('p', { cls: 'vc-hint', text: TOUCH ? T('hintTouch') : T('hintMouse') }));
    body.push(list);
    var acts = h('div', { cls: 'vc-panel-acts' });
    if (MODE === 'full') acts.appendChild(h('button', { type: 'button', cls: 'vc-go', onclick: function () { closeSheet(); setTimeout(function () { setMode(true); }, 230); } }, [icon('pen'), h('span', { text: T('comment') })]));
    acts.appendChild(h('button', { type: 'button', cls: 'vc-step', onclick: function () { openCompose({ section: 'general' }); } }, [icon('plus'), h('span', { text: T('generalNote') })]));
    body.unshift(acts);
    var title = T('comments') + ' (' + all().length + ')';
    if (first || !sheet.classList.contains('vc-panel')) showSheet('panel', title, body);
    else { var sc = sheet.querySelector('.vc-sheet-body'), sy = sc.scrollTop; sc.textContent = ''; body.forEach(function (b) { sc.appendChild(b); }); sc.scrollTop = sy; sheet.querySelector('.vc-sheet-head h2').textContent = title; }
  }
  function goTo(c) {
    var p = placed[c.id], el = null;
    if (p === 'text') el = D.querySelector('mark.vc-hl[data-cids~="' + cssEsc(c.id) + '"]');
    else if (p === 'el') { var t = findTarget(c.anchor); el = t && outlineEl(t); }
    else if (p === 'section') el = headByKey(c.section);
    closeSheet();
    if (!el) { openThread({ ids: [c.id] }); return; }
    setTimeout(function () {
      el.scrollIntoView({ block: 'center', behavior: 'smooth' });
      var f = p === 'text' ? D.querySelectorAll('mark.vc-hl[data-cids~="' + cssEsc(c.id) + '"]') : [el];
      Array.prototype.forEach.call(f, function (m) { m.classList.remove('vc-flash-el'); void m.offsetWidth; m.classList.add('vc-flash-el'); });
    }, 240);
  }

  /* ---------- toast ---------- */
  var toastEl, toastT;
  function toast(msg) {
    if (!toastEl) { toastEl = h('div', { cls: 'vc-ui vc-toast', role: 'status' }); D.body.appendChild(toastEl); }
    toastEl.textContent = msg; toastEl.classList.add('vc-in'); clearTimeout(toastT);
    toastT = setTimeout(function () { toastEl.classList.remove('vc-in'); }, 3200);
  }

  /* ---------- eventos ---------- */
  function bind() {
    // Modo comentario: los toques eligen frases/objetos; nada navega ni filtra.
    window.addEventListener('click', function (e) {
      if (!st.mode || st.open) return;
      if (inUI(e.target)) return;
      e.preventDefault(); e.stopPropagation(); if (e.stopImmediatePropagation) e.stopImmediatePropagation();
      modeTap(e.clientX, e.clientY, e.target);
    }, true);
    ['pointerdown', 'pointerup', 'pointermove', 'pointerover', 'mousedown', 'mouseup', 'mousemove', 'mouseover', 'touchstart', 'touchend', 'dblclick', 'contextmenu', 'change', 'input', 'submit'].forEach(function (ev) {
      window.addEventListener(ev, function (e) {
        if (!st.mode || st.open || inUI(e.target)) return;
        e.stopPropagation();
        if (ev === 'submit' || ev === 'dblclick' || ev === 'contextmenu') e.preventDefault();
      }, { capture: true, passive: ev !== 'submit' && ev !== 'dblclick' && ev !== 'contextmenu' });
    });
    // Fuera del modo: tocar un pasaje marcado abre su hilo.
    D.addEventListener('click', function (e) {
      if (st.mode) return;
      var m = e.target.closest && e.target.closest('mark.vc-hl');
      if (!m || (e.target.closest('a') && !m.contains(e.target.closest('a')))) return;
      if (e.target.closest('a')) return; // un enlace dentro del pasaje sigue funcionando
      var s = getSelection && getSelection(); if (s && !s.isCollapsed) return;
      var ids = [], x = m;
      while (x) { (x.getAttribute('data-cids') || '').split(/\s+/).forEach(function (id) { if (id && ids.indexOf(id) < 0) ids.push(id); }); x = x.parentNode && x.parentNode.closest ? x.parentNode.closest('mark.vc-hl') : null; }
      openThread({ ids: ids });
    });
    D.addEventListener('keydown', function (e) {
      if ((e.key === 'Enter' || e.key === ' ') && e.target.matches && e.target.matches('mark.vc-hl')) { e.preventDefault(); e.target.click(); }
    });
    if (MODE === 'full') {
      D.addEventListener('selectionchange', onSelChange);
      D.addEventListener('mouseup', function () { if (!TOUCH) onSelChange(); });
      D.addEventListener('pointerdown', function (e) { if (e.pointerType) TOUCH = e.pointerType !== 'mouse'; if (pill && !pill.hidden && !inUI(e.target)) pillHold = false; }, true);
    }
    window.addEventListener('online', flush);
    D.addEventListener('visibilitychange', function () { if (D.visibilityState === 'visible') { refresh().then(flush); } });
    setInterval(function () { if (D.visibilityState === 'visible') { if (st.local.some(function (c) { return c._state === 'queued'; })) flush(); } }, 30000);
    setInterval(function () { if (D.visibilityState === 'visible' && !st.open) refresh(); }, 120000);
  }

  /* ---------- arranque (tras aplicar el idioma de la página) ---------- */
  function start() {
    LANG = (window.__LANG === 'en' || HTML.getAttribute('lang') === 'en') ? 'en' : 'es';
    scan(); loadQueue();
    st.local.forEach(function (c) { if (c._state === 'sending') c._state = 'queued'; });
    st.server = lsGet(LS_CACHE, []) || [];
    buildDock(); if (MODE === 'full') buildBar(); buildSheet(); bind();
    renderAll();
    refresh().then(flush);
    HTML.classList.add('vc-ready');
    window.__vc = { st: st, refresh: refresh, renderAll: renderAll, setMode: setMode, sentencesOf: sentencesOf, page: PAGE };
  }
  (function wait(t0) {
    var ready = /\bi18n-ready\b/.test(HTML.className) || (!D.getElementById('i18n-dict') && D.readyState !== 'loading');
    if (ready || Date.now() - t0 > 8000) { if (D.readyState === 'loading') D.addEventListener('DOMContentLoaded', start); else setTimeout(start, 0); }
    else setTimeout(function () { wait(t0); }, 50);
  })(Date.now());
})();
