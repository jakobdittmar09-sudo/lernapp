// Datenbank (Cloudflare D1 = SQLite). Tabellen werden beim ersten Aufruf angelegt.
import { HttpErr } from './http.js';

export const SCHEMA = [
  `CREATE TABLE IF NOT EXISTS subjects (id TEXT PRIMARY KEY, name TEXT NOT NULL, created INTEGER)`,
  `CREATE TABLE IF NOT EXISTS courses (id TEXT PRIMARY KEY, subject TEXT NOT NULL, level TEXT NOT NULL, name TEXT NOT NULL, created INTEGER)`,
  `CREATE TABLE IF NOT EXISTS topics (id TEXT PRIMARY KEY, course TEXT NOT NULL, title TEXT NOT NULL, short TEXT, data TEXT NOT NULL, author TEXT, client TEXT, created INTEGER)`,
  `CREATE INDEX IF NOT EXISTS topics_course ON topics(course)`,
  `CREATE TABLE IF NOT EXISTS materials (id TEXT PRIMARY KEY, course TEXT NOT NULL, topic TEXT, title TEXT NOT NULL, text TEXT NOT NULL, author TEXT, created INTEGER)`,
  `CREATE INDEX IF NOT EXISTS materials_course ON materials(course)`,
  // Ergänzungen: neue Abschnitte, die die KI aus hochgeladenem Material zu einem vorhandenen Thema macht (für alle im Kurs)
  `CREATE TABLE IF NOT EXISTS extras (id TEXT PRIMARY KEY, topic TEXT NOT NULL, course TEXT NOT NULL, material TEXT, title TEXT NOT NULL, data TEXT NOT NULL, author TEXT, client TEXT, created INTEGER)`,
  `CREATE INDEX IF NOT EXISTS extras_topic ON extras(topic, course)`,
  // Volltextsuche über Material-Abschnitte: so findet die KI schnell die passenden Stellen
  `CREATE VIRTUAL TABLE IF NOT EXISTS chunks USING fts5(text, course UNINDEXED, topic UNINDEXED, title UNINDEXED, material UNINDEXED, tokenize='unicode61 remove_diacritics 2')`,
  `CREATE TABLE IF NOT EXISTS scores (id INTEGER PRIMARY KEY AUTOINCREMENT, game TEXT NOT NULL, topic TEXT NOT NULL, scope TEXT NOT NULL, client TEXT NOT NULL, nick TEXT NOT NULL, score INTEGER NOT NULL, week TEXT NOT NULL, created INTEGER)`,
  `CREATE INDEX IF NOT EXISTS scores_board ON scores(game, topic, scope, week, score DESC)`,
  `CREATE TABLE IF NOT EXISTS usage (day TEXT NOT NULL, who TEXT NOT NULL, n INTEGER NOT NULL, PRIMARY KEY (day, who))`,
  `CREATE TABLE IF NOT EXISTS yt (q TEXT PRIMARY KEY, data TEXT NOT NULL, created INTEGER)`
];

let ready = false;
export async function ensureSchema(env) {
  if (ready) return;
  if (!env.DB) throw new HttpErr(503, 'no_db', 'Die Datenbank ist nicht eingerichtet.');
  await env.DB.batch(SCHEMA.map(s => env.DB.prepare(s)));
  ready = true;
}

// Tag und Woche in deutscher Zeit (die Woche beginnt am Montag)
const berlin = (d = new Date()) => new Date(d.toLocaleString('en-US', { timeZone: 'Europe/Berlin' }));
const ymd = d => `${d.getFullYear()}-${String(d.getMonth() + 1).padStart(2, '0')}-${String(d.getDate()).padStart(2, '0')}`;
export const dayKey = () => ymd(berlin());
export function weekKey() {
  const d = berlin();
  d.setDate(d.getDate() - ((d.getDay() + 6) % 7));
  return ymd(d);
}

