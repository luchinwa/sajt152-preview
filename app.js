(function () {
  var API = 'https://sc-web.ru/s152/api.php';
  var ORDER = 'https://sc-web.ru/#zayavka';
  var STEPS = ['Открываем сайт', 'Записываем запросы до согласия', 'Ищем формы', 'Читаем политику и документы', 'Контакты и реквизиты', 'Собираем отчёт'];
  var LV = {fine: ['f', 'ШТРАФ'], risk: ['r', 'РИСК'], check: ['c', 'ПРОВЕРЬТЕ'], ok: ['k', 'ОК'], na: ['c', 'НЕТ ДАННЫХ']};
  // fines for organisations, art. 13.11 of the Code of Administrative Offences (current edition)
  // upper limits by owner status: ul = organisation, small = micro/small business (art. 4.1.2), ip = sole trader; pending lawyer review
  var FINES = [
    {re: /^Формы без согласия|^Галочка согласия стоит заранее/, part: 'ч. 2', sums: {ul: 700000, small: 350000, ip: 300000}},
    {re: /^Нет политики/, part: 'ч. 3', sums: {ul: 60000, small: 20000, ip: 20000}},
    {re: /уведомления о cookie нет|данные уходят за рубеж/, part: 'ч. 1', sums: {ul: 300000, small: 150000, ip: 100000}}
  ];
  var TIER_NAME = {ul: 'для организации', small: 'для малого предприятия', ip: 'для ИП'};
  var OWNER = null;
  function tierOf(o) {
    if (!o) return 'ul';
    if (o.kind === 'ИП') return 'ip';
    if (o.msp === 'микро' || o.msp === 'малое') return 'small';
    return 'ul';
  }
  var timer = null, kicked = 0;

  function $(id) { return document.getElementById(id); }
  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function money(n) { return n.toLocaleString('ru-RU').replace(/\s/g, ' ') + ' ₽'; }
  function fineOf(f) {
    if (f.level !== 'fine') return null;
    for (var i = 0; i < FINES.length; i++) if (FINES[i].re.test(f.title)) {
      var tr = tierOf(OWNER), mx = FINES[i].sums[tr];
      return {part: FINES[i].part, max: mx, txt: 'до ' + money(mx), tier: TIER_NAME[tr]};
    }
    return null;
  }
  function plural(n, a, b, c) { var m = n % 100, k = n % 10; return m > 10 && m < 20 ? c : (k === 1 ? a : (k > 1 && k < 5 ? b : c)); }
  function show(name) {
    document.querySelectorAll('.scene').forEach(function (e) { e.classList.toggle('on', e.id === 's-' + name); });
    document.querySelectorAll('.top.open').forEach(function (t) { t.classList.remove('open'); });
  }

  function route() {
    var h = location.hash.slice(1);
    if (timer) { clearTimeout(timer); timer = null; }
    var m = h.match(/^r=([a-z0-9]{12})$/);
    if (m) { window.scrollTo(0, 0); poll(m[1], true); return; }
    var iv = h.match(/^inv=([a-z0-9]{12})$/);
    if (iv) { window.S152Invoice.render(iv[1]); return; }
    if (h === 'clinics') { show('clinic'); window.scrollTo(0, 0); return; }
    if (h === 'check') { checkFocus(); return; }
    var el = h && document.getElementById(h);
    var sc = el && el.closest('.scene');
    if (sc && (sc.id === 's-home' || sc.id === 's-clinic')) { show(sc.id.slice(2)); el.scrollIntoView(); return; }
    show('home'); window.scrollTo(0, 0);
  }
  window.addEventListener('hashchange', route);

  // "Проверить" links: focus the form on the page the visitor is on
  var lastLanding = 'home';
  function checkFocus() {
    show(lastLanding);
    var inp = $('s-' + lastLanding).querySelector('form.scan input');
    window.scrollTo(0, 0);
    setTimeout(function () { inp.focus(); }, 50);
    history.replaceState(null, '', location.pathname + location.search + (lastLanding === 'clinic' ? '#clinics' : '#home'));
  }
  var _show = show;
  show = function (name) { if (name === 'home' || name === 'clinic') lastLanding = name; _show(name); };

  document.querySelectorAll('form.scan').forEach(function (form) {
    form.addEventListener('submit', function (e) {
      e.preventDefault();
      var inp = form.querySelector('input'), btn = form.querySelector('button'), err = form.nextElementSibling;
      var url = inp.value.trim();
      err.textContent = '';
      if (!url) { err.textContent = 'Введите адрес сайта'; inp.focus(); return; }
      btn.disabled = true; btn.textContent = 'Отправляем…';
      fetch(API + '?a=submit', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify({url: url})})
        .then(function (r) { return r.json(); })
        .then(function (j) {
          if (j.id) { kick(); location.hash = 'r=' + j.id; }
          else err.textContent = j.error || 'Не получилось отправить. Попробуйте ещё раз.';
        })
        .catch(function () { err.textContent = 'Нет связи с сервером проверки. Попробуйте позже.'; })
        .then(function () { btn.disabled = false; btn.textContent = 'Проверить бесплатно'; });
    });
  });

  function kick() { kicked = Date.now(); fetch(API + '?a=kick', {method: 'POST'}).catch(function () {}); }

  function renderSteps(step) {
    $('scSteps').innerHTML = STEPS.map(function (s, i) {
      var n = i + 1, st = n < step || step >= 6 ? 'd' : (n === step ? 'w' : 'q');
      return '<div class="st' + (st === 'q' ? ' q' : '') + '"><span class="ic ' + st + '">' + (st === 'd' ? '✓' : '') + '</span>' + esc(s) + '</div>';
    }).join('');
  }
  function ccClass(cc) { return cc === 'RU' ? 'ru' : (cc === '?' ? '' : 'us'); }
  function renderLog(reqs) {
    if (!reqs || !reqs.length) return;
    $('scLog').innerHTML = reqs.slice(0, 60).map(function (r) {
      return '<div><span>' + esc(Number(r.t).toFixed(1)) + ' с</span><span class="h">' + esc(r.host + r.path) + '</span><span class="cc ' + ccClass(r.cc) + '">' + esc(r.cc) + '</span></div>';
    }).join('');
  }

  function poll(id, first) {
    fetch(API + '?a=status&id=' + id).then(function (r) { return r.json(); }).then(function (j) {
      if (j.error && !j.status) { scanError(j.error); return; }
      if (j.status === 'done' && j.result) { renderResult(j.result, id); return; }
      if (first) {
        show('scan'); $('scErr').hidden = true;
        $('scPill').className = 'mark c'; $('scPill').textContent = 'ИДЁТ ПРОВЕРКА';
        $('scLog').innerHTML = '<div class="empty">появятся, когда сайт откроется</div>';
      }
      $('scTitle').textContent = j.host || ''; $('scHost').textContent = j.host || '';
      if (j.status === 'error') { scanError(j.error || 'Не удалось проверить сайт.'); return; }
      if (j.status === 'queued' && Date.now() - kicked > 25000) kick();
      var step = j.step || 0, pct = Math.max(3, Math.round(step / 6 * 100));
      $('scLabel').textContent = j.status === 'queued' ? (j.pos ? 'В очереди, перед вами: ' + j.pos : 'Запускаем проверку') : (j.label || 'Проверяем');
      $('scPct').textContent = pct + ' %'; $('scBar').style.width = pct + '%';
      $('scStep').textContent = 'Шаг ' + step + ' из 6';
      renderSteps(step); renderLog(j.requests);
      timer = setTimeout(function () { poll(id, false); }, 2000);
    }).catch(function () { timer = setTimeout(function () { poll(id, false); }, 4000); });
  }

  function scanError(msg) {
    show('scan');
    $('scPill').className = 'mark f'; $('scPill').textContent = 'НЕ ПОЛУЧИЛОСЬ';
    $('scErr').hidden = false;
    $('scErr').innerHTML = esc(msg) + '<br><a class="btn dark" href="#check">Проверить другой адрес</a>';
  }

  var MARK = {fine: ['f', 'ШТРАФ'], risk: ['r', 'РИСК'], check: ['c', 'ПРОВЕРЬТЕ'], ok: ['k', 'В ПОРЯДКЕ'], na: ['c', 'НЕТ ДАННЫХ']};
  var SHOTS = {}, MAINSHOT = '', PLATFORM = '';
  var SHOT_CAP = {main: 'Первый экран до согласия', banner: 'Уведомление о cookie', form: 'Форма без галочки согласия', form_ck: 'Форма с галочкой', accept: 'После «Принять»', decline: 'После «Отказаться»'};
  function shotHtml(f) {
    if (!f.shot) return '';
    var src = f.shot === 'main' ? MAINSHOT : SHOTS[f.shot];
    if (!src) return '';
    return '<h4 style="margin-top:14px">Снимок</h4><figure class="fshot"><img loading="lazy" alt="' + esc(SHOT_CAP[f.shot] || 'Снимок') + '" src="' + esc(src) + '"><figcaption>' + esc(SHOT_CAP[f.shot] || '') + '</figcaption></figure>';
  }
  function fixHtml(f) {
    var x = f.fix;
    if (!x || (!x.code && !(x.steps && x.steps.length))) return '';
    var plat = x.platform ? ' · ' + esc(x.platform) : '';
    var h = '<div class="fix"><h4>Как исправить' + plat + '</h4>';
    if (x.steps && x.steps.length) h += '<ol>' + x.steps.map(function (s) { return '<li>' + esc(s) + '</li>'; }).join('') + '</ol>';
    if (x.code) h += '<div class="codebox"><button type="button" class="copy">Скопировать код</button><pre><code>' + esc(x.code) + '</code></pre></div>';
    if (x.check) h += '<p class="chk2"><b>Как проверить себя:</b> ' + esc(x.check) + '</p>';
    if (x.src) h += '<p class="src2">Источник: <a href="' + esc(x.src) + '" target="_blank" rel="noopener">справка платформы</a></p>';
    return h + '</div>';
  }
  function entry(f, n, open) {
    var m = MARK[f.level] || MARK.check, fn = fineOf(f), body = '';
    if (f.why || (f.do && f.do.length) || f.evidence || f.shot || f.fix) {
      body = '<div class="body"' + (open ? '' : ' hidden') + '><div>' +
        (f.why ? '<h4>Что не так</h4><p>' + esc(f.why) + '</p>' : '') +
        (f.evidence ? '<h4' + (f.why ? ' style="margin-top:12px"' : '') + '>Доказательство</h4><div class="ev">' + esc(f.evidence) + '</div>' : '') +
        shotHtml(f) + '</div><div>' + (f.do && f.do.length ? '<h4>Что сделать</h4><ol>' + f.do.map(function (d) { return '<li>' + esc(d) + '</li>'; }).join('') + '</ol>' : '') + '</div>' + fixHtml(f) + '</div>';
    }
    var sum = fn ? '<div class="sum">' + fn.txt + '<small>' + fn.tier + ' · ст. 13.11 ' + fn.part + ' КоАП</small></div>'
      : '<div class="sum ' + (f.level === 'risk' ? 'a' : (f.level === 'ok' ? 'k' : 'c')) + '">' +
        (f.level === 'risk' ? 'риск' : (f.level === 'ok' ? '✓' : (f.level === 'check' ? 'проверьте' : ''))) + (f.ref ? '<small>' + esc(f.ref) + '</small>' : '') + '</div>';
    return '<div class="entry' + (body ? '' : ' min') + '"><span class="k">' + (n < 10 ? '0' : '') + n + '</span><div><div class="hd"><span class="mark ' + m[0] + '">' + m[1] + '</span><h3>' + esc(f.title) + '</h3>' +
      (f.where ? '<div class="wh">' + esc(f.where) + '</div>' : '') + '</div>' + body + '</div>' + sum + '</div>';
  }

  function ownerLine(r) {
    var o = r.owner, bits = [];
    if (r.platform) bits.push('сайт на ' + r.platform);
    if (o && o.inn) bits.push((o.kind === 'ИП' ? 'ИП' : 'организация') + ({'микро': ', микропредприятие', 'малое': ', малое предприятие', 'среднее': ', среднее предприятие'}[o.msp] || '') + ' · ИНН ' + o.inn);
    return bits.length ? '<br>' + esc(bits.join(' · ')) : '';
  }
  function protoNo(id) { var n = 0; for (var i = 0; i < id.length; i++) n = (n * 31 + id.charCodeAt(i)) % 10000; return '152-' + String(n).padStart(4, '0'); }

  function renderResult(r, id) {
    var c = r.counts, order = {fine: 0, risk: 1, check: 2};
    var problems = r.findings.filter(function (f) { return f.level in order; });
    problems.sort(function (a, b) {
      var fa = fineOf(a), fb = fineOf(b);
      return (order[a.level] - order[b.level]) || ((fb ? fb.max : 0) - (fa ? fa.max : 0));
    });
    OWNER = r.owner || null; SHOTS = r.shots || {}; MAINSHOT = r.shot || ''; PLATFORM = r.platform || '';
    var total = 0, top = null, topFn = null, nFine = 0;
    problems.forEach(function (f) { var fn = fineOf(f); if (fn) { nFine++; if (fn.max > total) { total = fn.max; top = f; topFn = fn; } } });
    // ring reads like the number: green arc = score, the rest red when there are fines or risks
    var scoreP = Math.max(0, Math.min(100, r.score));
    var ring = 'conic-gradient(var(--ok) 0 ' + scoreP + '%,' + (c.fine || c.risk ? 'var(--fine)' : '#E2DCCF') + ' 0)';
    var head = c.fine ? (c.fine + ' ' + plural(c.fine, 'нарушение', 'нарушения', 'нарушений') + ' со штрафом' + (c.risk ? ' и ' + c.risk + ' ' + plural(c.risk, 'риск', 'риска', 'рисков') : ''))
      : (c.risk ? 'Прямых нарушений не видно, но есть риски' : 'Серьёзных проблем не нашли');
    var lead = top ? 'Самое дорогое — «' + top.title + '». Его стоит исправить первым.'
      : (c.risk ? 'Риски стоит убрать до проверки или жалобы посетителя.' : 'Подключите мониторинг, чтобы узнать, если что-то сломается после обновления сайта.');
    var fbox = total ? '<div class="fbox"><small>Самое дорогое нарушение</small><b>до ' + money(total) + '</b><span>' + topFn.tier + ', ст. 13.11 ' + topFn.part + ' КоАП</span><em>Суммы предварительные, сверяются с юристом. Штрафы не складываются — каждый указан в своём пункте.</em></div>'
      : (c.risk ? '<div class="fbox r"><small>Штрафных нарушений</small><b>не найдено</b><span>но есть риски — см. ниже</span></div>'
        : '<div class="fbox k"><small>Штрафных нарушений</small><b>не найдено</b><span>по открытым признакам</span></div>');
    var offer = problems.length
      ? '<div class="offer2"><div><b>Исправим всё из протокола за 3–5 дней</b><span>от 15 000 ₽ · тексты документов вместе с юристом · гарантия</span></div><div class="bb"><a class="btn lt" href="' + ORDER + '" target="_blank" rel="noopener">Заказать исправление</a><a class="btn ghost" href="#" data-inv="report">Счёт по ИНН</a></div></div>'
      : '<div class="offer2"><div><b>Следить за сайтом дальше</b><span>проверяем каждую неделю и пишем, если после обновления появилось нарушение · 990 ₽/мес</span></div><div class="bb"><a class="btn lt" href="#" data-inv="monitor3">Подключить мониторинг</a></div></div>';
    var lock = r.medical
      ? '<div class="lock"><div><b>Полный отчёт по клинике — все страницы сайта</b><span>Каждый врач, все формы записи, документы для пациентов; инструкция для разработчика и PDF для руководителя.</span></div><a class="btn ghost" href="#" data-inv="report">Полный отчёт — 2 900 ₽</a></div>'
      : '<div class="lock"><div><b>Полный отчёт — все страницы сайта</b><span>Не только главная и контакты: все формы и страницы, инструкция для разработчика, PDF для руководителя.</span></div><a class="btn ghost" href="#" data-inv="report">Полный отчёт — 2 900 ₽</a></div>';
    var html = '<header class="top rt"><div class="in"><a class="logo" href="#home"><i>152</i>Сайт152</a><a class="btn" href="#check">Проверить другой сайт</a></div></header>' +
      '<div class="rp"><div class="crumb"><a href="#home">Проверка</a> → протокол</div><div class="sheet">' +
      '<div class="shead"><div><div class="t">ПРОТОКОЛ ПРОВЕРКИ № ' + protoNo(id) + '</div><h1>' + esc(r.host) + '</h1>' +
      '<div class="m">' + esc(r.checked_at) + ' · ' + esc(r.pages) + ' ' + plural(r.pages, 'страница', 'страницы', 'страниц') + ' · ' + r.requests.length + ' запросов · ' + esc(r.seconds) + ' с' + (r.medical ? '<br>медицинская организация' : '') + ownerLine(r) + '</div></div>' +
      '<div class="acts"><a class="btn ghost" href="#" id="print">PDF</a><a class="btn ghost" href="#" id="share">Поделиться</a></div></div>' +
      '<div class="verdict"><div class="score" style="background:' + ring + '"><div><div><b>' + r.score + '</b><br><span>из 100</span></div></div></div>' +
      '<div><h2>' + esc(head) + '</h2><p>' + esc(lead) + '</p><div class="cnts"><span class="f"><b>' + c.fine + '</b>штраф</span><span class="r"><b>' + c.risk + '</b>риски</span><span><b>' + c.check + '</b>проверьте</span><span class="k"><b>' + c.ok + '</b>в порядке</span></div></div>' +
      fbox + '</div>' + offer +
      '<div class="tabs2"><span class="on" data-t="p">Нарушения<em>' + problems.length + '</em></span><span data-t="a">Все пункты<em>' + r.findings.length + '</em></span><span data-t="q">Запросы<em>' + r.requests.length + '</em></span>' + (r.shot ? '<span data-t="s">Снимок</span>' : '') + '</div>' +
      '<div id="tp">' + (problems.length ? problems.map(function (f, i) { return entry(f, i + 1, i < 2 && f.level !== 'check'); }).join('') : entry({level: 'ok', title: 'Нарушений и рисков не нашли'}, 1, false)) + lock + '</div>' +
      '<div id="ta" hidden>' + r.findings.map(function (f, i) { return entry(f, i + 1, false); }).join('') + '</div>' +
      '<div id="tq" hidden><div class="tbox"><table class="reqt"><tbody>' + r.requests.map(function (q) {
        return '<tr class="' + (q.own ? '' : 'ext') + '"><td>' + esc(Number(q.t).toFixed(2)) + '</td><td>' + esc(q.m) + '</td><td class="h">' + esc(q.host + q.path) + '</td><td><span class="cc ' + ccClass(q.cc) + '">' + esc(q.cc) + '</span></td></tr>';
      }).join('') + '</tbody></table></div><p class="note">Всё, что сайт загрузил до согласия посетителя. Страна — по адресу сервера.</p></div>' +
      (r.shot ? '<div id="ts" hidden><img class="shotimg" alt="Первый экран сайта" src="' + esc(r.shot) + '"><p class="note">Первый экран, как его видит посетитель до согласия.</p></div>' : '') +
      '<div class="sign"><div>Техническая проверка главной страницы, контактов, политики и документов<br>по открытым признакам, не юридическое заключение.<br>Суммы — верхние границы по ст. 13.11 КоАП РФ с учётом статуса владельца, предварительно.</div><div class="st">САЙТ152<br>ПРОВЕРЕНО<br>' + esc(String(r.checked_at).slice(0, 10)) + '</div></div>' +
      '</div></div>' +
      (problems.length ? '<div class="sticky"><div>' + (total ? '<b>до ' + money(total) + '</b>самое дорогое нарушение' : '<b style="color:var(--risk)">' + problems.length + ' ' + plural(problems.length, 'замечание', 'замечания', 'замечаний') + '</b>в протоколе') + '</div><a class="btn" href="' + ORDER + '" target="_blank" rel="noopener">Исправить</a></div>' : '');
    var sc = $('s-result');
    sc.innerHTML = html;
    show('result');
    sc.querySelectorAll('.entry .hd').forEach(function (hd) {
      hd.addEventListener('click', function () { var b = hd.parentNode.querySelector('.body'); if (b) b.hidden = !b.hidden; });
    });
    sc.querySelectorAll('.tabs2 span').forEach(function (t) {
      t.addEventListener('click', function () {
        sc.querySelectorAll('.tabs2 span').forEach(function (x) { x.classList.toggle('on', x === t); });
        ['p', 'a', 'q', 's'].forEach(function (k) { var el = $('t' + k); if (el) el.hidden = k !== t.dataset.t; });
      });
    });
    sc.querySelectorAll('[data-inv]').forEach(function (b) {
      b.addEventListener('click', function (e) { e.preventDefault(); window.S152Invoice.open({host: r.host, report: id, product: b.dataset.inv}); });
    });
    sc.querySelectorAll('.codebox .copy').forEach(function (b) {
      b.addEventListener('click', function () {
        var code = b.parentNode.querySelector('code').textContent;
        (navigator.clipboard ? navigator.clipboard.writeText(code) : Promise.reject()).then(function () { b.textContent = 'Скопировано'; }).catch(function () { window.prompt('Код', code); });
      });
    });
    $('print').addEventListener('click', function (e) {
      e.preventDefault();
      var t0 = document.title; document.title = 'Протокол ' + protoNo(id) + ' ' + r.host;
      window.print(); document.title = t0;
    });
    $('share').addEventListener('click', function (e) {
      e.preventDefault();
      var link = location.href.split('#')[0] + '#r=' + id;
      (navigator.clipboard ? navigator.clipboard.writeText(link) : Promise.reject()).then(function () {
        e.target.textContent = 'Ссылка скопирована';
      }).catch(function () { window.prompt('Ссылка на отчёт', link); });
    });
  }

  // invoice buttons on landing pages, mobile menu
  document.addEventListener('click', function (e) {
    var inv = e.target.closest('#s-home [data-inv], #s-clinic [data-inv]');
    if (inv) { e.preventDefault(); window.S152Invoice.open({product: inv.dataset.inv}); return; }
    var b = e.target.closest('.burger');
    document.querySelectorAll('.top.open').forEach(function (t) { if (!b || t !== b.closest('.top')) t.classList.remove('open'); });
    if (b) b.closest('.top').classList.toggle('open');
  });

  route();
})();
