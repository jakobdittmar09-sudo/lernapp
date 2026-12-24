// Inhalte laden: Fächer, Kurse, Themen.
// Eingebaut (content/) + von der Klasse geteilt (Server). Geteiltes wird im Browser zwischengespeichert,
// damit es auch ohne Internet weiter geht.
import { state, save } from './store.js';
import { plain, shuffle, cleanDeep } from './ui.js';
import { api, hasKey } from './api.js';

let IDX = null;
const cache = {};
const RKEY = 'lernapp-remote';
let REMOTE = (() => { try { return JSON.parse(localStorage.getItem(RKEY)) || null; } catch (e) { return null; } })() || { subjects: [], courses: [], topics: [], data: {} };
REMOTE.data ||= {};
REMOTE.extras ||= {};
const saveRemote = () => { try { localStorage.setItem(RKEY, JSON.stringify(REMOTE)); } catch (e) { /* voll */ } };

export async function loadIndex() {
  if (!IDX) IDX = await (await fetch('content/index.json', { cache: 'no-store' })).json();
  return IDX;
}

const uniq = list => { const seen = new Set(); return list.filter(x => x && !seen.has(x.id) && seen.add(x.id)); };
export const subjects = () => uniq([...IDX.subjects, ...REMOTE.subjects.map(s => ({ ...s, levels: ['GK', 'LK'], custom: true })), ...state().customSubjects]);
export const subject = id => subjects().find(s => s.id === id);
export const courses = subjectId => uniq([...IDX.courses, ...REMOTE.courses, ...state().customCourses]).filter(c => !subjectId || c.subject === subjectId);
export const course = id => courses().find(c => c.id === id);
const allTopics = () => uniq([...IDX.topics, ...REMOTE.topics.map(t => ({ ...t, remote: true }))]);
export const topicsOf = courseId => allTopics().filter(t => t.course === courseId);
export const topicMeta = id => allTopics().find(t => t.id === id);

// Geteilte Fächer, Kurse und Themen vom Server holen. Gibt true zurück, wenn sich etwas geändert hat.
export async function syncCatalog() {
  if (!hasKey()) return false;
  try {
    const c = await api('/api/catalog', null, { timeout: 8000 });
    const before = JSON.stringify([REMOTE.subjects, REMOTE.courses, REMOTE.topics]);
    REMOTE.subjects = c.subjects.map(s => cleanDeep(s));
    REMOTE.courses = c.courses.map(x => cleanDeep(x));
    REMOTE.topics = c.topics.map(t => cleanDeep(t));
    // Gelöschte Themen auch aus dem Zwischenspeicher entfernen
    Object.keys(REMOTE.data).forEach(id => { if (!REMOTE.topics.some(t => t.id === id)) delete REMOTE.data[id]; });
    saveRemote();
    // Eigene Fächer/Kurse, die der Server noch nicht kennt, nachreichen
    for (const s of state().customSubjects) if (!REMOTE.subjects.some(x => x.id === s.id)) api('/api/subject', { id: s.id, name: s.name }).catch(() => {});
    for (const k of state().customCourses) if (!REMOTE.courses.some(x => x.id === k.id)) api('/api/course', { id: k.id, subject: k.subject, level: k.level, name: k.name }).catch(() => {});
    return before !== JSON.stringify([REMOTE.subjects, REMOTE.courses, REMOTE.topics]);
  } catch (e) { return false; }
}
export function forgetTopic(id) {
  REMOTE.topics = REMOTE.topics.filter(t => t.id !== id); delete REMOTE.data[id]; delete REMOTE.extras[id]; delete cache[id]; saveRemote();
}
// Thema beim nächsten Öffnen neu laden (z. B. nach einer Ergänzung)
export const refreshTopic = id => { delete cache[id]; };
export const colorVar = subjectId => `var(--s-${['mathe', 'deutsch', 'englisch', 'wirtschaft', 'geo', 'bio', 'geschichte', 'chemie', 'musik', 'paedagogik'].includes(subjectId) ? subjectId : 'other'})`;
// Symbol pro Fach (Emoji: bunt, überall vorhanden, keine zusätzliche Datei nötig)
const EMOJI = { mathe: '📐', deutsch: '📖', englisch: '💬', wirtschaft: '💶', geo: '🌍', bio: '🧬', geschichte: '🏛️', chemie: '⚗️', musik: '🎵', paedagogik: '🧑‍🏫' };
export const subjEmoji = subjectId => EMOJI[subjectId] || '📚';

