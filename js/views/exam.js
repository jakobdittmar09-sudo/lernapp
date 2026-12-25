// Klausur-Modus: Klausur eintragen → Lernplan bis zum Termin → Probeklausur wie echt
// (Zeitlimit, keine Tipps, Chat gesperrt bis zur Abgabe, danach Erwartungshorizont und Punkte).
import { subject, course, topicsOf, topic, colorVar, subjEmoji } from '../data.js';
import { state, save, mastery, progressOf } from '../store.js';
import { esc, ring, renderMath, onLeave, toast, plain, shuffle, ask, waitBox } from '../ui.js';
import { renderViz } from '../viz.js';
import { api, aiReady, hasKey, ensureKey } from '../api.js';
import { setChatCtx, lockChat, unlockChat } from '../chat.js';
import { openUpload } from '../upload.js';
import { taskOp, opInfoHtml } from './blocks.js';
import { LISTS, listKey, findOp, afbLabel } from '../operators.js';
import { abiYear, abiLine, abiShare, abiInfoUrl } from '../abi.js';

const DAY = 864e5;
const day0 = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
const dkey = d => { const x = new Date(d); return `${x.getFullYear()}-${String(x.getMonth() + 1).padStart(2, '0')}-${String(x.getDate()).padStart(2, '0')}`; };
const fmt = (d, o = { weekday: 'short', day: 'numeric', month: 'long' }) => new Date(d).toLocaleDateString('de-DE', o);
const daysLeft = ex => Math.round((day0(ex.date + 'T00:00') - day0(Date.now())) / DAY);
const left = n => n > 1 ? `noch ${n} Tage` : n === 1 ? 'morgen' : n === 0 ? 'heute' : 'vorbei';
// Prozent → Notenpunkte (übliche Oberstufen-Tabelle, nur zur Orientierung)
const NP = [[95, 15], [90, 14], [85, 13], [80, 12], [75, 11], [70, 10], [65, 9], [60, 8], [55, 7], [50, 6], [45, 5], [40, 4], [33, 3], [27, 2], [20, 1], [0, 0]];
const notenpunkte = pct => NP.find(([p]) => pct >= p)[1];
const exams = () => (state().exams ||= []);
// Tests liegen in derselben Liste wie Klausuren (type 'test'), sind aber kleiner: einzelne Abschnitte, Mini-Plan, kurzer Übungstest
const isTest = ex => ex?.type === 'test';
const W = ex => isTest(ex)
  ? { base: 'test', noun: 'Test', probe: 'Übungstest', home: 'Test vorbereiten', all: 'Alle Tests', del: 'Test löschen' }
  : { base: 'klausur', noun: 'Klausur', probe: 'Probeklausur', home: 'Klausur vorbereiten', all: 'Alle Klausuren', del: 'Klausur löschen' };
const mySubjects = () => state().profile.subjects.filter(sid => subject(sid) && course(state().profile.courses[sid]));

export async function examView(app, a, b) {
  const ex = exams().find(x => x.id === a);
  if (ex) return b === 'probe' ? probeView(app, ex) : isTest(ex) ? testPage(app, ex) : examPage(app, ex);
  return overview(app, subject(a) ? a : null, a === 'neu' || !!subject(a));
}
export async function testView(app, a, b) {
  const ex = exams().find(x => x.id === a);
  if (ex) return examView(app, a, b);
  return testOverview(app, subject(a) ? a : null, a === 'neu' || !!subject(a));
}

// ---------- Übersicht + neue Klausur ----------
async function overview(app, sidPre, toForm = false) {
  setChatCtx({ label: 'Klausur vorbereiten' });
  const list = exams().filter(x => !isTest(x)).sort((x, y) => x.date.localeCompare(y.date));
  const up = list.filter(x => daysLeft(x) >= 0), past = list.filter(x => daysLeft(x) < 0);
  const subs = mySubjects();
  const y = abiYear(), share = abiShare(), thisYear = new Date().getFullYear();
  let h = `<div class="crumbs"><a href="#/">Start</a> › Klausur vorbereiten</div>
    <div class="banner"><span class="emo big" aria-hidden="true">🎯</span><div class="banner-b"><h1>Klausur vorbereiten</h1>
    <p class="muted" style="margin:4px 0 0">Trag deine Klausuren ein, so viele du willst. Für jede bekommst du einen eigenen Lernplan bis zum Termin und eine Probeklausur wie echt: mit Operatoren, BE und Zeitlimit.</p>
    <p class="row" style="margin:10px 0 0">${up.length ? `<button type="button" class="b sm pri" data-x="toform">＋ Neue Klausur eintragen</button>` : ''}<a class="b sm ghost" href="#/test">📋 Nur ein Test? Test vorbereiten</a></p></div></div>`;
  // Abitur
  h += `<section class="panel abicard"><div><h2 class="t3" style="margin:0 0 4px">🎓 ${y ? esc(abiLine()) : 'Abitur'}</h2>
    <p class="muted small" style="margin:0">${y ? (share ? `Gerade sind etwa ${Math.round(share * 100)} % der KI-Aufgaben im Abi-Stil. Je näher das Abi rückt, desto mehr werden es.` : 'Ab 12 Monate vor dem Abi mischt die App immer mehr Aufgaben im Abi-Stil dazu.') : 'Wann schreibst du Abi? Dann mischt die App rechtzeitig Aufgaben im Abi-Stil dazu.'}
    <a href="${esc(abiInfoUrl())}" target="_blank" rel="noopener">Prüfungsschwerpunkte ${y || ''} (Bildungsserver)</a></p></div>
    <label class="small">Abi-Jahr <select class="in-txt sm" id="abiy"><option value="">nicht festgelegt</option>${[0, 1, 2, 3].map(i => thisYear + i).map(v => `<option ${v === y ? 'selected' : ''}>${v}</option>`).join('')}</select></label></section>`;
  if (up.length) h += `<h2 class="subtitle">Deine nächsten Klausuren (${up.length})</h2><div class="reps">${up.map(examCard).join('')}</div>`;
  // Formular
  h += `<h2 class="subtitle" id="exnew" tabindex="-1">${up.length ? 'Weitere Klausur eintragen' : 'Klausur eintragen'}</h2>`;
  if (!subs.length) h += `<p class="muted">Wähle zuerst deine Fächer und Kurse.</p>`;
  else h += `<form class="panel exform" id="exf">
      <div class="exgrid"><label class="small">Fach<select class="in-txt" id="exs">${subs.map(s => `<option value="${s}" ${s === sidPre ? 'selected' : ''}>${subjEmoji(s)} ${esc(subject(s).name)}</option>`).join('')}</select></label>
      <label class="small">Datum<input class="in-txt" type="date" id="exd" min="${dkey(Date.now())}" required></label>
      <label class="small">Art<select class="in-txt" id="ext"><option value="klausur">Klausur</option><option value="abi">Abiturprüfung</option></select></label>
      <label class="small">Dauer<select class="in-txt" id="exm">${[45, 90, 135, 180, 240].map(m => `<option value="${m}" ${m === 90 ? 'selected' : ''}>${m} Minuten</option>`).join('')}</select></label></div>
      <label class="small">Titel<input class="in-txt" id="exn" maxlength="60" placeholder="z. B. 2. Klausur Q3"></label>
      <fieldset class="extopics"><legend class="small">Welche Themen kommen dran?</legend><div id="extl"></div></fieldset>
      <div class="upmsg" aria-live="polite"></div>
      <button class="b pri big">Lernplan erstellen</button></form>`;
  if (past.length) h += `<details class="past"><summary>Vergangene Klausuren (${past.length})</summary><div class="reps" style="margin-top:10px">${past.reverse().map(examCard).join('')}</div></details>`;
  app.innerHTML = h;

  const fillTopics = () => {
    const sid = app.querySelector('#exs')?.value; if (!sid) return;
    const ts = topicsOf(state().profile.courses[sid]);
    app.querySelector('#extl').innerHTML = ts.length ? ts.map(t => `<label class="chk-row"><input type="checkbox" value="${esc(t.id)}" checked> ${esc(t.title)}</label>`).join('')
      : `<p class="muted small" style="margin:0">In diesem Kurs gibt es noch keine Themen. <button type="button" class="linkbtn" data-x="up">Material hochladen</button></p>`;
    const n = app.querySelector('#exn'); if (n && !n.dataset.touched) n.value = `Klausur ${subject(sid).name}`;
  };
  fillTopics();
  app.onchange = e => {
    if (e.target.id === 'exs') fillTopics();
    if (e.target.id === 'exn') e.target.dataset.touched = 1;
    if (e.target.id === 'ext') { app.querySelector('#exm').value = e.target.value === 'abi' ? '240' : '90'; const n = app.querySelector('#exn'); if (!n.dataset.touched) n.value = `${e.target.value === 'abi' ? 'Abi' : 'Klausur'} ${subject(app.querySelector('#exs').value).name}`; }
    if (e.target.id === 'abiy') { const p = state().profile; p.abi = +e.target.value || null; save(); overview(app, sidPre); }
  };
  const goForm = () => { const f = app.querySelector('#exnew'); if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); f.focus({ preventScroll: true }); } };
  app.onclick = e => {
    if (e.target.closest('[data-x="up"]')) openUpload({ course: state().profile.courses[app.querySelector('#exs').value] });
    if (e.target.closest('[data-x="toform"]')) goForm();
  };
  if (toForm && up.length) requestAnimationFrame(goForm);
  app.querySelector('#exf')?.addEventListener('submit', e => {
    e.preventDefault();
    const sid = app.querySelector('#exs').value, date = app.querySelector('#exd').value;
    const tps = [...app.querySelectorAll('#extl input:checked')].map(x => x.value);
    const msg = app.querySelector('.exform .upmsg');
    if (!date) { msg.innerHTML = '<p class="msg no">Wann ist die Klausur? Wähle ein Datum.</p>'; return; }
    if (!tps.length) { msg.innerHTML = '<p class="msg no">Wähle mindestens ein Thema.</p>'; return; }
    const ex = { id: 'k' + Date.now().toString(36), sid, cid: state().profile.courses[sid], title: app.querySelector('#exn').value.trim() || 'Klausur', date, type: app.querySelector('#ext').value, minutes: +app.querySelector('#exm').value, topics: tps, done: {}, probes: [], created: Date.now() };
    exams().push(ex); save();
    location.hash = '#/klausur/' + ex.id;
  });
}

