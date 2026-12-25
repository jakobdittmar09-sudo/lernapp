// Speicher im Browser: Profil, Fortschritt, Statistik, Karteikarten, Spielergebnisse.
// Jeder Browser hat seinen eigenen Stand (jeder lernt in seinem Tempo).
const KEY = 'lernapp-v1';

function fresh() {
  // key = Klassen-Passwort, client = zufällige Gerätekennung, gen = von der KI erzeugte Aufgaben
  return { v: 1, profile: null, hist: {}, tasks: {}, wrong: {}, cards: {}, games: {}, count: { tasks: 0, cards: 0, games: 0 }, customSubjects: [], customCourses: [], days: {}, last: null, key: null, client: null, gen: {}, prefs: {}, best: 0 };
}

let S = (() => {
  try {
    const s = JSON.parse(localStorage.getItem(KEY) || 'null');
    if (s && s.v === 1) return Object.assign(fresh(), s);
  } catch (e) { /* kaputter Speicher: neu anfangen */ }
  return fresh();
})();

// Unsere Klasse schreibt Abi 2028: das ist der Standard (jeder kann es im Profil ändern).
// Profile, die vor dieser Änderung angelegt wurden und noch kein Abi-Jahr haben, bekommen es einmal.
export const ABI_DEFAULT = 2028;
if (S.profile && !S.profile.abi && !S.abiDef && !(S.profile.created > 1798133805535)) {
  S.profile.abi = ABI_DEFAULT;
  try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* gesperrt */ }
}
if (S.profile && !S.abiDef) { S.abiDef = 1; try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* gesperrt */ } }

export const state = () => S;
export function save() { try { localStorage.setItem(KEY, JSON.stringify(S)); } catch (e) { /* voll oder gesperrt */ } }
export function resetAll() { S = fresh(); save(); }
export function exportData() { return JSON.stringify({ ...S, key: null }, null, 1); }
export function importData(txt) {
  const s = JSON.parse(txt);
  if (!s || s.v !== 1) throw new Error('Unbekanntes Format');
  const key = S.key, client = S.client;
  S = Object.assign(fresh(), s, { key: s.key || key, client: s.client || client }); save();
}

export function setProfile(p) { S.profile = p; save(); }

