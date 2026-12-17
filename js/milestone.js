// Serien-Meilensteine: kurze, ruhige Feier, wenn die Serie (Tage am Stück mit Tagesziel) eine Marke erreicht.
// Nervt nicht: höchstens einmal pro Marke und Serie, ca. 3 Sekunden, kein Ton, blockiert nichts, antippen schließt,
// nie mitten in einer Probeklausur (dann kommt sie danach).
import { state, save } from './store.js';

export const MILESTONES = [3, 7, 14, 30, 50, 100, 150, 200, 250, 300, 365, 500, 730, 1000];
const TXT = {
  3: ['3 Tage am Stück!', 'Der Anfang ist gemacht.'],
  7: ['Eine Woche am Stück!', '7 Tage durchgezogen. Stark!'],
  14: ['Zwei Wochen am Stück!', 'Das wird zur Gewohnheit.'],
  30: ['30 Tage am Stück!', 'Ein ganzer Monat. Respekt!'],
  50: ['50 Tage am Stück!', 'Halbe Hundert. Läuft bei dir.'],
  100: ['100 Tage am Stück!', 'Dreistellig. Legendär!'],
  365: ['Ein ganzes Jahr!', '365 Tage am Stück. Unglaublich.'],
  730: ['Zwei Jahre am Stück!', 'Ohne Worte. 🏆'],
  1000: ['1000 Tage am Stück!', 'Absolute Spitze. 🏆']
};
const dk = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
// Erster Tag der laufenden Serie (heute zählt mit, weil die Feier erst beim Erreichen des Tagesziels kommt)
const runStart = s => { const d = new Date(); d.setDate(d.getDate() - (s - 1)); return dk(d); };
const inProbe = () => /\/probe$/.test(location.hash);

export const nextMilestone = s => MILESTONES.find(m => m > s) || null;

// Gibt true zurück, wenn gefeiert wird (oder die Feier für nach der Probeklausur gemerkt ist)
export function celebrateStreak(s) {
  if (!MILESTONES.includes(s)) return false;
  const S = state(), start = runStart(s);
  if (!S.ms || S.ms.start !== start) S.ms = { start, shown: [] }; // neue Serie → Marken gelten wieder
  if (S.ms.shown.includes(s)) return false;
  S.ms.shown.push(s);
  if (inProbe()) S.msPending = s;
  save();
  if (!inProbe()) show(s);
  return true;
}

// Nach jedem Seitenwechsel: gemerkte Feier nachholen (z. B. nach der Probeklausur)
export function flushPendingMilestone() {
  const S = state();
  if (!S.msPending || inProbe()) return;
  const s = S.msPending; delete S.msPending; save();
  setTimeout(() => show(s), 500);
}

export function show(s) {
  document.querySelector('.msfx')?.remove();
  const [title, sub] = TXT[s] || [`${s} Tage am Stück!`, 'Weiter so!'];
  const el = document.createElement('div');
  el.className = 'msfx' + (s >= 100 ? ' gold' : s >= 30 ? ' big' : '');
  el.setAttribute('role', 'status');
  const count = s >= 30 ? 12 : 8;
  const sparks = Array.from({ length: count }, (_, i) => `<i style="--a:${Math.round(i * 360 / count)}deg;--d:${(i % 3) * 60}ms"></i>`).join('');
  el.innerHTML = `<button type="button" class="ms-in" aria-label="${title} ${sub} (schließen)">
    <span class="ms-fire" aria-hidden="true"><span class="ms-sp">${sparks}</span><span class="ms-emo">🔥</span><span class="ms-n">${s}</span></span>
    <span class="ms-t"><small class="ms-eye">Tagesziel geschafft · Meilenstein</small><b>${title}</b><small>${sub}</small></span></button>`;
  document.body.appendChild(el);
  let gone = false;
  const close = () => { if (gone) return; gone = true; el.classList.add('out'); setTimeout(() => el.remove(), 320); };
  el.querySelector('button').addEventListener('click', close);
  setTimeout(close, 3000);
  // Die Serie oben in der Kopfzeile hüpft kurz mit
  const st = document.getElementById('hstreak');
  if (st) { st.classList.remove('pop'); void st.offsetWidth; st.classList.add('pop'); }
}
