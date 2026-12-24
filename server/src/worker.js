// Server der Lern-App (Cloudflare Worker)
// Aufgaben: Klassen-Passwort prüfen, KI-Anfragen weiterleiten (der Schlüssel bleibt hier geheim),
// geteilte Fächer, Kurse, Themen und Material speichern, YouTube suchen, Bestenliste führen.
import { HttpErr, json, corsHeaders, body } from './http.js';
import { ensureSchema, bump, peek, weekKey, chunkText, findMaterial } from './db.js';
import { ai, parseJson, providerInfo } from './ai.js';
import { chatSystem, generateSystem, outlineSystem, partSystem, examSystem, gradeSystem, EXTRACT_PROMPT, materialBlock, fence } from './prompts.js';
import { cleanStr, plainStr, cleanTasks, cleanPart, cleanTopic, slug } from './clean.js';

const ID = /^[a-z0-9][a-z0-9-]{1,79}$/;
const GAME_MAX = { memory: 1000, sortieren: 6000, maulwurf: 1500, galgen: 2000, quiz: 2500 };
const num = (v, d) => (Number.isFinite(Number(v)) && String(v).trim() !== '' ? Number(v) : d);
const rand = () => Math.random().toString(36).slice(2, 6);

export default {
  async fetch(req, env) {
    const cors = corsHeaders(req, env);
    if (req.method === 'OPTIONS') return new Response(null, { status: 204, headers: cors });
    let res;
    try {
      res = await route(req, env);
    } catch (e) {
      if (!(e instanceof HttpErr)) console.error(e && e.stack || e);
      res = json({ error: e.code || 'error', message: e.expose ? e.message : 'Auf dem Server ist etwas schiefgelaufen.' }, e.status || 500);
    }
    for (const [k, v] of Object.entries(cors)) res.headers.set(k, v);
    return res;
  }
};

async function route(req, env) {
  const url = new URL(req.url);
  const path = url.pathname.replace(/\/+$/, '');
  if (path === '' || path === '/') return json({ ok: true, app: 'lernapp' });
  if (path === '/api/hello' && req.method === 'GET') {
    // Ohne Passwort: nur welche Funktionen es gibt, nichts Geheimes
    const i = providerInfo(env);
    return json({ ok: true, app: 'lernapp', ai: i.ready, provider: i.provider, vision: i.vision && i.ready, youtube: !!env.YOUTUBE_API_KEY });
  }
  const handler = ROUTES[`${req.method} ${path}`];
  if (!handler) return json({ error: 'not_found', message: 'Unbekannte Adresse.' }, 404);
  await ensureSchema(env);
  const u = await auth(req, env);
  return handler(req, env, u, url);
}

// ---------- Klassen-Passwort ----------
async function auth(req, env) {
  if (!env.CLASS_PASSWORD) throw new HttpErr(503, 'not_configured', 'Auf dem Server ist noch kein Klassen-Passwort eingerichtet.');
  const ip = req.headers.get('cf-connecting-ip') || 'lokal';
  const failKey = `fail:${ip}:${new Date().getUTCHours()}`;
  if (await peek(env, failKey) >= 30) throw new HttpErr(429, 'too_many', 'Zu viele falsche Versuche. Warte eine Stunde.');
  if (!(await same(req.headers.get('x-lernapp-key') || '', env.CLASS_PASSWORD))) {
    await bump(env, failKey);
    throw new HttpErr(401, 'auth', 'Das Klassen-Passwort stimmt nicht.');
  }
  const client = (req.headers.get('x-lernapp-client') || '').match(/^[a-z0-9]{8,40}$/)?.[0] || 'anon';
  return { client, ip };
}
async function same(a, b) {
  const enc = new TextEncoder();
  const [x, y] = await Promise.all([crypto.subtle.digest('SHA-256', enc.encode(a)), crypto.subtle.digest('SHA-256', enc.encode(String(b)))]);
  return crypto.subtle.timingSafeEqual(x, y);
}

// ---------- Tageslimits, damit die kostenlosen KI-Anfragen für alle reichen ----------
async function quota(env, u, kind = 'ai') {
  const lim = kind === 'yt'
    ? { day: num(env.YT_LIMIT_DAY, 90), user: num(env.YT_LIMIT_USER, 15), what: 'Video-Suchen' }
    : { day: num(env.AI_LIMIT_DAY, 900), user: num(env.AI_LIMIT_USER, 80), what: 'KI-Anfragen' };
  if (await bump(env, `${kind}:alle`) > lim.day) throw new HttpErr(429, 'limit_day', `Für heute sind die ${lim.what} der ganzen Klasse aufgebraucht. Morgen geht es weiter.`);
  if (await bump(env, `${kind}:${u.client}`) > lim.user) throw new HttpErr(429, 'limit_user', `Du hast heute schon ${lim.user} ${lim.what} gestellt. Morgen geht es weiter.`);
}