function examCard(ex) {
  const n = daysLeft(ex), s = subject(ex.sid);
  const last = ex.probes?.[ex.probes.length - 1];
  return `<a class="rep excard" href="#/${W(ex).base}/${ex.id}" style="--c:${colorVar(ex.sid)}"><span class="rep-i" aria-hidden="true">${ex.type === 'abi' ? '🎓' : subjEmoji(ex.sid)}</span>
    <span><b>${esc(ex.title)}</b><small>${esc(s?.name || '')} · ${fmt(ex.date + 'T00:00')}${isTest(ex) && ex.parts ? ` · ${ex.parts.length} ${ex.parts.length === 1 ? 'Abschnitt' : 'Abschnitte'}` : ''}${last ? ` · ${isTest(ex) ? 'Übungstest' : 'Probe'}: ${last.np} NP` : ''}</small></span><span class="exleft ${n <= 3 && n >= 0 ? 'soon' : ''}">${left(n)}</span></a>`;
}

// ---------- Lernplan ----------
function buildPlan(ex, parts) {
  const n = daysLeft(ex);
  if (n <= 0) return [];
  // Schwächste Abschnitte zuerst, bei Gleichstand abwechselnd aus allen Themen (damit kein Thema hinten runterfällt)
  const groups = {};
  parts.filter(p => !p.exam && (p.tasks.length || p.cards.length || p.merke.length)).forEach(p => (groups[p.pk.split('/')[0]] ||= []).push({ p, m: mastery(p.pk) ?? 0, neu: mastery(p.pk) == null }));
  const gl = Object.values(groups).map(g => g.sort((a, b) => a.m - b.m)), taken = gl.map(() => 0), order = [];
  while (gl.some(g => g.length)) {
    let bi = -1;
    gl.forEach((g, i) => { if (g.length && (bi < 0 || g[0].m < gl[bi][0].m || (g[0].m === gl[bi][0].m && taken[i] < taken[bi]))) bi = i; });
    order.push(gl[bi].shift()); taken[bi]++;
  }
  const learnDays = n >= 3 ? n - 2 : n === 2 ? 1 : 0; // ohne Probeklausur-Tag und letzten Tag
  // höchstens 3 Abschnitte pro Tag (ca. 1 Stunde mit Session); was nicht passt, kommt in den Lern-Sessions dran
  const all = [...order.map(x => ({ k: 'part', p: x.p, m: x.m, neu: x.neu })), ...order.filter(x => x.m < 60).map(x => ({ k: 'rep', p: x.p, m: x.m }))];
  const slots = all.slice(0, learnDays * 3);
  const per = learnDays ? Math.max(1, Math.ceil(slots.length / learnDays)) : 0;
  buildPlan.skipped = Math.max(0, order.length - slots.filter(s => s.k === 'part').length);
  // Probeklausur 2 Tage vorher (bei wenig Zeit am letzten Tag), der Tag vor der Klausur bleibt leicht
  const probeDay = n >= 3 ? n - 2 : n - 1;
  const days = [];
  let si = 0;
  for (let d = 0; d < n; d++) {
    const date = new Date(day0(Date.now()).getTime() + d * DAY);
    const items = [];
    const isLast = d === n - 1;
    if (d === probeDay) items.push({ k: 'probe' });
    else if (!isLast || n === 1) { slots.slice(si, si + per).forEach(s => items.push(s)); si += per; }
    if (isLast) items.push({ k: 'fehler' });
    if (d !== probeDay || n === 1) items.push({ k: 'session' });
    if (d % 3 === 1 || (n <= 2 && d === 0)) items.push({ k: 'ops' });
    days.push({ date, items });
  }
  return days;
}
const MIN = { part: 15, rep: 10, session: 15, fehler: 10, ops: 10, cards: 10 };
const dayMin = (ex, d) => d.items.reduce((x, it) => x + (it.k === 'probe' ? ex.minutes : MIN[it.k]), 0);

