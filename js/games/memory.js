// Memory: Begriff und Erklärung als Paar finden. Weniger Züge und schneller = mehr Punkte.
import { shuffle, sample, renderMath } from '../ui.js';
import { recordGameItem } from '../store.js';

export function start(root, gc, done) {
  const pairs = sample(gc.pairs, 6);
  const cards = shuffle(pairs.flatMap((p, i) => [{ pair: i, text: p.a, pk: p.pk }, { pair: i, text: p.b, pk: p.pk }]));
  let open = [], found = 0, moves = 0, lock = false;
  const t0 = Date.now();
  root.innerHTML = `<div class="gstat"><span id="mv">0<small>Züge</small></span><span id="tm">0 s<small>Zeit</small></span><span id="fd">0/${pairs.length}<small>Paare</small></span></div>
    <p class="muted small">Decke zwei Karten auf. Passen Begriff und Erklärung zusammen, bleiben sie offen.</p>
    <div class="memo">${cards.map((c, i) => `<button class="mc" type="button" data-mc="${i}" aria-label="Karte ${i + 1}"><span class="backside" aria-hidden="true">?</span><span class="face">${c.text}</span></button>`).join('')}</div>`;
  renderMath(root);
  const timer = setInterval(() => { const el = root.querySelector('#tm'); if (el) el.firstChild.textContent = Math.round((Date.now() - t0) / 1000) + ' s'; }, 500);

  function onClick(e) {
    const b = e.target.closest('[data-mc]');
    if (!b || lock || b.classList.contains('open') || b.classList.contains('gone')) return;
    b.classList.add('open');
    open.push(b);
    if (open.length < 2) return;
    moves++;
    root.querySelector('#mv').firstChild.textContent = moves;
    const [x, y] = open.map(el => cards[+el.dataset.mc]);
    if (x.pair === y.pair) {
      open.forEach(el => { el.classList.remove('open'); el.classList.add('gone'); });
      open = []; found++;
      recordGameItem(x.pk, true);
      root.querySelector('#fd').firstChild.textContent = `${found}/${pairs.length}`;
      if (found === pairs.length) {
        clearInterval(timer);
        const secs = Math.round((Date.now() - t0) / 1000);
        const score = Math.max(100, Math.round(1000 - (moves - pairs.length) * 40 - secs * 3));
        setTimeout(() => done(score, `${moves} Züge in ${secs} Sekunden.`), 500);
      }
    } else {
      lock = true;
      open.forEach(el => el.classList.add('bad'));
      if (moves > pairs.length) recordGameItem(x.pk, false);
      setTimeout(() => { open.forEach(el => el.classList.remove('open', 'bad')); open = []; lock = false; }, 1100);
    }
  }
  return { onClick, stop: () => clearInterval(timer) };
}
