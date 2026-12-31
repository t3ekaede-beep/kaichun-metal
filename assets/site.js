// 這支程式放在哪（assets/site.js）→ 網站的根目錄；車款頁在 models/ 底下也算得對
const KQ_ROOT = new URL('../', document.currentScript.src).href;
// 比對車款：全形半形、大小寫、空白、減號不一樣也算同一個（CR-V＝crv、COLT PLUS＝coltplus）
// 英文版（en/）：畫面上的字都過 T，英文寫在 assets/en.js。要傳給我們的訊息用 both、tell、row，中英並排，同事才看得懂
const EN = document.documentElement.lang === 'en', T = window.kqT, WA = 'https://wa.me/886978005079';
const HAN = /[\u3400-\u9fff]/;
const both = v => (EN && v && T(v) !== v ? v + ' ' + T(v) : v);
const row = (k, v) => (EN ? k + ' ' + T(k) + ': ' : k + '：') + v;
const tell = (s, v = {}) => { let z = s; for (const k in v) z = z.split('{' + k + '}').join(v[k]); return EN ? z + '\n' + T(s, v) : z; };
const kqNorm = v => String(v || '').normalize('NFKC').toUpperCase().replace(/[\s\-_.]/g, '');

{
  // 手機選單：把目前這一頁捲到看得到的位置
  const cur = document.querySelector('nav.main [aria-current="page"]');
  if (cur && cur.offsetLeft + cur.offsetWidth > cur.parentElement.clientWidth) cur.parentElement.scrollLeft = cur.offsetLeft - 16;

  // 車款照片：維基偶爾一次擋太多張，失敗就等一下重試一次，再失敗換成剪影
  const sil = () => {
    const d = document.createElement('div');
    d.innerHTML = '<svg class="sil" viewBox="0 0 300 110" aria-hidden="true"><use href="#sil"/></svg>';
    return d.firstChild;
  };
  const retry = img => {
    if (!img.dataset.retry) {
      img.dataset.retry = '1';
      setTimeout(() => { img.src = img.src + '&retry=1'; }, 1500 + Math.random() * 2000);
    } else {
      img.replaceWith(sil());
    }
  };
  for (const img of document.querySelectorAll('.ph img')) {
    img.addEventListener('error', () => retry(img));
    if (img.complete && img.naturalWidth === 0 && img.getAttribute('src')) retry(img);
  }

  // 複製詢價格式（客戶須知頁）
  const cb = document.getElementById('copyBtn');
  if (cb) {
    const msg = document.getElementById('copyMsg');
    const fmt = document.getElementById('fmt');
    cb.addEventListener('click', async () => {
      try {
        await navigator.clipboard.writeText(fmt.innerText);
        msg.textContent = T('已複製，貼到 LINE 就可以');
      } catch (e) {
        const r = document.createRange();
        r.selectNodeContents(fmt);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
        msg.textContent = T('已選取，請按複製');
      }
    });
  }

  // 篩選：搜尋框＋品牌＋車型（常收車款、場內車源）
  for (const box of document.querySelectorAll('.filters')) {
    const list = document.querySelector(box.dataset.target);
    if (!list) continue;
    const items = [...list.children];
    const q = box.querySelector('input[type=search]');
    const count = box.parentElement.querySelector('.count');
    const none = box.parentElement.querySelector('.empty-filter');
    const state = {};
    const keys = new Map(items.map(el => [el, kqNorm(el.dataset.search)]));
    const apply = () => {
      const full = q ? q.value : ''; let shown = pass(full);
      // 打了年份、沒有那一年的：同款別的年份還是列出來，不要說「沒有這款」（2026-12-30 買零件的客人試用）
      const year = (full.match(/(?:19|20)\d{2}/) || [])[0], rest = year ? full.replace(year, ' ').trim() : '';
      const near = !shown && rest ? (shown = pass(rest)) : 0;
      if (count) count.textContent = near ? T('沒有 {y} 年的，同款有 {n} 台', { y: year, n: near }) : T('{n} 筆', { n: shown });
      if (none) none.hidden = shown > 0;
    };
    const pass = typed => {
      const text = kqNorm(typed), words = typed.split(/\s+/).map(kqNorm).filter(Boolean);
      let shown = 0;
      for (const el of items) {
        const key = keys.get(el);
        let ok = !text || key.includes(text) || words.every(w => key.includes(w));   // 「ALTIS 2008」這樣分開打也找得到
        for (const k in state) if (state[k] && el.dataset[k] !== state[k]) ok = false;
        if (ok && el.hidden) { el.classList.add('kq-back'); el.addEventListener('animationend', () => el.classList.remove('kq-back'), { once: true }); }
        el.hidden = !ok;
        if (ok) shown++;
      }
      return shown;
    };
    for (const group of box.querySelectorAll('.chips')) {
      const key = group.dataset.key;
      group.addEventListener('click', e => {
        const b = e.target.closest('.chip');
        if (!b) return;
        const on = b.getAttribute('aria-pressed') !== 'true';
        for (const x of group.querySelectorAll('.chip')) x.setAttribute('aria-pressed', 'false');
        b.setAttribute('aria-pressed', on ? 'true' : 'false');
        state[key] = on ? b.dataset.v : '';
        apply();
      });
    }
    if (q) q.addEventListener('input', apply);
    apply();
  }
}

// 捲到才淡入（蘋果官網那種）；不喜歡動畫的系統設定會直接顯示
{
  const sel = '.rv, .sec-head, .card, .mini, .box, .faq div, .route li, .tile, .copybox, .tbl, .empty';
  const els = [...document.querySelectorAll(sel)].filter(el => !el.closest('.hero, [data-sc]'));
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  if ('IntersectionObserver' in window && !reduce) {
    document.documentElement.classList.add('rv-on');
    const io = new IntersectionObserver(entries => {
      for (const en of entries) if (en.isIntersecting) { en.target.classList.add('in'); io.unobserve(en.target); }
    }, { rootMargin: '0px 0px -8% 0px' });
    els.forEach((el, i) => {
      el.classList.add('rv');
      el.style.transitionDelay = `${Math.min(i % 6, 5) * 60}ms`;
      io.observe(el);
    });
  }
}