function itemHtml(ex, it, date, t0) {
  const id = `${dkey(date)}:${it.k}:${it.p?.pk || ''}`;
  const done = !!ex.done[id];
  const tp = it.p && t0.find(t => t.parts.includes(it.p));
  const L = {
    part: [`📖 ${esc(it.p?.title || '')}`, `Lernen + Aufgaben${tp ? ' · ' + esc(tp.title) : ''}${it.neu ? ' · noch nicht geübt' : it.m < 45 ? ' · fällt dir noch schwer' : ''}`, tp ? `#/thema/${tp.id}/lernen/${it.p.id}` : '#/'],
    rep: [`🔁 Wiederholen: ${esc(it.p?.title || '')}`, 'Aufgaben nochmal, diesmal ohne Tipps', tp ? `#/thema/${tp.id}/aufgaben/${it.p.id}` : '#/'],
    session: ['⏱️ Lern-Session', `Karteikarten + kurze Aufgaben in ${esc(subject(ex.sid)?.name || '')}`, `#/session/${ex.sid}`],
    probe: [`📝 ${W(ex).probe}`, `${ex.minutes} Minuten, wie echt`, `#/${W(ex).base}/${ex.id}/probe`],
    cards: ['🗂️ Karteikarten wiederholen', 'Alle Karten der Test-Abschnitte', t0[0] ? `#/thema/${t0[0].id}/karten` : '#/'],
    fehler: ['🧩 Fehler wiederholen', 'Was du falsch hattest, nochmal üben', t0[0] ? `#/thema/${t0[0].id}/fehler` : '#/'],
    ops: ['🎯 Operatoren', 'Was „erläutern“, „beurteilen“ & Co. verlangen', `#/operatoren/${ex.sid}/quiz`]
  }[it.k];
  const min = it.k === 'probe' ? ex.minutes : MIN[it.k];
  return `<li class="pl-it${done ? ' done' : ''}"><button type="button" class="pl-ck" data-pl="${esc(id)}" aria-pressed="${done}" aria-label="Erledigt">${done ? '✓' : ''}</button>
    <a href="${L[2]}" data-plgo="${esc(id)}"><b>${L[0]}</b><small>${L[1]} · ${min} Min.</small></a></li>`;
}

// Ein Satz zum Stand: „schwer“ nur, wenn wirklich geübt wurde. Neues ist neu, nicht schwer.
function standTxt(parts, good) {
  const ms = parts.filter(p => !p.exam && (p.tasks.length || p.cards.length || p.merke.length)).map(p => mastery(p.pk));
  const neu = ms.filter(m => m == null).length, weak = ms.filter(m => m != null && m < 45).length;
  const A = n => `${n} ${n === 1 ? 'Abschnitt' : 'Abschnitte'}`;
  if (weak && neu) return `${A(weak)} ${weak === 1 ? 'fällt' : 'fallen'} dir noch schwer, ${neu} hast du noch nicht geübt. Die kommen zuerst.`;
  if (weak) return `${A(weak)} ${weak === 1 ? 'fällt' : 'fallen'} dir noch schwer. ${weak === 1 ? 'Der kommt' : 'Die kommen'} zuerst.`;
  if (neu) return `${A(neu)} hast du noch nicht geübt. ${neu === 1 ? 'Der kommt' : 'Die kommen'} zuerst.`;
  return good;
}

async function examPage(app, ex) {
  const s = subject(ex.sid), c = course(ex.cid);
  const ts = (await Promise.all(ex.topics.map(id => topic(id).catch(() => null)))).filter(Boolean);
  const parts = ts.flatMap(t => t.parts);
  setChatCtx({ subjectId: ex.sid, subject: s?.name, level: c?.level, course: c?.id, courseName: c?.name, label: ex.title });
  const n = daysLeft(ex), plan = buildPlan(ex, parts);
  const pr = progressOf(parts);
  let h = `<div style="--c:${colorVar(ex.sid)}"><div class="crumbs"><a href="#/">Start</a> › <a href="#/klausur">Klausur vorbereiten</a> › ${esc(ex.title)}</div>
    <div class="banner"><span class="emo big" aria-hidden="true">${ex.type === 'abi' ? '🎓' : subjEmoji(ex.sid)}</span><div class="banner-b"><h1>${esc(ex.title)}</h1>
    <p class="muted" style="margin:4px 0 0">${esc(s?.name || '')} ${c ? '(' + esc(c.level) + ')' : ''} · ${fmt(ex.date + 'T00:00', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · <b>${left(n)}</b></p>
    <p class="small" style="margin:6px 0 0">${ts.map(t => `<span class="tag">${esc(t.title)}</span>`).join(' ')}</p></div>${ring(pr, 72)}</div>`;
  const others = exams().filter(x => x !== ex && !isTest(x) && daysLeft(x) >= 0).length;
  h += `<p class="row exnav"><a class="b sm ghost" href="#/klausur">← Alle Klausuren${others ? ` (${others + 1})` : ''}</a><a class="b sm" href="#/klausur/neu">＋ Weitere Klausur eintragen</a></p>`;
  if (n < 0) {
    h += `<div class="panel"><h2 class="t3">Die Klausur ist vorbei.</h2><p class="muted">Hoffentlich lief es gut! Du kannst trotzdem noch Probeklausuren schreiben.</p></div>`;
  } else {
    const today = plan[0];
    const skipped = buildPlan.skipped;
    h += `<section class="panel"><h2 style="margin:0 0 4px">Heute dran${today ? ` <span class="tag">ca. ${dayMin(ex, today)} Min.</span>` : ''}</h2><p class="muted small" style="margin:0 0 10px">${standTxt(parts, 'Gut vorbereitet! Jetzt geht es ums Wiederholen.')} Der Plan passt sich jeden Tag an deinen Stand an.${skipped ? ` ${skipped} Abschnitt${skipped > 1 ? 'e passen' : ' passt'} zeitlich nicht mehr rein. Die kommen in den Lern-Sessions dran.` : ''}</p>
      ${today ? `<ul class="plan">${today.items.map(it => itemHtml(ex, it, today.date, ts)).join('')}</ul>` : `<p>Heute ist die Klausur. Kurz die Merke-Kästen durchgehen, dann: viel Erfolg! 🍀</p>`}</section>`;
    if (plan.length > 1) h += `<details class="panel plan-all"><summary><b>Ganzer Lernplan</b> (${plan.length} Tage)</summary>${plan.slice(1).map(d => `<h3 class="t4">${fmt(d.date)} · ca. ${dayMin(ex, d)} Min.</h3><ul class="plan">${d.items.map(it => itemHtml(ex, it, d.date, ts)).join('')}</ul>`).join('')}</details>`;
  }
  h += `<section class="panel"><h2 style="margin:0 0 6px">📝 Probeklausur</h2><p class="muted" style="margin:0 0 10px">${ex.minutes} Minuten, Aufgaben mit Operatoren und BE wie in der echten Klausur. Keine Tipps, der KI-Chat ist bis zur Abgabe gesperrt. Danach siehst du den Erwartungshorizont und deine Punkte.</p>
    ${ex.probes?.length ? `<ul class="probes">${ex.probes.slice(-5).reverse().map(p => `<li><b>${p.np} Notenpunkte</b> <span class="muted">${p.pts}/${p.max} BE · ${fmt(p.at)}</span></li>`).join('')}</ul>` : ''}
    <div class="row"><a class="b pri" href="#/klausur/${ex.id}/probe">${ex.run && !ex.run.end ? 'Probeklausur fortsetzen' : 'Probeklausur schreiben'}</a>
    <button type="button" class="b sm needs-srv" data-x="up">Alte Klausur hochladen</button></div>
    <p class="muted small">Hast du eine alte Klausur oder Abi-Aufgabe? Lade sie hoch, dann nimmt die KI sie als Vorbild für alle im Kurs.</p></section>
    <p class="row"><button type="button" class="b ghost sm" data-x="del">Klausur löschen</button></p></div>`;
  app.innerHTML = h;
  app.onclick = e => {
    const ck = e.target.closest('[data-pl]'), go = e.target.closest('[data-plgo]');
    if (ck) { const id = ck.dataset.pl; ex.done[id] = !ex.done[id]; if (!ex.done[id]) delete ex.done[id]; save(); ck.closest('li').classList.toggle('done', !!ex.done[id]); ck.textContent = ex.done[id] ? '✓' : ''; ck.setAttribute('aria-pressed', String(!!ex.done[id])); }
    if (go) { ex.done[go.dataset.plgo] = true; save(); }
    if (e.target.closest('[data-x="up"]')) openUpload({ course: ex.cid, mode: 'exam' });
    if (e.target.closest('[data-x="del"]')) {
      ask(`„${ex.title}“ wird mit Lernplan und Probeklausur-Ergebnissen gelöscht.`, { title: 'Klausur löschen?', ok: 'Löschen', danger: true, emoji: '🗑️' })
        .then(yes => { if (!yes) return; state().exams = exams().filter(x => x !== ex); save(); toast('Klausur gelöscht.'); location.hash = '#/klausur'; });
    }
  };
}

