/* 可以點的車：整台車 → 點零件 → 鏡頭靠近、零件發光跳出來 → 轉到填選項。
   圖都是事先算好的（Blender），這裡只負責疊圖和動畫。
   carStage(root, { base, parts, href, onChange, car, year })
     base   圖檔資料夾，例 'assets/car/'
     parts  [{ id, n 名稱, d 說明, o 選項 }]，跟線上詢價用同一份
     href   picks => LINE 連結
     onChange picks => 選的零件有變（picks：[{ id, o }]），會在換 LINE 連結之前先叫
     回傳 { set(picks) 外面的清單改了，車上跟著改；refresh() 訊息改了，換掉 LINE 連結 }
     car / year 車款、年份輸入框，給了就兩邊一起改 */
function carStage(root, opt) {
  const EN = document.documentElement.lang === 'en', T = window.kqT;   // 英文版：畫面上換成英文，對零件還是照中文代號
  const VIEWS = [
    // 看得到的範圍：中心 x、中心 y、要露出來的寬、高（占整張圖的比例）
    { k: 'front', n: '車頭', c: [.482, .505], s: [.9, .84] },
    { k: 'right', n: '右邊', c: [.518, .505], s: [.9, .84] },
    { k: 'rear', n: '車尾', c: [.52, .51], s: [.92, .84] },
    { k: 'bay', n: '引擎室', c: [.52, .56], s: [.66, .8] },
    { k: 'cabin', n: '車內', c: [.53, .57], s: [.84, .86] },
  ];
  const POP = 1200;                // 零件拉出來要多久（毫秒）
  const RATIO = .625, SEAT = .2;   // SEAT：進度到這裡，零件剛好還貼在車上
  const still = matchMedia('(prefers-reduced-motion: reduce)');
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const seg = (p, a, b) => Math.min(1, Math.max(0, (p - a) / (b - a)));
  const mix = (a, b, t) => a + (b - a) * t;
  const soft = t => t * t * (3 - 2 * t);                 // 慢起慢停
  const start = t => t * t * (2 - t);                    // 只有慢起
  const out = t => 1 - (1 - t) ** 3;
  const pop = t => soft(1 - (1 - t) ** 1.7);             // 跳出來：慢起、滑一段、輕輕停
  const calm = t => .5 - Math.cos(Math.PI * t) / 2;
  const info = id => opt.parts.find(p => p.id === id);
  const nameOf = q => (EN ? q.e.n : q.n), optOf = (q, o) => (EN ? q.e.o[o] : o);
  const label = (id, o) => EN ? info(id).e.full[o] || info(id).e.n : id === 'seat' ? (o === '後座' ? '後座椅' : o || '座椅') : /^(左|右|前|後)/.test(o || '') ? o + info(id).n : info(id).n;

  // 畫面
  const tabs = el('div', 'car-tabs'); tabs.setAttribute('role', 'group'); tabs.setAttribute('aria-label', T('看哪裡'));
  const stage = el('div', 'car-stage');
  const world = el('div', 'car-world'), film = el('canvas', 'car-film'), halo = el('img', 'car-halo'), dots = el('div', 'car-dots');
  let base = el('img', 'car-base'), spare = el('img', 'car-base');
  const dim = el('div', 'car-dim'), pool = el('div', 'car-pool');
  // 零件的圖準備兩份輪流用：換零件時先把下一個放好，才不會在動畫中間卡一下
  const kit = () => { const k = { hole: el('img', 'car-hole'), hero: el('div', 'car-hero'), glow: el('img', 'car-glow'), piece: el('img', 'car-piece') }; k.hero.append(k.glow, k.piece); return k; };
  let now = kit(), next = kit();
  const tip = el('div', 'car-tip'), hint = el('p', 'car-hint', T('點車上的零件'));
  const panel = el('div', 'car-panel'), inner = el('div', 'car-panel-in');
  const list = el('div', 'car-list'), bag = el('div', 'car-bag');
  for (const i of [base, spare, halo, now.hole, now.glow, now.piece, next.hole, next.glow, next.piece]) { i.alt = ''; i.draggable = false; }
  for (const i of [dots, tip, film]) i.setAttribute('aria-hidden', 'true');
  film.width = 1000; film.height = 625;
  world.append(film, spare, base, now.hole, next.hole, halo, el('div', 'car-edge'), dots);
  stage.append(world, dim, pool, now.hero, next.hero, tip, hint); panel.append(inner);
  const box = el('div', 'car-box'); box.append(tabs, stage, panel);
  root.classList.add('car3d'); root.append(box, list, bag);
  list.setAttribute('role', 'group'); list.setAttribute('aria-label', T('這個角度看得到的零件'));
  panel.setAttribute('role', 'region'); panel.setAttribute('aria-label', T('零件選項')); panel.inert = true;

  // 圖檔：同一張只抓一次
  const cache = new Map(), here = new Set();   // here：已經抓好的
  const load = name => {
    if (!cache.has(name)) {
      const i = new Image(); i.src = opt.base + name + '.webp';
      cache.set(name, i.decode().then(() => { here.add(name); return i; }, e => { cache.delete(name); throw e; }));
    }
    return cache.get(name);
  };
  const wait = (p, ms) => Promise.race([p, new Promise((_, no) => setTimeout(() => no(new Error('slow')), ms))]);

  let data, grid = {}, view = VIEWS[0], fit = null, cur = null, p = 0, busy = false, hot = null, from = null, fresh = false, pan = null, hold = false, want = null, swapping = false, leave = null, raf = 0, rest = 0, last = 0, closing = false, queue = null;
  const picks = [];   // { k 點到的是哪一個（換個角度看到同一扇門算同一個）, id, o }
  const keyOf = q => q.id === 'rim' ? 'rim' : q.id + q.o;
  let W = 0, H = 0, B = 1, over = false, room = 0, at = null, g = null;   // B：車那一層實際排多寬；room：選項左邊剩多寬

  // 鏡頭：左上角在哪、整張圖多寬
  // 選項開著的時候換零件，整台車縮到選項左邊那一塊，才不會被蓋住（k：縮了多少）
  const fitOf = v => {
    const size = w => Math.min(w / v.s[0], H / v.s[1] / RATIO), w = hold ? room : W, s = size(w);
    return { x: w / 2 - v.c[0] * s, y: H / 2 - v.c[1] * s * RATIO, s, k: size(W) / s };
  };
  const between = (a, b, t) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t), s: mix(a.s, b.s, t) });
  const move = (n, x, y, s) => { n.style.transform = `translate3d(${x.toFixed(2)}px,${y.toFixed(2)}px,0) scale(${s.toFixed(5)})`; };
  const aim = a => { at = a; move(world, a.x, a.y, a.s / B); };
  const wide = () => over;

  // 大小只在這裡量一次，動畫中間不再量
  function measure() {
    W = stage.clientWidth; H = stage.clientHeight; if (!W) return;
    over = getComputedStyle(panel).position === 'absolute'; room = over ? W - panel.offsetWidth - 24 : W;
    fit = fitOf(view); const wide1 = Math.round(Math.max(...VIEWS.map(v => Math.min(W / v.s[0], H / v.s[1] / RATIO))));
    if (wide1 !== B) { B = wide1; world.style.width = B + 'px'; world.style.height = B * RATIO + 'px'; }
    dots.style.setProperty('--d', B / fit.s);
    if (cur) { g = plan(cur); size(now, g); }
    draw();
  }
  // 這個零件：原本在哪、特寫靠多近、最後停在哪
  function plan(q) {
    const b = q.b, w = b[2] - b[0], h = (b[3] - b[1]) * RATIO, cx = (b[0] + b[2]) / 2, cy = (b[1] + b[3]) / 2 * RATIO;
    const aw = room * .7, ah = H * (over ? .62 : .64), S = Math.min(aw / w, ah / h);                   // 零件最後放多大
    const s = Math.min((over ? 3 : 2.6) * fit.s * fit.k, Math.max(1.25 * fit.s * fit.k, S * .72));      // 特寫靠多近
    const len = Math.hypot(q.a[0], q.a[1] * RATIO) || 1, dx = q.a[0] / len, dy = q.a[1] * RATIO / len, gap = Math.min(aw, ah) * .34;   // 跳出來離開原位多遠
    const hx = room / 2 + dx * gap * .42, hy = H / 2 + dy * gap * .42, tx = room / 2 - dx * gap * .58, ty = H / 2 - dy * gap * .58;
    return { w, h, cx, cy, S, hx, hy, near: { x: tx - cx * s, y: ty - cy * s, s } };
  }
  const camera = (g, p) => {   // 靠近時以零件為中心放大，路線才不會歪
    const u = soft(seg(p, 0, .72)), s = Math.exp(mix(Math.log(fit.s), Math.log(g.near.s), u));
    return { x: mix(fit.x + g.cx * fit.s, g.near.x + g.cx * g.near.s, u) - g.cx * s, y: mix(fit.y + g.cy * fit.s, g.near.y + g.cy * g.near.s, u) - g.cy * s, s };
  };
  const show = (n, o) => { n.style.opacity = o; };

  // p：0 整台車，1 零件跳出來、選項打開；關掉就是倒著走
  function draw() {
    if (!fit) return;
    if (!cur) { aim(fit); for (const n of [dim, pool, now.hero, now.hole]) show(n, 0); return; }
    let c = camera(g, p);
    if (pan) c = between(pan, c, soft(seg(p, SEAT, .8)));   // 從上一個零件的特寫直接移過來，不用先退回整台車
    aim(c);
    const lift = pop(seg(p, .24, 1)), s = Math.exp(mix(Math.log(c.s), Math.log(g.S), lift));
    const sway = Math.sin(last / 1300) * rest, x = mix(c.x + g.cx * c.s, g.hx, lift), y = mix(c.y + g.cy * c.s, g.hy, lift) + sway * 4;
    move(now.hero, x - g.w * s / 2, y - g.h * s / 2, s / g.S);
    show(now.hero, seg(p, .01, .08)); show(now.hole, seg(p, .12, .2));
    show(now.glow, (hold ? soft(seg(p, SEAT, .6)) : soft(seg(p, .04, .5))) * (1 - .22 * rest * calm(last / 2600 % 2)));
    show(dim, .74 * soft(seg(p, .26, .9))); show(pool, soft(seg(p, .3, .95)));
    move(pool, g.hx, g.hy, 1);
    const a = hold ? 1 : soft(seg(p, .56, .98)); if (over) { show(panel, a); panel.style.transform = `translate3d(${((1 - a) * 40).toFixed(1)}px,-50%,0)`; } else { panel.style.opacity = panel.style.transform = ''; show(inner, a); }
  }
  // 每一格：動畫往前走；停著的時候零件輕輕浮著
  let job = null;
  function tick(t) {
    const dt = Math.min(50, t - last); last = t;
    if (job) {
      job.t += dt; const u = Math.min(1, job.t / job.ms); p = mix(job.a, job.b, job.e(u));
      rest *= Math.exp(-dt / 90); if (u === 1) { p = job.b; const d = job.done; job = null; draw(); d(); }
    } else if (cur && p === 1 && !still.matches) rest += (1 - rest) * (1 - Math.exp(-dt / 700));
    draw(); raf = job || cur ? requestAnimationFrame(tick) : 0;
  }
  function run(to, ms, e = t => t) {
    if (still.matches) ms = 1;
    return new Promise(done => {
      job = { a: p, b: to, t: 0, ms: Math.max(1, ms * Math.abs(to - p)), e, done };
      if (!raf) { last = performance.now(); raf = requestAnimationFrame(tick); }
    });
  }
  const frame = () => new Promise(done => requestAnimationFrame(() => requestAnimationFrame(done)));

  // 點到哪一件（照事先算好的對照表；沒點準就找旁邊最近的）
  function hit(e) {
    if (!data || (!closing && (cur || busy))) return null;
    const r = world.getBoundingClientRect(), [gw, gh] = data.grid, map = grid[view.k];
    const x = (e.clientX - r.left) / r.width * gw, y = (e.clientY - r.top) / r.height * gh;
    const cell = (i, j) => i >= 0 && j >= 0 && i < gw && j < gh ? map[(j | 0) * gw + (i | 0)] : 0;
    let id = cell(x, y);
    const reach = (e.pointerType === 'mouse' ? 6 : 16) / r.width * gw;
    for (let d = 1; !id && d <= reach; d++) for (let a = 0; !id && a < 12; a++) id = cell(x + d * Math.cos(a * Math.PI / 6), y + d * Math.sin(a * Math.PI / 6));
    return id ? data.views[view.k].parts[id - 1] : null;
  }
  function hover(q) {
    if (q === hot) return; hot = q;
    stage.classList.toggle('on-part', !!q); halo.classList.toggle('on', !!q); tip.classList.toggle('on', !!q);
    for (const d of dots.children) d.classList.toggle('hot', !!q && d.dataset.k === q.k);
    if (!q) return;
    lay(halo, q); halo.src = opt.base + q.k + '.g.webp';
    tip.textContent = label(q.id, q.o);
    tip.style.left = fit.x + q.p[0] * fit.s + 'px'; tip.style.top = fit.y + q.p[1] * fit.s * RATIO + 'px';
    load(q.k).catch(() => {}); load(q.k + '.h').catch(() => {});
  }
  const lay = (n, q) => {   // 微光圖比零件大一圈
    const [a, b, c, d] = q.b, gx = (c - a) * q.g[0], gy = (d - b) * q.g[1];
    n.style.cssText = `left:${(a - gx) * 100}%;top:${(b - gy) * 100}%;width:${(c - a + 2 * gx) * 100}%;height:${(d - b + 2 * gy) * 100}%`;
  };

  const files = q => Promise.all([load(q.k), load(q.k + '.h'), load(q.k + '.g')]);
  // 零件那一層排多大：畫面變大變小（手機轉向）也要跟著重排
  const size = (k, G) => { k.hero.style.width = G.w * G.S + 'px'; k.hero.style.height = G.h * G.S + 'px'; };
  // 把零件的圖放進備用的那一份，等瀏覽器準備好再換上
  async function dressPart(q) {
    const k = next, h = q.h, G = plan(q);
    k.piece.src = opt.base + q.k + '.webp'; k.glow.src = opt.base + q.k + '.g.webp'; k.hole.src = opt.base + q.k + '.h.webp';
    k.glow.style.cssText = `left:${-q.g[0] * 100}%;top:${-q.g[1] * 100}%;width:${(1 + 2 * q.g[0]) * 100}%;height:${(1 + 2 * q.g[1]) * 100}%`;
    k.hole.style.cssText = `opacity:.004;left:${h[0] * 100}%;top:${h[1] * 100}%;width:${(h[2] - h[0]) * 100}%;height:${(h[3] - h[1]) * 100}%`;
    k.hero.style.opacity = .004; size(k, G);
    await Promise.all([k.piece, k.hole, k.glow].map(x => x.decode().catch(() => {}))); await frame();
  }
  function wear(q) {
    show(now.hero, 0); show(now.hole, 0); [now, next] = [next, now]; cur = q; g = plan(q); size(now, g); draw();
  }
  async function open(q, back2) {
    if (closing) { queue = [q, back2]; return; }   // 還在收上一個：記著，收好就開
    if (cur || busy) return;
    hover(null); busy = true; from = back2 || null; stage.classList.add('wait');
    lay(halo, q); halo.src = opt.base + q.k + '.g.webp'; halo.classList.add('on');
    if (![q.k, q.k + '.h', q.k + '.g'].every(n => here.has(n))) hush([]);
    try { await files(q); }
    catch (_) { stage.classList.remove('wait'); halo.classList.remove('on'); busy = false; hint.textContent = T('圖片沒載到，麻煩再點一次'); warm(); return; }
    stage.classList.remove('wait');
    await dressPart(q); p = 0; wear(q);
    let pick = picks.find(x => x.k === keyOf(q)); fresh = !pick;
    if (!pick) { pick = { k: keyOf(q), id: q.id, o: q.o || (info(q.id).o.includes('1 顆') ? '1 顆' : '') }; picks.push(pick); }
    fill(pick); changed();
    root.classList.add('is-open'); halo.classList.remove('on'); panel.inert = false; list.inert = true; tabs.inert = true;
    stage.scrollIntoView({ block: wide() ? 'nearest' : 'start', behavior: still.matches ? 'auto' : 'smooth' });
    inner.querySelector('h3').focus({ preventScroll: true });
    await run(1, POP);
    busy = false;
    warm(info(q.id).o.map(o => findPart(q.id, o)).filter(n => n && n !== q));
  }

  // 改選「前／後／左／右」或座位：原本的收回去，換對應的那一個跳出來；不在這個角度就先把車轉過去
  const keyIn = q => VIEWS.find(v => data.views[v.k].parts.includes(q));
  const findPart = (id, o) => {
    const order = [view, ...VIEWS.filter(v => v !== view)];
    for (const v of order) { const q = data.views[v.k].parts.find(x => x.id === id && x.o && x.o === o); if (q) return q; }
    return null;
  };
  async function swap(q) {
    want = q; if (swapping || !cur) return;
    swapping = busy = hold = true; measure();
    while (want && want !== cur && leave === null) {
      const n = want, v = keyIn(n);
      hush(v === view ? [] : legsTo(v).map(l => l[0] + '.b'));
      try { await files(n); if (v !== view) await load(v.k); } catch (_) { break; }
      await Promise.all([run(SEAT, 1050, calm), dressPart(n)]);
      if (v === view) { pan = at; wear(n); await run(1, POP * 1.12, start); pan = null; }
      else {
        const a = at; cur = null; show(now.hero, 0); show(now.hole, 0); show(dim, 0); show(pool, 0);
        await travel(v, a, () => camera(plan(n), SEAT)); p = SEAT; wear(n); await run(1, POP, start);
      }
    }
    swapping = busy = hold = false; want = null; measure(); warm();
    if (leave !== null) { const k = leave; leave = null; close(k); }
  }
  async function close(keep) {
    if (swapping) { leave = keep; return; }   // 等車子停好再關
    if (!cur || closing) return;
    if (!keep && fresh) { const i = picks.findIndex(x => x.k === keyOf(cur)); if (i >= 0) picks.splice(i, 1); }   // 只是看看就關掉，不算選

    busy = closing = true; panel.inert = true; list.inert = false; root.classList.remove('is-open'); changed();
    await run(0, 1150);
    cur = null; draw(); busy = closing = false; tabs.inert = false;
    if (queue) { const q = queue; queue = null; return open(...q); }
    warm();
    if (from && from.isConnected) from.focus({ preventScroll: true });
  }

  // 選項
  const chip = (text, on, act) => { const b = el('button', 'car-chip', text); b.type = 'button'; b.setAttribute('aria-pressed', String(on)); b.addEventListener('click', act); return b; };
  const twin = (src, text, ph, extra) => {
    const l = el('label', 'car-f', text), i = el('input'); i.placeholder = ph; Object.assign(i, extra); i.autocomplete = 'off'; l.append(i);
    if (src) { i.value = src.value; if (src.getAttribute('list')) i.setAttribute('list', src.getAttribute('list')); }
    i.addEventListener('input', () => { if (src) { src.value = i.value; src.dispatchEvent(new Event('input', { bubbles: true })); } send(); });
    return l;
  };
  let go = null;
  // 送出的按鈕：中文版一顆 LINE，英文版再多一顆 WhatsApp（opt.wa）
  const goBtn = (text, hit) => { const a = el('a', 'car-go', text); a.target = '_blank'; a.rel = 'noopener'; a.dataset.hit = hit; return a; };
  const lineGo = () => goBtn(T('用 LINE 傳'), 'line-ask-parts'), waGo = () => (opt.wa ? [goBtn('WhatsApp', 'whatsapp')] : []);
  const send = () => { for (const a of root.querySelectorAll('.car-go')) a.href = (a.dataset.hit === 'whatsapp' ? opt.wa : opt.href)(chosen()); };
  // 同一樣只留一個（例：點左大燈改成右，又另外點了右大燈）
  const chosen = () => picks.filter((x, i) => picks.findIndex(y => y.id === x.id && y.o === x.o) === i).map(({ id, o }) => ({ id, o }));
  function fill(pick) {
    const q = info(pick.id), h = el('h3', '', nameOf(q)); h.tabIndex = -1;
    const x = el('button', 'car-x'); x.type = 'button'; x.setAttribute('aria-label', T('關掉')); x.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M6 6l12 12M18 6L6 18" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round"/></svg>';
    x.addEventListener('click', () => close(false));
    inner.replaceChildren(x, h, el('p', 'car-d', EN ? q.e.d : q.d));
    if (q.o.length) {
      const g = el('div', 'car-opts'); g.setAttribute('role', 'group'); g.setAttribute('aria-label', T('要哪一個'));
      for (const o of q.o) g.append(chip(optOf(q, o), pick.o === o, e => {
        pick.o = pick.o === o ? '' : o;
        for (const c of g.children) c.setAttribute('aria-pressed', String(c === e.currentTarget && !!pick.o));
        const n = pick.o && findPart(pick.id, pick.o);
        if (n) {
          pick.k = keyOf(n); const i = picks.findIndex(x => x !== pick && x.k === pick.k); if (i >= 0) picks.splice(i, 1);
          swap(n);
        }
        changed();
      }));
      if (!q.d.startsWith('要講')) inner.append(el('p', 'car-l', T('要哪一個')));
      inner.append(g);
    }
    const row = el('div', 'car-row');
    row.append(twin(opt.car, T('你的車'), T('例 ALTIS、喜美'), { id: 'kCar' }), twin(opt.year, T('年份'), T('例 2008'), { id: 'kYear', inputMode: 'numeric', maxLength: 4 }));
    go = lineGo();
    const more = el('button', 'car-more', T('再選一個零件')); more.type = 'button'; more.addEventListener('click', () => close(true));
    const btns = el('div', 'car-btns'); btns.append(go, ...waGo(), more);
    inner.append(row, btns, el('p', 'car-note', T('會打開 LINE，訊息已經幫你寫好。')));
  }
  function changed() {
    // 下面那排：選了哪些
    bag.replaceChildren();
    bag.classList.toggle('on', picks.length > 0);
    if (picks.length) {
      bag.append(el('span', 'car-bag-n', T('選了 {n} 樣', { n: picks.length })));
      for (const x of picks) {
        const t = label(x.id, x.o) + (EN || /^(左|右|前|後|駕|副)/.test(x.o || '') || !x.o ? '' : ' ' + x.o);
        const c = el('button', 'car-picked', t); c.type = 'button'; c.setAttribute('aria-label', T('拿掉 {p}', { p: t }));
        c.addEventListener('click', () => { picks.splice(picks.indexOf(x), 1); changed(); });
        bag.append(c);
      }
      bag.append(lineGo(), ...waGo());
    }
    opt.onChange && opt.onChange(chosen()); mark(); send();
  }
  const mark = () => {
    for (const d of dots.children) d.classList.toggle('picked', picks.some(x => x.k === d.dataset.g));
    for (const c of list.children) c.setAttribute('aria-pressed', String(picks.some(x => x.k === c.dataset.g)));
  };

  // 換角度：連續圖一張接一張，相鄰兩張淡過去
  function dress() {
    dots.replaceChildren(); list.replaceChildren(); const seen = new Set();
    for (const q of data.views[view.k].parts) {
      const d = el('i'); d.dataset.k = q.k; d.dataset.g = keyOf(q); d.style.left = q.p[0] * 100 + '%'; d.style.top = q.p[1] * 100 + '%'; dots.append(d);
      const t = label(q.id, q.o); if (seen.has(t)) continue; seen.add(t);
      const c = chip(t, false, e => open(q, e.currentTarget)); c.dataset.g = keyOf(q);
      c.addEventListener('pointerenter', e => { if (e.pointerType === 'mouse' && !cur && !busy) hover(q); }); c.addEventListener('pointerleave', () => hover(null));
      list.append(c);
    }
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.k === view.k));
    mark();
  }
  // 一段轉場 59 張，包成兩個檔：.b 雙數張，有它就能轉；.a 單數張，轉起來更細，最後有空才抓，手機不抓
  const tapes = new Map(), lines = new Map(), few = () => W < 560;
  const grab = name => {
    const c = new AbortController(); lines.set(name, c);
    // 分批拆開，不要一次佔住畫面
    const unpack = async l => { const o = []; for (const t of l) { const s = atob(t), u = new Uint8Array(s.length); for (let i = 0; i < u.length; i++) u[i] = s.charCodeAt(i); o.push(new Blob([u], { type: 'image/webp' })); if (o.length % 6 === 0) await new Promise(r => setTimeout(r)); } return o; };
    return fetch(`${opt.base}${name}.json`, { signal: c.signal, priority: 'low' }).then(r => { if (!r.ok) throw new Error(r.status); return r.json(); }).then(unpack).finally(() => { if (lines.get(name) === c) lines.delete(name); });
  };
  const reel = k => {
    if (!tapes.has(k)) {
      const t = {}; tapes.set(k, t);
      t.ok = grab(k + '.b').then(b => { t.b = b; }); t.ok.catch(() => { if (tapes.get(k) === t) tapes.delete(k); });
    }
    return tapes.get(k);
  };
  const finer = async k => { const t = tapes.get(k); if (t && t.b && !t.all) { const a = await grab(k + '.a'); t.all = a.flatMap((x, i) => t.b[i] ? [x, t.b[i]] : [x]); } };
  // 客人點了東西：背景在抓的大檔先停，把網路讓出來（keep：這幾個馬上要用，繼續抓）
  let shift = 0;
  const hush = keep => { shift++; for (const [n, c] of [...lines]) if (!keep.includes(n)) c.abort(); };
  const legsTo = v => [...(view.k !== 'front' ? [[view.k, true]] : []), ...(v.k !== 'front' ? [[v.k, false]] : [])];
  const reels = v => Promise.all(legsTo(v).map(l => reel(l[0]).ok));
  const reelNow = v => {   // 現在手上有的；兩段都有細的才用細的，張數才會一樣
    const l = legsTo(v), t = l.map(x => reel(x[0])), fine = t.every(x => x.all);
    return t.map((x, i) => { const s = fine ? x.all : x.b; return l[i][1] ? [...s].reverse() : s; });
  };
  const decode = b => self.createImageBitmap ? createImageBitmap(b) : new Promise((yes, no) => { const i = new Image(); i.onload = () => yes(i); i.onerror = no; i.src = URL.createObjectURL(b); });
  async function go2(v) {
    if (v === view || cur || busy || !data) return;
    busy = true; await travel(v); busy = false; warm();
  }
  // a、b：鏡頭從哪裡到哪裡；沒給就是整台車到整台車
  async function travel(v, a, b) {
    hover(null); hint.classList.add('off');
    for (const b of tabs.children) b.setAttribute('aria-pressed', String(b.dataset.k === v.k));
    stage.classList.add('moving');
    const A = a || fit, end = () => { if (!b) return fitOf(v); const f = fit; fit = fitOf(v); const c = b(); fit = f; return c; };
    stage.classList.add('wait'); hush(here.has(v.k) ? legsTo(v).map(l => l[0] + '.b') : []);
    const slow = setTimeout(() => { hint.textContent = T('圖片載入中'); hint.classList.remove('off'); }, 700);
    await wait(load(v.k), 15000).catch(() => {}); clearTimeout(slow); hint.classList.add('off');
    spare.src = opt.base + v.k + '.webp'; show(spare, .004); await spare.decode().catch(() => {});
    if (!still.matches) {
      // 連續圖還沒到就不等了，直接淡過去；下次就有
      const ready = await wait(reels(v), 700).then(() => true, () => false);
      if (ready) await play(reelNow(v), A, end()); else await melt(A, end());
    }
    stage.classList.remove('wait');
    // 最後一格淡成清楚的那張
    view = v; world.insertBefore(spare, base.nextSibling); [base, spare] = [spare, base]; fit = fitOf(v);
    const old = spare; base.style.transition = 'opacity .3s linear'; show(base, 1); dress(); dots.style.setProperty('--d', B / fit.s); stage.classList.remove('moving');
    if (!b) aim(fit);
    setTimeout(() => { base.style.transition = ''; if (old === spare) show(old, 0); if (!stage.classList.contains('moving')) show(film, 0); }, 340);
  }
  // 沒有連續圖的時候：舊的淡成新的，鏡頭照樣移過去
  function melt(A, Z) {
    stage.classList.remove('wait'); world.insertBefore(spare, base.nextSibling);
    return new Promise(done => {
      let t = 0, was = performance.now();
      const step = time => { t += Math.min(50, Math.max(0, time - was)); was = time; const u = Math.min(1, t / 650), e = soft(u); show(spare, e); aim(between(A, Z, e)); u < 1 ? requestAnimationFrame(step) : done(); };
      requestAnimationFrame(step);
    });
  }
  // 連續圖：每張本來就是慢起慢停排好的，照時間等速放；圖邊放邊解開，手機記憶體才不會爆
  async function play(tape, A, Z) {
    const cx = film.getContext('2d', { alpha: false }), all = tape.flat(), size = tape[0].length, got = [];
    const ask = i => { if (i < all.length && !got[i]) { got[i] = {}; decode(all[i]).then(m => { got[i] ? got[i].m = m : m.close && m.close(); }).catch(() => {}); return got[i]; } };
    for (let i = 0; i < 12; i++) ask(i);
    for (let i = 0; i < 40 && !got.slice(0, 8).every(x => x.m); i++) await new Promise(r => setTimeout(r, 15));
    stage.classList.remove('wait');
    const back = e => .5 - Math.sin(Math.asin(1 - 2 * e) / 3);      // 轉到哪裡 → 第幾張
    const ms = tape.length > 1 ? 2100 : 1500; let t = 0, was = performance.now(), low = 0;
    await new Promise(done => {
      const step = time => {
        t += Math.min(50, Math.max(0, time - was)); was = time;
        const u = Math.min(1, t / ms), e = soft(u), E = Math.min(tape.length - 1e-6, e * tape.length), leg = Math.floor(E);
        const f = leg * size + Math.min(size - 1, Math.max(0, back(E - leg) * (size + 1) - 1)), n = Math.floor(f);
        for (let i = n; i < n + 12; i++) ask(i);
        let k = n; while (k > low && !(got[k] && got[k].m)) k--;
        for (; low < k; low++) { const m = got[low]; if (m && m.m && m.m.close) m.m.close(); got[low] = {}; }
        const m = got[k] && got[k].m, m2 = k === n && got[n + 1] && got[n + 1].m;
        if (m) { cx.globalAlpha = 1; cx.drawImage(m, 0, 0, 1000, 625); if (m2 && f > n) { cx.globalAlpha = f - n; cx.drawImage(m2, 0, 0, 1000, 625); } }
        show(film, 1); show(base, 1 - seg(u, 0, .07)); aim(between(A, Z, e));
        u < 1 ? requestAnimationFrame(step) : done();
      };
      requestAnimationFrame(step);
    });
    for (const x of got.slice(low)) if (x && x.m && x.m.close) x.m.close();
  }
  // 有空的時候一個一個先抓好（省流量模式不抓）：剛打開的零件換邊會用到的、每個角度的車、這個角度的零件、連續圖
  async function warm(soon = []) {
    if (navigator.connection && navigator.connection.saveData) return;
    const me = ++shift, k = view.k, turns = ['bay', 'rear', 'right', 'cabin'], jobs = [];
    for (const q of soon) { const v = keyIn(q); jobs.push(() => files(q)); if (v !== view) jobs.push(() => load(v.k), () => reels(v)); }
    for (const v of VIEWS) jobs.push(() => load(v.k));
    for (const q of data.views[k].parts) for (const x of ['.g', '', '.h']) jobs.push(() => load(q.k + x));
    for (const n of turns) jobs.push(() => reel(n).ok);
    if (!few()) for (const n of turns) jobs.push(() => finer(n));
    await new Promise(r => (window.requestIdleCallback || setTimeout)(r));
    for (const j of jobs) { if (me !== shift) return; await j().catch(() => {}); }
  }

  for (const v of VIEWS) {
    const b = chip(T(v.n), v === view, () => go2(v)); b.className = 'car-tab'; b.dataset.k = v.k;
    b.addEventListener('pointerenter', () => { if (data && v !== view && !busy) load(v.k).then(() => reels(v)).catch(() => {}); });
    tabs.append(b);
  }
  stage.addEventListener('pointermove', e => { if (e.pointerType === 'mouse' && !closing) hover(hit(e)); });
  stage.addEventListener('pointerleave', () => hover(null));
  stage.addEventListener('click', e => { if (cur && !closing) { if (!busy) close(false); return; } const q = hit(e); if (q) open(q); });
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && root.classList.contains('is-open')) { e.stopPropagation(); close(false); } });
  new ResizeObserver(measure).observe(stage);

  return fetch(opt.base + 'car.json').then(r => r.json()).then(async d => {
    data = d;
    for (const k in d.views) {
      const g = grid[k] = new Uint8Array(d.grid[0] * d.grid[1]); let i = 0;
      for (const r of d.views[k].m.split(' ')) { const n = parseInt(r.slice(1), 36); g.fill(parseInt(r[0], 36), i, i + n); i += n; }
    }
    base.src = opt.base + view.k + '.webp'; await base.decode(); show(base, 1);
    measure(); dress(); root.classList.add('ready'); warm();
    // set：外面的清單有改（[{ id, o }]），車上跟著改；refresh：訊息有變，換掉 LINE 連結
    return {
      refresh: send,
      set(l) {
        const has = (id, o) => VIEWS.some(v => d.views[v.k].parts.some(q => q.id === id && q.o === o));
        const old = picks.splice(0);
        for (const { id, o } of l) picks.push(old.find(x => x.id === id && x.o === o) || { k: id === 'rim' ? 'rim' : id + (has(id, '') && !has(id, o) ? '' : o), id, o });
        changed();
        if (root.classList.contains('is-open') && !picks.some(x => x.k === keyOf(cur || want || {}))) close(true);   // 正開著的那一個被拿掉了
      },
    };
  });
}