// Zähler (KI-Anfragen pro Tag, Fehlversuche beim Passwort, …). Gibt den neuen Stand zurück.
export async function bump(env, who, day = dayKey()) {
  const r = await env.DB.prepare(`INSERT INTO usage (day, who, n) VALUES (?, ?, 1) ON CONFLICT(day, who) DO UPDATE SET n = n + 1 RETURNING n`).bind(day, who).first();
  return r?.n || 1;
}
export async function peek(env, who, day = dayKey()) {
  const r = await env.DB.prepare(`SELECT n FROM usage WHERE day = ? AND who = ?`).bind(day, who).first();
  return r?.n || 0;
}

// Material in Stücke teilen (an Absätzen), damit die Suche genaue Stellen findet
export function chunkText(txt, size = 1200) {
  const paras = String(txt).replace(/\r/g, '').split(/\n\s*\n/);
  const out = [];
  let cur = '';
  for (let p of paras) {
    p = p.trim(); if (!p) continue;
    while (p.length > size) { // sehr lange Absätze teilen
      if (cur) { out.push(cur); cur = ''; }
      out.push(p.slice(0, size)); p = p.slice(size);
    }
    if ((cur + '\n\n' + p).length > size && cur) { out.push(cur); cur = p; } else cur = cur ? cur + '\n\n' + p : p;
  }
  if (cur) out.push(cur);
  return out;
}

// Passende Material-Stellen für eine Frage finden (höchstens `budget` Zeichen)
// basics: false → Material aus Klasse 11 (Titel „Klasse 11 › …“) weglassen. Es ist nur Hintergrund für Erklärungen im Chat.
export async function findMaterial(env, course, query, { topic = null, material = null, budget = 6000, basics = true } = {}) {
  if (!course) return [];
  const elf = basics ? '' : ` AND substr(title, 1, 10) <> 'Klasse 11 '`;
  const words = [...new Set(String(query || '').toLowerCase().normalize('NFKD').replace(/[̀-ͯ]/g, '')
    .match(/[a-z0-9ß]{4,}/g) || [])].slice(0, 14);
  let rows = [];
  if (material) {
    // Nur ein bestimmtes Material (beim Erzeugen eines neuen Themas)
    if (words.length) {
      const q = words.map(w => `"${w.replace(/"/g, '')}"*`).join(' OR ');
      try { rows = (await env.DB.prepare(`SELECT text, title, topic FROM chunks WHERE chunks MATCH ? AND material = ? ORDER BY rank LIMIT 10`).bind(q, material).all()).results || []; } catch (e) { rows = []; }
    }
    rows = [...rows, ...((await env.DB.prepare(`SELECT text, title, topic FROM chunks WHERE material = ? LIMIT 20`).bind(material).all()).results || [])];
    topic = null;
  } else if (words.length) {
    const q = words.map(w => `"${w.replace(/"/g, '')}"*`).join(' OR '); // * = Wortanfang reicht
    try {
      rows = (await env.DB.prepare(`SELECT text, title, topic FROM chunks WHERE chunks MATCH ? AND course = ?${elf} ORDER BY rank LIMIT 12`).bind(q, course).all()).results || [];
    } catch (e) { console.error('fts', e.message); rows = []; }
  }
  // Material des gleichen Themas bevorzugen, sonst die neuesten Stellen des Kurses
  if (topic) {
    const own = (await env.DB.prepare(`SELECT text, title, topic FROM chunks WHERE course = ? AND topic = ?${elf} LIMIT 8`).bind(course, topic).all()).results || [];
    rows = [...rows.filter(r => r.topic === topic), ...own, ...rows.filter(r => r.topic !== topic)];
  }
  if (!rows.length) rows = (await env.DB.prepare(`SELECT text, title, topic FROM chunks WHERE course = ?${elf} ORDER BY rowid DESC LIMIT 6`).bind(course).all()).results || [];
  const seen = new Set(), picked = [];
  let used = 0;
  for (const r of rows) {
    if (seen.has(r.text)) continue;
    if (used + r.text.length > budget) continue;
    seen.add(r.text); picked.push(r); used += r.text.length;
  }
  return picked;
}