// ---------- Tests: kleiner als Klausuren ----------
// Man wählt einzelne Abschnitte, bekommt einen Mini-Plan (ca. 15–20 Min. am Tag) und am Tag vorher einen Übungstest.
async function testOverview(app, sidPre, toForm = false) {
  setChatCtx({ label: 'Test vorbereiten' });
  const list = exams().filter(isTest).sort((x, y) => x.date.localeCompare(y.date));
  const up = list.filter(x => daysLeft(x) >= 0), past = list.filter(x => daysLeft(x) < 0);
  const subs = mySubjects();
  let h = `<div class="crumbs"><a href="#/">Start</a> › Test vorbereiten</div>
    <div class="banner"><span class="emo big" aria-hidden="true">📋</span><div class="banner-b"><h1>Test vorbereiten</h1>
    <p class="muted" style="margin:4px 0 0">Für kleinere Tests: Du wählst nur die Abschnitte, die drankommen. Dazu gibt es einen kurzen Lernplan und am Tag vorher einen Übungstest mit Operatoren, wie eine Mini-Klausur.</p>
    <p class="row" style="margin:10px 0 0">${up.length ? '<button type="button" class="b sm pri" data-x="toform">＋ Neuen Test eintragen</button>' : ''}<a class="b sm ghost" href="#/klausur">🎯 Große Klausur? Klausur vorbereiten</a></p></div></div>`;
  if (up.length) h += `<h2 class="subtitle">Deine nächsten Tests (${up.length})</h2><div class="reps">${up.map(examCard).join('')}</div>`;
  h += `<h2 class="subtitle" id="exnew" tabindex="-1">${up.length ? 'Weiteren Test eintragen' : 'Test eintragen'}</h2>`;
  if (!subs.length) h += '<p class="muted">Wähle zuerst deine Fächer und Kurse.</p>';
  else h += `<form class="panel exform" id="tsf">
      <div class="exgrid"><label class="small">Fach<select class="in-txt" id="exs">${subs.map(s => `<option value="${s}" ${s === sidPre ? 'selected' : ''}>${subjEmoji(s)} ${esc(subject(s).name)}</option>`).join('')}</select></label>
      <label class="small">Datum<input class="in-txt" type="date" id="exd" min="${dkey(Date.now())}" required></label>
      <label class="small">Dauer<select class="in-txt" id="exm">${[15, 20, 30, 45].map(m => `<option value="${m}" ${m === 30 ? 'selected' : ''}>${m} Minuten</option>`).join('')}</select></label></div>
      <label class="small">Titel<input class="in-txt" id="exn" maxlength="60" placeholder="z. B. Test Sonett"></label>
      <fieldset class="extopics"><legend class="small">Welche Abschnitte kommen dran?</legend><div id="extl"><p class="muted small" style="margin:0"><span class="spin" aria-hidden="true"></span> Lade Abschnitte …</p></div></fieldset>
      <div class="upmsg" aria-live="polite"></div>
      <button class="b pri big">Test eintragen</button></form>`;
  if (past.length) h += `<details class="past"><summary>Vergangene Tests (${past.length})</summary><div class="reps" style="margin-top:10px">${past.reverse().map(examCard).join('')}</div></details>`;
  app.innerHTML = h;

  let fillNo = 0;
  const fillParts = async () => {
    const sid = app.querySelector('#exs')?.value; if (!sid) return;
    const my = ++fillNo;
    const metas = topicsOf(state().profile.courses[sid]);
    const ts = (await Promise.all(metas.map(t => topic(t.id).catch(() => null)))).filter(Boolean);
    if (my !== fillNo || !app.querySelector('#extl')) return;
    const box = app.querySelector('#extl');
    const ok = p => !p.exam && (p.tasks.length || p.cards.length || p.merke.length);
    box.innerHTML = ts.some(t => t.parts.some(ok)) ? ts.map(t => `<div class="tsgroup"><b class="small">${esc(t.title)}</b>${t.parts.filter(ok).map(p => `<label class="chk-row"><input type="checkbox" value="${esc(p.pk)}" data-tid="${esc(t.id)}"> ${esc(p.title)}</label>`).join('')}</div>`).join('')
      : '<p class="muted small" style="margin:0">In diesem Kurs gibt es noch keine Abschnitte. <button type="button" class="linkbtn" data-x="up">Material hochladen</button></p>';
    const n = app.querySelector('#exn'); if (n && !n.dataset.touched) n.value = `Test ${subject(sid).name}`;
  };
  fillParts();
  app.onchange = e => {
    if (e.target.id === 'exs') fillParts();
    if (e.target.id === 'exn') e.target.dataset.touched = 1;
  };
  const goForm = () => { const f = app.querySelector('#exnew'); if (f) { f.scrollIntoView({ behavior: 'smooth', block: 'start' }); f.focus({ preventScroll: true }); } };
  app.onclick = e => {
    if (e.target.closest('[data-x="up"]')) openUpload({ course: state().profile.courses[app.querySelector('#exs').value] });
    if (e.target.closest('[data-x="toform"]')) goForm();
  };
  if (toForm && up.length) requestAnimationFrame(goForm);
  app.querySelector('#tsf')?.addEventListener('submit', e => {
    e.preventDefault();
    const sid = app.querySelector('#exs').value, date = app.querySelector('#exd').value;
    const ch = [...app.querySelectorAll('#extl input:checked')];
    const msg = app.querySelector('.exform .upmsg');
    if (!date) { msg.innerHTML = '<p class="msg no">Wann ist der Test? Wähle ein Datum.</p>'; return; }
    if (!ch.length) { msg.innerHTML = '<p class="msg no">Hake mindestens einen Abschnitt an.</p>'; return; }
    const ex = { id: 't' + Date.now().toString(36), type: 'test', sid, cid: state().profile.courses[sid], title: app.querySelector('#exn').value.trim() || 'Test', date, minutes: +app.querySelector('#exm').value,
      topics: [...new Set(ch.map(x => x.dataset.tid))], parts: ch.map(x => x.value), done: {}, probes: [], created: Date.now() };
    exams().push(ex); save();
    location.hash = '#/test/' + ex.id;
  });
}