const slug = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss').replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '');

// Neue Fächer und Kurse: sofort auf diesem Gerät, und (wenn möglich) für alle auf dem Server
export function addSubject(name) {
  const id = 'x-' + slug(name).slice(0, 40) + '-' + Math.random().toString(36).slice(2, 6);
  const s = { id, name: name.trim(), levels: ['GK', 'LK'], custom: true };
  state().customSubjects.push(s); save();
  if (hasKey()) api('/api/subject', { id, name: s.name }).catch(() => {});
  return s;
}
export function addCourse(subjectId, level, name) {
  const id = 'c-' + slug(name).slice(0, 40) + '-' + Math.random().toString(36).slice(2, 6);
  const c = { id, subject: subjectId, level, name: name.trim(), custom: true };
  state().customCourses.push(c); save();
  if (hasKey()) api('/api/course', { id, subject: subjectId, level, name: c.name }).catch(() => {});
  return c;
}

// ---------- Themen laden und in ein einheitliches Format bringen ----------
export async function topic(id) {
  if (cache[id]) return cache[id];
  const meta = topicMeta(id);
  if (!meta) throw new Error('Thema nicht gefunden');
  let t;
  if (meta.remote) {
    // Thema der Klasse: vom Server (oder aus dem Zwischenspeicher, falls offline)
    try {
      t = cleanDeep(await api('/api/topic?id=' + encodeURIComponent(id), null, { timeout: 12000 }));
      REMOTE.data[id] = t; saveRemote();
    } catch (e) {
      if (!REMOTE.data[id]) throw new Error(e.code === 'nokey' ? 'Für dieses Thema brauchst du das Klassen-Passwort (Profil).' : 'Das Thema konnte nicht geladen werden. Bist du online?');
      t = JSON.parse(JSON.stringify(REMOTE.data[id]));
    }
    t.id = id; t.remote = true;
  } else {
    t = await (await fetch('content/topics/' + meta.file, { cache: 'no-store' })).json();
  }
  normTopic(t);
  await addExtras(t, meta.course);
  cache[id] = t;
  return t;
}

// Ergänzungen der Klasse (neue Abschnitte aus hochgeladenem Material) hinten an das Thema hängen
async function addExtras(t, courseId) {
  let x = REMOTE.extras[t.id] || null;
  if (hasKey() && courseId) {
    try {
      x = cleanDeep(await api(`/api/topic/extras?id=${encodeURIComponent(t.id)}&course=${encodeURIComponent(courseId)}`, null, { timeout: 8000 }));
      if (x.extras.length || x.materials.length) REMOTE.extras[t.id] = x; else delete REMOTE.extras[t.id];
      saveRemote();
    } catch (e) { /* offline: Zwischenspeicher nehmen */ }
  }
  t.materials = x?.materials || [];
  t.extras = x?.extras || [];
  t.extras.forEach(e => (e.parts || []).forEach(p => {
    const info = { id: e.id, author: e.author, created: e.created, mine: e.mine, title: e.title };
    t.parts.push(normPart(t, { ...p, id: `${e.id}-${p.id}`, extra: info }));
  }));
}

function normTopic(t) {
  t.parts = (t.parts || []).map(p => normPart(t, p));
}

function normPart(t, p) {
  const pk = `${t.id}/${p.id}`;
  const o = { ...p, pk };
  o.merke = p.merke || [];
  const b = p.beispiel || p.bsp;
  o.beispiel = b ? { task: b.aufgabe ?? b.a ?? '', steps: b.steps ?? b.s ?? [] } : null;
  o.visuals = p.visuals || [];
  o.videos = p.videos || [];
  o.tasks = (p.tasks || []).map((x, i) => normTask(x, i, pk));
  o.cards = (p.cards || []).map((c, i) => ({ id: `${pk}/k${i}`, f: c[0], b: c[1], pk }));
  o.terms = (p.terms || []).map(([word, hint]) => ({ word, hint, pk }));
  o.groups = (p.groups || []).map(g => ({ title: g.title, cats: g.cats, items: g.items.map(([text, cat]) => ({ text, cat, pk })) }));
  // Zuordnungsaufgaben werden automatisch auch zu Spiel-Material
  o.tasks.filter(x => x.sort).forEach(x => o.groups.push({ title: plain(x.prompt), cats: x.sort.cats, items: x.sort.items.map(it => ({ text: it.text, cat: it.cat, pk })) }));
  return o;
}