// 往下拉的動畫：依捲動進度設 CSS 變數（--hp 主視覺、--p 各區塊），蘋果展示頁那種
{
  const reduce = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
  const hero = document.querySelector('.hero');
  const blocks = [...document.querySelectorAll('[data-sc]')];
  if (!reduce && (hero || blocks.length)) {
    document.documentElement.classList.add('sc-on');
    const clamp = v => Math.max(0, Math.min(1, v));
    document.querySelectorAll('[data-sc=strip] .mini').forEach((m, i) => m.style.setProperty('--d', [40, 90, 60, 120, 70, 100][i % 6]));
    const story = blocks.find(b => b.dataset.sc === 'story');
    const words = story ? [...story.querySelectorAll('.story-txt span')] : [];
    let ticking = false;
    const run = () => {
      ticking = false;
      const vh = window.innerHeight;
      if (hero) hero.style.setProperty('--hp', clamp(window.scrollY / (hero.offsetHeight * .9)).toFixed(3));
      for (const b of blocks) {
        const r = b.getBoundingClientRect();
        if (r.bottom < -vh || r.top > vh * 2) continue;
        let p;
        if (b.dataset.sc === 'story') {
          p = clamp(-r.top / (r.height - vh));
          const n = words.length;
          words.forEach((w, i) => w.classList.toggle('lit', p > (i + .5) / (n + .5) * .8));
        } else {
          p = clamp((vh - r.top) / (vh * .75));
        }
        b.style.setProperty('--p', p.toFixed(3));
      }
    };
    const onScroll = () => { if (!ticking) { ticking = true; requestAnimationFrame(run); } };
    addEventListener('scroll', onScroll, { passive: true });
    addEventListener('resize', onScroll);
    run();
  }
}

// 營業中／休息中（照台灣時間算）。國定假日不一定有開，不寫「營業中」，請客人先問
{
  // 2027 年放假日（人事行政總處 116 年辦公日曆表，含補假）。每年公布後補下一年
  const HOLIDAYS = new Set(['2027-02-04', '2027-02-05', '2027-02-06', '2027-02-07', '2027-02-08', '2027-02-09', '2027-02-10',
    '2027-02-28', '2027-03-01', '2027-04-04', '2027-04-05', '2027-04-06', '2027-04-30', '2027-05-01', '2027-06-09', '2027-09-15', '2027-09-28',
    '2027-10-10', '2027-10-11', '2027-10-25', '2027-12-24', '2027-12-25', '2027-12-31', '2028-01-01']);
  // 確定有開的國定假日：不要放進 HOLIDAYS，寫在這裡，那天過了字會自己收起來（英文加在 assets/en.js）
  const OPEN_DAYS = [['2027-01-01', '1/1 元旦照常營業']];
  const today = new Intl.DateTimeFormat('en-CA', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit' }).format(new Date());
  const sure = OPEN_DAYS.find(([d]) => d >= today);
  if (sure) for (const el of document.querySelectorAll('[data-holiday]')) el.textContent = T('{d}，其他國定假日先用 LINE 問', { d: T(sure[1]) });
  const els = document.querySelectorAll('[data-open]');
  if (els.length) {
    const p = Object.fromEntries(new Intl.DateTimeFormat('en-US', { timeZone: 'Asia/Taipei', year: 'numeric', month: '2-digit', day: '2-digit', hour: 'numeric', minute: 'numeric', hourCycle: 'h23' }).formatToParts(new Date()).map(x => [x.type, x.value]));
    const date = i => new Date(Date.UTC(Number(p.year), Number(p.month) - 1, Number(p.day) + i));   // 今天之後第 i 天
    const off = i => HOLIDAYS.has(date(i).toISOString().slice(0, 10));
    const t = Number(p.hour) * 60 + Number(p.minute);
    const opens = i => [null, 8, 8, 8, 8, 8, 10][date(i).getUTCDay()];
    const ZH = ['週日', '週一', '週二', '週三', '週四', '週五', '週六'];
    const next = () => {
      for (let i = 1; i <= 7; i++) {
        if (!opens(i)) continue;
        return off(i) ? T('遇到國定假日，來之前先用 LINE 問') : T('{d} {t} 開', { d: T(i === 1 ? '明天' : ZH[date(i).getUTCDay()]), t: opens(i) + ':00' });
      }
      return '';
    };
    let on = false, msg;
    const o = opens(0);
    if (!o) msg = T('週日公休・') + next();
    else if (off(0)) msg = T('今天是國定假日・來之前先用 LINE 問');
    else if (t < o * 60) msg = T('還沒開・今天 {t} 開', { t: o + ':00' });
    else if (t < 720) { on = true; msg = T('營業中・12:00 午休'); }
    else if (t < 780) msg = T('午休中・13:00 開');
    else if (t < 1020) { on = true; msg = T('營業中・17:00 休息'); }
    else msg = T('休息中・') + next();
    for (const el of els) { el.textContent = msg; el.dataset.on = on; el.hidden = false; }
  }
}

// 官網按鈕點了幾次（只送按鈕代號，不送個資；新系統 /public/hit）
{
  const api = document.body.dataset.api;
  if (api && navigator.sendBeacon) {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[data-hit]');
      if (a) try { navigator.sendBeacon(api + '/public/hit', JSON.stringify({ k: a.dataset.hit })); } catch (_) {}
    });
  }
}

