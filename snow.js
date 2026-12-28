/* SUB.J 겨울 눈 효과
   첫 화면에 눈이 내리고, 제목·버튼·메뉴·행사 사진 위에 쌓입니다.
   마우스나 손가락으로 문지르면 치워지고, 잠시 뒤 다시 쌓입니다.
   12~2월에만 자동으로 켜집니다. (미리보기에서는 data-always 로 항상 켬) */
(() => {
  const tag = document.currentScript;
  const month = new Date().getMonth() + 1;
  if (![12, 1, 2].includes(month) && !tag.hasAttribute('data-always')) return;

  const hero = document.querySelector('.hero');
  const pill = document.querySelector('.pill');
  if (!hero || !pill) return;

  const still = matchMedia('(prefers-reduced-motion:reduce)').matches;
  const LEVELS = { low: { flakes: .5, pile: .6, fill: 60 }, mid: { flakes: 1, pile: 1, fill: 38 }, high: { flakes: 2.3, pile: 1.45, fill: 20 } };
  let level = LEVELS.mid, on = true;

  const css = document.createElement('style');
  css.textContent = '.snow{position:absolute;inset:0;width:100%;height:100%;pointer-events:none}.snow-back{z-index:2}.snow-front{z-index:6}.pill{position:relative}.pill .snow-pill{position:absolute;inset:auto;left:0;top:-14px;pointer-events:none}.hero{touch-action:pan-y}';
  document.head.append(css);

  const layer = (cls, parent) => {
    const c = document.createElement('canvas');
    c.className = cls; c.setAttribute('aria-hidden', 'true');
    parent.append(c);
    return c;
  };
  const back = layer('snow snow-back', hero), front = layer('snow snow-front', hero), cap = layer('snow-pill', pill);
  const bx = back.getContext('2d'), fx = front.getContext('2d'), px = cap.getContext('2d');
  const STEP = 2;
  let W = 0, H = 0, dpr = 1, small = false;

  /* ---------- 눈이 쌓이는 면 ----------
     base: 면의 윗선, max: 최대로 쌓이는 높이, h: 지금 높이 (모두 STEP px 칸 단위) */
  const wave = (i, seed) => .8 + .13 * Math.sin(i * .043 + seed) + .07 * Math.sin(i * .117 + seed * 2.3);
  let seedNo = 0;
  function surface(el, base, max, kind) {
    const n = base.length, seed = ++seedNo * 1.7;
    const s = { el, kind, base, n, max: new Float32Array(n), h: new Float32Array(n), wait: new Float32Array(n), runs: [] };
    // 윗선이 끊기는 곳마다 덩어리를 나누고, 덩어리 끝은 둥글게 낮춤
    let a = 0;
    for (let i = 1; i <= n; i++) {
      if (i < n && Math.abs(base[i] - base[i - 1]) < 4 && isFinite(base[i])) continue;
      const len = i - a;
      // 글자의 아주 좁은 틈에는 쌓지 않음 (점처럼 지저분해 보임)
      if (isFinite(base[a]) && len * STEP > (kind === 'text' ? (small ? 5 : 10) : 4)) {
        const top = Math.min(max, len * STEP * .3), edge = Math.min(len / 2, top * 1.1 / STEP + 1);
        for (let k = a; k < i; k++) {
          const e = Math.min(1, (Math.min(k - a, i - 1 - k) + .3) / edge);
          s.max[k] = top * wave(k, seed) * Math.sqrt(1 - (1 - e) * (1 - e));
        }
        s.runs.push([a, i]);
      }
      a = i;
    }
    return s;
  }
  function boxBase(w, r) {
    const n = Math.floor(w / STEP) + 1, b = new Float32Array(n).fill(NaN);
    for (let i = 0; i < n; i++) {
      const x = i * STEP, d = Math.max(0, r - Math.min(x, w - x));
      const y = r - Math.sqrt(Math.max(0, r * r - d * d));
      if (y < r * .42) b[i] = y;
    }
    return b;
  }
  // 제목: 글자를 한 자씩 그려 보고 각 칸의 맨 윗점을 찾음
  function textBase(el) {
    const R = el.getBoundingClientRect(), w = Math.ceil(R.width), hgt = Math.ceil(R.height);
    const c = document.createElement('canvas'); c.width = w; c.height = hgt;
    const g = c.getContext('2d', { willReadFrequently: true });
    const walk = document.createTreeWalker(el, NodeFilter.SHOW_TEXT), range = document.createRange(), lines = [];
    for (let t; (t = walk.nextNode());) {
      const cs = getComputedStyle(t.parentElement);
      const wide = parseFloat(cs.fontStretch) >= 120 ? 'expanded ' : '';
      for (let i = 0; i < t.length; i++) {
        const ch = t.data[i];
        if (!ch.trim()) continue;
        range.setStart(t, i); range.setEnd(t, i + 1);
        const q = range.getBoundingClientRect(), mid = q.top + q.height / 2;
        let L = lines.find(l => Math.abs(l.mid - mid) < q.height * .4);
        if (!L) lines.push(L = { mid, chars: [] });
        L.chars.push({ ch: cs.textTransform === 'uppercase' ? ch.toUpperCase() : ch, x: q.left - R.left, y: q.top - R.top, font: cs.fontWeight + ' ' + wide + cs.fontSize + ' ' + cs.fontFamily });
      }
    }
    return lines.map(L => {
      g.clearRect(0, 0, w, hgt);
      for (const k of L.chars) { g.font = k.font; g.fillText(k.ch, k.x, k.y + g.measureText(k.ch).fontBoundingBoxAscent); }
      const d = g.getImageData(0, 0, w, hgt).data, n = Math.floor(w / STEP), b = new Float32Array(n).fill(NaN);
      for (let i = 0; i < n; i++) for (let y = 0; y < hgt; y++) if (d[(y * w + i * STEP) * 4 + 3] > 130) { b[i] = y; break; }
      return b;
    });
  }

  let items = [], pillS = null;
  function build(fill) {
    const r = hero.getBoundingClientRect();
    W = r.width; H = r.height; small = W < 760; dpr = Math.min(2, devicePixelRatio || 1);
    for (const c of [back, front]) { c.width = W * dpr; c.height = H * dpr; }
    const p = level.pile; seedNo = 0;
    items = [];
    const cards = [...hero.querySelectorAll('.ev')], half = cards.length / 2, made = [];
    cards.forEach((el, i) => {
      // 사진 줄은 같은 카드가 두 벌이라 눈도 함께 씀 (한 바퀴 돌 때 튀지 않게)
      const s = made[i % half] || (made[i % half] = surface(el, boxBase(el.offsetWidth, small ? 16 : 24), (small ? 8 : 20) * p, 'card'));
      if (el.offsetWidth) items.push({ el, s });
    });
    hero.querySelectorAll('.hero-actions .btn').forEach(el => items.push({ el, s: surface(el, boxBase(el.offsetWidth, el.offsetHeight / 2), 10 * p, 'btn') }));
    const h1 = hero.querySelector('h1');
    textBase(h1).forEach(b => items.push({ el: h1, s: surface(h1, b, (small ? 4 : 7.5) * p, 'text') }));
    const ground = new Float32Array(Math.floor(W / STEP) + 2).fill(H);
    items.push({ el: hero, s: surface(hero, ground, (small ? 11 : 20) * p, 'ground') });
    const pw = pill.offsetWidth;
    cap.width = pw * dpr; cap.height = 40 * dpr; cap.style.width = pw + 'px'; cap.style.height = '40px';
    pillS = surface(pill, boxBase(pw, pill.offsetHeight / 2), Math.min(11, 9 * p), 'pill');
    all().forEach(s => s.max.forEach((m, i) => s.h[i] = m * fill));
    makeFlakes();
  }
  const all = () => pillS ? [...new Set(items.map(i => i.s)), pillS] : [];

  /* ---------- 내리는 눈 ---------- */
  let flakes = [], dust = [];
  function makeFlakes() {
    const n = still ? 0 : Math.round(Math.min(170, W * H / 8500) * level.flakes);
    flakes = Array.from({ length: n }, (_, i) => {
      const near = i % 12 === 0, z = near ? 1 : Math.random() * .75;
      return { near, x: Math.random() * W, y: Math.random() * H, r: near ? 2.6 + Math.random() * 2 : .7 + z * 1.9, v: near ? 78 : 20 + z * 42, a: near ? .5 : .3 + z * .6, s: Math.random() * 6.28, w: 6 + Math.random() * 14 };
    });
  }

  /* ---------- 치우기 ---------- */
  const mouse = { x: -999, y: -999 };
  let last = null;
  function sweepOne(s, ox, oy, a, b, rad) {
    const x0 = Math.max(0, Math.floor((Math.min(a.x, b.x) - rad - ox) / STEP)), x1 = Math.min(s.n - 1, Math.ceil((Math.max(a.x, b.x) + rad - ox) / STEP));
    if (x1 < x0) return;
    const dx = b.x - a.x, dy = b.y - a.y, L = dx * dx + dy * dy || 1;
    let moved = 0;
    for (let i = x0; i <= x1; i++) {
      if (s.h[i] < .3) continue;
      const x = ox + i * STEP, y = oy + s.base[i] - s.h[i] / 2;
      const t = Math.max(0, Math.min(1, ((x - a.x) * dx + (y - a.y) * dy) / L));
      if (Math.hypot(x - a.x - dx * t, y - a.y - dy * t) > rad) continue;
      const vol = s.h[i];
      moved += vol; s.h[i] = 0; s.wait[i] = 3 + Math.random() * 2;
      if (!still && dust.length < 420 && Math.random() < Math.min(.9, vol * .09)) {
        const pow = Math.min(9, Math.hypot(dx, dy) * .35);
        dust.push({ x, y: y - Math.random() * vol / 2, vx: dx * 5 * Math.random() + (Math.random() - .5) * 90, vy: dy * 3 - 40 - pow * 14 * Math.random(), r: .8 + Math.random() * 2.4, t: 0, life: .7 + Math.random() * .8, pill: s === pillS });
      }
    }
    // 밀린 눈 일부는 움직인 방향 앞쪽에 쌓임
    if (moved && Math.abs(dx) > 1) {
      const dir = Math.sign(dx), from = dir > 0 ? x1 + 1 : x0 - 1, share = moved * .3 / 14;
      for (let k = 0; k < 14; k++) {
        const i = from + k * dir;
        if (i < 0 || i >= s.n || !s.max[i]) break;
        s.h[i] = Math.min(s.max[i] * 1.5, s.h[i] + share * (1 - k / 14) * 2);
      }
    }
  }
  function sweep(cx, cy, touch) {
    const now = performance.now();
    const from = last && now - last.t < 120 ? last : { x: cx, y: cy };
    const rad = touch ? 28 : 32, hr = hero.getBoundingClientRect();
    if (on && pillS) {
      const seen = new Set();
      for (const { el, s } of items) {
        const r = el === hero ? hr : el.getBoundingClientRect();
        if (r.right < 0 || r.left > innerWidth || (seen.has(s) && s.kind !== 'card')) continue;
        seen.add(s);
        sweepOne(s, r.left, r.top, from, { x: cx, y: cy }, rad);
      }
      const r = pill.getBoundingClientRect();
      sweepOne(pillS, r.left, r.top, from, { x: cx, y: cy }, rad);
      for (const d of dust) if (!d.t && !d.set) { d.x -= hr.left; d.y -= hr.top; d.set = 1; }
    }
    last = { x: cx, y: cy, t: now };
    mouse.x = cx - hr.left; mouse.y = cy - hr.top;
  }
  addEventListener('pointermove', e => { if (e.pointerType !== 'touch') sweep(e.clientX, e.clientY); }, { passive: true });
  for (const type of ['touchstart', 'touchmove']) addEventListener(type, e => { const t = e.touches[0]; if (type === 'touchstart') last = null; sweep(t.clientX, t.clientY, true); }, { passive: true });
  addEventListener('touchend', () => { mouse.x = -999; }, { passive: true });

  /* ---------- 그리기 ---------- */
  function drawPile(g, s, ox, oy) {
    for (const [a, b] of s.runs) {
      let i = a;
      while (i < b) {
        while (i < b && s.h[i] < .4) i++;
        const p = i;
        while (i < b && s.h[i] >= .4) i++;
        if (i - p < 2) continue;
        const lip = k => s.kind === 'ground' ? 0 : Math.min(3, s.h[k] * .22) * (1 + .5 * Math.sin(k * .21));
        const shape = f => {
          g.beginPath();
          g.moveTo(ox + p * STEP - 1, oy + s.base[p] + .5);
          for (let k = p; k < i; k++) g.lineTo(ox + k * STEP, oy + s.base[k] - s.h[k] * f);
          g.lineTo(ox + (i - 1) * STEP + 1, oy + s.base[i - 1] + .5);
          for (let k = i - 1; k >= p; k--) g.lineTo(ox + k * STEP, oy + s.base[k] + lip(k));
          g.closePath(); g.fill();
        };
        // 눈 아래로 떨어지는 그림자: 흰 제목 글자와 눈을 분리함
        if (s.kind !== 'ground') {
          const text = s.kind === 'text', deep = text ? (small ? 4 : 7) : 6;
          g.fillStyle = text ? 'rgba(16,38,70,.105)' : 'rgba(14,30,52,.05)';
          for (let d = 1; d <= deep; d += text && small ? .5 : .75) {
            g.beginPath();
            g.moveTo(ox + p * STEP, oy + s.base[p]);
            for (let k = p; k < i; k++) g.lineTo(ox + k * STEP, oy + s.base[k] + lip(k) + d * Math.min(1, s.h[k] / 3));
            for (let k = i - 1; k >= p; k--) g.lineTo(ox + k * STEP, oy + s.base[k] - s.h[k] * .3);
            g.closePath(); g.fill();
          }
        }
        g.fillStyle = '#FBFDFF'; shape(1);
        g.fillStyle = s.kind === 'text' ? '#A6C0D6' : '#CDDAE4'; shape(s.kind === 'text' ? .22 : .2);
      }
    }
  }
  function grow(s, dt) {
    if (still) return;
    for (let i = 0; i < s.n; i++) {
      const m = s.max[i];
      if (!m) continue;
      if (s.wait[i] > 0) { s.wait[i] -= dt; continue; }
      if (s.h[i] < m) s.h[i] = Math.min(m, s.h[i] + m / level.fill * dt * (.6 + Math.random() * .8));
      else s.h[i] += (m - s.h[i]) * Math.min(1, dt * .5);
    }
    // 가파른 턱은 옆으로 흘러내려 부드러워짐
    for (const [a, b] of s.runs) for (let i = a + 1; i < b; i++) {
      const d = s.h[i] - s.h[i - 1];
      if (Math.abs(d) > 2.2) { const q = d * Math.min(.25, dt * 5); s.h[i] -= q; s.h[i - 1] += q; }
    }
  }
  const dot = (g, x, y, r) => { g.beginPath(); g.arc(x, y, r, 0, 6.283); g.fill(); };

  let prev = performance.now(), clock = 0;
  function frame(now) {
    const dt = Math.min(.05, (now - prev) / 1000); prev = now;
    if (on) step(dt);
    requestAnimationFrame(frame);
  }
  function step(dt) {
    clock += dt;
    for (const s of all()) grow(s, dt);
    px.setTransform(dpr, 0, 0, dpr, 0, 0);
    px.clearRect(0, 0, cap.width, cap.height);
    drawPile(px, pillS, 0, 14);

    const hr = hero.getBoundingClientRect();
    if (hr.bottom < 0) { dust.length = 0; return; }
    bx.setTransform(dpr, 0, 0, dpr, 0, 0); fx.setTransform(dpr, 0, 0, dpr, 0, 0);
    bx.clearRect(0, 0, W, H); fx.clearRect(0, 0, W, H);

    // 사진 줄의 눈: 사진과 똑같이 양 끝을 흐리게
    for (const { el, s } of items) {
      if (s.kind !== 'card') continue;
      const r = el.getBoundingClientRect();
      if (r.right > 0 && r.left < innerWidth) drawPile(fx, s, r.left - hr.left, r.top - hr.top);
    }
    if (!small) {
      fx.globalCompositeOperation = 'destination-out';
      for (const [x0, x1] of [[0, W * .03], [W, W * .94]]) {
        const g = fx.createLinearGradient(x0, 0, x1, 0);
        g.addColorStop(0, '#000'); g.addColorStop(1, 'transparent');
        fx.fillStyle = g; fx.fillRect(Math.min(x0, x1), 0, Math.abs(x1 - x0), H);
      }
      fx.globalCompositeOperation = 'source-over';
    }
    for (const { el, s } of items) {
      if (s.kind === 'card') continue;
      const r = el === hero ? hr : el.getBoundingClientRect();
      drawPile(fx, s, r.left - hr.left, r.top - hr.top);
    }

    // 눈송이: 마우스 가까이 오면 조명을 받은 듯 노랗게
    const wind = Math.sin(clock * .23) * 10;
    for (const f of flakes) {
      f.y += f.v * dt; f.x += (Math.sin(clock * .8 + f.s) * f.w + wind) * dt;
      if (f.y > H + 6) { f.y = -6; f.x = Math.random() * W; }
      if (f.x < -8) f.x = W + 6; else if (f.x > W + 8) f.x = -6;
      const g = f.near ? fx : bx, lit = Math.max(0, 1 - Math.hypot(f.x - mouse.x, f.y - mouse.y) / 190);
      g.globalAlpha = Math.min(1, f.a + lit * .4);
      g.fillStyle = lit > .05 ? `rgb(${245 + lit * 10},${249 - lit * 39},${252 - lit * 189})` : '#F5F9FC';
      dot(g, f.x, f.y, f.r);
    }
    // 치울 때 날리는 눈가루
    fx.fillStyle = '#F5F9FC';
    dust = dust.filter(d => (d.t += dt) < d.life);
    for (const d of dust) {
      d.vy += 420 * dt; d.vx *= 1 - 1.6 * dt; d.x += d.vx * dt; d.y += d.vy * dt;
      fx.globalAlpha = 1 - d.t / d.life;
      dot(fx, d.x, d.y, d.r);
    }
    fx.globalAlpha = bx.globalAlpha = 1;
  }

  const wipe = () => { for (const c of [back, front, cap]) c.getContext('2d').clearRect(0, 0, c.width, c.height); };
  let timer, seenW = innerWidth;
  // 휴대폰은 주소창이 접힐 때도 크기 신호가 오므로, 폭이 바뀔 때만 다시 만듦
  addEventListener('resize', () => { if (innerWidth === seenW && small) return; seenW = innerWidth; clearTimeout(timer); timer = setTimeout(() => build(.75), 150); });

  window.SubjSnow = {
    level(name) { level = LEVELS[name] || level; dust = []; build(.75); },
    fill() { all().forEach(s => { s.wait.fill(0); s.h.set(s.max); }); },
    toggle(v) { on = v; if (!on) { dust = []; wipe(); } }
  };
  const start = () => { build(.75); prev = performance.now(); requestAnimationFrame(frame); };
  (document.fonts ? Promise.race([document.fonts.ready, new Promise(r => setTimeout(r, 2500))]) : Promise.resolve()).then(start);
})();
