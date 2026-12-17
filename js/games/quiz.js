// Quiz-Show: 10 Fragen, je 20 Sekunden. Schneller = mehr Punkte, Serien geben Bonus.
import { shuffle, sample, renderMath } from '../ui.js';
import { recordGameItem } from '../store.js';

const SECS = 20;

export function start(root, gc, done) {
  // Höchstens 4 Antworten: die richtige plus bis zu drei falsche
  const qs = sample(gc.questions, 10).map(q => ({ ...q, options: shuffle([q.options.find(o => o.ok), ...shuffle(q.options.filter(o => !o.ok)).slice(0, 3)]) }));
  let i = 0, score = 0, right = 0, streak = 0, t0 = 0, tick = null, answered = false;

  function draw() {
    const q = qs[i];
    answered = false;
    root.innerHTML = `<div class="gstat"><span>${score}<small>Punkte</small></span><span>${streak >= 2 ? streak + '×' : '–'}<small>Serie</small></span></div>
      <div class="qnum">Frage ${i + 1} von ${qs.length}</div>
      <div class="timer"><i style="width:100%"></i></div>
      <div class="qq">${q.q}</div>
      <div class="qopts">${q.options.map((o, k) => `<button class="opt" type="button" data-o="${k}">${o.t}<span class="fb"></span></button>`).join('')}</div>
      <div class="row" id="qnext"></div>`;
    renderMath(root);
    t0 = Date.now();
    clearInterval(tick);
    tick = setInterval(() => {
      const left = Math.max(0, SECS - (Date.now() - t0) / 1000);
      const bar = root.querySelector('.timer i'); if (bar) bar.style.width = (left / SECS * 100) + '%';
      if (left <= 0) answer(-1);
    }, 100);
  }

  function answer(k) {
    if (answered) return;
    answered = true; clearInterval(tick);
    const q = qs[i];
    const left = Math.max(0, SECS - (Date.now() - t0) / 1000);
    const btns = [...root.querySelectorAll('[data-o]')];
    btns.forEach((b, j) => { b.disabled = true; if (q.options[j].ok) b.classList.add('y'); });
    const ok = k >= 0 && q.options[k].ok;
    recordGameItem(q.pk, ok);
    if (ok) {
      streak++; right++;
      const pts = 100 + Math.round(left / SECS * 100) + (streak >= 3 ? 25 : 0);
      score += pts;
      btns[k].querySelector('.fb').textContent = `Richtig! +${pts}`;
      setTimeout(next, 1100);
    } else {
      streak = 0;
      if (k >= 0) { btns[k].classList.add('n'); btns[k].querySelector('.fb').innerHTML = q.options[k].why || 'Leider falsch.'; renderMath(btns[k]); }
      root.querySelector('#qnext').innerHTML = `${k < 0 ? '<span class="msg no">Zeit abgelaufen.</span>' : ''}<button class="b pri" data-act="qnext">Weiter</button>`;
    }
  }
  function next() {
    i++;
    if (i >= qs.length) { clearInterval(tick); done(score, `${right} von ${qs.length} richtig.`); }
    else draw();
  }
  function onClick(e) {
    const b = e.target.closest('[data-o]');
    if (b) { answer(+b.dataset.o); return; }
    if (e.target.closest('[data-act="qnext"]')) next();
  }
  draw();
  return { onClick, stop: () => clearInterval(tick) };
}
