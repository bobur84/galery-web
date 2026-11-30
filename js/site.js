/* Общий скрипт всех страниц: шапка, языки, слайдер, лента товаров, поиск.
   Без «всплывающих» блоков и бегущих цифр: страница видна сразу целиком. */
(function(){
  var yr = document.getElementById('yr');
  if (yr) yr.textContent = new Date().getFullYear();
  var RM = window.matchMedia && matchMedia('(prefers-reduced-motion: reduce)').matches;

  // ---- шапка: меню на телефоне ----
  var nav = document.getElementById('nav'), burger = document.getElementById('burger');
  if (nav && burger){
    burger.addEventListener('click', function(){
      var open = nav.classList.toggle('open');
      burger.setAttribute('aria-expanded', open ? 'true' : 'false');
    });
    nav.querySelectorAll('.nav-links a:not(.dir-toggle), .strip a').forEach(function(a){
      a.addEventListener('click', function(){
        nav.classList.remove('open'); burger.setAttribute('aria-expanded', 'false');
      });
    });
  }
  // «Направления»: по нажатию открывается строка с пятью направлениями и 3D-шоурумом
  var dt = document.getElementById('dirToggle'), ds = document.getElementById('dirStrip');
  if (dt && ds && nav){
    var setDirs = function(open){
      nav.classList.toggle('dirs-open', open);
      dt.setAttribute('aria-expanded', open ? 'true' : 'false');
    };
    dt.addEventListener('click', function(e){
      e.preventDefault(); e.stopPropagation();
      setDirs(!nav.classList.contains('dirs-open'));
    });
    document.addEventListener('click', function(e){ if (!nav.contains(e.target)) setDirs(false); });
    document.addEventListener('keydown', function(e){ if (e.key === 'Escape') setDirs(false); });
  }
  // активный пункт полосы направлений — в зоне видимости (на телефоне полоса прокручивается)
  var on = document.querySelector('.strip-dirs a.on');
  if (on) on.parentNode.scrollLeft = on.offsetLeft - on.parentNode.offsetLeft - 24;

  // ---- выбор языка: cookie для nginx ----
  document.querySelectorAll('.langs a').forEach(function(a){
    a.addEventListener('click', function(){
      document.cookie = 'lang=' + a.getAttribute('hreflang') + ';path=/;max-age=31536000;samesite=Lax';
    });
  });

  // ---- главная: слайдер фото в герое ----
  // ---- витрина: лента едет по кругу скриптом ----
  // Не CSS-анимацией: та после возврата кнопкой «Назад» замирала на месте.
  // Пауза — пока мышь над лентой или фото выбрано клавишей Tab.
  var track = document.querySelector('.sc-track');
  if (track && !RM){
    var show = track.parentNode, pos = 0, last = 0, hold = false, SPEED = 0.028; // px за мс
    show.addEventListener('mouseenter', function(){ hold = true; });
    show.addEventListener('mouseleave', function(){ hold = false; });
    show.addEventListener('focusin', function(e){ hold = e.target.matches(':focus-visible'); });
    show.addEventListener('focusout', function(){ hold = false; });
    var tick = function(now){
      var dt = last ? Math.min(now - last, 50) : 0;   // после паузы вкладки — без рывка
      last = now;
      var half = track.scrollWidth / 2;
      if (!hold && half){ pos = (pos + dt * SPEED) % half; track.style.transform = 'translate3d(' + (-pos) + 'px,0,0)'; }
      requestAnimationFrame(tick);
    };
    requestAnimationFrame(tick);
    window.addEventListener('pageshow', function(){ last = 0; hold = false; });
  }

  var slides = document.querySelectorAll('#slides .slide'), dots = document.querySelectorAll('#dots button');
  if (slides.length > 1){
    var cur = 0, timer = null;
    var go = function(n){
      cur = (n + slides.length) % slides.length;
      slides.forEach(function(s, i){ s.classList.toggle('on', i === cur); });
      dots.forEach(function(d, i){ d.classList.toggle('on', i === cur); });
    };
    var play = function(){ if (!RM){ clearInterval(timer); timer = setInterval(function(){ go(cur + 1); }, 6000); } };
    dots.forEach(function(d, i){ d.addEventListener('click', function(){ go(i); play(); }); });
    var prev = document.getElementById('slidePrev'), next = document.getElementById('slideNext');
    if (prev) prev.addEventListener('click', function(){ go(cur - 1); play(); });
    if (next) next.addEventListener('click', function(){ go(cur + 1); play(); });
    play();
  }

  // ---- лента товаров: стрелки ----
  var prow = document.getElementById('prow');
  if (prow){
    document.querySelectorAll('.arr').forEach(function(b){
      b.addEventListener('click', function(){
        var card = prow.querySelector('.pcard'), step = card ? card.offsetWidth + 24 : 300;
        prow.scrollBy({left: step * +b.getAttribute('data-dir'), behavior: RM ? 'auto' : 'smooth'});
      });
    });
  }

  // ---- главная: «умный» поиск по направлениям, брендам и ВСЕМ товарам всех брендов ----
  // Товары подгружаются из каталогов брендов при первом фокусе (data-feeds: slug|название|файл).
  // Понимает кириллицу и латиницу (КЛ55 = kl55, котел = kotel), дефисы и пробелы в кодах,
  // несколько слов сразу («дуб 70», «котел 24»), синонимы на трёх языках и опечатки в одну букву.
  var sf = document.getElementById('search');
  if (sf){
    var input = sf.querySelector('input'), res = document.getElementById('searchRes');
    var lang = document.documentElement.lang, idx = [], loaded = false;
    var strip = document.querySelector('.strip'), dirsLbl = strip ? strip.getAttribute('aria-label') : '';
    var esc = function(s){ return String(s == null ? '' : s).replace(/[&<>"]/g, function(c){ return {'&':'&amp;','<':'&lt;','>':'&gt;','"':'&quot;'}[c]; }); };
    var TR = {'а':'a','б':'b','в':'v','г':'g','д':'d','е':'e','ё':'e','ж':'j','з':'z','и':'i','й':'y','к':'k','л':'l','м':'m','н':'n','о':'o','п':'p','р':'r','с':'s','т':'t','у':'u','ф':'f','х':'h','ц':'ts','ч':'ch','ш':'sh','щ':'sh','ъ':'','ы':'i','ь':'','э':'e','ю':'yu','я':'ya','қ':'q','ғ':'g','ў':'o','ҳ':'h'};
    var norm = function(s){
      s = String(s || '').toLowerCase().replace(/[а-яёқғўҳ]/g, function(c){ return TR[c] || ''; });
      return s.replace(/kh/g, 'h').replace(/x/g, 'h').replace(/[ʻʼ'`’]/g, '').replace(/[^a-z0-9]+/g, '');
    };
    // синонимы: любое слово группы находит товары с любым другим словом группы
    var SYN = [
      'плинтус plintus skirting plintuslar', 'угол ugol burchak corner уголок', 'порог porog ostona threshold',
      'котел котёл kotel qozon boiler', 'фанкойл fankoyl fancoil', 'панель panel panellar',
      'дверь двери eshik door dveri', 'ламинат laminat laminate', 'карниз karniz cornice', 'молдинг molding moulding',
      'труба quvur pipe', 'гофра гофротруба gofra conduit', 'бамбук bambuk bamboo', 'мдф mdf',
      'дуб eman oak', 'орех yongoq walnut', 'ясень shumtol ash', 'клен клён zarang maple', 'венге venge wenge',
      'белый oq white', 'серый kulrang grey gray', 'черный чёрный qora black', 'бежевый bej beige',
      'газ gaz gas', 'электро электрический elektr electric', 'двухконтурный ikki double'
    ].map(function(g){ return g.split(' ').map(norm); });
    var expand = function(t){
      var out = [t];
      SYN.forEach(function(g){ if (g.some(function(w){ return w.length > 2 && (w.indexOf(t) === 0 || t.indexOf(w) === 0); })) out = out.concat(g); });
      return out;
    };
    // одна опечатка (замена, лишняя или пропущенная буква) — для слов от 5 букв
    var near = function(a, b){
      if (Math.abs(a.length - b.length) > 1) return false;
      var i = 0, j = 0, e = 0;
      while (i < a.length && j < b.length){
        if (a[i] === b[j]){ i++; j++; continue; }
        if (++e > 1) return false;
        if (a.length > b.length) i++; else if (b.length > a.length) j++; else { i++; j++; }
      }
      return e + (a.length - i) + (b.length - j) <= 1;
    };
    var add = function(o){ o.nc = norm(o.code || o.t); o.nt = norm(o.t); o.words = (o.hay || '').toLowerCase().split(/[\s,.;:()«»"/·|–—-]+/).map(norm).filter(function(w){ return w.length > 1; }); o.nh = norm(o.hay) + o.nt; idx.push(o); };

    document.querySelectorAll('.strip-dirs a, .strip-3d').forEach(function(a){ add({t: a.textContent, h: a.getAttribute('href'), k: dirsLbl, top: 1, hay: a.textContent}); });
    document.querySelectorAll('#brands .brand-link').forEach(function(a){ add({t: a.textContent, h: a.getAttribute('href'), k: '', top: 1, hay: a.textContent}); });

    var FEEDS = (sf.getAttribute('data-feeds') || '').split(';').filter(Boolean).map(function(x){ var p = x.split('|'); return {slug: p[0], name: p[1], url: p[2]}; });
    var link = function(f, code){ return '/' + lang + '/' + f.slug + '/?q=' + encodeURIComponent(code) + '&open=' + encodeURIComponent(code); };
    var load = function(){
      if (loaded) return; loaded = true;
      FEEDS.forEach(function(f){
        if (f.slug === 'trimline'){   // TRIMLINE — товары прямо в странице каталога
          fetch(f.url).then(function(r){ return r.text(); }).then(function(t){
            var d = new DOMParser().parseFromString(t, 'text/html');
            d.querySelectorAll('#items li').forEach(function(li){
              var n = li.querySelector('.n'), code = li.dataset.code;
              add({t: code, code: code, sub: n ? n.textContent : '', k: f.name, h: '/' + lang + '/trimline/?q=' + encodeURIComponent(code),
                   img: li.dataset.photo || '', hay: [f.name, code, n && n.textContent, li.dataset.size, li.dataset.cat].join(' ')});
            });
            if (input.value) draw();
          }).catch(function(){});
          return;
        }
        fetch(f.url).then(function(r){ return r.json(); }).then(function(feed){
          (feed.items || []).forEach(function(it){
            var extra = (it.opts || []).map(function(o){ return o.t; }).concat(((it.vars || {}).rows || []).map(function(r){ return r.t; }));
            add({t: it.code, code: it.code, sub: it.sub || it.cat || '', k: f.name, h: link(f, it.code), img: it.photo || '',
                 opts: (it.opts || []).map(function(o, i){ return {t: o.t, nt: norm(o.t), ph: o.ph, i: i}; }),
                 hay: [f.name, it.code, it.sub, it.cat, it.size, it.q, (it.specs || []).map(function(s){ return s[1]; }).join(' '), extra.join(' ')].join(' ')});
          });
          if (input.value) draw();
        }).catch(function(){});
      });
    };

    var found = [];
    var score = function(x, toks){
      var s = 0;
      for (var i = 0; i < toks.length; i++){
        var alts = toks[i], best = 0;
        for (var j = 0; j < alts.length; j++){
          var t = alts[j], v = 0;
          if (x.nc === t) v = 100;
          else if (x.nc.indexOf(t) === 0) v = 70;
          else if (x.nc.indexOf(t) > -1) v = 50;
          else if (x.nh.indexOf(t) > -1) v = j ? 15 : 25;   // синоним — чуть ниже прямого совпадения
          else if (t.length > 4 && x.words.some(function(w){ return near(w, t); })) v = 8;
          if (v > best) best = v;
        }
        if (!best) return 0;   // все слова запроса должны найтись
        s += best;
      }
      return s + (x.top ? 30 : 0);
    };
    var draw = function(){
      var raw = input.value.trim();
      if (!raw){ res.hidden = true; found = []; return; }
      load();
      var toks = raw.split(/\s+/).map(norm).filter(Boolean).map(expand);
      if (!toks.length){ res.hidden = true; return; }
      found = idx.map(function(x){ return {x: x, s: score(x, toks)}; }).filter(function(r){ return r.s > 0; })
        .sort(function(a, b){ return b.s - a.s || a.x.t.length - b.x.t.length; }).slice(0, 10).map(function(r){ return r.x; });
      // слово запроса совпало с цветом товара («дуб 70») — показать фото этого цвета и открыть на нём
      var words = toks.filter(function(alts){ return !/^\d+$/.test(alts[0]) && alts[0].length > 2; });
      var pick = function(x){
        if (!x.opts || !x.opts.length) return null;
        var hit = function(o, alts){ return alts.some(function(t){ return o.nt.indexOf(t) > -1; }); };
        // слова, которые есть хоть в одном цвете этого товара (код, «угол», «плинтус» пропускаем)
        var cw = words.filter(function(alts){ return x.opts.some(function(o){ return hit(o, alts); }); });
        if (!cw.length) return null;
        return x.opts.filter(function(o){ return cw.every(function(alts){ return hit(o, alts); }); })[0] || null;
      };
      res.innerHTML = found.length
        ? found.map(function(x){
            var o = pick(x), img = o ? o.ph : x.img, sub = o ? (x.sub ? x.sub + ' · ' : '') + o.t : x.sub, h = o ? x.h + '&c=' + o.i : x.h;
            var pic = x.top ? '' : '<span class="sr-pic">' + (img ? '<img src="' + esc(img) + '" alt="" loading="lazy">' : '') + '</span>';
            return '<a href="' + esc(h) + '">' + pic + '<span class="sr-t"><b>' + esc(x.t) + '</b>' + (sub ? '<em>' + esc(sub) + '</em>' : '') + '</span><small>' + esc(x.k) + '</small></a>';
          }).join('')
        : '<p>' + esc(sf.getAttribute('data-empty')) + '</p>';
      res.hidden = false;
    };
    input.addEventListener('input', draw);
    input.addEventListener('focus', function(){ load(); draw(); });
    document.addEventListener('click', function(e){ if (!sf.contains(e.target)) res.hidden = true; });
    input.addEventListener('keydown', function(e){ if (e.key === 'Escape') res.hidden = true; });
    // Enter: первый найденный вариант; иначе — поиск в каталоге TRIMLINE (action формы)
    sf.addEventListener('submit', function(e){
      if (found.length){ e.preventDefault(); var a0 = res.querySelector('a'); location.href = a0 ? a0.getAttribute('href') : found[0].h; }
    });
  }

})();