// 線上詢價（ask.html）：買零件、賣報廢車、文件清單、查報廢進度
{
  const dataEl = document.getElementById('askData');
  if (dataEl) {
    const D = JSON.parse(dataEl.textContent);
    const $ = id => document.getElementById(id);
    const lineUrl = text => 'https://line.me/R/oaMessage/' + encodeURIComponent(D.line) + '/?' + encodeURIComponent(text);
    const one = (box, cb) => box.addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true';
      for (const x of box.querySelectorAll('.chip')) x.setAttribute('aria-pressed', 'false');
      b.setAttribute('aria-pressed', String(on)); cb && cb();
    });
    const picked = box => { const b = box.querySelector('.chip[aria-pressed=true]'); return b ? b.dataset.v : ''; };
    const copy = (btn, pre) => btn.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(pre.textContent); btn.textContent = T('複製好了'); } catch (_) { btn.textContent = T('請長按上面的文字複製'); }
      setTimeout(() => (btn.textContent = T('複製文字')), 2200);
    });
    // 叫法只對到一款才算；「喜美」有 K6、K11、K12 三款，就照客人打的寫，不幫他猜
    const findModel = v => {
      const k = kqNorm(v); if (!k) return;
      const byName = D.models.find(m => kqNorm(m.n) === k || (m.e && (kqNorm(m.e) === k || kqNorm(m.e.split(' ').slice(1).join(' ')) === k))); if (byName) return byName;
      const hit = D.models.filter(m => m.a && [m.a, ...m.a.split(/[（）()]/)].some(a => kqNorm(a) === k));
      return hit.length === 1 ? hit[0] : undefined;
    };
    // 訊息裡的車款：英文名後面補上店裡叫的中文名，同事才對得到（DELICA → 得利卡）
    const sayCar = v => { const m = EN && findModel(v); return m && HAN.test(m.n) && !v.includes(m.n) ? v + '（' + m.n + '）' : v; };
    const carName = v => { const m = findModel(v); return m ? (EN && m.e) || m.n : v; };
    const wa = (id, text) => { if ($(id)) $(id).href = WA + '?text=' + encodeURIComponent(text); };
    // 填了一半才提醒少什麼，不擋著不讓傳
    const missing = (el, list) => { const no = list.filter(x => !x[1]).map(x => x[0]); el.hidden = !no.length || no.length === list.length; el.textContent = T('還沒填{x}，補上報價比較快。', { x: no.map(x => T(x)).join(EN ? ', ' : '、') }); };

    // 分頁：網址 #parts／#car／#docs／#status 決定看哪一塊
    const panels = [...document.querySelectorAll('[data-panel]')], tabs = [...document.querySelectorAll('[data-tab]')];
    const showTab = id => {
      if (!panels.some(p => p.dataset.panel === id)) id = 'parts';
      for (const p of panels) p.hidden = p.dataset.panel !== id;
      for (const t of tabs) t.setAttribute('aria-current', t.dataset.tab === id ? 'page' : 'false');
    };
    document.documentElement.classList.add('ask-js');
    tabs.forEach(t => t.addEventListener('click', e => { e.preventDefault(); history.replaceState(null, '', '#' + t.dataset.tab); showTab(t.dataset.tab); }));
    addEventListener('hashchange', () => showTab(location.hash.slice(1)));
    showTab(location.hash.slice(1));
    // 從車款頁、場內車源過來：車款、年份、場內編號先帶好
    const from = new URLSearchParams(location.search), pre = (from.get('car') || '').slice(0, 30), preYear = /^\d{4}$/.test(from.get('year') || '') ? from.get('year') : '';
    let ref = pre && /^#?[\d-]{1,14}$/.test(from.get('ref') || '') ? from.get('ref') : '';
    if (pre) { const c = EN ? carName(pre) : pre; $('pCar').value = c; $('pYear').value = preYear; if (!ref) $('cCar').value = c; }

    // 買零件：點車（assets/car.js）或用清單選，兩邊是同一份
    const nameOf = p => (EN ? p.e.n : p.n), optOf = (p, o) => (EN ? p.e.o[o] : o);
    let sel = D.parts.some(p => p.id === from.get('part')) ? [{ id: from.get('part'), o: '' }] : [];   // [{ id, o }]，同一種零件可以選好幾個（左前車門＋左後車門）
    let stage3d = null;
    const grid = $('pGrid'), byId = id => D.parts.find(p => p.id === id);
    const solo = o => /^(一對|\d|自排|手排)/.test(o);   // 這幾種跟同一格的其他選項不會一起選
    const setSel = list => { sel = list; if (stage3d) stage3d.set(sel); drawGrid(); partsMsg(); };
    for (const p of D.parts) {
      const card = document.createElement('div'); card.className = 'part'; card.dataset.id = p.id;
      const b = document.createElement('button'); b.type = 'button'; b.className = 'part-btn'; b.setAttribute('aria-pressed', 'false');
      b.innerHTML = '<svg viewBox="0 0 48 48" aria-hidden="true" fill="none" stroke="currentColor" stroke-width="2.4" stroke-linecap="round" stroke-linejoin="round">' + p.svg + '</svg>';
      const name = document.createElement('b'); name.textContent = nameOf(p); const desc = document.createElement('small'); desc.textContent = EN ? p.e.d : p.d;
      b.append(name, desc); card.append(b);
      if (p.o.length) {
        const opts = document.createElement('div'); opts.className = 'chips part-opts';
        for (const o of p.o) { const c = document.createElement('button'); c.type = 'button'; c.className = 'chip'; c.dataset.v = o; c.textContent = optOf(p, o); c.setAttribute('aria-pressed', 'false'); opts.append(c); }
        opts.addEventListener('click', e => {
          const c = e.target.closest('.chip'); if (!c) return;
          const o = c.dataset.v, had = sel.some(x => x.id === p.id && x.o === o);
          let mine = sel.filter(x => x.id === p.id && x.o && x.o !== o && (had || (!solo(o) && !solo(x.o))));
          if (!had) mine.push({ id: p.id, o });
          if (!mine.length) mine = [{ id: p.id, o: '' }];
          setSel([...sel.filter(x => x.id !== p.id), ...mine]);
        });
        const more = document.createElement('div'); more.className = 'part-more'; more.inert = true; more.append(opts);
        card.append(more);
      }
      b.addEventListener('click', () => {
        const on = !sel.some(x => x.id === p.id);
        b.classList.remove('pop'); if (on) { void b.offsetWidth; b.classList.add('pop'); }
        setSel(on ? [...sel, { id: p.id, o: '' }] : sel.filter(x => x.id !== p.id));
      });
      b.addEventListener('animationend', () => b.classList.remove('pop'));
      grid.append(card);
    }
    function drawGrid() {
      for (const card of grid.children) {
        const mine = sel.filter(x => x.id === card.dataset.id), on = mine.length > 0;
        card.classList.toggle('on', on); card.querySelector('.part-btn').setAttribute('aria-pressed', String(on));
        const more = card.querySelector('.part-more'); if (more) more.inert = !on;
        for (const c of card.querySelectorAll('.chip')) c.setAttribute('aria-pressed', String(mine.some(x => x.o === c.dataset.v)));
      }
    }
    const ccBox = $('pCc'), ccText = (m, c) => (EN && m && m.ce[m.cc.indexOf(c)]) || c;
    const drawCc = () => {
      const m = findModel($('pCar').value); const keep = picked(ccBox);
      ccBox.replaceChildren();
      for (const c of (m ? m.cc : [])) { const b = document.createElement('button'); b.type = 'button'; b.className = 'chip'; b.dataset.v = c; b.textContent = ccText(m, c); b.setAttribute('aria-pressed', String(c === keep)); ccBox.append(b); }
      ccBox.parentElement.hidden = !ccBox.childElementCount;
    };
    one(ccBox, () => partsMsg()); one($('pShip'), () => partsMsg());
    function partsMsg() {
      const typed = $('pCar').value.trim(), cc = picked(ccBox), ccEn = ccText(findModel(typed), cc);
      const car = [sayCar(typed), HAN.test(cc) && ccEn !== cc ? cc + ' ' + ccEn : cc, $('pYear').value.trim()].filter(Boolean).join(' ');
      const some = D.parts.flatMap(p => sel.filter(x => x.id === p.id).map(x => [p.f.replace('{o}', x.o).replace('{n}', p.n).trim(), EN ? p.e.full[x.o] || p.e.n : '']));
      const items = some.map(x => x.filter(Boolean).join(' '));
      const got = $('pPicked'); if (got) got.textContent = items.length ? T('選了：') + some.map(x => x[1] || x[0]).join(EN ? ', ' : '、') : T('還沒選，點上面的車就可以。');
      if ($('pOther').value.trim()) items.push($('pOther').value.trim());
      // 零件選好了，一種就是一件；要好幾件寫在補充，空的「數量」不用帶
      const lines = D.fmt.filter(l => !(items.length && l.startsWith('數量'))).map(l => l.replace('{car}', car));
      const set = (key, v) => { const i = lines.findIndex(l => l.startsWith(key + '：')); if (i >= 0) lines[i] = key + '：' + v; };
      set('要什麼零件', items.join(EN ? ', ' : '、'));
      set('自取或寄送', both(picked($('pShip'))));
      set('怎麼稱呼', $('pName').value.trim());
      if (ref) lines.splice(2, 0, '場內編號' + '：' + ref);
      $('pRef').hidden = !ref; $('pRef').textContent = ref ? T('問的是場內 {r} 這台', { r: ref }) : '';
      missing($('pMiss'), [['車款', $('pCar').value.trim()], ['年份', $('pYear').value.trim()], ['要什麼零件', items.length], ['怎麼拿', picked($('pShip'))]]);
      const text = lines.map(l => { const i = l.indexOf('：'); return i < 0 ? both(l) : row(l.slice(0, i), both(l.slice(i + 1))); }).join('\n');
      $('pMsg').textContent = text; $('pSend').href = lineUrl(text); wa('pWa', text);
      if (stage3d) stage3d.refresh();
    }
    ['pCar', 'pYear', 'pOther', 'pName'].forEach(id => $(id).addEventListener('input', () => { if (id === 'pCar') drawCc(); if (id === 'pCar' || (id === 'pYear' && preYear)) ref = ''; partsMsg(); }));
    drawCc(); partsMsg(); copy($('pCopy'), $('pMsg'));

    // 換語言時帶著走：填的字、按的選項、選的零件（kqMove 在最下面）。車款存店裡的叫法，另一種語言再換回自己的
    const BOXES = ['pCar', 'pYear', 'pOther', 'pName', 'cCar', 'cYear', 'cWhere', 'cName', 'sPlate', 'sCode'], CHIPS = ['pShip', 'cRun', 'cWay', 'cWho', 'dWho', 'dIf', 'pCc'];
    const cars = id => id === 'pCar' || id === 'cCar';
    window.kqForm = {
      get: () => ({ sel, ref, v: BOXES.map(id => { const v = $(id).value, m = cars(id) && findModel(v); return m ? m.n : v; }), c: CHIPS.map(id => [...$(id).querySelectorAll('.chip[aria-pressed=true]')].map(b => b.dataset.v)) }),
      set: f => {
        BOXES.forEach((id, i) => { $(id).value = cars(id) ? carName(f.v[i]) : f.v[i]; }); ref = f.ref; drawCc();
        CHIPS.forEach((id, i) => { for (const b of $(id).querySelectorAll('.chip')) b.setAttribute('aria-pressed', String(f.c[i].includes(b.dataset.v))); });
        ifs = new Set(f.c[5]); $('cWhereBox').hidden = picked($('cWay')) !== '要拖車'; setSel(f.sel); carMsg(); drawDocs();
      },
    };

    // 點車選零件：看到「買零件」才載入；載不到就收起來，照樣用清單選
    const carBox = $('car3d'), listBox = $('pList');
    const loadCar = async () => {
      const add = (tag, attrs) => new Promise((yes, no) => { const n = Object.assign(document.createElement(tag), attrs); n.onload = yes; n.onerror = no; document.head.append(n); });
      listBox.open = false; carBox.hidden = false;
      try {
        await Promise.all([add('link', { rel: 'stylesheet', href: carBox.dataset.css }), add('script', { src: carBox.dataset.js })]);
        const c = await carStage(carBox, { base: KQ_ROOT + 'assets/car/', parts: D.parts, car: $('pCar'), year: $('pYear'), href: () => $('pSend').href, wa: EN && (() => $('pWa').href), onChange: list => { sel = list; drawGrid(); partsMsg(); } });
        stage3d = c; if (sel.length) c.set(sel);
      } catch (_) { carBox.closest('.ask-car').hidden = true; listBox.open = true; $('pPicked').hidden = true; }
    };
    let asked = false;
    const wantCar = () => { if (!asked && carBox && !$('parts').hidden) { asked = true; loadCar(); } };
    tabs.forEach(t => t.addEventListener('click', wantCar)); addEventListener('hashchange', wantCar); wantCar();

    // 賣報廢車
    one($('cRun'), () => carMsg()); one($('cWho'), () => carMsg());
    one($('cWay'), () => { $('cWhereBox').hidden = picked($('cWay')) !== '要拖車'; carMsg(); });
    function carMsg() {
      const m = findModel($('cCar').value);
      const way = picked($('cWay'));
      const lines = [both('【報廢車估價】'), row('車款', m ? sayCar((EN && m.e) || m.n) : $('cCar').value.trim()), row('年份', $('cYear').value.trim()), row('能不能發動', both(picked($('cRun')))),
        row('怎麼過來', both(way) + (way === '要拖車' && $('cWhere').value.trim() ? '（' + $('cWhere').value.trim() + '）' : '')),
        row('誰來辦', both(picked($('cWho')))), row('怎麼稱呼', $('cName').value.trim()), row('照片', both('車頭、車尾、側面、儀表板各一張（接著傳）'))];
      const text = lines.join('\n');
      $('cMsg').textContent = text; $('cSend').href = lineUrl(text); wa('cWa', text);
      missing($('cMiss'), [['車款', $('cCar').value.trim()], ['年份', $('cYear').value.trim()], ['能不能發動', picked($('cRun'))], [way === '要拖車' ? '車子在哪裡' : '怎麼過來', way === '要拖車' ? $('cWhere').value.trim() : way]]);
    }
    ['cCar', 'cYear', 'cWhere', 'cName'].forEach(id => $(id).addEventListener('input', carMsg));
    carMsg(); copy($('cCopy'), $('cMsg'));

    // 文件清單（跟客戶須知的表一樣；打勾記在這支手機）
    const BASE = {
      self: ['車牌兩面', '行照', '車主身分證', '車主印章'],
      agent: ['車牌兩面', '行照', '車主身分證', '車主印章', '代辦人身分證', '委託書'],
      company: ['車牌兩面', '行照', '公司登記證明', '公司大小章'],
      // 車主過世：照公路局寫的報廢文件（168.motc.gov.tw/theme/news/post/1906121102297），2026-12-30
      heir: ['車牌兩面', '行照', '繼承人的身分證（要能證明跟車主的關係）', '繼承人的印章'],
    };
    const IF = {
      plate: ['車牌兩面', '警察局的報案證明（車牌不見了先去報案）'],
      tax: [null, '先繳清公路養管費（以前的燃料費）和交通罰單，才辦得了報廢'],
    };
    // 瀏覽器擋住儲存空間（隱私設定）也要能用：讀不到、存不進去就只記在這一頁
    let ticked = new Set();
    try { ticked = new Set(JSON.parse(localStorage.getItem('kq-docs') || '[]')); } catch (_) {}
    const saveTicks = () => { try { localStorage.setItem('kq-docs', JSON.stringify([...ticked])); } catch (_) {} };
    let ifs = new Set();
    $('dIf').addEventListener('click', e => {
      const b = e.target.closest('.chip'); if (!b) return;
      const on = b.getAttribute('aria-pressed') !== 'true'; b.setAttribute('aria-pressed', String(on));
      on ? ifs.add(b.dataset.v) : ifs.delete(b.dataset.v); drawDocs();
    });
    one($('dWho'), () => drawDocs());
    function drawDocs() {
      // 車主過世換成繼承人那一張，上面選誰來辦都一樣
      const dead = ifs.has('dead'); $('dAsk').hidden = !dead;
      if (dead) $('dAsk').href = lineUrl(tell('車主過世了，由家人來辦報廢。我先拍文件，請幫我看還缺什麼。'));
      let list = [...BASE[dead ? 'heir' : picked($('dWho')) || 'self']];
      for (const k of ifs) { if (!IF[k]) continue; const [drop, add] = IF[k]; if (drop) list = list.filter(x => x !== drop); list.push(add); }
      const ul = $('dList'); ul.replaceChildren();
      for (const item of list) {
        const li = document.createElement('li'); const b = document.createElement('button'); b.type = 'button';
        b.setAttribute('aria-pressed', String(ticked.has(item))); b.textContent = T(item);
        b.addEventListener('click', () => { ticked.has(item) ? ticked.delete(item) : ticked.add(item); saveTicks(); b.setAttribute('aria-pressed', String(ticked.has(item))); docsDone(list); });
        li.append(b); ul.append(li);
      }
      docsDone(list);
    }
    function docsDone(list) {
      const n = list.filter(x => ticked.has(x)).length;
      $('dDone').textContent = n === list.length ? T('都準備好了。來之前先用 LINE 約時間。') : T('準備好 {n} / {all} 樣。少一樣就要等補件，車子也要多放好幾天。', { n, all: list.length });
      if (ifs.has('dead')) $('dDone').textContent += (EN ? ' ' : '') + T('委託別人來辦，再加代辦人身分證。過世一年內要辦，超過一年車牌會被註銷。');
    }
    drawDocs();

    // 查報廢進度（新系統 /public/status：車牌＋引擎號碼末 4 碼）
    $('stForm').addEventListener('submit', async e => {
      e.preventDefault();
      const out = $('sOut'), go = $('sGo');
      const plate = $('sPlate').value.trim(), code = $('sCode').value.trim();
      if (!plate || code.length !== 4) { const p = document.createElement('p'); p.className = 'st-msg'; p.textContent = T('車牌和引擎號碼末 4 碼都要填。'); out.replaceChildren(p); return; }
      go.disabled = true; go.textContent = T('查詢中…');
      let r;
      try {
        const res = await fetch(D.api + '/public/status', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ plate, code }) });
        r = await res.json();
      } catch (_) { r = { found: false, message: '現在查不到，請直接用 LINE 問我們。' }; }
      go.disabled = false; go.textContent = T('查詢');
      out.replaceChildren();
      const say = tell('我想問報廢進度：車牌 {p}', { p: plate.toUpperCase() }), askLine = document.createElement('div'); askLine.className = 'btns';
      for (const [href, hit, text, cls] of [[lineUrl(say), 'line-ask', T(r.found ? '有問題用 LINE 問' : '用 LINE 問這台'), ''], ...(EN ? [[WA + '?text=' + encodeURIComponent(say), 'whatsapp', 'WhatsApp', ' wa']] : [])]) {
        const a = document.createElement('a'); a.className = 'btn sm' + cls; a.href = href; a.dataset.hit = hit; a.textContent = text; askLine.append(a);
      }
      if (!r.found) { const p = document.createElement('p'); p.className = 'st-msg'; p.textContent = T(r.message || '查不到這台車，請用 LINE 問我們。'); out.append(p, askLine); return; }
      const ol = document.createElement('ol'); ol.className = 'st-steps';
      for (const s of r.steps) {
        const li = document.createElement('li'); li.dataset.done = s.done;
        const b = document.createElement('b'); b.textContent = T(s.label);
        const sm = document.createElement('small'); sm.textContent = s.done ? (s.date ? s.date.replace(/-/g, '/') : T('完成')) : T('還沒到這一步');
        li.append(b, sm); ol.append(li);
      }
      out.append(ol);
      if (r.registry) { const p = document.createElement('p'); p.className = 'st-msg'; p.textContent = T('車籍：') + T(r.registry); out.append(p); }
      out.append(askLine);
      try { navigator.sendBeacon(D.api + '/public/hit', JSON.stringify({ k: 'status' })); } catch (_) {}
    });
  }
}

