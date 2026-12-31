// 英文頁（en.html）的詢價：點零件、填車款 → 寫好一段 WhatsApp 訊息。
// 訊息中英並排：客人看得懂自己寫了什麼，同事看中文就知道要哪個零件。零件名稱在 scripts/build.py 的 PARTS、PARTS_EN。
{
  const D = JSON.parse(document.getElementById('enData').textContent), $ = id => document.getElementById(id);
  const norm = v => String(v || '').normalize('NFKC').toUpperCase().replace(/[\s\-_.]/g, '');
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text != null) x.textContent = text; return x; };
  const chip = (v, i) => { const c = el('button', 'chip', v); c.type = 'button'; c.dataset.i = i; c.setAttribute('aria-pressed', 'false'); return c; };
  const press = (b, on) => b.setAttribute('aria-pressed', String(on)), on = b => b.getAttribute('aria-pressed') === 'true';

  // 選了哪些：零件代號 → 選項（第幾個），沒有選項的是空的
  const sel = new Map(), grid = $('eGrid');
  for (const p of D.parts) {
    const card = el('div', 'part'), b = el('button', 'part-btn');
    b.type = 'button'; press(b, false);
    b.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + p.svg + '</svg>';
    b.append(el('b', '', p.n), el('small', '', p.d)); card.append(b);
    let more = null, opts = [];
    if (p.o.length) {
      const box = el('div', 'chips part-opts'); more = el('div', 'part-more'); more.inert = true;
      opts = p.o.map(chip); box.append(...opts); more.append(box); card.append(more);
      box.addEventListener('click', e => {
        const c = e.target.closest('.chip'); if (!c) return;
        const i = Number(c.dataset.i), had = sel.get(p.id), alone = k => p.alone.includes(k);   // 一對、自排手排這幾種，不跟同一格的其他選項一起選
        if (had.has(i)) had.delete(i);
        else { for (const k of [...had]) if (alone(i) || alone(k)) had.delete(k); had.add(i); }
        paint();
      });
    }
    const paint = () => {
      const mine = sel.get(p.id);
      card.classList.toggle('on', !!mine); press(b, !!mine); if (more) more.inert = !mine;
      opts.forEach((c, i) => press(c, !!mine && mine.has(i))); draw();
    };
    b.addEventListener('click', () => { sel.has(p.id) ? sel.delete(p.id) : sel.set(p.id, new Set()); paint(); });
    grid.append(card);
  }

  // 自取、寄送：再按一次取消
  $('eShip').addEventListener('click', e => {
    const c = e.target.closest('.chip'); if (!c) return;
    const was = on(c); for (const x of $('eShip').children) press(x, false); press(c, !was); draw();
  });

  function draw() {
    const v = id => $(id).value.trim(), car = v('eCar');
    // 台灣叫中文名的車，後面補上中文，同事才對得到（DELICA → 得利卡）
    const known = D.cars.find(c => norm(c[0]) === norm(car) || norm(c[0].split(' ').slice(1).join(' ')) === norm(car));
    const items = D.parts.filter(p => sel.has(p.id)).flatMap(p => {
      const pick = [...sel.get(p.id)].sort((a, b) => a - b);
      return pick.length ? pick.map(i => [p.full[i], p.zh[i]]) : [[p.n, p.zn]];
    }).map(([en, zh]) => en + ' ' + zh);
    const ship = [...$('eShip').children].find(on);
    const lines = [D.hello,
      'Car 車款: ' + [car && known && known[1] ? car + '（' + known[1] + '）' : car, v('eYear')].filter(Boolean).join(' '),
      v('eCc') && 'Engine size 排氣量: ' + v('eCc'),
      'Parts 零件: ' + items.join(', '),
      v('eOther') && 'Other 其他: ' + v('eOther'),
      ship && 'Pickup or delivery 取貨: ' + ship.dataset.v + ' ' + ship.dataset.zh,
      v('eName') && 'Name 稱呼: ' + v('eName')].filter(Boolean);
    const text = lines.join('\n');
    $('eMsg').textContent = text; $('eSend').href = D.wa + '?text=' + encodeURIComponent(text);
    // 填了一半才提醒少什麼，不擋著不讓傳
    const need = [['the car model', car], ['the year', v('eYear')], ['the part', items.length || v('eOther')]], no = need.filter(x => !x[1]).map(x => x[0]);
    $('eMiss').hidden = !no.length || no.length === need.length;
    $('eMiss').textContent = 'Please add ' + no.join(' and ') + '. It helps us reply faster.';
  }
  for (const id of ['eCar', 'eYear', 'eCc', 'eOther', 'eName']) $(id).addEventListener('input', draw);

  // 點下面的車款：帶進「你的車」，回到上面接著選
  for (const a of document.querySelectorAll('[data-car]')) a.addEventListener('click', () => { $('eCar').value = a.dataset.car; draw(); });

  $('eCopy').addEventListener('click', async () => {
    const b = $('eCopy');
    try { await navigator.clipboard.writeText($('eMsg').textContent); b.textContent = 'Copied'; }
    catch (_) { const r = document.createRange(), s = getSelection(); r.selectNodeContents($('eMsg')); s.removeAllRanges(); s.addRange(r); b.textContent = 'Selected, now copy'; }
    setTimeout(() => { b.textContent = 'Copy text'; }, 2200);
  });
  draw();
}
