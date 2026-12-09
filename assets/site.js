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
        msg.textContent = '已複製，貼到 LINE 就可以';
      } catch (e) {
        const r = document.createRange();
        r.selectNodeContents(fmt);
        const s = window.getSelection();
        s.removeAllRanges();
        s.addRange(r);
        msg.textContent = '已選取，請按複製';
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
    const apply = () => {
      const text = (q && q.value || '').trim().toLowerCase();
      let shown = 0;
      for (const el of items) {
        let ok = !text || (el.dataset.search || '').includes(text);
        for (const k in state) if (state[k] && el.dataset[k] !== state[k]) ok = false;
        el.hidden = !ok;
        if (ok) shown++;
      }
      if (count) count.textContent = `${shown} 筆`;
      if (none) none.hidden = shown > 0;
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
          words.forEach((w, i) => w.classList.toggle('lit', p > (i + .3) / (n + .3)));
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
