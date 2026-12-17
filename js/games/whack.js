// Maulwurf hauen: Es tauchen Begriffe auf, nur die passenden treffen. 45 Sekunden.
import { shuffle, renderMath, esc } from '../ui.js';
import { recordGameItem } from '../store.js';

// Brauchbar, wenn eine Gruppe mindestens 3 Begriffe hat und die anderen zusammen auch
export function usable(gc) {
  return gc.groups.some(g => g.cats.some((c, j) => g.items.filter(x => x.cat === j).length >= 3 && g.items.filter(x => x.cat !== j).length >= 3));
}

export function start(root, gc, done) {
  const opts = [];
  gc.groups.forEach(g => g.cats.forEach((c, j) => {
    const yes = g.items.filter(x => x.cat === j), no = g.items.filter(x => x.cat !== j);
    if (yes.length >= 3 && no.length >= 3) opts.push({ g, j, yes, no });
  }));
  const o = opts[Math.floor(Math.random() * opts.length)];
  const DUR = 45;
  let score = 0, hits = 0, misses = 0, left = DUR, timers = [], over = false;
  const t0 = Date.now();
  const holes = Array(9).fill(null);

  root.innerHTML = `<div class="gstat"><span id="sc">0<small>Punkte</small></span><span id="tl">${DUR} s<small>Zeit</small></span></div>
    <div class="target">Triff alles, was zu <b>${o.g.cats[o.j]}</b> gehört!<br><span class="muted small">${esc(o.g.title)}</span></div>
    <div class="timer"><i style="width:100%"></i></div>
    <div class="holes">${holes.map((_, i) => `<div class="hole"><button class="mole" type="button" data-h="${i}" tabindex="-1"></button></div>`).join('')}</div>
    <p class="muted small" style="text-align:center">Richtig getroffen: +10 · Falsch getroffen: −5</p>`;

  const tick = setInterval(() => {
    left = Math.max(0, DUR - (Date.now() - t0) / 1000);
    const tl = root.querySelector('#tl'); if (tl) tl.firstChild.textContent = Math.ceil(left) + ' s';
    const bar = root.querySelector('.timer i'); if (bar) bar.style.width = (left / DUR * 100) + '%';
    if (left <= 0) end();
  }, 100);

  function pop() {
    if (over) return;
    const free = holes.map((h, i) => h ? -1 : i).filter(i => i >= 0);
    if (free.length) {
      const i = free[Math.floor(Math.random() * free.length)];
      const good = Math.random() < 0.5;
      const pool = good ? o.yes : o.no;
      const it = pool[Math.floor(Math.random() * pool.length)];
      holes[i] = { it, good };
      const m = root.querySelector(`[data-h="${i}"]`);
      m.className = 'mole'; m.innerHTML = it.text; m.tabIndex = 0;
      renderMath(m);
      requestAnimationFrame(() => m.classList.add('up'));
      const stay = Math.max(1100, 1900 - (DUR - left) * 15);
      timers.push(setTimeout(() => hide(i), stay));
    }
    timers.push(setTimeout(pop, 550 + Math.random() * 550));
  }
  function hide(i) {
    const m = root.querySelector(`[data-h="${i}"]`);
    if (m) { m.classList.remove('up'); m.tabIndex = -1; }
    setTimeout(() => { holes[i] = null; }, 200);
  }
  function onClick(e) {
    const m = e.target.closest('[data-h]');
    if (!m || over) return;
    const i = +m.dataset.h, h = holes[i];
    if (!h || h.hit || !m.classList.contains('up')) return;
    h.hit = true;
    recordGameItem(h.it.pk, h.good);
    if (h.good) { score += 10; hits++; m.classList.add('hit'); }
    else { score = Math.max(0, score - 5); misses++; m.classList.add('miss'); }
    root.querySelector('#sc').firstChild.textContent = score;
    setTimeout(() => hide(i), 250);
  }
  function end() {
    if (over) return;
    over = true; stop();
    done(score, `${hits} richtig getroffen, ${misses} daneben.`);
  }
  function stop() { over = true; clearInterval(tick); timers.forEach(clearTimeout); timers = []; }
  timers.push(setTimeout(pop, 600));
  return { onClick, stop };
}
