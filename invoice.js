(function () {
  var API = 'https://sc-web.ru/s152/api.php';
  var PRODUCTS = [
    {id: 'report', title: 'Полный отчёт о проверке', price: 2900},
    {id: 'monitor3', title: 'Мониторинг на 3 месяца', price: 2970}
  ];

  function esc(s) { return String(s == null ? '' : s).replace(/[&<>"']/g, function (c) { return {'&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;'}[c]; }); }
  function rub(n) { return Number(n).toLocaleString('ru-RU', {minimumFractionDigits: 2, maximumFractionDigits: 2}); }

  // amount in words, rubles and kopecks
  function words(n) {
    var r = Math.floor(n), k = Math.round((n - r) * 100);
    var ones = [['', 'один', 'два', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять'], ['', 'одна', 'две', 'три', 'четыре', 'пять', 'шесть', 'семь', 'восемь', 'девять']];
    var teens = ['десять', 'одиннадцать', 'двенадцать', 'тринадцать', 'четырнадцать', 'пятнадцать', 'шестнадцать', 'семнадцать', 'восемнадцать', 'девятнадцать'];
    var tens = ['', '', 'двадцать', 'тридцать', 'сорок', 'пятьдесят', 'шестьдесят', 'семьдесят', 'восемьдесят', 'девяносто'];
    var hund = ['', 'сто', 'двести', 'триста', 'четыреста', 'пятьсот', 'шестьсот', 'семьсот', 'восемьсот', 'девятьсот'];
    var units = [['рубль', 'рубля', 'рублей', 0], ['тысяча', 'тысячи', 'тысяч', 1], ['миллион', 'миллиона', 'миллионов', 0]];
    function form(x, f) { x = x % 100; if (x > 10 && x < 20) return f[2]; x = x % 10; return x === 1 ? f[0] : (x > 1 && x < 5 ? f[1] : f[2]); }
    function tri(x, fem) {
      var o = [hund[Math.floor(x / 100)]], t = x % 100;
      if (t >= 10 && t < 20) o.push(teens[t - 10]); else { o.push(tens[Math.floor(t / 10)]); o.push(ones[fem][t % 10]); }
      return o.filter(Boolean).join(' ');
    }
    var parts = [], i = 0, x = r;
    if (x === 0) parts.push('ноль рублей');
    while (x > 0 && i < 3) {
      var g = x % 1000;
      if (g || i === 0) parts.unshift((g ? tri(g, units[i][3]) + ' ' : '') + (g || i === 0 ? form(g, units[i]) : ''));
      x = Math.floor(x / 1000); i++;
    }
    var s = parts.join(' ').replace(/\s+/g, ' ').trim();
    return s.charAt(0).toUpperCase() + s.slice(1) + ' ' + String(k).padStart(2, '0') + ' ' + form(k, ['копейка', 'копейки', 'копеек']);
  }

  function modal(opts) {
    var old = document.getElementById('invModal'); if (old) old.remove();
    var host = opts.host || '';
    var m = document.createElement('div');
    m.id = 'invModal';
    m.innerHTML = '<div class="im-back"></div><form class="im-box" novalidate>' +
      '<div class="im-hd"><h3>Счёт для организации</h3><button type="button" class="im-x" aria-label="Закрыть">×</button></div>' +
      '<p class="im-note">Для юрлиц и ИП. Оплата переводом по счёту, закрывающие документы — акт.</p>' +
      '<label>Услуга<select name="product">' + PRODUCTS.map(function (p) { return '<option value="' + p.id + '"' + (p.id === opts.product ? ' selected' : '') + '>' + esc(p.title) + ' — ' + p.price.toLocaleString('ru-RU') + ' ₽</option>'; }).join('') + '</select></label>' +
      '<label>Сайт<input name="host" value="' + esc(host) + '" placeholder="адрес сайта" spellcheck="false"></label>' +
      '<label>ИНН организации или ИП<input name="inn" inputmode="numeric" maxlength="12" placeholder="10 или 12 цифр" autocomplete="off"></label>' +
      '<div class="im-org" hidden></div>' +
      '<div class="im-manual" hidden>' +
      '<label>Название<input name="name" placeholder="ООО «Клиника»"></label>' +
      '<div class="im-row"><label>КПП<input name="kpp" inputmode="numeric" maxlength="9" placeholder="для ООО"></label></div>' +
      '</div>' +
      '<label>Адрес организации <span>необязательно</span><input name="address" placeholder="как в выписке ЕГРЮЛ"></label>' +
      '<div class="im-err"></div>' +
      '<button class="btn" type="submit">Получить счёт</button>' +
      '<p class="im-small">Отчёт и акт отправим после поступления оплаты. Сведения об организации берём из открытого реестра ФНС.</p>' +
      '</form>';
    document.body.appendChild(m);
    var f = m.querySelector('form'), org = null;
    function close() { m.remove(); }
    m.querySelector('.im-back').onclick = close;
    m.querySelector('.im-x').onclick = close;
    function err(t) { m.querySelector('.im-err').textContent = t || ''; }
    function manual(show) { m.querySelector('.im-manual').hidden = !show; }
    f.inn.addEventListener('input', function () {
      var v = f.inn.value.replace(/\D/g, '');
      if (v !== f.inn.value) f.inn.value = v;
      org = null; m.querySelector('.im-org').hidden = true; err('');
      if (v.length !== 10 && v.length !== 12) return;
      m.querySelector('.im-org').hidden = false;
      m.querySelector('.im-org').textContent = 'Ищем в реестре ФНС…';
      fetch(API + '?a=org&inn=' + v).then(function (r) { return r.json(); }).then(function (j) {
        if (f.inn.value !== v) return;
        if (j.error) { m.querySelector('.im-org').hidden = true; err(j.error); manual(true); return; }
        org = j; f.name.value = j.name; f.kpp.value = j.kpp || '';
        m.querySelector('.im-org').innerHTML = '<b>' + esc(j.short || j.name) + '</b><br>ИНН ' + esc(j.inn) + (j.kpp ? ' · КПП ' + esc(j.kpp) : '') + ' · ' + (j.kind === 'fl' ? 'ОГРНИП ' : 'ОГРН ') + esc(j.ogrn) +
          (j.closed ? '<br><span class="im-warn">В реестре отмечена как прекратившая деятельность</span>' : '') + '<br><a href="#" class="im-edit">Изменить вручную</a>';
        m.querySelector('.im-edit').onclick = function (e) { e.preventDefault(); manual(true); };
        manual(false);
      }).catch(function () { m.querySelector('.im-org').hidden = true; err('Реестр сейчас не отвечает. Введите название вручную.'); manual(true); });
    });
    f.addEventListener('submit', function (e) {
      e.preventDefault(); err('');
      var b = f.querySelector('button[type=submit]');
      var data = {product: f.product.value, host: f.host.value.trim(), inn: f.inn.value.trim(), name: f.name.value.trim(), kpp: f.kpp.value.trim(), address: f.address.value.trim(), report: opts.report || ''};
      if (!data.inn) { err('Введите ИНН'); return; }
      if (!data.name) { err('Укажите название организации'); manual(true); return; }
      b.disabled = true; b.textContent = 'Готовим счёт…';
      fetch(API + '?a=invoice', {method: 'POST', headers: {'Content-Type': 'application/json'}, body: JSON.stringify(data)})
        .then(function (r) { return r.json(); })
        .then(function (j) { if (j.id) { close(); location.hash = 'inv=' + j.id; } else err(j.error || 'Не получилось. Попробуйте ещё раз.'); })
        .catch(function () { err('Нет связи с сервером. Попробуйте позже.'); })
        .then(function () { b.disabled = false; b.textContent = 'Получить счёт'; });
    });
    setTimeout(function () { (host ? f.inn : f.host).focus(); }, 50);
  }

  function render(id) {
    var sc = document.getElementById('s-invoice');
    sc.innerHTML = '<div class="main" style="max-width:900px"><p>Загружаем счёт…</p></div>';
    document.querySelectorAll('.scene').forEach(function (e) { e.classList.toggle('on', e.id === 's-invoice'); });
    window.scrollTo(0, 0);
    fetch(API + '?a=inv&id=' + id).then(function (r) { return r.json(); }).then(function (v) {
      if (v.error) { sc.innerHTML = '<div class="main" style="max-width:900px"><p>' + esc(v.error) + '</p><a class="btn dark" href="#home">На главную</a></div>'; return; }
      var s = v.seller, b = v.buyer, sum = rub(v.amount);
      sc.innerHTML = '<div class="inv-bar"><a class="btn ghost" href="#home">← Назад</a><button class="btn" type="button" id="invPrint">Скачать PDF</button></div>' +
        '<div class="inv-sheet">' +
        '<table class="inv-bank"><tr><td colspan="2" rowspan="2" class="bb">' + esc(s.bank) + '<div class="cap">Банк получателя</div></td><td>БИК</td><td>' + esc(s.bik) + '</td></tr>' +
        '<tr><td>Сч. №</td><td>' + esc(s.corr) + '</td></tr>' +
        '<tr><td>ИНН ' + esc(s.inn) + '</td><td>КПП —</td><td rowspan="2">Сч. №</td><td rowspan="2">' + esc(s.account) + '</td></tr>' +
        '<tr><td colspan="2">' + esc(s.name) + '<div class="cap">Получатель</div></td></tr></table>' +
        '<h1>Счёт на оплату № ' + esc(v.number) + ' от ' + esc(v.date) + '</h1>' +
        '<table class="inv-parties"><tr><td>Поставщик<br>(исполнитель):</td><td><b>' + esc(s.name) + ', ИНН ' + esc(s.inn) + ', ОГРНИП ' + esc(s.ogrnip) + ', ' + esc(s.address) + '</b></td></tr>' +
        '<tr><td>Покупатель<br>(заказчик):</td><td><b>' + esc(b.name) + ', ИНН ' + esc(b.inn) + (b.kpp ? ', КПП ' + esc(b.kpp) : '') + (b.address ? ', ' + esc(b.address) : '') + '</b></td></tr>' +
        '<tr><td>Основание:</td><td>счёт № ' + esc(v.number) + ' от ' + esc(v.date) + '</td></tr></table>' +
        '<table class="inv-items"><thead><tr><th>№</th><th>Товары (работы, услуги)</th><th>Кол-во</th><th>Ед.</th><th>Цена</th><th>Сумма</th></tr></thead>' +
        '<tbody><tr><td>1</td><td>' + esc(v.item) + '</td><td>1</td><td>усл.</td><td>' + sum + '</td><td>' + sum + '</td></tr></tbody></table>' +
        '<table class="inv-total"><tr><td>Итого:</td><td>' + sum + '</td></tr><tr><td>Без налога (НДС)</td><td>—</td></tr><tr><td>Всего к оплате:</td><td>' + sum + '</td></tr></table>' +
        '<p>Всего наименований 1, на сумму ' + sum + ' руб.<br><b>' + esc(words(v.amount)) + '</b></p>' +
        '<p class="inv-cond">НДС не облагается в связи с применением упрощённой системы налогообложения. Оплата настоящего счёта означает согласие с условиями оказания услуги. Счёт действителен в течение 5 банковских дней. В назначении платежа укажите номер счёта.</p>' +
        '<div class="inv-sign"><span>Предприниматель</span><i></i><span>' + esc(s.sign) + '</span></div>' +
        '</div>';
      document.getElementById('invPrint').onclick = function () {
        var t = document.title; document.title = 'Счёт ' + v.number + ' от ' + v.date; window.print(); document.title = t;
      };
    }).catch(function () { sc.innerHTML = '<div class="main" style="max-width:900px"><p>Нет связи с сервером. Попробуйте позже.</p></div>'; });
  }

  window.S152Invoice = {open: modal, render: render, words: words};
})();
