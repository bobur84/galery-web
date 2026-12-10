/* Каталог бренда со склада (src/catalog.html): NMC, PRIME DECOR, MARBET, RVK, TIM, WASSERMANN, бамбук, DELUX, ART FLOOR, UNICADOORS.
   Товары — из /<бренд>/catalog.json (его собирает репозиторий galereya-report из базы
   и обновляет по таймеру), подписи интерфейса — из #bc-data (уже на языке страницы).
   Вкладки, поиск, «только в наличии» и окно товара — как в каталоге TRIMLINE. */
(function(){
  var CFG = JSON.parse(document.getElementById('bc-data').textContent);
  var L = CFG.labels, TR = CFG.terms || {};
  var $ = function(id){ return document.getElementById(id); };
  var G = $('grid'), EMPTY = $('empty');
  var KIND = '', ITEMS = [], GROUPS = [], cat = 'all';

  function esc(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); }
  function tr(s){ return TR[s] || s; }                    // название группы/категории на языке страницы
  function unit(u){ return u ? ' ' + (L['unit_' + u] || u) : ''; }
  function stockTxt(v, long){ return v ? (long ? L.st_in : L['in']) : (long ? L.st_out : L.out); }
  function size(it){ return it.size ? esc(it.size) + esc(unit(it.unit)) : ''; }
  /* строка под крупной подписью: «29 позиций», «Трубы · 6 типоразм.», группа или имя у производителя */
  function subTxt(it){
    if (it.count != null) return L.n_items.replace('{n}', it.count);
    if (it.vars && it.cat) return tr(it.cat) + ' · ' + L.n_sizes.replace('{n}', it.vars.rows.length);
    return it.sub === it.cat ? tr(it.cat) : it.sub;
  }
  /* fit: true — фото на фоне сайта целиком (бамбук), "w" — на белом (двери) */
  function fitCls(f){ return f === 'w' ? 'bc-fit bc-fitw' : f ? 'bc-fit' : 'bc-photo'; }
  function img(src, alt, cls){
    return '<figure class="ph has-img' + (cls ? ' ' + cls : '') + '"><img src="' + esc(src) + '" alt="' + esc(alt) + '" loading="lazy"></figure>';
  }
  /* плитка: фото товара; у NMC — чертёж-сечение профиля, как в каталоге самого NMC */
  function tile(it){
    if (it.tile_draw && it.draw) return img(it.draw, it.code, 'bc-draw');
    if (it.photo) return img(it.photo, it.code, fitCls(it.fit));
    return '<figure class="ph bc-noimg"><figcaption class="ph-cap"><b>' + esc(tr(it.code)) + '</b></figcaption></figure>';
  }

  function render(){
    var q = $('q').value.trim().toLowerCase(), only = $('only').checked;
    var list = ITEMS.filter(function(it){
      return (cat === 'all' || it.cat === cat) && (!only || it.stock) &&
        (!q || (it.q + ' ' + tr(it.cat).toLowerCase() + ' ' + tr(it.code).toLowerCase()).indexOf(q) > -1);
    });
    G.innerHTML = list.map(function(it){
      return '<button class="bk-card" data-i="' + ITEMS.indexOf(it) + '">' +
        '<div class="pc-img">' + tile(it) +
          (it.hit ? '<span class="pc-hit">' + esc(L.hit) + '</span>' : '') + '</div>' +
        '<div class="pc-b"><span class="pc-code">' + esc(tr(it.code)) + (KIND ? '<i>|</i>' + esc(KIND) : '') + '</span>' +
          '<span class="bc-sub">' + esc(subTxt(it)) + '</span>' +
          colors(it) +
          (it.size ? '<span class="pc-size">' + size(it) + '</span>' : '') +
          (it.stock == null ? '' : '<span class="pc-stock ' + (it.stock ? 'in' : 'out') + '">' + esc(stockTxt(it.stock)) + '</span>') +
        '</div></button>';
    }).join('');
    var c = $('count');
    c.textContent = c.dataset.of.replace('{n}', list.length).replace('{m}', ITEMS.length);
    EMPTY.textContent = L.empty;
    EMPTY.style.display = list.length ? 'none' : 'block';
  }

  // «47 цветов» и кружки цветов на плитке — чтобы было видно, что белый плинтус бывает и в других цветах
  function colors(it){
    var o = it.opts || [];
    if (o.length < 2 || (it.opt_label && it.opt_label !== 'o_color')) return '';
    // 6 разных по тону кружков: от светлого до тёмного, а не первые шесть (там почти одни белые)
    var seen = {}, all = [], dots = [];
    o.forEach(function(x){ if (x.c && !seen[x.c]) { seen[x.c] = 1; all.push(x.c); } });
    var lum = function(h){ var v = parseInt(h.slice(1), 16); return (v >> 16) * .3 + (v >> 8 & 255) * .59 + (v & 255) * .11; };
    all.sort(function(a, b){ return lum(b) - lum(a); });
    var k = Math.min(6, all.length);
    for (var i = 0; i < k; i++) dots.push(all[Math.round(i * (all.length - 1) / Math.max(1, k - 1))]);
    var n = o.length, m10 = n % 10, m100 = n % 100;
    var w = (m10 === 1 && m100 !== 11) ? L.col1 : (m10 >= 2 && m10 <= 4 && (m100 < 12 || m100 > 14)) ? L.col2 : L.col5;
    return '<span class="pc-cols">' + dots.map(function(c){ return '<i style="background:' + esc(c) + '"></i>'; }).join('') +
      '<b>' + n + ' ' + esc(w) + '</b></span>';
  }

  function tabs(){
    var box = $('tabs');
    if (GROUPS.length < 2) { box.hidden = true; return; }
    box.innerHTML = '<button class="bk-tab on" data-cat="all">' + esc(L.all) + '</button>' +
      GROUPS.map(function(g){ return '<button class="bk-tab" data-cat="' + esc(g) + '">' + esc(tr(g)) + '</button>'; }).join('');
    box.addEventListener('click', function(e){
      var b = e.target.closest('.bk-tab'); if (!b) return;
      [].forEach.call(this.children, function(x){ x.classList.toggle('on', x === b); });
      cat = b.dataset.cat; render();
    });
  }

  function stats(feed){
    var n = {all: ITEMS.length, 'in': ITEMS.filter(function(x){ return x.stock; }).length,
             vars: feed.n_vars, vars_in: feed.n_vars_in, groups: GROUPS.length};
    [].forEach.call(document.querySelectorAll('[data-st]'), function(b){ b.textContent = n[b.dataset.st]; });
  }

  /* справа в шапке — фото хитов (до четырёх) */
  function mosaic(feed){
    if (feed.mosaic === false) { var m0 = $('mosaic'); m0.hidden = true; m0.parentNode.classList.add('bc-solo'); return; }
    var ph = ITEMS.filter(function(x){ return x.hit && x.photo; });
    if (ph.length < 4) ph = ph.concat(ITEMS.filter(function(x){ return !x.hit && x.photo; }));
    ph = ph.slice(0, 4);
    var m = $('mosaic');
    if (ph.length < 4) { m.hidden = true; m.parentNode.classList.add('bc-solo'); return; }
    m.innerHTML = ph.map(function(it){ return '<span><img src="' + esc(it.photo) + '" alt="" loading="lazy"></span>'; }).join('');
  }

  /* окно товара */
  var modal = $('modal'), last = null;
  function showPhoto(src, alt, fit){
    $('m-photo').innerHTML = src ? img(src, alt, fitCls(fit)) + '<span>' + esc(L.photo) + '</span>'
                                : '<b class="bc-noph">' + esc(alt) + '</b>';   // фото ещё нет — крупный код
  }
  function open(it){
    $('m-t').textContent = tr(it.code);
    $('m-sub').textContent = subTxt(it);
    $('m-d').textContent = it.desc || '';
    $('m-d').hidden = !it.desc;
    showPhoto(it.full || it.photo, it.code, it.fit);
    opts(it);
    var md = $('m-draw');
    md.hidden = !it.draw;
    md.innerHTML = it.draw ? '<img src="' + esc(it.draw) + '" alt=""><span>' + esc(L.draw) + '</span>' : '';
    // интерьер — отдельным блоком внизу окна; кнопка-подсказка «листайте вниз»
    var rs = $('m-room'), rh = $('m-room-hint');
    rs.hidden = rh.hidden = !it.room;
    if (it.room) {
      $('m-room-img').src = it.room; $('m-room-img').alt = tr(it.code) + ' — ' + L.room;
      $('m-room-t').textContent = L.room + ' · ' + tr(it.code);
      rh.innerHTML = '<span class="rh-t">' + esc(L.room_hint).replace('{name}', '<em>' + esc(tr(it.code)) + '</em>') + '</span>'
        + '<span class="rh-a"><b>↓</b><b>↓</b><b>↓</b></span><span class="rh-s">' + esc(L.room_more) + '</span>';
      rh.classList.remove('gone');
    }
    modal.querySelector('.bk-box').scrollTop = 0;
    $('m-tbl').innerHTML = (it.specs || []).map(function(r){
      var v = r[0] === 'stock' ? stockTxt(r[1], true)
            : (typeof r[1] === 'string' && r[1].charAt(0) === '@') ? (L['v_' + r[1].slice(1)] || r[1]) : tr(r[1]) + unit(r[2]);
      return '<tr><th>' + esc(L['f_' + r[0]] || r[0]) + '</th><td>' + esc(v) + '</td></tr>';
    }).join('');
    $('m-tbl').parentNode.hidden = !(it.specs && it.specs.length);
    var vb = $('m-vars');
    if (it.vars) {
      var withPh = it.vars.rows.some(function(r){ return r.ph; });
      vb.innerHTML = '<table class="bc-vt"><thead><tr><th>' + esc(L['c_' + it.vars.cols[0]]) + '</th><th>' + esc(L.f_stock) + '</th></tr></thead><tbody>' +
        it.vars.rows.map(function(r){
          return '<tr' + (r.ph ? ' class="bc-ph" tabindex="0" data-ph="' + esc(r.ph) + '"' : '') + '><td>' + esc(r.t) + esc(unit(r.u)) + '</td>' +
            '<td class="' + (r['in'] ? 'in' : 'out') + '">' + esc(stockTxt(r['in'])) + '</td></tr>';
        }).join('') + '</tbody></table>' + (withPh ? '<p class="bk-note">' + esc(L.tap_row) + '</p>' : '');
    } else vb.innerHTML = '';
    var cq = calcQuery(it), mc = $('m-calc');
    if (mc) { mc.hidden = !cq; if (cq) mc.href = CFG.calc + '?' + cq; }
    var tg = $('m-tg');
    if (tg) tg.href = tgLink(tg, tg.dataset.hello + ' ' + CFG.name + ' ' + tr(it.code) + (subTxt(it) ? ' — ' + subTxt(it) : '') + '\n' +
      location.origin + location.pathname + '?open=' + encodeURIComponent(it.code));
    modal.classList.add('open'); document.body.style.overflow = 'hidden'; $('m-x').focus();
  }
  /* «Спросить в Telegram»: чат с менеджером и готовым текстом про этот товар */
  function tgLink(a, text){ return a.href.split('?')[0] + '?text=' + encodeURIComponent(text); }
  /* «Сколько нужно? Рассчитать самостоятельно» — калькулятор сразу с этим материалом */
  function calcQuery(it){
    var sp = {}; (it.specs || []).forEach(function(r){ sp[r[0]] = r[1]; });
    var s = CFG.slug;
    if (s === 'delux' || s === 'bambuk') return 't=wall&m=' + s;
    if (s === 'artfloor') return 't=floor&m=' + (/^600/.test(String(sp.size || '')) ? 'herr' : 'straight');
    if (s === 'ideal') return /Плинтус|Plintus|Skirting/i.test(it.cat) ? 't=trim&k=plinth&l=2.2&b=IDEAL' : '';
    if (s === 'primedecor') return 't=trim&k=' + (/Молдинг/i.test(it.cat) ? 'molding' : 'cornice') + '&l=2&b=PRIME%20DECOR';
    return '';
  }
  /* варианты товара с фото (цвета дверей, глухая/остеклённая): кружки или кнопки, клик меняет фото */
  function opts(it){
    var box = $('m-opts');
    if (!it.opts || !it.opts.length) { box.hidden = true; box.innerHTML = ''; return; }
    box.hidden = false;
    box.innerHTML = '<p class="bc-opt-h">' + esc(L[it.opt_label] || '') + ': <b>' + esc(it.opts[0].t) + '</b></p>' +
      '<div class="bc-opt-row">' + it.opts.map(function(o, i){
        return '<button type="button" class="bc-opt' + (o.c ? ' sw' : '') + (i ? '' : ' on') + '" data-i="' + i + '" title="' + esc(o.t) + '" aria-label="' + esc(o.t) + '"' +
          (o.c ? ' style="--c:' + esc(o.c) + '"' : '') + '>' + (o.c ? '' : esc(o.t)) + '</button>';
      }).join('') + '</div>';
    box.onclick = function(e){
      var b = e.target.closest('.bc-opt'); if (!b) return;
      var o = it.opts[+b.dataset.i];
      [].forEach.call(box.querySelectorAll('.bc-opt'), function(x){ x.classList.toggle('on', x === b); });
      box.querySelector('.bc-opt-h b').textContent = o.t;
      showPhoto(o.ph, tr(it.code) + ' — ' + o.t, it.fit);
    };
  }
  $('m-room-hint').addEventListener('click', function(){ $('m-room').scrollIntoView({behavior: 'smooth', block: 'start'}); });
  // когда блок интерьера уже на экране — подсказку прячем
  modal.querySelector('.bk-box').addEventListener('scroll', function(){
    var r = $('m-room').getBoundingClientRect(), b = this.getBoundingClientRect();
    $('m-room-hint').classList.toggle('gone', r.top < b.bottom - 120);
  });
  function close(){ modal.classList.remove('open'); document.body.style.overflow = ''; if (last) last.focus(); }
  G.addEventListener('click', function(e){
    var c = e.target.closest('.bk-card'); if (!c) return; last = c; open(ITEMS[+c.dataset.i]);
  });
  $('m-vars').addEventListener('click', function(e){
    var tr_ = e.target.closest('tr.bc-ph'); if (tr_) showPhoto(tr_.dataset.ph, tr_.cells[0].textContent);
  });
  $('m-vars').addEventListener('keydown', function(e){
    var tr_ = e.target.closest('tr.bc-ph'); if (tr_ && (e.key === 'Enter' || e.key === ' ')) { e.preventDefault(); showPhoto(tr_.dataset.ph, tr_.cells[0].textContent); }
  });
  $('m-x').addEventListener('click', close);
  modal.addEventListener('click', function(e){ if (e.target === modal) close(); });
  document.addEventListener('keydown', function(e){ if (e.key === 'Escape' && modal.classList.contains('open')) close(); });
  $('q').addEventListener('input', render);
  $('only').addEventListener('change', render);
  var q0 = new URLSearchParams(location.search).get('q');   // поиск с главной: /ru/nmc/?q=GV
  if (q0) $('q').value = q0;

  fetch(CFG.feed, {cache: 'no-cache'})
    .then(function(r){ if (!r.ok) throw new Error(r.status); return r.json(); })
    .then(function(feed){
      ITEMS = feed.items || [];
      GROUPS = feed.groups || [];
      KIND = feed.kind || '';   // тип товара рядом с артикулом: «МДФ панель», «Бамбук панель»
      // у каталога без данных о наличии (бамбук) галочка «только в наличии» не нужна
      if (ITEMS.every(function(x){ return x.stock == null; })) $('only').parentNode.hidden = true;
      tabs(); stats(feed); mosaic(feed); render();
      // ?open=КОД (из поиска на главной) — сразу открыть окно этого товара
      var o0 = new URLSearchParams(location.search).get('open');
      if (o0) { var hit = ITEMS.filter(function(x){ return x.code === o0; })[0]; if (hit) open(hit);
        var c0 = new URLSearchParams(location.search).get('c');   // и сразу нужный цвет (&c=номер)
        var ob = c0 != null && document.querySelector('#m-opts .bc-opt[data-i="' + (+c0) + '"]'); if (ob) ob.click(); }
    })
    .catch(function(){ EMPTY.textContent = EMPTY.dataset.err; EMPTY.style.display = 'block'; });
})();
