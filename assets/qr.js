/* 文字 → 行動條碼（QR code）。只做網頁用得到的：位元組模式、容錯 M、自動挑大小。
   電腦按「用 LINE 傳」時才載入（site.js）。算法照 ISO/IEC 18004。
   kqQR(text) 回傳 { n 一邊幾格, on(x, y) 這格是不是黑的 }；太長放不下回 null */
function kqQR(text) {
  const EC = [10, 16, 26, 18, 24, 16, 18, 22, 22, 26, 30, 22, 22, 24, 24, 28, 28, 26, 26, 26, 26, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28, 28];
  const BLOCKS = [1, 1, 1, 2, 2, 4, 4, 4, 5, 5, 5, 8, 9, 9, 10, 10, 11, 13, 14, 16, 17, 17, 18, 20, 21, 23, 25, 26, 28, 29, 31, 33, 35, 37, 38, 40, 43, 45, 47, 49];
  const bytes = new TextEncoder().encode(text);
  // 這個大小總共放得下幾個位元（扣掉定位用的格子）
  const raw = v => { let r = (16 * v + 128) * v + 64; if (v > 1) { const a = Math.floor(v / 7) + 2; r -= (25 * a - 10) * a - 55; if (v > 6) r -= 36; } return r; };
  const room = v => Math.floor(raw(v) / 8) - EC[v - 1] * BLOCKS[v - 1];
  let v = 1;
  while (v <= 40 && 4 + (v < 10 ? 8 : 16) + bytes.length * 8 > room(v) * 8) v++;
  if (v > 40) return null;

  // 資料
  const bits = [], put = (x, len) => { for (let i = len - 1; i >= 0; i--) bits.push(x >>> i & 1); };
  put(4, 4); put(bytes.length, v < 10 ? 8 : 16); for (const b of bytes) put(b, 8);
  const cap = room(v) * 8;
  put(0, Math.min(4, cap - bits.length)); put(0, (8 - bits.length % 8) % 8);
  for (let p = 0xEC; bits.length < cap; p ^= 0xEC ^ 0x11) put(p, 8);
  const data = []; for (let i = 0; i < bits.length; i += 8) data.push(parseInt(bits.slice(i, i + 8).join(''), 2));

  // 容錯碼
  const mul = (x, y) => { let z = 0; for (let i = 7; i >= 0; i--) { z = z << 1 ^ (z >>> 7) * 0x11D; z ^= (y >>> i & 1) * x; } return z; };
  const ecLen = EC[v - 1], nb = BLOCKS[v - 1], total = Math.floor(raw(v) / 8), short = nb - total % nb, len = Math.floor(total / nb);
  const gen = Array(ecLen - 1).fill(0).concat(1);
  for (let i = 0, root = 1; i < ecLen; i++, root = mul(root, 2)) for (let j = 0; j < ecLen; j++) { gen[j] = mul(gen[j], root); if (j + 1 < ecLen) gen[j] ^= gen[j + 1]; }
  const blocks = [];
  for (let i = 0, k = 0; i < nb; i++) {
    const d = data.slice(k, k + len - ecLen + (i < short ? 0 : 1)); k += d.length;
    const rem = Array(ecLen).fill(0);
    for (const b of d) { const f = b ^ rem.shift(); rem.push(0); gen.forEach((g, j) => { rem[j] ^= mul(g, f); }); }
    if (i < short) d.push(null);
    blocks.push(d.concat(rem));
  }
  const all = [];
  for (let i = 0; i <= len; i++) for (const b of blocks) if (b[i] !== null && b[i] !== undefined) all.push(b[i]);

  // 畫格子
  const n = v * 4 + 17, m = Array.from({ length: n }, () => Array(n).fill(false)), fix = Array.from({ length: n }, () => Array(n).fill(false));
  const set = (x, y, on) => { m[y][x] = on; fix[y][x] = true; };
  for (let i = 0; i < n; i++) { set(6, i, i % 2 === 0); set(i, 6, i % 2 === 0); }
  for (const [cx, cy] of [[3, 3], [n - 4, 3], [3, n - 4]]) for (let dy = -4; dy <= 4; dy++) for (let dx = -4; dx <= 4; dx++) {
    const d = Math.max(Math.abs(dx), Math.abs(dy)), x = cx + dx, y = cy + dy;
    if (x >= 0 && x < n && y >= 0 && y < n) set(x, y, d !== 2 && d !== 4);
  }
  if (v > 1) {
    const c = Math.floor(v / 7) + 2, step = v === 32 ? 26 : Math.ceil((v * 4 + 4) / (c * 2 - 2)) * 2, pos = [6];
    for (let p = n - 7; pos.length < c; p -= step) pos.splice(1, 0, p);
    pos.forEach((x, i) => pos.forEach((y, j) => {
      if ((i === 0 && j === 0) || (i === 0 && j === c - 1) || (i === c - 1 && j === 0)) return;
      for (let dy = -2; dy <= 2; dy++) for (let dx = -2; dx <= 2; dx++) set(x + dx, y + dy, Math.max(Math.abs(dx), Math.abs(dy)) !== 1);
    }));
  }
  const format = mask => {   // 容錯 M 的代號是 0
    let r = mask; for (let i = 0; i < 10; i++) r = r << 1 ^ (r >>> 9) * 0x537;
    const b = (mask << 10 | r) ^ 0x5412, at = i => (b >>> i & 1) === 1;
    for (let i = 0; i <= 5; i++) set(8, i, at(i));
    set(8, 7, at(6)); set(8, 8, at(7)); set(7, 8, at(8));
    for (let i = 9; i < 15; i++) set(14 - i, 8, at(i));
    for (let i = 0; i < 8; i++) set(n - 1 - i, 8, at(i));
    for (let i = 8; i < 15; i++) set(8, n - 15 + i, at(i));
    set(8, n - 8, true);
  };
  format(0);
  if (v >= 7) {
    let r = v; for (let i = 0; i < 12; i++) r = r << 1 ^ (r >>> 11) * 0x1F25;
    const b = v << 12 | r;
    for (let i = 0; i < 18; i++) { const on = (b >>> i & 1) === 1, x = n - 11 + i % 3, y = Math.floor(i / 3); set(x, y, on); set(y, x, on); }
  }
  let k = 0;
  for (let right = n - 1; right >= 1; right -= 2) {
    if (right === 6) right = 5;
    for (let s = 0; s < n; s++) for (let j = 0; j < 2; j++) {
      const x = right - j, y = (right + 1 & 2) === 0 ? n - 1 - s : s;
      if (!fix[y][x] && k < all.length * 8) { m[y][x] = (all[k >>> 3] >>> 7 - (k & 7) & 1) === 1; k++; }
    }
  }
  // 八種遮罩選最好掃的
  const MASK = [(x, y) => (x + y) % 2, (x, y) => y % 2, x => x % 3, (x, y) => (x + y) % 3, (x, y) => (Math.floor(x / 3) + Math.floor(y / 2)) % 2,
    (x, y) => x * y % 2 + x * y % 3, (x, y) => (x * y % 2 + x * y % 3) % 2, (x, y) => ((x + y) % 2 + x * y % 3) % 2];
  const flip = i => { for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) if (!fix[y][x] && MASK[i](x, y) === 0) m[y][x] = !m[y][x]; };
  const score = () => {
    let s = 0, dark = 0;
    for (const get of [(a, b) => m[a][b], (a, b) => m[b][a]]) for (let a = 0; a < n; a++) {
      let line = '', run = 1;
      for (let b = 0; b < n; b++) {
        line += get(a, b) ? 1 : 0;
        if (b && line[b] === line[b - 1]) { run++; if (run === 5) s += 3; else if (run > 5) s++; } else run = 1;
      }
      for (const p of ['10111010000', '00001011101']) for (let i = line.indexOf(p); i >= 0; i = line.indexOf(p, i + 1)) s += 40;
    }
    for (let y = 0; y < n; y++) for (let x = 0; x < n; x++) {
      if (m[y][x]) dark++;
      if (x && y && m[y][x] === m[y][x - 1] && m[y][x] === m[y - 1][x] && m[y][x] === m[y - 1][x - 1]) s += 3;
    }
    return s + Math.floor(Math.abs(dark * 20 - n * n * 10) / (n * n)) * 10;
  };
  let best = 0, low = Infinity;
  for (let i = 0; i < 8; i++) { flip(i); format(i); const s = score(); if (s < low) { low = s; best = i; } flip(i); }
  flip(best); format(best);
  return { n, on: (x, y) => m[y][x] };
}