// Mini-Plan: pro Tag 1–2 Abschnitte (schwächste zuerst), am Tag vor dem Test der Übungstest + Karteikarten
function buildTestPlan(ex, parts) {
  const n = daysLeft(ex);
  if (n <= 0) return [];
  const order = parts.map(p => ({ p, m: mastery(p.pk) ?? 0, neu: mastery(p.pk) == null })).sort((a, b) => a.m - b.m);
  const learnDays = n - 1;
  const slots = [...order.map(x => ({ k: 'part', p: x.p, m: x.m, neu: x.neu })), ...order.filter(x => x.m < 60).map(x => ({ k: 'rep', p: x.p, m: x.m }))].slice(0, learnDays * 2);
  const per = learnDays ? Math.max(1, Math.min(2, Math.ceil(slots.length / learnDays))) : 0;
  buildTestPlan.skipped = Math.max(0, order.length - slots.filter(x => x.k === 'part').length);
  const days = [];
  let si = 0;
  for (let d = 0; d < n; d++) {
    const date = new Date(day0(Date.now()).getTime() + d * DAY);
    const items = d === n - 1 ? [{ k: 'probe' }, { k: 'cards' }] : slots.slice(si, si += per);
    if (!items.length) items.push({ k: 'cards' });
    days.push({ date, items });
  }
  return days;
}

async function testPage(app, ex) {
  const s = subject(ex.sid), c = course(ex.cid);
  const ts = (await Promise.all(ex.topics.map(id => topic(id).catch(() => null)))).filter(Boolean);
  const parts = ts.flatMap(t => t.parts).filter(p => (ex.parts || []).includes(p.pk));
  setChatCtx({ subjectId: ex.sid, subject: s?.name, level: c?.level, course: c?.id, courseName: c?.name, label: ex.title });
  const n = daysLeft(ex), plan = buildTestPlan(ex, parts);
  const pr = progressOf(parts);
  const tlink = p => { const t = ts.find(x => x.parts.includes(p)); return t ? `#/thema/${t.id}/lernen/${p.id}` : '#/'; };
  let h = `<div style="--c:${colorVar(ex.sid)}"><div class="crumbs"><a href="#/">Start</a> › <a href="#/test">Test vorbereiten</a> › ${esc(ex.title)}</div>
    <div class="banner"><span class="emo big" aria-hidden="true">📋</span><div class="banner-b"><h1>${esc(ex.title)}</h1>
    <p class="muted" style="margin:4px 0 0">${esc(s?.name || '')} ${c ? '(' + esc(c.level) + ')' : ''} · ${fmt(ex.date + 'T00:00', { weekday: 'long', day: 'numeric', month: 'long', year: 'numeric' })} · <b>${left(n)}</b></p>
    <p class="small" style="margin:6px 0 0">${parts.map(p => `<a class="tag" href="${tlink(p)}">${esc(p.title)}</a>`).join(' ')}</p></div>${ring(pr, 72)}</div>`;
  const others = exams().filter(x => x !== ex && isTest(x) && daysLeft(x) >= 0).length;
  h += `<p class="row exnav"><a class="b sm ghost" href="#/test">← Alle Tests${others ? ` (${others + 1})` : ''}</a><a class="b sm" href="#/test/neu">＋ Weiteren Test eintragen</a></p>`;
  if (!parts.length) h += '<div class="panel"><p class="muted" style="margin:0">Die Abschnitte dieses Tests gibt es nicht mehr. Trag den Test neu ein.</p></div>';
  else if (n < 0) h += '<div class="panel"><h2 class="t3">Der Test ist vorbei.</h2><p class="muted">Hoffentlich lief es gut! Du kannst trotzdem noch Übungstests schreiben.</p></div>';
  else {
    const today = plan[0], skipped = buildTestPlan.skipped;
    h += `<section class="panel"><h2 style="margin:0 0 4px">Heute dran${today ? ` <span class="tag">ca. ${dayMin(ex, today)} Min.</span>` : ''}</h2><p class="muted small" style="margin:0 0 10px">${standTxt(parts, 'Gut vorbereitet! Jetzt nur noch wiederholen.')}${skipped ? ` ${skipped} Abschnitt${skipped > 1 ? 'e passen' : ' passt'} zeitlich nicht mehr in den Plan. Schau sie dir trotzdem kurz an.` : ''}</p>
      ${today ? `<ul class="plan">${today.items.map(it => itemHtml(ex, it, today.date, ts)).join('')}</ul>` : '<p>Heute ist der Test. Kurz die Merke-Kästen durchgehen, dann: viel Erfolg! 🍀</p>'}</section>`;
    if (plan.length > 1) h += `<details class="panel plan-all"><summary><b>Ganzer Plan</b> (${plan.length} Tage)</summary>${plan.slice(1).map(d => `<h3 class="t4">${fmt(d.date)} · ca. ${dayMin(ex, d)} Min.</h3><ul class="plan">${d.items.map(it => itemHtml(ex, it, d.date, ts)).join('')}</ul>`).join('')}</details>`;
  }
  h += `<section class="panel"><h2 style="margin:0 0 6px">📝 Übungstest</h2><p class="muted" style="margin:0 0 10px">${ex.minutes} Minuten, 2–4 Aufgaben mit Operatoren und BE, nur zu deinen Abschnitten. Keine Tipps, der KI-Chat ist bis zur Abgabe gesperrt. Danach siehst du den Erwartungshorizont und deine Punkte.</p>
    ${ex.probes?.length ? `<ul class="probes">${ex.probes.slice(-5).reverse().map(p => `<li><b>${p.np} Notenpunkte</b> <span class="muted">${p.pts}/${p.max} BE · ${fmt(p.at)}</span></li>`).join('')}</ul>` : ''}
    ${parts.length ? `<div class="row"><a class="b pri" href="#/test/${ex.id}/probe">${ex.run && !ex.run.end ? 'Übungstest fortsetzen' : 'Übungstest schreiben'}</a></div>` : ''}</section>
    <p class="row"><button type="button" class="b ghost sm" data-x="del">Test löschen</button></p></div>`;
  app.innerHTML = h;
  app.onclick = e => {
    const ck = e.target.closest('[data-pl]'), go = e.target.closest('[data-plgo]');
    if (ck) { const id = ck.dataset.pl; ex.done[id] = !ex.done[id]; if (!ex.done[id]) delete ex.done[id]; save(); ck.closest('li').classList.toggle('done', !!ex.done[id]); ck.textContent = ex.done[id] ? '✓' : ''; ck.setAttribute('aria-pressed', String(!!ex.done[id])); }
    if (go) { ex.done[go.dataset.plgo] = true; save(); }
    if (e.target.closest('[data-x="del"]')) {
      ask(`„${ex.title}“ wird mit Plan und Übungstest-Ergebnissen gelöscht.`, { title: 'Test löschen?', ok: 'Löschen', danger: true, emoji: '🗑️' })
        .then(yes => { if (!yes) return; state().exams = exams().filter(x => x !== ex); save(); toast('Test gelöscht.'); location.hash = '#/test'; });
    }
  };
}