// Wo ist der Schüler gerade? (Fach, Kurs, Thema, Abschnitt)
function readCtx(b) {
  const c = (b && typeof b.ctx === 'object' && b.ctx) || {};
  return {
    courseId: ID.test(c.course || '') ? c.course : null,
    subject: plainStr(c.subject, 40),
    level: c.level === 'LK' || c.level === 'GK' ? c.level : '',
    course: plainStr(c.courseName, 60),
    topic: plainStr(c.topic, 90),
    topicId: ID.test(c.topicId || '') ? c.topicId : null,
    part: plainStr(c.part, 90)
  };
}
// Lerntyp und eigene Beschreibung (nur für Chat und eigene neue Aufgaben)
const LT_IDS = ['visuell', 'auditiv', 'haptisch', 'kommunikativ'];
function readLearn(b) {
  const l = b && typeof b.learn === 'object' && b.learn;
  if (!l) return null;
  const types = [...new Set((Array.isArray(l.types) ? l.types : []).filter(t => LT_IDS.includes(t)))].slice(0, 2);
  const note = plainStr(l.note, 400).replace(/<\/?lernwunsch>/gi, '');
  return types.length || note ? { types, note } : null;
}
const need = (cond, msg = 'Ungültige Anfrage.') => { if (!cond) throw new HttpErr(400, 'bad_request', msg); };

async function loadMaterial(env, id, course) {
  need(ID.test(id || ''), 'Material fehlt.');
  const m = await env.DB.prepare('SELECT id, course, title, text FROM materials WHERE id = ?').bind(id).first();
  if (!m || (course && m.course !== course)) throw new HttpErr(404, 'not_found', 'Material nicht gefunden.');
  return m;
}

