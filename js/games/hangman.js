// Galgenmännchen: Fachbegriffe erraten. 5 Begriffe, pro Begriff 7 Fehlversuche.
import { sample } from '../ui.js';
import { recordGameItem } from '../store.js';

const KEYS = 'ABCDEFGHIJKLMNOPQRSTUVWXYZÄÖÜß'.split('');
const up = s => [...s].map(c => c === 'ß' ? 'ß' : c.toUpperCase()).join('');
const isLetter = c => KEYS.includes(c);

const parts = [
  '<path d="M20 150h80"/>', '<path d="M45 150V15h55v18"/>', '<circle cx="100" cy="45" r="12"/>',
  '<path d="M100 57v40"/>', '<path d="M100 68l-16 14M100 68l16 14"/>', '<path d="M100 97l-14 24"/>', '<path d="M100 97l14 24"/>'
];
// Noch fehlende Teile ganz blass zeigen, damit man sieht, wie viel noch übrig ist
const drawing = n => `<svg viewBox="0 0 140 160" width="140" height="160" fill="none" stroke="currentColor" stroke-width="3.5" stroke-linecap="round" aria-label="${n} von 7 Fehlern"><g opacity=".13">${parts.slice(n).join('')}</g>${parts.slice(0, n).join('')}</svg>`;

export function start(root, gc, done) {
  const words = sample(gc.terms, 5);
  let wi = 0, guessed = new Set(), wrong = 0, score = 0, solvedN = 0, wait = false;

  function draw(msg = '') {
    const w = words[wi], W = up(w.word);
    root.innerHTML = `<div class="gstat"><span>${score}<small>Punkte</small></span><span>${wi + 1}/${words.length}<small>Begriff</small></span><span>${7 - wrong}<small>Versuche</small></span></div>
      <div class="hang">${drawing(wrong)}
        <p class="hang-t"><b>Tipp:</b> ${w.hint}</p>
        <div class="hang-w"><div class="word" style="--n:${W.length}" aria-live="polite">${[...W].map(c => isLetter(c) ? `<span>${guessed.has(c) || wait ? c : '&nbsp;'}</span>` : `<span class="gap">${c === ' ' ? '&nbsp;&nbsp;' : c}</span>`).join('')}</div>
        <div class="msg">${msg}</div></div>
      </div>
      <div class="keys">${KEYS.map(k => `<button type="button" data-k="${k}" class="${guessed.has(k) ? (W.includes(k) ? 'y' : 'n') : ''}" ${guessed.has(k) || wait ? 'disabled' : ''}>${k}</button>`).join('')}</div>`;
  }

  function guess(k) {
    if (wait || guessed.has(k)) return;
    const w = words[wi], W = up(w.word);
    guessed.add(k);
    if (!W.includes(k)) wrong++;
    const complete = [...W].every(c => !isLetter(c) || guessed.has(c));
    if (complete) {
      const pts = 100 + (7 - wrong) * 15;
      score += pts; solvedN++; recordGameItem(w.pk, true);
      next(`<span class="msg ok">Richtig: ${w.word}! +${pts}</span>`);
    } else if (wrong >= 7) {
      recordGameItem(w.pk, false);
      next(`<span class="msg no">Das Wort war: <b>${w.word}</b></span>`);
    } else draw();
  }
  function next(msg) {
    wait = true; draw(msg);
    setTimeout(() => {
      wait = false; wi++; guessed = new Set(); wrong = 0;
      if (wi >= words.length) { stop(); done(score, `${solvedN} von ${words.length} Begriffen erraten.`); }
      else draw();
    }, 1700);
  }
  function onClick(e) { const b = e.target.closest('[data-k]'); if (b) guess(b.dataset.k); }
  const onKey = e => {
    if (e.target.closest('input,textarea,select') || e.ctrlKey || e.metaKey || e.altKey) return;
    const k = e.key.length === 1 ? (e.key === 'ß' ? 'ß' : e.key.toUpperCase()) : '';
    if (KEYS.includes(k)) { e.preventDefault(); guess(k); }
  };
  document.addEventListener('keydown', onKey);
  function stop() { document.removeEventListener('keydown', onKey); }
  draw('Tippe Buchstaben an oder nutze die Tastatur.');
  return { onClick, stop };
}