// ---------- Probeklausur ----------
function examText(ts, only = null) {
  let out = '';
  for (const t of ts) {
    out += `# ${t.title}\n`;
    for (const p of t.parts) {
      if (only && !only.includes(p.pk)) continue;
      const m = p.merke.map(x => typeof x === 'string' ? plain(x.replace(/^[FET]:/, '')) : '').filter(Boolean).join('\n');
      out += `## ${p.title}\n${m}\n`;
      if (out.length > 8800) return out.slice(0, 8800);
    }
  }
  return out;
}

// Ohne KI: aus vorhandenen Aufgaben eine Klausur bauen (Operator-Aufgaben, frei zu beantworten)
function builtinExam(ex, ts) {
  const target = Math.round(ex.minutes / 1.5);
  const key = listKey(ex.sid, subject(ex.sid)?.name);
  const cand = [];
  ts.forEach(t => t.parts.forEach(p => (ex.parts && !ex.parts.includes(p.pk) ? [] : p.tasks).forEach(x => {
    const op = taskOp(x);
    if (!op && x.kind !== 'write' && !p.exam) return;
    const afb = afbLabel(x.afb || x.write?.afb) || afbLabel(op?.entry.afb?.split('–')[0]) || ['', 'AFB I', 'AFB II', 'AFB III'][x.level || 2];
    const right = x.kind === 'checks' ? x.checks.map(c => `${plain(c.q)} → ${plain(c.options.find(o => o.ok)?.t || '')}`) : [];
    const s = (x.steps.length ? x.steps : right).map(v => typeof v === 'object' ? v.t : v);
    if (!s.length) return;
    const qs = x.kind === 'checks' && x.checks.length > 1 ? '<br>' + x.checks.map(c => c.q).join('<br>') : x.kind === 'checks' && plain(x.checks[0]?.q) && !plain(x.prompt).includes(plain(x.checks[0].q)) ? '<br>' + x.checks[0].q : '';
    cand.push({ p: x.prompt + qs, data: x.data || '', sit: x.write?.sit || '', op: op?.name || '', afb, be: x.be || ({ 'AFB I': 3, 'AFB II': 5, 'AFB III': 6 }[afb] || 4), s, kw: x.write?.kw?.map(k => [k.label, k.m]) || [], pk: p.pk });
  })));
  const pick = [], used = new Set();
  let sum = 0;
  // erst aus möglichst vielen Abschnitten, dann auffüllen
  const mixed = shuffle(cand);
  for (const pass of [0, 1]) for (const c of mixed) {
    if (sum >= target || pick.length >= 10) break;
    if (pick.includes(c) || (pass === 0 && used.has(c.pk))) continue;
    pick.push(c); used.add(c.pk); sum += c.be;
  }
  const ord = { 'AFB I': 1, 'AFB II': 2, 'AFB III': 3 };
  pick.sort((a, b) => (ord[a.afb] || 2) - (ord[b.afb] || 2));
  return { title: `${W(ex).probe} ${subject(ex.sid)?.name || ''}`, sit: '', tasks: pick, src: 'builtin', key };
}