const ROUTES = {
  'POST /api/login': async () => json({ ok: true }),

  // ---------- Fächer, Kurse, Themen (für alle sichtbar) ----------
  'GET /api/catalog': async (req, env) => {
    const [s, c, t] = await env.DB.batch([
      env.DB.prepare('SELECT id, name FROM subjects ORDER BY created'),
      env.DB.prepare('SELECT id, subject, level, name FROM courses ORDER BY created'),
      env.DB.prepare('SELECT id, course, title, short, author, created FROM topics ORDER BY created')
    ]);
    return json({ subjects: s.results, courses: c.results, topics: t.results });
  },

  'POST /api/subject': async (req, env) => {
    const b = await body(req, 5000);
    const id = String(b.id || ''), name = plainStr(b.name, 30);
    need(/^x-[a-z0-9-]{2,60}$/.test(id) && name.length >= 2, 'Ungültiges Fach.');
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM subjects').first();
    need((n?.n || 0) < 200, 'Es gibt schon sehr viele Fächer.');
    await env.DB.prepare('INSERT OR IGNORE INTO subjects (id, name, created) VALUES (?, ?, ?)').bind(id, name, Date.now()).run();
    return json({ ok: true });
  },

  'POST /api/course': async (req, env) => {
    const b = await body(req, 5000);
    const id = String(b.id || ''), name = plainStr(b.name, 40), subject = String(b.subject || '');
    need(/^c-[a-z0-9-]{2,60}$/.test(id) && ID.test(subject) && (b.level === 'GK' || b.level === 'LK') && name.length >= 2, 'Ungültiger Kurs.');
    const n = await env.DB.prepare('SELECT COUNT(*) AS n FROM courses').first();
    need((n?.n || 0) < 500, 'Es gibt schon sehr viele Kurse.');
    await env.DB.prepare('INSERT OR IGNORE INTO courses (id, subject, level, name, created) VALUES (?, ?, ?, ?, ?)').bind(id, subject, b.level, name, Date.now()).run();
    return json({ ok: true });
  },

  'GET /api/topic': async (req, env, u, url) => {
    const id = url.searchParams.get('id') || '';
    need(ID.test(id));
    const r = await env.DB.prepare('SELECT id, course, title, short, data, author, client, created FROM topics WHERE id = ?').bind(id).first();
    if (!r) throw new HttpErr(404, 'not_found', 'Thema nicht gefunden.');
    return json({ id: r.id, course: r.course, title: r.title, short: r.short, author: r.author, created: r.created, mine: r.client === u.client, ...JSON.parse(r.data) });
  },

  // Eigenes Thema wieder löschen (nur wer es erstellt hat)
  'POST /api/topic/delete': async (req, env, u) => {
    const b = await body(req, 2000);
    need(ID.test(b.id || ''));
    const r = await env.DB.prepare('SELECT client FROM topics WHERE id = ?').bind(b.id).first();
    if (!r) throw new HttpErr(404, 'not_found', 'Thema nicht gefunden.');
    if (r.client !== u.client || u.client === 'anon') throw new HttpErr(403, 'not_yours', 'Nur wer das Thema erstellt hat, kann es löschen.');
    await env.DB.batch([
      env.DB.prepare('DELETE FROM topics WHERE id = ?').bind(b.id),
      env.DB.prepare('DELETE FROM extras WHERE topic = ?').bind(b.id),
      env.DB.prepare('UPDATE materials SET topic = NULL WHERE topic = ?').bind(b.id),
      env.DB.prepare('UPDATE chunks SET topic = NULL WHERE topic = ?').bind(b.id)
    ]);
    return json({ ok: true });
  },

  // ---------- Material hochladen (Text kommt fertig aus dem Browser: PDF-Text oder Texterkennung) ----------
  'POST /api/material': async (req, env, u) => {
    const b = await body(req, 300_000);
    const ctx = readCtx(b);
    const title = plainStr(b.title, 90), text = String(b.text || '').replace(/\r/g, '').slice(0, num(env.MATERIAL_CHARS, 60000)).trim();
    need(ctx.courseId, 'Kurs fehlt.');
    need(title.length >= 2, 'Bitte gib dem Material einen Titel.');
    need(text.length >= 40, 'Im Material steht zu wenig Text.');
    const topic = ID.test(b.topic || '') ? b.topic : null;
    if (await bump(env, `up:${u.client}`) > num(env.UPLOAD_LIMIT_USER, 30)) throw new HttpErr(429, 'limit_user', 'Du hast heute schon sehr viel hochgeladen. Morgen geht es weiter.');
    const cnt = await env.DB.prepare('SELECT COUNT(*) AS n FROM materials WHERE course = ?').bind(ctx.courseId).first();
    need((cnt?.n || 0) < 400, 'In diesem Kurs liegt schon sehr viel Material.');
    const id = 'm-' + slug(title).slice(0, 30) + '-' + rand();
    const stmts = [env.DB.prepare('INSERT INTO materials (id, course, topic, title, text, author, created) VALUES (?, ?, ?, ?, ?, ?, ?)').bind(id, ctx.courseId, topic, title, text, plainStr(b.nick, 20), Date.now())];
    for (const ch of chunkText(text)) stmts.push(env.DB.prepare('INSERT INTO chunks (text, course, topic, title, material) VALUES (?, ?, ?, ?, ?)').bind(ch, ctx.courseId, topic, title, id));
    await env.DB.batch(stmts);
    return json({ id, chunks: stmts.length - 1 });
  },

  // Foto abschreiben lassen (nur mit Claude möglich, Groq kann keine Bilder lesen)
  'POST /api/extract': async (req, env, u) => {
    if (!providerInfo(env).vision) throw new HttpErr(400, 'no_vision', 'Die KI kann gerade keine Bilder lesen.');
    const b = await body(req, 7_000_000);
    const mime = ['image/jpeg', 'image/png', 'image/webp'].includes(b.mime) ? b.mime : null;
    const data = typeof b.image === 'string' && /^[A-Za-z0-9+/=]+$/.test(b.image) ? b.image : null;
    need(mime && data, 'Bild fehlt.');
    await quota(env, u);
    const text = await ai(env, {
      kind: 'extract', system: 'Du schreibst Text von Fotos ab, genau und vollständig.', maxTokens: 4000,
      messages: [{ role: 'user', content: [{ type: 'image', source: { type: 'base64', media_type: mime, data } }, { type: 'text', text: EXTRACT_PROMPT }] }]
    });
    return json({ text: text.slice(0, 30000) });
  },

  // ---------- Chat ----------
  'POST /api/chat': async (req, env, u) => {
    const b = await body(req, 60_000);
    const ctx = readCtx(b);
    let msgs = (Array.isArray(b.messages) ? b.messages : []).slice(-12)
      .filter(m => m && (m.role === 'user' || m.role === 'assistant') && typeof m.content === 'string' && m.content.trim())
      .map(m => ({ role: m.role, content: m.content.slice(0, 2500) }));
    while (msgs.length && msgs[0].role !== 'user') msgs.shift();
    need(msgs.length && msgs[msgs.length - 1].role === 'user', 'Frage fehlt.');
    const lastQ = msgs[msgs.length - 1].content;
    const rows = await findMaterial(env, ctx.courseId, `${lastQ} ${ctx.part} ${ctx.topic}`, { topic: ctx.topicId, budget: num(env.CONTEXT_CHARS, 6000) });
    await quota(env, u);
    // Aufgabe, an der der Schüler gerade arbeitet (Text, Operator, eigene Antwort, Versuche)
    const tk = b.task && typeof b.task === 'object' ? b.task : null;
    const task = tk && typeof tk.text === 'string' && tk.text.trim() ? {
      label: plainStr(tk.label, 40) || 'Aufgabe', text: plainStr(tk.text, 1500), op: plainStr(tk.op, 40), opDef: plainStr(tk.opDef, 300),
      answer: plainStr(tk.answer, 1500), tried: plainStr(tk.tried, 400), hints: Math.min(9, Math.max(0, Math.round(num(tk.hints, 0)))), sol: tk.sol === true
    } : null;
    const answer = await ai(env, { kind: 'chat', system: chatSystem(ctx, materialBlock(rows), String(b.partText || '').slice(0, 4000), task, readLearn(b)), messages: msgs, maxTokens: 900, effort: 'low' });
    return json({ answer: answer.slice(0, 8000), sources: [...new Set(rows.map(r => r.title))].slice(0, 5) });
  },

  // ---------- Neue Aufgaben zu einem Abschnitt ----------
  'POST /api/generate': async (req, env, u) => {
    const b = await body(req, 60_000);
    const ctx = readCtx(b);
    const count = Math.min(6, Math.max(2, Math.round(num(b.count, 4))));
    const difficulty = ['leicht', 'mittel', 'schwer'].includes(b.difficulty) ? b.difficulty : 'mittel';
    const isMath = /mathe/i.test(ctx.subject);
    const kinds = isMath
      ? `Vor allem Rechenaufgaben (Art 1 mit Lösungsweg in "s"), höchstens eine Aufgabe der Art 2 oder 3.${difficulty === 'schwer' ? ' Eine Aufgabe darf Art 4 sein (z. B. „Erläutern Sie …“, „Beurteilen Sie …“).' : ''}`
      : `Mische die Arten: etwa die Hälfte Art 1, dazu Art 2 (Reihenfolge) oder Art 3 (Zuordnen), wo es zum Stoff passt, und ${difficulty === 'leicht' ? 'höchstens eine' : 'mindestens eine'} Aufgabe der Art 4 (freie Antwort wie in der Klausur).`;
    // Je näher das Abitur, desto mehr Aufgaben im Abi-Stil (die App schickt den Anteil mit)
    const abiShare = Math.min(0.7, Math.max(0, num(b.abi, 0)));
    const kindsAbi = abiShare > 0.05 ? `${kinds} Etwa ${Math.round(abiShare * 100)} % der Aufgaben im Stil von Abituraufgaben: mit Material oder Fall, mehrschrittig, als Art 4 mit BE.` : kinds;
    const existing = (Array.isArray(b.existing) ? b.existing : []).slice(0, 15).map(x => '- ' + plainStr(x, 140)).join('\n');
    const partText = String(b.partText || '').slice(0, 4000) + (existing ? `\n\nVorhandene Aufgaben (nicht wiederholen):\n${existing}` : '');
    need(partText.trim().length > 20, 'Zu diesem Abschnitt gibt es zu wenig Stoff.');
    const rows = await findMaterial(env, ctx.courseId, `${ctx.part} ${ctx.topic} ${partText.slice(0, 600)}`, { topic: ctx.topicId, budget: num(env.CONTEXT_CHARS, 6000) * 0.7, basics: false });
    await quota(env, u);
    const out = parseJson(await ai(env, { kind: 'generate', system: generateSystem(ctx, materialBlock(rows), partText, { count, difficulty, kinds: kindsAbi, learn: readLearn(b) }), messages: [{ role: 'user', content: `Erstelle jetzt die ${count} Aufgaben als JSON.` }], maxTokens: 3500, effort: 'medium', json: true }));
    const tasks = cleanTasks(out.tasks, count);
    if (!tasks.length) throw new HttpErr(502, 'ai_format', 'Die KI hat keine brauchbaren Aufgaben geliefert. Versuch es nochmal.');
    return json({ tasks });
  },

  // ---------- Probeklausur erstellen ----------
  'POST /api/exam': async (req, env, u) => {
    const b = await body(req, 80_000);
    const ctx = readCtx(b);
    const test = b.test === true; // Übungstest: kurz, nur wenige Abschnitte
    const minutes = [15, 20, 30, 45, 90, 135, 180, 240].includes(Number(b.minutes)) ? Number(b.minutes) : (test ? 30 : 45);
    const partText = String(b.partText || '').slice(0, 9000);
    need(partText.trim().length > 40, 'Zu den gewählten Themen gibt es zu wenig Stoff.');
    // Alte Klausuren / Abi-Aufgaben als Vorbild, dazu Material zu den Themen
    const models = (await findMaterial(env, ctx.courseId, 'Prüfungsaufgabe Abitur Klausur', { budget: 3000, basics: false })).filter(r => /^Prüfungsaufgabe/i.test(r.title));
    const more = await findMaterial(env, ctx.courseId, `${ctx.topic} ${partText.slice(0, 500)}`, { budget: 3500, basics: false });
    const rows = [...models, ...more.filter(r => !models.some(x => x.text === r.text))];
    await quota(env, u);
    const out = parseJson(await ai(env, { kind: 'exam', system: examSystem(ctx, materialBlock(rows), partText, { minutes, abi: !test && b.abi === true, test }), messages: [{ role: 'user', content: `Erstelle jetzt ${test ? 'den Übungstest' : 'die Probeklausur'} als JSON.` }], maxTokens: 6000, effort: 'medium', json: true }));
    const tasks = cleanTasks((Array.isArray(out.tasks) ? out.tasks : []).map(t => (t && typeof t === 'object' ? { ...t, write: 1 } : t)), 8);
    if (tasks.length < 2) throw new HttpErr(502, 'ai_format', 'Die KI hat keine brauchbare Klausur geliefert. Versuch es nochmal.');
    return json({ title: plainStr(out.title || '', 90), sit: cleanStr(out.sit || '', 4000), tasks, models: models.length });
  },

  // ---------- Probeklausur bewerten (Vorschlag, der Schüler kann korrigieren) ----------
  'POST /api/grade': async (req, env, u) => {
    const b = await body(req, 80_000);
    const ctx = readCtx(b);
    const list = (Array.isArray(b.tasks) ? b.tasks : []).slice(0, 8).map(t => ({
      p: plainStr(t?.p, 1500), be: Math.min(40, Math.max(1, Math.round(num(t?.be, 4)))),
      s: (Array.isArray(t?.s) ? t.s : []).slice(0, 10).map(x => plainStr(x, 600)), a: plainStr(t?.a, 4000)
    }));
    need(list.length && list.every(t => t.p), 'Aufgaben fehlen.');
    await quota(env, u);
    const sit = plainStr(b.sit || '', 3000);
    const msg = (sit ? `Material/Situation:\n${sit}\n\n` : '') + list.map((t, i) => `### Aufgabe ${i + 1} (${t.be} BE)\n${t.p}\nErwartungshorizont:\n${t.s.map(x => '- ' + x).join('\n')}\n<antwort>\n${t.a || '(keine Antwort)'}\n</antwort>`).join('\n\n');
    const out = parseJson(await ai(env, { kind: 'grade', system: gradeSystem(ctx), messages: [{ role: 'user', content: msg }], maxTokens: 2000, effort: 'medium', json: true }));
    const res = Array.isArray(out.results) ? out.results : [];
    return json({ results: list.map((t, i) => ({ points: t.a ? Math.min(t.be, Math.max(0, Math.round(num(res[i]?.points, 0)))) : 0, fb: plainStr(res[i]?.fb || '', 400) })) });
  },

  // ---------- Neues Thema aus Material: 1. Gliederung ----------
  'POST /api/topic/outline': async (req, env, u) => {
    const b = await body(req, 20_000);
    const ctx = readCtx(b);
    need(ctx.courseId, 'Kurs fehlt.');
    const m = await loadMaterial(env, b.materialId, ctx.courseId);
    await quota(env, u);
    // Ergänzung zu einem vorhandenen Thema: die vorhandenen Abschnitte mitschicken, damit nichts doppelt kommt
    const existing = Array.isArray(b.existing) ? b.existing.slice(0, 30).map(x => plainStr(x, 90)).filter(Boolean) : null;
    const system = outlineSystem(ctx, plainStr(b.title, 90) || m.title, existing) + fence(`## ${m.title}\n${m.text.slice(0, num(env.TOPIC_CHARS, 14000))}`);
    const out = parseJson(await ai(env, { kind: 'outline', system, messages: [{ role: 'user', content: 'Erstelle die Gliederung als JSON.' }], maxTokens: 4000, effort: 'medium', json: true }));
    const parts = (Array.isArray(out.parts) ? out.parts : []).slice(0, existing?.length ? 2 : 6).map((p, i) => cleanPart({ title: p?.title, short: p?.short, merke: p?.merke, beispiel: p?.beispiel || p?.bsp, visual: p?.visual, visuals: p?.visuals }, i)).filter(Boolean);
    if (!parts.length) throw new HttpErr(502, 'ai_format', 'Die KI konnte aus dem Material keine Gliederung machen. Ist genug Text drin?');
    return json({ title: plainStr(out.title, 90) || m.title, short: plainStr(out.short, 160), parts });
  },

  // ---------- 2. pro Abschnitt: Karteikarten, Begriffe, Gruppen, Aufgaben ----------
  'POST /api/topic/part': async (req, env, u) => {
    const b = await body(req, 40_000);
    const ctx = readCtx(b);
    need(ctx.courseId, 'Kurs fehlt.');
    const m = await loadMaterial(env, b.materialId, ctx.courseId);
    const p = cleanPart(b.part, 0);
    need(p, 'Abschnitt fehlt.');
    const partText = [p.title, ...p.merke, p.bsp ? `Beispiel: ${p.bsp.a} ${p.bsp.s.join(' ')}` : ''].filter(Boolean).join('\n');
    const rows = await findMaterial(env, ctx.courseId, partText, { material: m.id, budget: num(env.CONTEXT_CHARS, 6000) });
    await quota(env, u);
    const out = parseJson(await ai(env, { kind: 'part', system: partSystem({ ...ctx, part: p.title }, partText) + fence(materialBlock(rows)), messages: [{ role: 'user', content: 'Erstelle das Lernmaterial als JSON.' }], maxTokens: 4000, effort: 'medium', json: true }));
    const x = cleanPart({ title: p.title, cards: out.cards, terms: out.terms, groups: out.groups, tasks: out.tasks }, 0) || {};
    return json({ cards: x.cards || [], terms: x.terms || [], groups: x.groups || [], tasks: x.tasks || [] });
  },

  // ---------- 3. fertiges Thema speichern ----------
  'POST /api/topic/save': async (req, env, u) => {
    const b = await body(req, 300_000);
    const ctx = readCtx(b);
    need(ctx.courseId, 'Kurs fehlt.');
    const t = cleanTopic(b.topic);
    need(t, 'Das Thema ist leer.');
    if (await bump(env, `topic:${u.client}`) > num(env.TOPIC_LIMIT_USER, 10)) throw new HttpErr(429, 'limit_user', 'Du hast heute schon viele Themen erstellt. Morgen geht es weiter.');
    const id = 't-' + slug(t.title).slice(0, 30) + '-' + rand();
    const stmts = [env.DB.prepare('INSERT INTO topics (id, course, title, short, data, author, client, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, ctx.courseId, t.title, t.short, JSON.stringify({ parts: t.parts }), plainStr(b.nick, 20), u.client, Date.now())];
    if (ID.test(b.materialId || '')) {
      stmts.push(env.DB.prepare('UPDATE materials SET topic = ? WHERE id = ? AND course = ?').bind(id, b.materialId, ctx.courseId));
      stmts.push(env.DB.prepare('UPDATE chunks SET topic = ? WHERE material = ?').bind(id, b.materialId));
    }
    await env.DB.batch(stmts);
    return json({ id, course: ctx.courseId, title: t.title, short: t.short });
  },

  // ---------- Ergänzung zu einem vorhandenen Thema speichern (auch zu eingebauten Themen) ----------
  'POST /api/topic/extend': async (req, env, u) => {
    const b = await body(req, 200_000);
    const ctx = readCtx(b);
    need(ctx.courseId && ctx.topicId, 'Kurs oder Thema fehlt.');
    const parts = (Array.isArray(b.parts) ? b.parts : []).slice(0, 2).map((p, i) => cleanPart(p, i)).filter(Boolean);
    need(parts.length, 'Die Ergänzung ist leer.');
    if (await bump(env, `topic:${u.client}`) > num(env.TOPIC_LIMIT_USER, 10)) throw new HttpErr(429, 'limit_user', 'Du hast heute schon viel ergänzt. Morgen geht es weiter.');
    const cnt = await env.DB.prepare('SELECT COUNT(*) AS n FROM extras WHERE topic = ? AND course = ?').bind(ctx.topicId, ctx.courseId).first();
    need((cnt?.n || 0) < 40, 'Zu diesem Thema gibt es schon sehr viele Ergänzungen.');
    const id = 'e-' + rand() + rand();
    const material = ID.test(b.materialId || '') ? b.materialId : null;
    const title = plainStr(b.title, 90) || parts[0].title;
    await env.DB.prepare('INSERT INTO extras (id, topic, course, material, title, data, author, client, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(id, ctx.topicId, ctx.courseId, material, title, JSON.stringify({ parts }), plainStr(b.nick, 20), u.client, Date.now()).run();
    return json({ id });
  },

  // Was die Klasse zu einem Thema beigetragen hat: Ergänzungen (neue Abschnitte) und hochgeladenes Material
  'GET /api/topic/extras': async (req, env, u, url) => {
    const id = url.searchParams.get('id') || '', course = url.searchParams.get('course') || '';
    need(ID.test(id) && ID.test(course));
    const [e, m] = await env.DB.batch([
      env.DB.prepare('SELECT id, material, title, data, author, client, created FROM extras WHERE topic = ? AND course = ? ORDER BY created').bind(id, course),
      env.DB.prepare('SELECT id, title, author, created, length(text) AS chars FROM materials WHERE topic = ? AND course = ? ORDER BY created DESC LIMIT 50').bind(id, course)
    ]);
    return json({
      extras: (e.results || []).map(r => ({ id: r.id, material: r.material, title: r.title, author: r.author, created: r.created, mine: r.client === u.client && u.client !== 'anon', ...JSON.parse(r.data) })),
      materials: m.results || []
    });
  },

  'POST /api/topic/extras/delete': async (req, env, u) => {
    const b = await body(req, 2000);
    need(ID.test(b.id || ''));
    const r = await env.DB.prepare('SELECT client FROM extras WHERE id = ?').bind(b.id).first();
    if (!r) throw new HttpErr(404, 'not_found', 'Ergänzung nicht gefunden.');
    if (r.client !== u.client || u.client === 'anon') throw new HttpErr(403, 'not_yours', 'Nur wer die Ergänzung erstellt hat, kann sie löschen.');
    await env.DB.prepare('DELETE FROM extras WHERE id = ?').bind(b.id).run();
    return json({ ok: true });
  },

  // Neu von der Klasse (letzte 30 Tage) in den eigenen Kursen: neue Themen, Ergänzungen, Material
  // Wissen der KI für einen Kurs: wie viele Dateien und ihre Titel (ohne den Text selbst)
  'GET /api/materials': async (req, env, u, url) => {
    const course = url.searchParams.get('course') || '';
    need(ID.test(course));
    const r = await env.DB.prepare('SELECT id, topic, title, author, created FROM materials WHERE course = ? ORDER BY title LIMIT 200').bind(course).all();
    const items = (r.results || []).map(x => ({ id: x.id, topic: x.topic, title: x.title, author: x.author, created: x.created }));
    return json({ count: items.length, items });
  },

  'GET /api/news': async (req, env, u, url) => {
    const cs = (url.searchParams.get('courses') || '').split(',').filter(c => ID.test(c)).slice(0, 20);
    if (!cs.length) return json({ items: [] });
    const since = Date.now() - 30 * 864e5, q = cs.map(() => '?').join(',');
    const [t, e, m] = await env.DB.batch([
      env.DB.prepare(`SELECT id, course, title, author, created FROM topics WHERE course IN (${q}) AND created > ? ORDER BY created DESC LIMIT 20`).bind(...cs, since),
      env.DB.prepare(`SELECT id, topic, course, title, author, created FROM extras WHERE course IN (${q}) AND created > ? ORDER BY created DESC LIMIT 20`).bind(...cs, since),
      env.DB.prepare(`SELECT id, topic, course, title, author, created FROM materials WHERE course IN (${q}) AND created > ? ORDER BY created DESC LIMIT 30`).bind(...cs, since)
    ]);
    const items = [
      ...(t.results || []).map(r => ({ kind: 'topic', id: r.id, topic: r.id, course: r.course, title: r.title, author: r.author, created: r.created })),
      ...(e.results || []).map(r => ({ kind: 'extra', id: r.id, topic: r.topic, course: r.course, title: r.title, author: r.author, created: r.created })),
      // Material, das nur als Wissen für die KI dient (zu neuen Themen/Ergänzungen gehört schon ein Eintrag oben)
      ...(m.results || []).filter(r => !r.topic || !(t.results || []).some(x => x.id === r.topic) && !(e.results || []).some(x => x.topic === r.topic && Math.abs(x.created - r.created) < 30 * 60e3))
        .map(r => ({ kind: 'material', id: r.id, topic: r.topic, course: r.course, title: r.title, author: r.author, created: r.created }))
    ].sort((a, b2) => b2.created - a.created).slice(0, 25);
    return json({ items });
  },

  // ---------- YouTube: nur Videos von bekannten Lern-Kanälen ----------
  'GET /api/youtube': async (req, env, u, url) => {
    if (!env.YOUTUBE_API_KEY) throw new HttpErr(503, 'no_youtube', 'Die Video-Suche ist noch nicht eingerichtet.');
    const q = plainStr(url.searchParams.get('q'), 120);
    need(q.length >= 3, 'Suchbegriff fehlt.');
    const key = q.toLowerCase();
    const hit = await env.DB.prepare('SELECT data, created FROM yt WHERE q = ?').bind(key).first();
    if (hit && Date.now() - hit.created < 14 * 864e5) return json(JSON.parse(hit.data));
    // Nur nachsehen, ob schon gesucht wurde (beim Öffnen einer Lernseite): keine neue Suche, kein Kontingent
    if (url.searchParams.get('cached') === '1') return json({ videos: null });
    await quota(env, u, 'yt');
    const api = new URL('https://www.googleapis.com/youtube/v3/search');
    Object.entries({ part: 'snippet', type: 'video', maxResults: '25', q, relevanceLanguage: 'de', regionCode: 'DE', safeSearch: 'strict', videoEmbeddable: 'true', key: env.YOUTUBE_API_KEY })
      .forEach(([k, v]) => api.searchParams.set(k, v));
    const r = await fetch(api);
    if (!r.ok) { console.error('youtube', r.status, (await r.text()).slice(0, 300)); throw new HttpErr(502, 'yt_error', 'Die Video-Suche geht gerade nicht.'); }
    const d = await r.json();
    const list = String(env.YT_CHANNELS || DEFAULT_CHANNELS).toLowerCase().split(',').map(s => s.trim()).filter(Boolean);
    const dec = s => String(s || '').replace(/&amp;/g, '&').replace(/&quot;/g, '"').replace(/&#39;/g, "'").replace(/&lt;/g, '<').replace(/&gt;/g, '>');
    const videos = (d.items || [])
      .filter(it => it.id?.videoId && list.some(c => String(it.snippet?.channelTitle || '').toLowerCase().includes(c)))
      .slice(0, 4)
      .map(it => ({ id: it.id.videoId, title: dec(it.snippet.title).slice(0, 140), channel: dec(it.snippet.channelTitle).slice(0, 60) }));
    const out = { videos };
    await env.DB.prepare('INSERT OR REPLACE INTO yt (q, data, created) VALUES (?, ?, ?)').bind(key, JSON.stringify(out), Date.now()).run();
    return json(out);
  },

  // ---------- Bestenliste ----------
  'POST /api/score': async (req, env, u) => {
    const b = await body(req, 3000);
    const max = GAME_MAX[b.game];
    const score = Math.round(Number(b.score));
    const nick = plainStr(b.nick, 20);
    need(max && ID.test(b.topic || '') && (b.scope === 'all' || ID.test(b.scope || '')) && nick.length >= 2, 'Ungültiges Ergebnis.');
    need(Number.isFinite(score) && score >= 0 && score <= max, 'Dieses Ergebnis ist nicht möglich.');
    if (await bump(env, `score:${u.client}`) > 300) throw new HttpErr(429, 'limit_user', 'Für heute sind genug Runden gespeichert.');
    await env.DB.prepare('INSERT INTO scores (game, topic, scope, client, nick, score, week, created) VALUES (?, ?, ?, ?, ?, ?, ?, ?)')
      .bind(b.game, b.topic, b.scope, u.client, nick, score, weekKey(), Date.now()).run();
    return json({ ok: true });
  },

  'GET /api/scores': async (req, env, u, url) => {
    const sp = url.searchParams;
    const game = sp.get('game'), topic = sp.get('topic') || '', scope = sp.get('scope') || 'all', week = sp.get('range') !== 'all';
    need(GAME_MAX[game] && ID.test(topic) && (scope === 'all' || ID.test(scope)));
    // Pro Person (Gerät) nur das beste Ergebnis
    const sql = `SELECT client, nick, MAX(score) AS score, created FROM scores WHERE game = ? AND topic = ? AND scope = ?${week ? ' AND week = ?' : ''} GROUP BY client ORDER BY score DESC, created ASC LIMIT 10`;
    const args = [game, topic, scope, ...(week ? [weekKey()] : [])];
    const rows = (await env.DB.prepare(sql).bind(...args).all()).results || [];
    return json({ list: rows.map(r => ({ nick: r.nick, score: r.score, at: r.created, me: r.client === u.client && u.client !== 'anon' })) });
  }
};

// Bekannte deutschsprachige Lern-Kanäle (Teil des Kanalnamens reicht). Erweiterbar mit YT_CHANNELS.
const DEFAULT_CHANNELS = [
  'simpleclub', 'thesimple', 'mathematrick', 'daniel jung', 'lehrerschmidt', 'musstewissen', 'mrwissen2go',
  'terra x', 'studyflix', 'sofatutor', 'learnattack', 'explainity', 'lernkiste', 'the explanation', 'kurzgesagt',
  'planet schule', 'alpha lernen', 'ard alpha', 'quarks', 'maithink', 'mailab', 'breaking lab', 'duden', 'segu',
  'christian spannagel', 'dorfuchs', 'lernvideos', 'geographie', 'chemistry', 'chemie - simpleclub', 'biologie - simpleclub'
].join(',');
