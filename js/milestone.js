// Serien-Meilensteine: kurze, ruhige Feier, wenn die Serie (Lerntage mit geschafftem Tagesziel) eine Marke erreicht.
// Nervt nicht: höchstens einmal pro Marke und Serie, ca. 3 Sekunden, kein Ton, blockiert nichts, antippen schließt,
// nie mitten in einer Probeklausur (dann kommt sie danach). Im Profil abschaltbar.
import { state, save, streakInfo, pref } from './store.js';

export const MILESTONES = [3, 7, 14, 30, 50, 100, 150, 200, 250, 300, 365, 500, 730, 1000];
const TXT = {
  3: ['3 Lerntage geschafft!', 'Der Anfang ist gemacht.'],
  7: ['7 Lerntage geschafft!', 'Du bist richtig drin. Stark!'],
  14: ['14 Lerntage geschafft!', 'Das wird zur Gewohnheit.'],
  30: ['30 Lerntage geschafft!', 'Respekt!'],
  50: ['50 Lerntage geschafft!', 'Halbe Hundert. Läuft bei dir.'],
  100: ['100 Lerntage geschafft!', 'Dreistellig. Legendär!'],
  365: ['365 Lerntage geschafft!', 'Unglaublich.'],
  730: ['730 Lerntage geschafft!', 'Ohne Worte. 🏆'],
  1000: ['1000 Lerntage geschafft!', 'Absolute Spitze. 🏆']
};
const inProbe = () => /\/probe$/.test(location.hash);

// Gibt true zurück, wenn gefeiert wird (oder die Feier für nach der Probeklausur gemerkt ist)
export function celebrateStreak(s) {
  if (!MILESTONES.includes(s) || !pref('streak') || !pref('fx')) return false;
  const S = state(), start = streakInfo().start; // erster Tag der laufenden Serie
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
  const [title, sub] = TXT[s] || [`${s} Lerntage geschafft!`, 'Weiter so!'];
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