async function probeView(app, ex) {
  const s = subject(ex.sid), c = course(ex.cid);
  const ts = (await Promise.all(ex.topics.map(id => topic(id).catch(() => null)))).filter(Boolean);
  const ctx = { course: c?.id, subject: s?.name, level: c?.level, courseName: c?.name, topic: ts.map(t => t.title).join(', ').slice(0, 90) };
  const w = W(ex);
  setChatCtx({ subjectId: ex.sid, subject: s?.name, level: c?.level, course: c?.id, courseName: c?.name, label: w.probe + ' ' + (s?.name || '') });
  const key = listKey(ex.sid, s?.name);
  let iv = null;
  // Beim Verlassen: Chat wieder frei (beim Zurückkommen wird er neu gesperrt, die Zeit läuft weiter)
  onLeave(() => { clearInterval(iv); unlockChat(); if (ex.run && !ex.run.end) save(); });
  const head = `<div class="crumbs"><a href="#/">Start</a> › <a href="#/${w.base}/${ex.id}">${esc(ex.title)}</a> › ${w.probe}</div>`;

  // Start
  if (!ex.run || ex.run.end) {
    const ai = await aiReady();
    app.innerHTML = `<div style="--c:${colorVar(ex.sid)}">${head}<div class="banner"><span class="emo big" aria-hidden="true">📝</span><div class="banner-b"><h1>${w.probe}</h1>
      <p class="muted" style="margin:4px 0 0">${esc(s?.name || '')} · ${isTest(ex) && ex.parts ? `${ex.parts.length} ${ex.parts.length === 1 ? 'Abschnitt' : 'Abschnitte'}` : `${ts.length} ${ts.length === 1 ? 'Thema' : 'Themen'}`}${ex.type === 'abi' ? ' · im Stil der Abiturprüfung' : ''}</p></div></div>
      <div class="panel"><ul class="rules"><li>⏱ Zeitlimit wie ${isTest(ex) ? 'im echten Test' : 'in der echten Klausur'}</li><li>🚫 Keine Tipps, kein Lösungsweg, der KI-Chat ist gesperrt</li><li>🎯 Operatoren, AFB und BE stehen an jeder Aufgabe</li><li>✅ Nach der Abgabe: Erwartungshorizont, Punkte und Notenpunkte</li></ul>
      <label class="small">Dauer <select class="in-txt sm" id="prm">${(isTest(ex) ? [15, 20, 30, 45] : [30, 45, 90, 135, 180, 240]).map(m => `<option value="${m}" ${m === ex.minutes ? 'selected' : ''}>${m} Minuten</option>`).join('')}</select></label>
      <div class="upmsg" aria-live="polite"></div>
      <div class="row" style="margin-top:12px">${ai ? `<button class="b pri big" data-p="ai">${isTest(ex) ? 'Neuer Test von der KI' : 'Neue Klausur von der KI'}</button>` : ''}<button class="b ${ai ? '' : 'pri big'}" data-p="builtin">Aus vorhandenen Aufgaben</button></div>
      ${ai ? '' : `<p class="muted small">Mit dem Klassen-Passwort erstellt die KI jedes Mal ${isTest(ex) ? 'einen neuen Test' : 'eine neue Klausur'}, passend zu ${isTest(ex) ? 'deinen Abschnitten' : 'euren Themen und alten Klausuren'}.</p>`}</div></div>`;
    app.onclick = async e => {
      const a = e.target.closest('[data-p]')?.dataset.p;
      if (!a) return;
      const minutes = +app.querySelector('#prm').value;
      const msg = app.querySelector('.upmsg');
      let k;
      let mins = minutes;
      if (a === 'builtin') {
        k = builtinExam({ ...ex, minutes }, ts);
        if (!k.tasks.length) { msg.innerHTML = `<p class="msg no">In ${isTest(ex) ? 'diesen Abschnitten' : 'diesen Themen'} gibt es noch keine passenden Aufgaben mit Operator. Probier es mit der KI.</p>`; return; }
        // Zeit passend zu den BE (ca. 1,5 Minuten pro BE), wenn es weniger Aufgaben gibt als für die Dauer nötig
        const be = k.tasks.reduce((x, t) => x + t.be, 0);
        mins = Math.min(minutes, Math.max(isTest(ex) ? 10 : 20, Math.ceil(be * 1.5 / 5) * 5));
        if (mins < minutes) toast(`Es gibt Aufgaben für ${be} BE, deshalb ${mins} statt ${minutes} Minuten.`);
      } else {
        if (!hasKey() && !(await ensureKey())) return;
        app.querySelectorAll('[data-p]').forEach(b => { b.disabled = true; });
        const wait = waitBox(msg, `Die KI erstellt ${isTest(ex) ? 'deinen Übungstest' : 'deine Probeklausur'}. Das kann über eine Minute dauern`);
        try {
          const r = await api('/api/exam', { ctx, partText: examText(ts, isTest(ex) ? ex.parts : null), minutes, test: isTest(ex), abi: !isTest(ex) && (ex.type === 'abi' || abiShare() >= 0.35) }, { timeout: 150000, signal: wait.signal });
          k = { title: r.title, sit: r.sit, tasks: r.tasks.map(t => ({ p: t.p, op: t.op || '', afb: t.afb || '', be: t.be || 4, s: t.s || [], kw: t.kw || [], sit: t.sit || '' })), src: 'ai', models: r.models };
        } catch (er) { wait.done(); msg.innerHTML = er.code === 'cancel' ? '<p class="muted small">Abgebrochen.</p>' : `<p class="msg no">${esc(er.message)}</p>`; app.querySelectorAll('[data-p]').forEach(b => { b.disabled = false; }); return; }
      }
      ex.run = { ...k, minutes: mins, at: Date.now(), answers: {}, key };
      save(); window.dispatchEvent(new Event('lernapp:nav')); probeView(app, ex);
    };
    return;
  }

  // Läuft
  const run = ex.run;
  if (run.done) return results(app, ex, ts, head, ctx);
  lockChat(isTest(ex) ? 'Im Übungstest ist der Chat bis zur Abgabe gesperrt, wie im echten Test.' : 'In der Probeklausur ist der Chat bis zur Abgabe gesperrt, wie in der echten Klausur.');
  const end = run.at + run.minutes * 6e4;
  const max = run.tasks.reduce((x, t) => x + t.be, 0);
  const letter = i => String.fromCharCode(97 + i);
  app.innerHTML = `<div style="--c:${colorVar(ex.sid)}" class="probe">${head}
    <div class="sessbar"><div class="sb-t"><span id="prt">⏱</span><span>${run.tasks.length} Aufgaben · ${max} BE</span></div><div class="sb-p"><i id="prp" style="width:0%"></i></div>
    <div class="sb-b"><button class="b sm pri" data-p="submit">Abgeben</button></div></div>
    <h1 style="margin:0 0 10px">${esc(run.title || w.probe)}</h1>
    ${run.sit ? `<section class="sec sitbox"><h2 class="t3">Material</h2><div>${run.sit}</div></section>` : ''}
    ${run.tasks.map((t, i) => {
      const op = t.op ? findOp(run.key, t.op) : null;
      return `<article class="task ptask" data-i="${i}"><div class="th"><b>${letter(i)})</b>${op ? `<button type="button" class="opchip" data-op="${i}" aria-expanded="false">${esc(op.name.charAt(0).toUpperCase() + op.name.slice(1))} <span aria-hidden="true">ⓘ</span></button>` : ''}${t.afb ? `<span class="pf">${esc(t.afb)}</span>` : ''}<span class="pf">${t.be} BE</span></div>
        <div class="opbox" hidden></div>
        ${t.sit ? `<div class="data sit">${t.sit}</div>` : ''}<div class="prompt">${t.p.replace(/^[a-h]\)\s*/, '')}</div>
        ${t.data ? `<div class="data">${typeof t.data === 'object' ? renderViz(t.data) : t.data}</div>` : ''}
        <textarea class="in-txt wr" rows="${t.be >= 6 ? 9 : 5}" data-a="${i}" placeholder="Deine Lösung …" aria-label="Deine Lösung zu Aufgabe ${letter(i)}">${esc(run.answers[i] || '')}</textarea></article>`;
    }).join('')}
    <div class="row" style="justify-content:flex-end"><button class="b pri big" data-p="submit">Abgeben</button></div></div>`;
  renderMath(app);
  const tick = () => {
    const rest = end - Date.now();
    const el = app.querySelector('#prt'); if (!el) return;
    const m = Math.max(0, Math.ceil(rest / 6e4));
    el.textContent = rest > 0 ? `⏱ noch ${m} Min.` : '⏱ Zeit ist um';
    app.querySelector('#prp').style.width = Math.min(100, (1 - rest / (run.minutes * 6e4)) * 100).toFixed(1) + '%';
    el.classList.toggle('warn', rest < 5 * 6e4);
    if (rest <= 0 && !run.done) { document.querySelector('dialog.ask[open]')?.close(); toast(`Die Zeit ist um. ${isTest(ex) ? 'Dein Test wurde' : 'Deine Klausur wurde'} abgegeben.`); submit(); }
  };
  iv = setInterval(tick, 1000); tick();
  const submit = () => { clearInterval(iv); run.done = Date.now(); save(); unlockChat(); window.dispatchEvent(new Event('lernapp:nav')); results(app, ex, ts, head, ctx); };
  app.oninput = e => { const ta = e.target.closest('[data-a]'); if (ta) { run.answers[ta.dataset.a] = ta.value; clearTimeout(app._st); app._st = setTimeout(save, 600); } };
  app.onclick = e => {
    const o = e.target.closest('[data-op]');
    if (o) { const t = run.tasks[+o.dataset.op], op = findOp(run.key, t.op), box = o.closest('article').querySelector('.opbox'); if (box.hidden) box.innerHTML = opInfoHtml({ ...op, key: run.key, sid: ex.sid }, t.afb); box.hidden = !box.hidden; o.setAttribute('aria-expanded', String(!box.hidden)); return; }
    if (e.target.closest('[data-p="submit"]')) {
      const empty = run.tasks.filter((_, i) => !(run.answers[i] || '').trim()).length;
      ask(empty ? `${empty} Aufgabe${empty > 1 ? 'n sind' : ' ist'} noch leer. Du kannst trotzdem abgeben.` : 'Danach siehst du den Erwartungshorizont und deine Punkte.',
        { title: empty ? 'Trotzdem abgeben?' : `${w.noun} abgeben?`, ok: 'Abgeben', cancel: 'Weiterschreiben', emoji: '📝' })
        .then(yes => { if (yes && !run.done) submit(); });
    }
  };
}