// ---------- Tagesziel und Serie ----------
// Jede gelöste Aufgabe, jede abgefragte Karteikarte und jedes Spiel ist ein Lernschritt.
const dayKey = (d = new Date()) => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const GOALS = [5, 10, 20, 30];
export const goal = () => S.profile?.goal || 10;
export const todayCount = () => S.days[dayKey()] || 0;
function tick() {
  const k = dayKey(), before = S.days[k] || 0;
  S.days[k] = before + 1;
  // Alte Tage aufräumen (nur die letzten 400 behalten)
  const ks = Object.keys(S.days);
  if (ks.length > 400) ks.sort().slice(0, ks.length - 400).forEach(x => delete S.days[x]);
  if (before < goal() && before + 1 >= goal()) setTimeout(() => window.dispatchEvent(new CustomEvent('lernapp:goal')), 0);
  setTimeout(() => window.dispatchEvent(new CustomEvent('lernapp:progress')), 0);
}
// Serie: Lerntage mit erreichtem Tagesziel. Bis zu 2 Pausentage pro Woche (Mo–So) unterbrechen sie nicht,
// damit niemand Angst haben muss, einen Tag frei zu machen. Pausentage zählen nicht mit.
// Heute zählt mit, sobald das Ziel geschafft ist; vorher ist heute einfach noch offen.
export const PAUSES = 2;
const mondayOf = d => { const x = new Date(d); x.setHours(12, 0, 0, 0); x.setDate(x.getDate() - (x.getDay() + 6) % 7); return x; };
export function streakInfo() {
  const g = goal(), d = new Date(), miss = {}, first = Object.keys(S.days).sort()[0] || dayKey();
  let n = 0, start = null;
  if ((S.days[dayKey(d)] || 0) >= g) { n = 1; start = dayKey(d); }
  for (;;) {
    d.setDate(d.getDate() - 1);
    const k = dayKey(d);
    if (k < first) break;
    if ((S.days[k] || 0) >= g) { n++; start = k; continue; }
    const w = dayKey(mondayOf(d));
    miss[w] = (miss[w] || 0) + 1;
    if (miss[w] > PAUSES) break;
  }
  return { n, start };
}
export const streak = () => streakInfo().n;
// Längste Serie bisher: bleibt stehen, auch wenn eine Serie endet
export function bestStreak() {
  const n = streak();
  if (n > (S.best || 0)) { S.best = n; save(); }
  return S.best || 0;
}
// Diese Woche (Mo bis heute) und die letzte Woche bis zum gleichen Wochentag, damit der Vergleich fair ist
export function weekStats() {
  const g = goal(), mon = mondayOf(new Date()), len = (new Date().getDay() + 6) % 7 + 1;
  const sum = off => {
    let steps = 0, full = 0;
    for (let i = 0; i < len; i++) { const d = new Date(mon); d.setDate(d.getDate() + off + i); const v = S.days[dayKey(d)] || 0; steps += v; if (v >= g) full++; }
    return { steps, full };
  };
  return { len, now: sum(0), prev: sum(-7) };
}
// Eigene Einstellungen: streak = Serie anzeigen, fx = Animation bei Meilensteinen (beide an, bis man sie abschaltet),
// board = bei den Bestenlisten der Klasse mitmachen (undefined = noch nicht gefragt),
// theme = "light" oder "dark" (fehlt = wie das Gerät, siehe theme.js), widget = was das Widget zeigt (siehe widget.js)
export const pref = k => S.prefs[k] ?? (k === 'board' ? undefined : true);
export function setPref(k, v) { S.prefs[k] = v; save(); }
// Die letzten 7 Tage für die Wochenübersicht
export function lastDays(n = 7) {
  const out = [], d = new Date();
  d.setDate(d.getDate() - (n - 1));
  for (let i = 0; i < n; i++) { out.push({ d: new Date(d), n: S.days[dayKey(d)] || 0 }); d.setDate(d.getDate() + 1); }
  return out;
}
// Zuletzt geöffneter Abschnitt für „Weiter lernen“
export function setLast(o) { S.last = { ...o, at: Date.now() }; save(); }

// ---------- Ergebnisse sammeln ----------
// Jeder Eintrag: t = Art (c = Aufgabe, k = Karteikarte, g = Spiel), v = 0 … 1 (wie gut), at = Zeit
function push(partKey, t, v) {
  const h = (S.hist[partKey] ||= []);
  h.push({ t, v: Math.round(v * 100) / 100, at: Date.now() });
  if (h.length > 40) h.splice(0, h.length - 40);
}

// Eine Prüffrage einer Aufgabe wurde gelöst
export function recordCheck(partKey, { wrongs = 0, hints = 0, sol = false }) {
  let v = wrongs === 0 ? 1 : wrongs === 1 ? 0.4 : 0.15;
  if (hints) v -= Math.min(0.3, hints * 0.12);
  if (sol) v -= 0.35;
  push(partKey, 'c', Math.max(0.05, v));
  save();
}
export function taskDone(taskKey) {
  if (!S.tasks[taskKey]) { S.tasks[taskKey] = { at: Date.now() }; S.count.tasks++; }
  tick();
  save();
}
export const isDone = taskKey => !!S.tasks[taskKey];

// Von der KI erzeugte Aufgaben (bleiben auf diesem Gerät, die neuesten zuerst)
export const genTasks = partKey => S.gen[partKey] || [];
export function addGenTasks(partKey, list) { S.gen[partKey] = [...list, ...(S.gen[partKey] || [])].slice(0, 24); save(); }
// Eine KI-Aufgabe entfernen (z. B. weil sie nicht stimmt) und bei „Rückgängig“ wieder an ihren Platz legen
export function removeGenTask(partKey, i) { const [task] = (S.gen[partKey] || []).splice(i, 1); save(); return task; }
export function restoreGenTask(partKey, i, task) { (S.gen[partKey] ||= []).splice(i, 0, task); save(); }
export function markWrong(taskKey) { S.wrong[taskKey] = Date.now(); save(); }
export function clearWrong(taskKey) { delete S.wrong[taskKey]; save(); }
export const wrongKeys = () => Object.keys(S.wrong);