export function normTask(t, i, pk) {
  const o = { ...t };
  o.prompt = t.prompt ?? t.p ?? '';
  o.data = t.data ?? t.d ?? '';
  o.hints = t.hints ?? t.h ?? [];
  o.steps = t.steps ?? t.s ?? [];
  o.level = t.level ?? null;
  o.checks = t.checks || [];
  if (t.c) o.checks = t.c.map(c => ({ q: c.q, options: [{ t: c.o[0], ok: true, why: '' }, ...c.o.slice(1).map(([tt, why]) => ({ t: tt, ok: false, why }))] }));
  if (t.cats) o.sort = { cats: t.cats, items: t.items.map(([text, cat, why]) => ({ text, cat, why: why || '' })) };
  // Zuordnen: bei 1:1-Paaren werden es Auswahlfragen, sonst Gruppen zum Sortieren
  if (t.pairs) {
    const rights = [...new Set(t.pairs.map(p => p[1]))];
    if (rights.length === t.pairs.length) {
      o.checks = t.pairs.map(([l, r]) => ({ q: l, options: [{ t: r, ok: true, why: '' }, ...shuffle(t.pairs.filter(p => p[1] !== r)).slice(0, 3).map(p => ({ t: p[1], ok: false, why: `Das passt zu „${plain(p[0])}“.` }))] }));
    } else o.sort = { cats: rights, items: t.pairs.map(([text, r, why]) => ({ text, cat: rights.indexOf(r), why: why || '' })) };
  }
  // Freie Antwort: Stichwörter prüfen (kw) oder mit Musterlösung selbst vergleichen
  // (afb allein heißt nur dann „freie Antwort“, wenn es keine Auswahl/Zuordnung gibt)
  if (t.kw || t.write || (t.afb && !t.c && !t.checks && !t.cats && !t.pairs && !t.order)) {
    o.write = { kw: (t.kw || []).map(([label, m]) => ({ label, m })), sit: t.sit || '', afb: t.afb || '' };
  }
  o.key = `${pk}/${t.id || 't' + i}`;
  o.pk = pk;
  o.kind = o.write ? 'write' : o.sort ? 'sort' : (o.order ? 'order' : 'checks');
  return o;
}

// ---------- Material für Spiele ----------
// scope = Abschnitt-ID oder 'all'
export function gameContent(t, scope = 'all') {
  const parts = scope === 'all' ? t.parts : t.parts.filter(p => p.id === scope);
  const short = s => plain(s).length <= 90;
  const pairs = [], groups = [], terms = [], questions = [];
  parts.forEach(p => {
    p.cards.filter(c => short(c.f) && short(c.b)).forEach(c => pairs.push({ a: c.f, b: c.b, pk: p.pk }));
    p.terms.forEach(x => terms.push(x));
    p.groups.forEach(g => groups.push(g));
    p.tasks.filter(x => x.kind === 'checks' && !x.data && plain(x.prompt).length < 260).forEach(x => {
      x.checks.forEach(c => {
        if (c.options.length < 2) return;
        const q = plain(c.q).length < 45 && x.prompt ? `${x.prompt}<br><b>${c.q}</b>` : c.q;
        questions.push({ q, options: c.options, pk: p.pk });
      });
    });
    // Karteikarten werden zu Quizfragen: richtige Rückseite + drei andere als Ablenkung
    if (p.cards.length >= 4) p.cards.filter(c => short(c.b)).forEach(c => {
      const others = shuffle(p.cards.filter(o => o !== c && short(o.b))).slice(0, 3);
      if (others.length < 2) return;
      questions.push({ q: c.f, options: [{ t: c.b, ok: true, why: '' }, ...others.map(o => ({ t: o.b, ok: false, why: '' }))], pk: p.pk });
    });
  });
  // Begriffe ergänzen Memory-Paare
  if (pairs.length < 6) terms.forEach(x => pairs.push({ a: x.word, b: x.hint, pk: x.pk }));
  return { pairs, groups, terms, questions };
}
