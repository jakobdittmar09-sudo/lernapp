// Gruppen sortieren: Begriffe nacheinander der richtigen Gruppe zuordnen. Schnell und richtig = mehr Punkte.
import { shuffle, renderMath, esc } from '../ui.js';
import { recordGameItem } from '../store.js';

export function start(root, gc, done) {
  const sets = gc.groups.filter(g => g.items.length >= 4);
  const set = sets[Math.floor(Math.random() * sets.length)];
  const items = shuffle(set.items).slice(0, 12);
  let i = 0, score = 0, right = 0, tShown = Date.now(), wait = false;
  const bins = set.cats.map(() => []);

  function draw(fb = '') {
    const it = items[i];
    root.innerHTML = `<div class="gstat"><span>${score}<small>Punkte</small></span><span>${i + 1 > items.length ? items.length : i + 1}/${items.length}<small>Begriff</small></span></div>
      <p class="muted small" style="margin:8px 0 0">${esc(set.title)}</p>
      <div class="sortq">${it ? it.text : ''}</div>
      <div class="sortbtns">${set.cats.map((c, j) => `<button class="b" type="button" data-cat="${j}" ${wait ? 'disabled' : ''}>${c}</button>`).join('')}</div>
      <div class="msg">${fb}</div>
      <div class="sortbins">${set.cats.map((c, j) => `<div><b>${c}</b>${bins[j].map(x => `<span>${x}</span>`).join('')}</div>`).join('')}</div>`;
    renderMath(root);
    tShown = Date.now();
  }

  function onClick(e) {
    const b = e.target.closest('[data-cat]');
    if (!b || wait || !items[i]) return;
    const it = items[i], j = +b.dataset.cat;
    const ok = j === it.cat;
    recordGameItem(it.pk, ok);
    bins[it.cat].push(it.text);
    let fb;
    if (ok) {
      const secs = (Date.now() - tShown) / 1000;
      const pts = 100 + Math.max(0, Math.round(50 - secs * 10));
      score += pts; right++;
      fb = `<span class="msg ok">Richtig! +${pts}</span>`;
    } else {
      fb = `<span class="msg no">Falsch. Das gehört zu: <b>${set.cats[it.cat]}</b></span>`;
    }
    i++;
    if (i >= items.length) { draw(fb); setTimeout(() => done(score, `${right} von ${items.length} richtig sortiert.`), 900); return; }
    if (ok) draw(fb);
    else { wait = true; draw(fb); setTimeout(() => { wait = false; draw(); }, 1600); }
  }

  draw();
  return { onClick, stop: () => {} };
}
