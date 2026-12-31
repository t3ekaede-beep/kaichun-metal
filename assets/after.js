// 車子交給我們以後：看得到才下載、才播放；點步驟就跳到那一段。影片載不到或網路慢時，先看那一段的照片。
{
  const box = document.getElementById('after');
  const v = box && box.querySelector('video');
  if (v) {
    const stage = box.querySelector('.after-stage'), steps = [...box.querySelectorAll('.after-steps li')];
    const at = steps.map(b => Number(b.dataset.t)), ctl = box.querySelector('.after-ctl');
    const calm = matchMedia('(prefers-reduced-motion: reduce)').matches || (navigator.connection && navigator.connection.saveData);
    box.classList.add('after-js');
    v.removeAttribute('controls');
    ctl.hidden = false;

    let hold = 0, cur = -1, wants = !calm, seen = false, still = null, failed = false, target = null;
    const imgs = steps.map(() => null);
    const load = () => { if (v.preload === 'none') { v.preload = 'auto'; v.load(); } };
    // 先放那一段的照片，影片跟上了再淡掉
    const hideStill = () => { if (still) { still.classList.remove('on'); still = null; } };
    const showStill = i => {
      if (!imgs[i]) {
        const m = imgs[i] = new Image();
        m.alt = ''; m.decoding = 'async'; m.src = steps[i].dataset.img;
        stage.insertBefore(m, ctl);
        void m.offsetWidth;
      }
      if (still && still !== imgs[i]) still.classList.remove('on');
      still = imgs[i]; still.classList.add('on');
    };
    const mark = i => {
      if (i === cur) return;
      cur = i;
      steps.forEach((li, k) => {
        li.classList.toggle('on', k === i);
        const b = li.firstElementChild;
        if (k === i) b.setAttribute('aria-current', 'step'); else b.removeAttribute('aria-current');
      });
    };
    const ready = t => { for (let k = 0; k < v.buffered.length; k++) if (v.buffered.start(k) <= t && v.buffered.end(k) > t + .3) return true; return false; };
    const end = i => i + 1 < at.length ? at[i + 1] : v.duration || at[i] + 4;
    const face = () => {
      const s = v.ended ? 'again' : v.paused && !hold ? 'play' : 'pause';
      ctl.dataset.s = s;
      ctl.setAttribute('aria-label', kqT({ again: '從頭再看一次', play: '播放', pause: '暫停' }[s]));
    };
    const play = () => {
      if (failed) return;
      load();
      const p = v.play();
      if (p) p.catch(e => { if (e.name === 'NotAllowedError') { wants = false; face(); } });   // 省電模式不給自動播放：停在照片，按播放再播。被自己的暫停打斷（等下載、捲走）不算，之後會接著播
    };
    const go = i => {
      mark(i);
      target = at[i] + .02;
      if (failed) return showStill(i);
      if (!ready(target) || (calm && !wants)) showStill(i);   // 那一段還沒下載到，先放照片
      load();
      if (v.readyState >= 1) { v.currentTime = target; target = null; }
      if (calm && !wants) return;
      drop(); wants = true; play();
    };

    v.addEventListener('loadedmetadata', () => { if (target !== null) { v.currentTime = target; target = null; } });
    // 網路太慢、播到一半沒了：停下來存幾秒再接著播，不要一頓一頓的
    const ahead = () => { for (let k = 0; k < v.buffered.length; k++) if (v.buffered.start(k) <= v.currentTime + .1 && v.buffered.end(k) > v.currentTime) return v.buffered.end(k) - v.currentTime; return 0; };
    const drop = () => { clearInterval(hold); hold = 0; };
    const enough = () => ahead() >= Math.min(5, v.duration - v.currentTime - .1);
    v.addEventListener('waiting', () => {
      if (hold || v.currentTime < .5 || enough()) return;   // 已經下載夠了，只是手機還在準備畫面，不要去暫停它
      hold = setInterval(() => {
        if (!enough()) { if (!v.paused) v.pause(); return; }
        drop();
        if (seen && wants) play(); else face();
      }, 250);
    });
    // 影片真的有新畫面了，才把照片拿掉
    v.addEventListener('timeupdate', () => { if (!v.seeking && !v.paused && v.readyState > 2) hideStill(); });
    v.addEventListener('error', () => { failed = true; ctl.hidden = true; showStill(Math.max(0, cur)); }, true);
    for (const n of ['play', 'pause', 'ended']) v.addEventListener(n, face);

    let raf = 0;
    const tick = () => {
      raf = 0;
      if (target === null && !v.seeking) {
        const t = v.currentTime;
        let i = 0;
        while (i + 1 < at.length && t >= at[i + 1]) i++;
        mark(i);
        steps[i].style.setProperty('--w', Math.min(1, Math.max(0, (t - at[i]) / (end(i) - at[i]))).toFixed(3));
      }
      if (!v.paused && !v.ended) raf = requestAnimationFrame(tick);
    };
    const run = () => { if (!raf) raf = requestAnimationFrame(tick); };
    v.addEventListener('play', run); v.addEventListener('seeked', run); v.addEventListener('ended', run);

    steps.forEach((b, i) => b.addEventListener('click', () => { b.style.setProperty('--w', 0); go(i); }));
    ctl.addEventListener('click', () => {
      if (v.ended) { wants = true; go(0); }
      else if (v.paused && !hold) { wants = true; play(); }
      else { drop(); wants = false; v.pause(); face(); }
    });

    // 快捲到才下載；看得到一半才播，捲走就停
    if ('IntersectionObserver' in window) {
      if (!calm) new IntersectionObserver((en, o) => { if (en.some(x => x.isIntersecting)) { load(); o.disconnect(); } }, { rootMargin: '500px 0px' }).observe(stage);
      new IntersectionObserver(en => {
        const on = en[en.length - 1].intersectionRatio >= .5;
        if (on === seen) return;
        seen = on;
        if (on && wants && !hold && !v.ended) play();
        else if (!on && !v.paused) v.pause();
      }, { threshold: [0, .5, 1] }).observe(stage);
    } else if (wants) play();
    if (calm) showStill(0);
    mark(0); face();
  }
}
