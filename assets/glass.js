// 頁首的月亮／太陽：切換深色、淺色（怎麼記住、怎麼套用在 build.py 的 LOOK，放在 head 先跑）
{
  const b = document.getElementById('kqLook');
  if (b && window.kqLook) { window.kqLook.apply(); b.addEventListener('click', () => window.kqLook.flip()); }
}

// 頁首捲到黑色的車（線上詢價）上面時，玻璃變深、字變白，才看得清楚
{
  const hdr = document.querySelector('header.hdr'), car = document.getElementById('car3d');
  if (hdr && car) {
    let ticking = false;
    const look = () => {
      ticking = false;
      const box = car.querySelector('.car-box'), h = hdr.getBoundingClientRect(), r = box && box.getBoundingClientRect(), mid = h.top + h.height / 2;
      hdr.classList.toggle('on-dark', !!(r && r.height && r.top < mid && r.bottom > mid));
    };
    const soon = () => { if (!ticking) { ticking = true; requestAnimationFrame(look); } };
    addEventListener('scroll', soon, { passive: true }); addEventListener('resize', soon); addEventListener('hashchange', soon); addEventListener('click', soon);
  }
}

// 液態玻璃邊緣的折射（2026-12-30）：後面的東西滑到玻璃邊邊會彎一下，像真的一片厚玻璃。
// 只有 Chrome、Edge 做得到；iPhone、Safari 沒有這個功能，自動用 glass.css 的毛玻璃加亮邊。
(() => {
  const brands = navigator.userAgentData && navigator.userAgentData.brands || [];
  if (!brands.some(b => b.brand === 'Chromium') || !window.ResizeObserver || matchMedia('(prefers-reduced-transparency: reduce),(prefers-contrast: more)').matches) return;
  const NS = 'http://www.w3.org/2000/svg';
  const tag = (name, attrs) => { const n = document.createElementNS(NS, name); for (const k in attrs) n.setAttribute(k, attrs[k]); return n; };
  const svg = tag('svg', { width: 0, height: 0, 'aria-hidden': 'true', style: 'position:absolute;pointer-events:none' });
  document.body.append(svg);
  // 一張「往哪裡彎」的圖：中間不彎，離邊 bezel 以內越靠邊彎越多，方向朝裡面
  const map = (w, h, r, bezel) => {
    const c = document.createElement('canvas'); c.width = w; c.height = h;
    const x = c.getContext('2d'), im = x.createImageData(w, h), d = im.data, hw = w / 2, hh = h / 2;
    for (let j = 0, i = 0; j < h; j++) for (let k = 0; k < w; k++, i += 4) {
      const px = k + .5 - hw, py = j + .5 - hh, qx = Math.abs(px) - hw + r, qy = Math.abs(py) - hh + r;
      const ox = Math.max(qx, 0), oy = Math.max(qy, 0), len = Math.hypot(ox, oy), deep = r - len - Math.min(Math.max(qx, qy), 0);
      const nx = len > 0 ? ox / len : +(qx > qy), ny = len > 0 ? oy / len : +(qx <= qy);
      const t = Math.min(1, Math.max(0, 1 - deep / bezel)), m = t * t * 127;
      d[i] = 128 - Math.sign(px) * nx * m; d[i + 1] = 128 - Math.sign(py) * ny * m; d[i + 2] = 128; d[i + 3] = 255;
    }
    x.putImageData(im, 0, 0); return c.toDataURL();
  };
  // [哪一塊, 邊緣多寬, 彎多少, 其他效果]
  const KINDS = [['header.hdr', 22, 44, 'blur(9px)', 'saturate(185%)']];
  let n = 0;
  const fit = (el, [, bezel, scale, before, after]) => {
    const w = el.offsetWidth, h = el.offsetHeight, key = w + 'x' + h;
    if (!w || !h || w > 1700 || h > 320 || el._lens === key) return;
    el._lens = key;
    const r = Math.min(parseFloat(getComputedStyle(el).borderTopLeftRadius) || 0, w / 2, h / 2), round = getComputedStyle(el).borderTopLeftRadius.includes('%');
    const id = 'lens' + (++n), f = tag('filter', { id, filterUnits: 'userSpaceOnUse', x: 0, y: 0, width: w, height: h, 'color-interpolation-filters': 'sRGB' });
    const R = round ? Math.min(w, h) / 2 : r;
    f.append(tag('feImage', { href: map(w, h, R, Math.min(bezel, h / 2.2)), x: 0, y: 0, width: w, height: h, result: 'm', preserveAspectRatio: 'none' }),
      tag('feDisplacementMap', { in: 'SourceGraphic', in2: 'm', scale, xChannelSelector: 'R', yChannelSelector: 'G' }));
    svg.append(f); if (el._lensF) el._lensF.remove(); el._lensF = f;
    el.style.backdropFilter = `${before} url(#${id}) ${after}`.trim();
  };
  const wait = new WeakMap(), kind = new WeakMap();
  const ro = new ResizeObserver(list => { for (const e of list) { clearTimeout(wait.get(e.target)); wait.set(e.target, setTimeout(fit, 90, e.target, kind.get(e.target))); } });
  for (const k of KINDS) for (const el of document.querySelectorAll(k[0])) { kind.set(el, k); ro.observe(el); }
})();