// 線上客服（2026-12-09）：右下角小視窗，問新系統 /public/chat（AI 只照公開規定回答、不報價），
// 對話只存在這個分頁（sessionStorage），不存到伺服器。回答裡的 <<LINE>>…<</LINE>> 變成「用 LINE 傳」按鈕、<<PAGE:…>> 變成頁面按鈕
{
  const api = document.body.dataset.api;
  if (api) {
    const LINE = '@375juggy';
    const lineUrl = t => 'https://line.me/R/oaMessage/' + encodeURIComponent(LINE) + '/?' + encodeURIComponent(t);
    const PAGES = {
      'ask.html#parts': '買零件：看圖挑零件', 'ask.html#car': '報廢車估價', 'ask.html#docs': '要帶的文件清單',
      'ask.html#status': '查報廢進度', 'inventory.html': '場內車源', 'models.html': '常收車款',
      'guide.html': '客戶須知', 'about.html': '車場介紹、怎麼來'
    };
    const KEY = 'kq-chat';
    const MAX = 400;
    const HELLO = T('你好，我是開群的線上客服。可以問我怎麼買零件、報廢要帶什麼、營業時間，或場內有沒有某款車。價錢要看車況，會幫你整理好用 LINE 傳給我們報價。');
    const ASKS = ['報廢車要帶什麼文件？', '怎麼買零件？', '場內有 ALTIS 嗎？', '可以到府拖車嗎？'].map(q => T(q));
    let turns = [];
    try { turns = JSON.parse(sessionStorage.getItem(KEY) || '[]'); } catch (_) { turns = []; }
    const keep = () => { turns = turns.slice(-24); try { sessionStorage.setItem(KEY, JSON.stringify(turns)); } catch (_) {} };

    const el = (tag, cls, text) => { const e = document.createElement(tag); if (cls) e.className = cls; if (text != null) e.textContent = text; return e; };
    const fab = el('button', 'chat-fab');
    fab.type = 'button';
    fab.setAttribute('aria-label', T('打開線上客服'));
    fab.innerHTML = '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M4 5.5A2.5 2.5 0 0 1 6.5 3h11A2.5 2.5 0 0 1 20 5.5v8a2.5 2.5 0 0 1-2.5 2.5H10l-4.2 3.6c-.5.4-1.3.1-1.3-.6V16A2.5 2.5 0 0 1 4 13.5z" fill="currentColor"/><circle cx="8.5" cy="9.5" r="1.2" fill="#fff"/><circle cx="12" cy="9.5" r="1.2" fill="#fff"/><circle cx="15.5" cy="9.5" r="1.2" fill="#fff"/></svg>'; fab.append(el('span', '', T('線上客服')));
    const box = el('section', 'chat-box');
    box.hidden = true;
    box.setAttribute('aria-label', T('線上客服'));
    box.innerHTML = '<header><div><b>' + T('線上客服') + '</b><small>' + T('AI 自動回覆・價錢由專人在 LINE 報') + '</small></div><button type="button" class="chat-x" aria-label="' + T('關掉') + '">×</button></header><div class="chat-log" aria-live="polite"></div><div class="chat-asks"></div><form class="chat-form"><textarea rows="1" maxlength="' + MAX + '" placeholder="' + T('想問什麼？') + '" aria-label="' + T('輸入問題') + '"></textarea><button type="submit">' + T('送出') + '</button></form><p class="chat-note">' + T('請不要打身分證字號、電話。回答僅供參考，以 LINE 回覆為準。') + '</p>';
    document.body.append(fab, box);
    const log = box.querySelector('.chat-log'), asks = box.querySelector('.chat-asks'), form = box.querySelector('form'), input = form.querySelector('textarea'), send = form.querySelector('button');

    // 回答文字 → 段落＋按鈕（只認固定的頁面，LINE 訊息一律用我們的帳號）
    const render = text => {
      const wrap = el('div', 'chat-msg bot');
      let rest = String(text || '');
      const lines = [];
      rest = rest.replace(/<<LINE>>\s*([\s\S]*?)\s*<<\/LINE>>/g, (_, m) => { lines.push(m.trim()); return ''; });
      const pages = [];
      rest = rest.replace(/<<PAGE:([^>\s]+)>>[^\n]*/g, (_, p) => { if (PAGES[p] && !pages.includes(p)) pages.push(p); return ''; });
      rest = rest.replace(/\*\*(.+?)\*\*/g, '$1').replace(/\n{3,}/g, '\n\n').trim();
      if (rest) for (const para of rest.split(/\n{2,}/)) wrap.append(el('p', null, para));
      for (const m of lines) {
        const pre = el('pre', 'chat-draft', m);
        const a = el('a', 'chat-line', T('用 LINE 傳這段'));
        a.href = lineUrl(m); a.target = '_blank'; a.rel = 'noopener'; a.dataset.hit = 'line-ask';
        wrap.append(pre, a);
        if (EN) { const w = el('a', 'chat-line', 'Send on WhatsApp'); w.href = WA + '?text=' + encodeURIComponent(m); w.target = '_blank'; w.rel = 'noopener'; w.dataset.hit = 'whatsapp'; wrap.append(w); }
      }
      if (pages.length) {
        const row = el('div', 'chat-pages');
        for (const p of pages) { const a = el('a', 'chat-page', T(PAGES[p]) + ' ›'); a.href = KQ_ROOT + (EN ? 'en/' : '') + p; a.addEventListener('click', () => open(false, true)); row.append(a); }
        wrap.append(row);
      }
      return wrap;
    };
    const paint = (fresh) => {
      log.replaceChildren(render(HELLO));
      for (const t of turns) log.append(t.role === 'user' ? el('div', 'chat-msg me', t.content) : render(t.content));
      if (fresh && turns.length) log.lastElementChild.classList.add('new');
      // failed：沒問成的那一題和「用 LINE 問」按鈕，畫面留著，但不送給 AI 當前面的對話
      asks.hidden = turns.length > 0;
      log.scrollTop = log.scrollHeight;
    };
    for (const q of ASKS) {
      const b = el('button', 'chip', q); b.type = 'button';
      b.addEventListener('click', () => ask(q));
      asks.append(b);
    }
    let busy = false;
    async function ask(q) {
      q = q.trim().slice(0, MAX);
      if (!q || busy) return;
      busy = true; send.disabled = true; input.value = ''; input.style.height = '';
      turns.push({ role: 'user', content: q }); keep();
      const history = turns.filter(t => !t.failed).slice(-12);
      paint(true);
      const wait = el('div', 'chat-msg bot wait new'); wait.innerHTML = '<i></i><i></i><i></i>'; log.append(wait); log.scrollTop = log.scrollHeight;
      let r;
      try {
        const res = await fetch(api + '/public/chat', { method: 'POST', headers: { 'Content-Type': 'text/plain' }, body: JSON.stringify({ messages: history, ...(EN ? { lang: 'en' } : {}) }) });
        r = await res.json();
      } catch (_) { r = { ok: false }; }
      const reply = r && r.ok ? r.answer : ((r && r.message) || T('現在連不上，直接用 LINE @375juggy 問我們最快。')) + '\n<<LINE>>\n' + q + '\n<</LINE>>';
      if (r && r.ok) { turns.push({ role: 'assistant', content: reply }); keep(); paint(true); }
      else { turns[turns.length - 1].failed = true; turns.push({ role: 'assistant', content: reply, failed: true }); keep(); paint(true); }
      busy = false; send.disabled = false; input.focus();
    }
    form.addEventListener('submit', e => { e.preventDefault(); ask(input.value); });
    input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); ask(input.value); } });
    input.addEventListener('input', () => { input.style.height = ''; input.style.height = Math.min(input.scrollHeight, 120) + 'px'; });
    // 點了頁面按鈕：先關掉視窗（同一頁只換分頁時，手機才看得到結果），不搶焦點
    const calm = () => matchMedia('(prefers-reduced-motion: reduce)').matches;
    function open(on, quiet) {
      fab.hidden = on;
      if (on) { box.classList.remove('out'); box.hidden = false; paint(); setTimeout(() => input.focus(), 50); return; }
      if (!quiet) fab.focus();
      if (box.hidden) return;
      if (calm()) { box.hidden = true; return; }
      box.classList.add('out');
      setTimeout(() => { if (box.classList.contains('out')) { box.hidden = true; box.classList.remove('out'); } }, 170);
    }
    fab.addEventListener('click', () => open(true));
    box.querySelector('.chat-x').addEventListener('click', () => open(false));
    document.addEventListener('keydown', e => { if (e.key === 'Escape' && !box.hidden && !box.classList.contains('out')) open(false); });
  }
}