// ---------- Auswertung ----------
async function results(app, ex, ts, head, ctx) {
  unlockChat();
  const run = ex.run;
  run.pts ||= {}; run.fb ||= {};
  const max = run.tasks.reduce((x, t) => x + t.be, 0);
  const norm = v => v.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
  const ai = await aiReady();
  const draw = () => {
    const sum = run.tasks.reduce((x, t, i) => x + (Number(run.pts[i]) || 0), 0);
    const pct = max ? sum / max * 100 : 0, np = notenpunkte(pct);
    const allSet = run.tasks.every((_, i) => run.pts[i] != null && run.pts[i] !== '');
    app.innerHTML = `<div style="--c:${colorVar(ex.sid)}">${head}<div class="banner"><span class="emo big" aria-hidden="true">📊</span><div class="banner-b"><h1>Auswertung</h1>
      <p class="muted" style="margin:4px 0 0">Vergleich deine Lösung mit dem Erwartungshorizont und trag deine Punkte ein${ai ? ' oder lass die KI einen Vorschlag machen' : ''}. Du kannst alles korrigieren.</p></div>
      <div class="npbox"><b>${allSet ? np : '–'}</b><small>Notenpunkte</small><span>${sum} / ${max} BE</span></div></div>
      ${ai ? `<div class="row"><button class="b pri" data-r="ai">🤖 KI-Bewertung vorschlagen</button><span class="muted small">Die KI kann sich irren. Du entscheidest.</span></div><div class="upmsg" aria-live="polite"></div>` : ''}
      ${run.tasks.map((t, i) => {
        const a = run.answers[i] || '';
        const kw = (t.kw || []).map(([label, m]) => ({ label, hit: (m || []).some(x => norm(a).includes(norm(x))) }));
        return `<article class="task ptask"><div class="th"><b>${String.fromCharCode(97 + i)})</b>${t.op ? `<span class="pf">${esc(t.op)}</span>` : ''}${t.afb ? `<span class="pf">${esc(t.afb)}</span>` : ''}<span class="pf">${t.be} BE</span></div>
          <div class="prompt">${t.p.replace(/^[a-h]\)\s*/, '')}</div>
          <div class="pans"><h3 class="t4">Deine Lösung</h3>${a.trim() ? `<p>${esc(a).replace(/\n/g, '<br>')}</p>` : '<p class="muted">(nichts geschrieben)</p>'}</div>
          ${kw.length ? `<div class="kw">${kw.map(x => `<span class="${x.hit ? 'hit' : 'miss'}">${x.hit ? '✓' : '✗'} ${esc(x.label)}</span>`).join('')}</div>` : ''}
          <div class="sol"><h3 class="t4">Erwartungshorizont</h3><ul class="chk-list">${t.s.map(x => `<li>${x}</li>`).join('')}</ul></div>
          ${run.fb[i] ? `<p class="aifb">🤖 ${esc(run.fb[i])}</p>` : ''}
          <label class="ptsrow">Deine Punkte <input class="in-txt sm" type="number" min="0" max="${t.be}" step="1" data-pt="${i}" value="${run.pts[i] ?? ''}" inputmode="numeric"> / ${t.be} BE</label></article>`;
      }).join('')}
      <div class="row"><button class="b pri big" data-r="save" ${allSet ? '' : 'disabled'}>Ergebnis speichern</button><a class="b" href="#/${W(ex).base}/${ex.id}">Zurück zum Lernplan</a></div>
      <p class="muted small">Notenpunkte nach der üblichen Prozent-Tabelle der Oberstufe, nur zur Orientierung. Eure Lehrkraft kann anders werten.</p></div>`;
    renderMath(app);
  };
  draw();
  app.oninput = e => {
    const p = e.target.closest('[data-pt]');
    if (!p) return;
    const t = run.tasks[+p.dataset.pt];
    run.pts[p.dataset.pt] = p.value === '' ? null : Math.min(t.be, Math.max(0, Math.round(+p.value)));
    save();
    const sum = run.tasks.reduce((x, tt, i) => x + (Number(run.pts[i]) || 0), 0), allSet = run.tasks.every((_, i) => run.pts[i] != null && run.pts[i] !== '');
    app.querySelector('.npbox b').textContent = allSet ? notenpunkte(max ? sum / max * 100 : 0) : '–';
    app.querySelector('.npbox span').textContent = `${sum} / ${max} BE`;
    app.querySelector('[data-r="save"]').disabled = !allSet;
  };
  app.onclick = async e => {
    const a = e.target.closest('[data-r]')?.dataset.r;
    if (a === 'ai') {
      const msg = app.querySelector('.upmsg'), btn = e.target.closest('[data-r]');
      btn.disabled = true; const wait = waitBox(msg, 'Die KI liest deine Lösungen');
      try {
        const r = await api('/api/grade', { ctx, sit: plain(run.sit || ''), tasks: run.tasks.map((t, i) => ({ p: plain(t.p), be: t.be, s: t.s.map(plain), a: run.answers[i] || '' })) }, { timeout: 120000, signal: wait.signal });
        r.results.forEach((x, i) => { run.pts[i] = x.points; run.fb[i] = x.fb; });
        save(); draw();
      } catch (er) { wait.done(); msg.innerHTML = er.code === 'cancel' ? '<p class="muted small">Abgebrochen.</p>' : `<p class="msg no">${esc(er.message)}</p>`; btn.disabled = false; }
    } else if (a === 'save') {
      const sum = run.tasks.reduce((x, t, i) => x + (Number(run.pts[i]) || 0), 0);
      (ex.probes ||= []).push({ at: Date.now(), pts: sum, max, np: notenpunkte(max ? sum / max * 100 : 0) });
      run.end = Date.now();
      save(); toast('Gespeichert!'); location.hash = `#/${W(ex).base}/${ex.id}`;
    }
  };
}