// ---------- Karteikarten (Lernkartei mit 5 Fächern) ----------
const DAY = 864e5;
const WAIT = [0, 0, 1, 3, 7, 16]; // Tage bis zur nächsten Abfrage je Fach 1–5
export function cardState(id) { return S.cards[id] || { box: 0, due: 0 }; }
export function rateCard(partKey, id, rating) { // rating: 2 = gewusst, 1 = unsicher, 0 = nicht gewusst
  const c = cardState(id);
  let box = c.box || 1;
  if (rating === 2) box = Math.min(5, box + 1);
  else if (rating === 0) box = 1;
  const due = rating === 0 ? Date.now() : Date.now() + WAIT[box] * DAY;
  S.cards[id] = { box, due, at: Date.now() };
  S.count.cards++;
  tick();
  push(partKey, 'k', rating / 2);
  save();
}
export const isDue = id => { const c = S.cards[id]; return !c || c.due <= Date.now(); };

// ---------- Spiele ----------
export function recordGameItem(partKey, ok) { if (partKey) push(partKey, 'g', ok ? 1 : 0); }
export function saveGame(key, score) {
  const list = (S.games[key] ||= []);
  const entry = { score, at: Date.now(), nick: S.profile?.nick || 'Ich' };
  list.push(entry);
  list.sort((a, b) => b.score - a.score);
  if (list.length > 30) list.length = 30;
  S.count.games++;
  tick();
  save();
  return entry;
}
export function gameScores(key, week = false) {
  const list = S.games[key] || [];
  if (!week) return list;
  const monday = new Date(); monday.setHours(0, 0, 0, 0);
  monday.setDate(monday.getDate() - ((monday.getDay() + 6) % 7));
  return list.filter(e => e.at >= monday.getTime());
}

// ---------- Wie gut sitzt ein Abschnitt? ----------
// Neuere Ergebnisse zählen mehr. Bei wenigen Ergebnissen bleibt der Wert vorsichtig in der Mitte.
const WEIGHT = { c: 1, k: 0.8, g: 0.5 };
export function mastery(partKey) {
  const h = S.hist[partKey];
  if (!h || !h.length) return null;
  let sum = 0, w = 0, n = 0;
  h.forEach((e, i) => {
    const rec = 0.5 + 0.5 * (i + 1) / h.length;
    const ww = (WEIGHT[e.t] || 0.5) * rec;
    sum += e.v * ww; w += ww; n += WEIGHT[e.t] || 0.5;
  });
  let m = sum / w;
  const conf = Math.min(1, n / 6);
  m = 0.5 + (m - 0.5) * conf;
  return Math.round(m * 100);
}
export function level(m) {
  if (m == null) return { id: 'neu', label: 'neu' };
  if (m < 45) return { id: 'wackelig', label: 'wackelig' };
  if (m < 75) return { id: 'wird', label: 'wird besser' };
  return { id: 'sitzt', label: 'sitzt' };
}
// Durchschnitt über mehrere Abschnitte (nur die mit Ergebnissen)
export function masteryOf(partKeys) {
  const ms = partKeys.map(mastery).filter(m => m != null);
  if (!ms.length) return null;
  return Math.round(ms.reduce((a, b) => a + b, 0) / ms.length);
}
// ---------- Fortschritt in Prozent ----------
// Wie viel vom Stoff schon geschafft ist: gelöste Aufgaben + Karteikarten, die man schon einmal wusste.
// Steigt nur, sinkt nie, damit man sieht, was man geschafft hat.
export function progressOf(parts) {
  let total = 0, done = 0;
  parts.forEach(p => {
    total += p.tasks.length + p.cards.length;
    done += p.tasks.filter(t => S.tasks[t.key]).length + p.cards.filter(c => (S.cards[c.id]?.box || 0) >= 2).length;
  });
  return total ? Math.round(done / total * 100) : 0;
}
export const lastActivity = partKey => { const h = S.hist[partKey]; return h && h.length ? h[h.length - 1].at : 0; };
export const histCount = partKey => (S.hist[partKey] || []).length;

// Angefangene Lern-Session, die man fortsetzen kann (bis zu 3 Tage nach dem Start)
export function openSession() {
  const ss = S.session;
  return ss && !ss.end && Date.now() - ss.started < 3 * 864e5 && ss.items?.length && ss.i < ss.items.length ? ss : null;
}