// LINE 帶訊息的網址只有手機能用（LINE 官方文件：電腦版不支援），電腦按下去會跑到 LINE 首頁、訊息不見。
// 所以電腦改成跳一個小視窗：手機掃條碼 → line.html 把同一段訊息帶到手機，再按一下打開 LINE。
{
  const ua = navigator.userAgent;
  const phone = /Android|iPhone|iPad|iPod/i.test(ua) || (/Macintosh/.test(ua) && navigator.maxTouchPoints > 1);
  const textOf = a => { const i = a.href.indexOf('/?'); try { return i < 0 ? '' : decodeURIComponent(a.href.slice(i + 2)); } catch (_) { return ''; } };
  const pack = t => btoa(String.fromCharCode(...new TextEncoder().encode(t))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  const unpack = t => new TextDecoder().decode(Uint8Array.from(atob(t.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt(0)));

  // 手機掃了條碼開的那一頁
  const got = document.getElementById('lineMsg');
  if (got) {
    let text = '';
    try { text = unpack(location.hash.slice(1)).slice(0, 1000); } catch (_) {}
    const go = document.getElementById('lineGo');
    if (text) {
      got.textContent = text;
      go.href = 'https://line.me/R/oaMessage/' + encodeURIComponent('@375juggy') + '/?' + encodeURIComponent(text);
      go.dataset.hit = text.startsWith('【詢價】') ? 'line-ask-parts' : text.startsWith('【報廢車估價】') ? 'line-car' : 'line-ask';
    } else { got.hidden = true; document.getElementById('lineNone').hidden = false; go.textContent = T('加 LINE 好友'); }
  }

  let box = null, qrJs = null;
  const el = (tag, cls, text) => { const x = document.createElement(tag); if (cls) x.className = cls; if (text) x.textContent = text; return x; };
  const loadQr = () => qrJs || (qrJs = new Promise((yes, no) => { const s = el('script'); s.src = KQ_ROOT + document.body.dataset.qr; s.onload = yes; s.onerror = () => { qrJs = null; no(); }; document.head.append(s); }));
  const show = async (text, link) => {
    if (!box) {
      box = el('dialog', 'kq-send'); box.setAttribute('aria-labelledby', 'kqSendT');
      box.addEventListener('keydown', e => { if (e.key === 'Escape') e.stopPropagation(); });   // 只關這個視窗，不要連後面的零件選項一起關
      box.addEventListener('click', e => { if (e.target === box) box.close(); });
      document.body.append(box);
    }
    const x = el('button', 'kq-send-x', '×'); x.type = 'button'; x.setAttribute('aria-label', T('關掉')); x.addEventListener('click', () => box.close());
    const h = el('h2', '', T('用手機掃一下，就能傳')); h.id = 'kqSendT';
    const code = el('div', 'kq-send-qr'), pre = el('pre', '', text), copy = el('button', 'btn sm', T('複製文字')); copy.type = 'button';
    copy.addEventListener('click', async () => {
      try { await navigator.clipboard.writeText(text); copy.textContent = T('複製好了'); } catch (_) { const r = document.createRange(); r.selectNodeContents(pre); const s = getSelection(); s.removeAllRanges(); s.addRange(r); copy.textContent = T('已選取，請按複製'); }
      setTimeout(() => { copy.textContent = T('複製文字'); }, 2200);
    });
    const main = el('div', 'kq-send-in'), side = el('div');
    side.append(pre, copy, el('p', 'note', T('電腦版 LINE 有加我們的話，複製文字貼到 @375juggy 也可以。')));
    // 手機、平板開「電腦版網站」會被當成電腦，沒辦法掃自己：給一個直接打開的連結（有觸控的才出現）
    if (navigator.maxTouchPoints > 0) {
      const p = el('p', 'note'), a = el('a', 'kq-send-here', T('這台就是手機，直接打開 LINE'));
      a.href = link.href; a.dataset.direct = '1'; a.dataset.hit = link.dataset.hit || 'line-ask'; a.addEventListener('click', () => box.close());
      p.append(a); side.append(p);
    }
    main.append(code, side);
    const lead = el('p', 'lead', T('打開手機相機對著條碼，這段訊息就會帶到手機上。'));
    box.replaceChildren(x, h, lead, main);
    box.showModal(); h.tabIndex = -1; h.focus();
    try {
      await loadQr();
      const q = kqQR(KQ_ROOT + (EN ? 'en/' : '') + 'line.html#' + pack(text)), size = q.n + 8;
      let d = ''; for (let i = 0; i < q.n; i++) for (let j = 0; j < q.n; j++) if (q.on(j, i)) d += `M${j + 4} ${i + 4}h1v1h-1z`;
      code.innerHTML = `<svg viewBox="0 0 ${size} ${size}" role="img" aria-label="QR code" shape-rendering="crispEdges"><path fill="#fff" d="M0 0h${size}v${size}H0z"/><path d="${d}"/></svg>`;
    } catch (_) { code.hidden = true; h.textContent = T('把這段傳到我們的 LINE'); lead.textContent = T('複製文字，貼到 LINE @375juggy 就可以。'); }
  };
  if (!phone && window.HTMLDialogElement) {
    document.addEventListener('click', e => {
      const a = e.target.closest('a[href*="line.me/R/oaMessage/"]'), text = a && textOf(a);
      if (!text || a.dataset.direct) return;
      e.preventDefault(); e.stopImmediatePropagation();   // 這裡不算點擊次數，手機真的打開 LINE 才算
      show(text, a);
    }, true);
  }

  // 手機：按「用 LINE 傳」時順便把訊息複製起來，萬一 LINE 帶進去的字變成問號，清掉貼上就好
  document.addEventListener('click', e => {
    const a = e.target.closest('a[href*="line.me/R/oaMessage/"]'), text = a && textOf(a);
    if (!text || !navigator.clipboard) return;
    navigator.clipboard.writeText(text).then(() => {
      let t = document.querySelector('.kq-toast');
      if (!t) { t = el('div', 'kq-toast'); t.setAttribute('role', 'status'); document.body.append(t); }
      t.textContent = T('訊息也複製好了。LINE 裡的字如果不對，清掉後貼上就可以。');
      t.classList.add('on'); clearTimeout(t._h); t._h = setTimeout(() => t.classList.remove('on'), 6000);
    }, () => {});
  });
}

// 按 EN／中文：同一頁、同一個位置，填到一半的詢價也帶過去（只記在這個分頁，用完就清掉）
{
  const KEY = 'kq-move', page = location.href.split(/[?#]/)[0].slice(KQ_ROOT.length).replace(/^en\//, '').replace(/(^|\/)index$|(?:(^|\/)index)?\.html$/, '$1$2');
  const blocks = () => [...document.querySelectorAll('main > *')].filter(x => x.offsetHeight), TOP = 90;
  window.kqKeep = () => {
    const list = blocks(), i = list.reduce((a, x, k) => (x.getBoundingClientRect().top <= TOP ? k : a), 0), r = list[i].getBoundingClientRect();
    try { sessionStorage.setItem(KEY, JSON.stringify({ page, i, y: scrollY < 5 ? null : (TOP - r.top) / r.height, t: Date.now(), f: window.kqForm && kqForm.get() })); } catch (_) {}
  };
  let m = null;
  try { m = JSON.parse(sessionStorage.getItem(KEY)); sessionStorage.removeItem(KEY); } catch (_) {}
  if (m && m.page === page && Date.now() - m.t < 20000) {
    if (m.f && window.kqForm) try { kqForm.set(m.f); } catch (_) {}
    let mine = true;   // 客人自己開始捲了就不要再拉
    for (const n of ['wheel', 'touchstart', 'keydown']) addEventListener(n, () => { mine = false; }, { once: true, passive: true });
    const back = () => { const x = blocks()[m.i]; if (!mine) return; if (m.y === null || !x) return scrollTo({ top: 0, behavior: 'instant' }); const r = x.getBoundingClientRect(); scrollTo({ top: scrollY + r.top + r.height * m.y - TOP, behavior: 'instant' }); };
    back(); addEventListener('load', () => setTimeout(back, 60));
  }
}
