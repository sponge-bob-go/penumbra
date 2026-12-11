/*
  Penumbra — всё, что ниже первого экрана.
  Плавный скролл, манифест, индекс, окно «Открыть сайт», студия, подход и финал.
  Путешествие по кейсам — в js/journey.js.
*/
(() => {
  'use strict';
  const root = document.documentElement;
  const RM = root.classList.contains('rm');
  const C = window.PENUMBRA || { cases: [], contacts: [] };
  const $ = (s, r = document) => r.querySelector(s);
  const $$ = (s, r = document) => [...r.querySelectorAll(s)];
  const clamp = (v, a, b) => Math.min(b, Math.max(a, v));
  const lerp = (a, b, t) => a + (b - a) * t;
  const sm = (a, b, v) => { const t = clamp((v - a) / (b - a), 0, 1); return t * t * (3 - 2 * t); };
  const ioCubic = (t) => (t < 0.5 ? 4 * t * t * t : 1 - Math.pow(-2 * t + 2, 3) / 2);
  const oExpo = (t) => (t >= 1 ? 1 : 1 - Math.pow(2, -10 * t));
  const isMob = () => innerWidth <= 820;

  // открыто двойным кликом по файлу: живые кейсы так не работают
  if (location.protocol === 'file:') {
    const n = document.createElement('div');
    n.setAttribute('style', 'position:fixed;left:16px;right:16px;bottom:16px;z-index:999;padding:14px 18px;border-radius:12px;background:#161616;color:#fff;font:14px/1.45 "Golos Text",sans-serif');
    n.textContent = 'Сайт открыт как файл, поэтому кейсы внутри не листаются. Закройте вкладку и запустите start.bat (Windows) или start.command (Mac) — подробности в README.txt.';
    document.body.appendChild(n);
  }

  gsap.registerPlugin(ScrollTrigger);

  // ---------- Плавный скролл ----------
  let lenis = null;
  if (!RM && window.Lenis) {
    lenis = new Lenis({ lerp: 0.085, smoothWheel: true });
    window.lenis = lenis;
    lenis.stop();
    lenis.on('scroll', ScrollTrigger.update);
    gsap.ticker.add((t) => lenis.raf(t * 1000));
    gsap.ticker.lagSmoothing(0);
    // страховка: если первый экран не сообщил о готовности
    setTimeout(() => lenis.start(), 9000);
  }
  // шапка прячется, когда листают вниз, и возвращается при движении вверх
  const nav = $('.nav');
  if (nav) {
    let lastY = scrollY;
    const onY = (y) => {
      const d = y - lastY;
      if (Math.abs(d) > 4) { nav.classList.toggle('nav--away', d > 0 && y > innerHeight * 0.9); lastY = y; }
    };
    if (lenis) lenis.on('scroll', (l) => onY(l.scroll)); else addEventListener('scroll', () => onY(scrollY), { passive: true });
  }
  document.addEventListener('penumbra:ready', () => { if (lenis) lenis.start(); ScrollTrigger.refresh(); });

  function goTo(target) {
    if (lenis) lenis.scrollTo(target, { duration: 1.8, easing: (t) => 1 - Math.pow(1 - t, 4) });
    else if (typeof target === 'number') scrollTo(0, target); else target.scrollIntoView();
  }
  document.addEventListener('click', (e) => {
    const a = e.target.closest('a[href^="#"]');
    if (!a) return;
    const id = a.getAttribute('href');
    if (id === '#top') { e.preventDefault(); goTo(0); return; }
    const el = id.length > 1 && $(id);
    if (el) { e.preventDefault(); goTo(el); }
  });

  // ---------- Плитки из атласа работ (16×16) ----------
  const tile = (el, k) => {
    const n = k == null ? (Math.random() * 256) | 0 : k % 256;
    el.style.backgroundPosition = `${((n % 16) / 15 * 100).toFixed(3)}% ${(((n / 16) | 0) / 15 * 100).toFixed(3)}%`;
    return el;
  };
  // плитки со смыслом: не самые тёмные и не самые светлые (атлас отсортирован по яркости)
  const pick = () => 40 + ((Math.random() * 190) | 0);

  // ---------- Манифест ----------
  const mf = $('#mf-text');
  if (mf) {
    const words = mf.textContent.trim().split(/ +/);
    mf.innerHTML = words.map((w) => `<span class="w">${w}</span>`).join(' ');
    const ws = $$('.w', mf);
    // фрагменты работ по краям: плывут с разной скоростью
    const fl = $('#mf-float');
    const spots = [[5,10,96],[14,76,70],[82,8,80],[90,56,110],[70,84,64],[2,48,54],[44,3,50],[56,92,86],[30,90,46],[94,28,48]];
    const fs = spots.map(([x, y, sz], i) => {
      const e = tile(document.createElement('div'), 110 + ((Math.random() * 140) | 0));
      e.className = 'mf-f';
      e.style.left = x + '%'; e.style.top = y + '%';
      e.style.width = `clamp(${(sz * 0.55) | 0}px, ${(sz / 14).toFixed(2)}vw, ${sz * 1.4}px)`;
      e.dataset.v = (0.4 + (i % 4) * 0.25) * (i % 2 ? 1 : -1);
      fl.appendChild(e); return e;
    });
    // в конце экран собирается из плиток и становится бумагой следующей секции
    const wipe = $('#mf-wipe');
    let cells = [];
    const build = () => {
      const cols = innerWidth < 821 ? 6 : 12, rows = Math.ceil(cols * innerHeight / innerWidth);
      wipe.style.gridTemplateColumns = `repeat(${cols},1fr)`;
      wipe.style.gridTemplateRows = `repeat(${rows},1fr)`;
      wipe.textContent = '';
      cells = [];
      for (let r = 0; r < rows; r++) for (let c = 0; c < cols; c++) {
        const e = tile(document.createElement('div'), pick());
        e.className = 'mw'; const i = document.createElement('i'); e.appendChild(i);
        wipe.appendChild(e);
        const dx = (c + 0.5) / cols - 0.5, dy = ((r + 0.5) / rows - 0.5) * rows / cols;
        cells.push({ e, i, d: Math.hypot(dx, dy) * 1.5 + Math.random() * 0.12 });
      }
    };
    let wipeOn = true, bw = 0;
    if (!RM) ScrollTrigger.create({
      trigger: '.manifest', start: 'top top', end: 'bottom bottom', scrub: true,
      onRefresh() { if (bw !== innerWidth) { bw = innerWidth; build(); wipeOn = true; } },
      onUpdate(self) {
        const p = self.progress;
        const k = clamp(p / 0.62, 0, 1) * (ws.length + 2);
        for (let i = 0; i < ws.length; i++) ws[i].style.opacity = (0.13 + 0.87 * clamp(k - i, 0, 1)).toFixed(3);
        for (const e of fs) e.style.transform = `translate3d(0,${(-p * 70 * e.dataset.v).toFixed(1)}vh,0)`;
        const d = clamp((p - 0.7) / 0.3, 0, 1) * 1.9;
        if (d <= 0 && !wipeOn) return;
        wipeOn = d > 0;
        for (const c of cells) {
          const a = clamp((d - c.d * 0.8) / 0.45, 0, 1), b = clamp((d - c.d * 0.8 - 0.3) / 0.35, 0, 1);
          c.e.style.transform = `scale(${(ioCubic(a) * 1.02).toFixed(3)})`;
          c.e.style.borderRadius = `${(6 * (1 - b)).toFixed(1)}px`;
          c.i.style.opacity = b.toFixed(3);
        }
      }
    });
  }

  // ---------- Работы: вступление ----------
  const feats = C.cases.filter((c) => c.featured);
  const wiN = $('#wi-n'), wiAll = $('#wi-all');
  if (wiN) wiN.textContent = feats.length;
  if (wiAll) wiAll.textContent = C.cases.length;
  if (!RM) gsap.from('.wi-line>span', { yPercent: 108, duration: 1.6, ease: 'expo.out', scrollTrigger: { trigger: '.work-intro', start: 'top 72%' } });

  // ---------- Окно с живым сайтом ----------
  const live = $('#live'), liveIn = $('.live-in'), liveFrame = $('#live-frame');
  let liveOpen = false, lastFocus = null;
  function openLive(c, y = 0) {
    if (liveOpen) return;
    liveOpen = true; lastFocus = document.activeElement;
    $('#live-t').textContent = c.title;
    $('#live-f').textContent = `${c.field}, ${c.city}`;
    $('#live-ext').href = c.path;
    liveFrame.title = `Сайт ${c.title}`;
    liveFrame.onload = () => { try { liveFrame.contentWindow.scrollTo({ top: y, behavior: 'instant' }); } catch (e) { /* другой домен */ } };
    liveFrame.src = c.path;
    live.hidden = false;
    if (lenis) lenis.stop();
    root.style.overflow = 'hidden';
    gsap.fromTo(liveIn, { clipPath: 'inset(8% 6% 8% 6% round 18px)', opacity: 0.2 }, { clipPath: 'inset(0% 0% 0% 0% round 18px)', opacity: 1, duration: 1, ease: 'expo.out' });
    gsap.fromTo(live, { backgroundColor: 'rgba(0,0,0,0)' }, { backgroundColor: 'rgba(0,0,0,.72)', duration: 0.6 });
    $('#live-x').focus();
  }
  function closeLive() {
    if (!liveOpen) return;
    liveOpen = false;
    gsap.to(liveIn, { clipPath: 'inset(6% 5% 6% 5% round 18px)', opacity: 0, duration: 0.45, ease: 'power2.in', onComplete() {
      live.hidden = true; liveFrame.src = 'about:blank'; gsap.set(liveIn, { clearProps: 'all' });
    } });
    if (lenis) lenis.start();
    root.style.overflow = '';
    if (lastFocus) lastFocus.focus({ preventScroll: true });
  }
  $('#live-x').addEventListener('click', closeLive);
  live.addEventListener('click', (e) => { if (e.target === live) closeLive(); });
  addEventListener('keydown', (e) => { if (e.key === 'Escape') closeLive(); });

  // путешествие по работам (js/journey.js) открывает живой сайт через это окно
  window.PENUMBRA_UI = { openLive };

  // ---------- Индекс ----------
  const list = $('#ix-list');
  if (list) {
    $('#ix-n').textContent = C.cases.length;
    list.innerHTML = C.cases.map((c, i) => `
      <li><button class="ix-row" type="button" data-i="${i}">
        <span class="ix-t">${c.title}</span><span class="ix-f">${c.field}</span><span class="ix-c">${c.city}</span><span class="ix-go">Открыть сайт</span>
      </button></li>`).join('');
    $$('.ix-row', list).forEach((b) => b.addEventListener('click', () => openLive(C.cases[+b.dataset.i])));
    // превью летит за курсором
    const peek = $('#peek'), img = $('#peek-img');
    const pk = { x: 0, y: 0, tx: 0, ty: 0, vx: 0, on: false };
    list.addEventListener('pointermove', (e) => { pk.tx = e.clientX; pk.ty = e.clientY; });
    $$('.ix-row', list).forEach((b) => b.addEventListener('pointerenter', (e) => {
      if (e.pointerType === 'touch') return;
      const c = C.cases[+b.dataset.i];
      const src = `img/cases/${c.slug}.webp`;
      if (!img.src.endsWith(src)) img.src = src;
      if (!pk.on) { pk.x = pk.tx = e.clientX; pk.y = pk.ty = e.clientY; }
      pk.on = true; peek.classList.add('on');
    }));
    list.addEventListener('pointerleave', () => { pk.on = false; peek.classList.remove('on'); });
    gsap.ticker.add(() => {
      if (!pk.on && !peek.classList.contains('on')) return;
      const nx = lerp(pk.x, pk.tx, 0.14), ny = lerp(pk.y, pk.ty, 0.14);
      pk.vx = lerp(pk.vx, nx - pk.x, 0.2); pk.x = nx; pk.y = ny;
      const w = peek.offsetWidth, h = peek.offsetHeight;
      peek.style.left = (pk.x - w * 0.5) + 'px'; peek.style.top = (pk.y - h - 24) + 'px';
      peek.style.rotate = clamp(pk.vx * 0.5, -10, 10).toFixed(2) + 'deg';
    });
    if (!RM) gsap.from('.ix-row', { yPercent: 40, opacity: 0, duration: 1.1, ease: 'expo.out', stagger: 0.05, scrollTrigger: { trigger: list, start: 'top 82%' } });
  }

  // ---------- Студия: под курсором фото собирается из плиток наших работ ----------
  $$('[data-tiles]').forEach((ph) => {
    const COLS = 8, ROWS = 11, src = ph.dataset.src;
    const g = document.createElement('div'); g.className = 'st-tiles';
    g.style.gridTemplateColumns = `repeat(${COLS},1fr)`; g.style.gridTemplateRows = `repeat(${ROWS},1fr)`;
    const cs = [];
    for (let r = 0; r < ROWS; r++) for (let c = 0; c < COLS; c++) {
      const e = document.createElement('i'); e.className = 'sc';
      const n = pick();
      e.style.backgroundImage = `url(${src}),url(img/atlas.webp)`;
      e.style.backgroundSize = `${COLS * 100}% ${ROWS * 100}%,1600% 1600%`;
      e.style.backgroundPosition = `${(c / (COLS - 1) * 100).toFixed(3)}% ${(r / (ROWS - 1) * 100).toFixed(3)}%,${((n % 16) / 15 * 100).toFixed(3)}% ${(((n / 16) | 0) / 15 * 100).toFixed(3)}%`;
      g.appendChild(e); cs.push({ e, c, r, t: 0 });
    }
    ph.appendChild(g);
    const light = (cell, ms) => { cell.e.classList.add('on'); clearTimeout(cell.t); cell.t = setTimeout(() => cell.e.classList.remove('on'), ms); };
    ph.addEventListener('pointermove', (e) => {
      if (e.pointerType === 'touch') return;
      const b = ph.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width * COLS, y = (e.clientY - b.top) / b.height * ROWS;
      for (const cell of cs) {
        const d = Math.hypot(cell.c + 0.5 - x, cell.r + 0.5 - y);
        if (d < 1.9) light(cell, 450 + (1.9 - d) * 380);
      }
    });
    // касание или клик: волна по всему фото
    ph.addEventListener('click', (e) => {
      const b = ph.getBoundingClientRect();
      const x = (e.clientX - b.left) / b.width * COLS, y = (e.clientY - b.top) / b.height * ROWS;
      for (const cell of cs) {
        const d = Math.hypot(cell.c + 0.5 - x, cell.r + 0.5 - y);
        setTimeout(() => light(cell, 1600), d * 55);
      }
    });
  });
  if (!RM) $$('.st-p[data-par]').forEach((p) => {
    gsap.fromTo(p, { yPercent: -parseFloat(p.dataset.par) * 100 }, { yPercent: parseFloat(p.dataset.par) * 100, ease: 'none', scrollTrigger: { trigger: '.studio', start: 'top bottom', end: 'bottom top', scrub: true } });
  });

  // ---------- Подход: горизонтальная лента, плитки собираются по шагам ----------
  const track = $('#ap-track'), fill = $('#ap-fill');
  const icoT = $$('#ap-ico i').map((e) => tile(e, pick()));
  // у каждого шага своя мозаика: фрагменты → каркас → почти собрано → цельный сайт
  const apCards = $$('.ap-card');
  const plan = { 1: [3, 9, 14], 2: [2, 7], 3: [0, 1, 2, 4, 6, 7, 8, 9, 11, 13, 14], 4: null };
  apCards.forEach((card) => {
    const k = +card.dataset.step, art = $('.ap-art', card), on = plan[k];
    for (let i = 0; i < 18; i++) {
      const e = document.createElement('i');
      const filled = on === null || on.includes(i);
      e.className = filled ? 't' : (k === 1 ? 'e' : 'w');
      if (filled) tile(e, pick());
      const r = (i / 6) | 0, c = i % 6;
      e.style.setProperty('--d', ((c + r) * 0.045 + Math.random() * 0.08).toFixed(3) + 's');
      art.appendChild(e);
    }
  });
  let apActive = -1;
  function stepOn(a) {
    if (a === apActive) return;
    apActive = a;
    apCards.forEach((c, i) => { c.classList.toggle('on', i === a); c.classList.toggle('seen', i < a); });
  }
  if (track && !RM) {
    const mm = gsap.matchMedia();
    mm.add('(min-width: 821px)', () => {
      // короткие паузы в начале и в конце, чтобы первая и последняя карточки успели прочитаться
      const travel = () => track.scrollWidth - innerWidth + parseFloat(getComputedStyle(track).paddingLeft) * 2;
      const st = ScrollTrigger.create({ trigger: '.approach', start: 'top top', end: 'bottom bottom', scrub: true, invalidateOnRefresh: true,
        onUpdate(self) {
          const q = ioCubic(clamp((self.progress - 0.1) / 0.8, 0, 1));
          gsap.set(track, { x: -travel() * q });
          phase(self.progress);
          stepOn(Math.min(3, Math.round(q * 3)));
        } });
      return () => { st.kill(); gsap.set(track, { x: 0 }); };
    });
    mm.add('(max-width: 820px)', () => {
      const st = ScrollTrigger.create({ trigger: '.approach', start: 'top 60%', end: 'bottom 60%', scrub: true, onUpdate(self) { phase(self.progress); stepOn(Math.min(3, Math.floor(self.progress * 4))); } });
      return () => st.kill();
    });
  }
  function phase(p) {
    icoT.forEach((e, i) => e.classList.toggle('on', p > 0.06 + i * 0.25));
    if (fill) fill.style.width = (p * 100).toFixed(2) + '%';
  }

  // ---------- Финал ----------
  const acts = $('#ct-actions');
  if (acts) {
    const ok = C.contacts.filter((c) => c.href);
    acts.innerHTML = ok.length
      ? ok.map((c, i) => `<a class="ct-btn${i === 0 ? ' main' : ''}" href="${c.href}" target="_blank" rel="noopener">${c.label}</a>`).join('')
      : C.contacts.map((c, i) => `<a class="ct-btn${i === 0 ? ' main' : ''}" href="#contact" data-todo>${c.label}</a>`).join('');
    // заглушка: пока ссылок нет, кнопка честно говорит об этом
    $$('[data-todo]', acts).forEach((a) => a.addEventListener('click', (e) => {
      e.preventDefault();
      if (a.dataset.busy) return;
      const t = a.textContent; a.dataset.busy = 1;
      a.textContent = 'Ссылка появится совсем скоро';
      setTimeout(() => { a.textContent = t; delete a.dataset.busy; }, 2200);
    }));
  }
  // за курсором остаётся след из плиток наших работ
  const trail = $('#ct-trail'), ct = $('.contact');
  if (trail && ct) {
    const pool = Array.from({ length: 18 }, () => { const e = document.createElement('i'); e.className = 'ct-t'; trail.appendChild(e); return e; });
    let pi = 0, lx = -1e3, ly = -1e3;
    if (!RM) ct.addEventListener('pointermove', (e) => {
      const r = ct.getBoundingClientRect(), x = e.clientX - r.left, y = e.clientY - r.top;
      if (Math.hypot(x - lx, y - ly) < 70) return;
      lx = x; ly = y;
      const t = tile(pool[pi++ % pool.length], pick());
      gsap.killTweensOf(t);
      gsap.set(t, { x, y, rotate: (Math.random() - 0.5) * 16 });
      gsap.timeline()
        .fromTo(t, { scale: 0.2, opacity: 1 }, { scale: 1, duration: 0.5, ease: 'expo.out' })
        .to(t, { scale: 0.6, opacity: 0, duration: 0.7, ease: 'power2.in' }, 0.35);
    });
    if (!RM) gsap.from('.ct-word', { yPercent: 40, ease: 'none', scrollTrigger: { trigger: ct, start: 'top bottom', end: 'bottom bottom', scrub: true } });
  }

  addEventListener('load', () => ScrollTrigger.refresh());
  if (document.fonts) document.fonts.ready.then(() => ScrollTrigger.refresh());
})();
