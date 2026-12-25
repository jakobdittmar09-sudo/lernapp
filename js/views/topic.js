// Themen-Seite: Lernpfad mit allen Abschnitten, dann pro Abschnitt die Lernmodi
// Lernen, Karteikarten, Aufgaben, Spiele (+ Fehler wiederholen)
import { topic, topicMeta, course, subject, colorVar, gameContent, subjEmoji, normTask, forgetTopic, refreshTopic } from '../data.js';
import { state, save, mastery, level, isDone, wrongKeys, cardState, isDue, rateCard, progressOf, setLast, genTasks, addGenTasks, removeGenTask, restoreGenTask, markWrong, clearWrong } from '../store.js';
import { esc, icons, shuffle, renderMath, onLeave, ring, plain, toast, cleanDeep, ask, waitBox } from '../ui.js';
import { renderViz } from '../viz.js';
import { merkeHtml, beispielHtml, handleBeispiel, videosHtml, vidList, handleVideo, createTaskList } from './blocks.js';
import { GAMES } from '../games/index.js';
import { setChatCtx, askAI } from '../chat.js';
import { api, ensureKey, hasKey, errBox } from '../api.js';
import { openUpload } from '../upload.js';
import { abiShare } from '../abi.js';
import { learnTypes, learnPayload, typeNames } from '../learn.js';
import { speak, spkBtn, canSpeak } from '../speak.js';

// Abschnitt als einfacher Text (für die KI)
function partPlain(p) {
  const m = p.merke.map(x => (typeof x === 'string' ? plain(x.replace(/^[FET]:/, '')) : '')).filter(Boolean);
  const b = p.beispiel ? ['Beispiel: ' + plain(p.beispiel.task), ...p.beispiel.steps.map(s => plain(typeof s === 'object' ? s.t : s))] : [];
  return [p.title, ...m, ...b].join('\n').slice(0, 3500);
}
// Aufgaben eines Abschnitts plus die KI-Aufgaben auf diesem Gerät (für „Fehler wiederholen“)
const withGen = p => [...p.tasks, ...genTasks(p.pk).map((x, i) => normTask(x, i, p.pk))];
// Wo bin ich? (für Chat und Generator)
let CTX = null;
const apiCtx = () => ({ course: CTX.course, subject: CTX.subject, level: CTX.level, courseName: CTX.courseName, topic: CTX.topic, topicId: CTX.topicId, part: CTX.part });

const MODES = [
  ['lernen', 'Lernen', icons.learn],
  ['karten', 'Karteikarten', icons.cards],
  ['aufgaben', 'Aufgaben', icons.tasks],
  ['spiele', 'Spiele', icons.games]
];

export async function topicView(app, tid, mode, pid) {
  const t = await topic(tid);
  const meta = topicMeta(tid), c = course(meta.course), s = subject(c.subject);
  if (!mode || (!MODES.some(m => m[0] === mode) && mode !== 'fehler')) mode = 'pfad';
  const scoped = mode === 'karten' || mode === 'spiele';
  let part = t.parts.find(p => p.id === pid);
  if (!part && (mode === 'lernen' || mode === 'aufgaben')) part = t.parts.find(p => p.tasks.length || p.merke.length) || t.parts[0];
  const scope = scoped ? (part ? part.id : 'all') : null;

  CTX = { subjectId: s.id, subject: s.name, level: c.level, course: c.id, courseName: c.name, topicId: t.id, topic: t.title, part: part?.title || '', partText: part ? partPlain(part) : '', label: `${s.name} · ${t.title}${part ? ' · ' + (part.short || part.title) : ''}` };
  setChatCtx(CTX);

  let h = `<div style="--c:${colorVar(s.id)}"><div class="crumbs"><a href="#/">Start</a> › <a href="#/fach/${s.id}">${esc(s.name)}</a>${mode === 'pfad' ? '' : ` › <a href="#/thema/${t.id}">${esc(t.title)}</a>`}</div>`;

  if (mode === 'pfad') {
    app.innerHTML = h + pathView(t, s) + '</div>';
    app.onclick = async e => {
      const xd = e.target.closest('[data-act="xdel"]');
      if (e.target.closest('[data-act="upload"]')) openUpload({ course: c.id, topicId: t.id });
      else if (xd) {
        if (!(await ask('Sie verschwindet für alle im Kurs. Das lässt sich nicht rückgängig machen.', { title: 'Ergänzung löschen?', ok: 'Löschen', danger: true, emoji: '🗑️' }))) return;
        try { await api('/api/topic/extras/delete', { id: xd.dataset.id }); refreshTopic(t.id); toast('Ergänzung gelöscht.'); window.dispatchEvent(new HashChangeEvent('hashchange')); }
        catch (er) { toast(er.message); }
      } else if (e.target.closest('[data-act="tdel"]')) {
        if (!(await ask(`„${t.title}“ verschwindet für alle im Kurs. Das lässt sich nicht rückgängig machen.`, { title: 'Thema löschen?', ok: 'Löschen', danger: true, emoji: '🗑️' }))) return;
        try { await api('/api/topic/delete', { id: t.id }); forgetTopic(t.id); toast('Thema gelöscht.'); location.hash = '#/fach/' + s.id; }
        catch (er) { toast(er.message); }
      }
    };
    return;
  }

  // Kopf eines Abschnitts: Titel, Nummer und die vier Lernmodi als Reiter
  const idx = part ? t.parts.indexOf(part) : -1;
  if (mode !== 'fehler') {
    h += `<div class="parthead"><span class="src">${part ? `Abschnitt ${idx + 1} von ${t.parts.length}${part.src ? ' · ' + esc(part.src) : ''}${part.extra ? ` · ➕ ergänzt von ${esc(part.extra.author || 'der Klasse')} aus „${esc(part.extra.title)}“` : ''}` : esc(t.title)}</span>
      <h1>${part ? esc(part.title) : 'Alle Abschnitte gemischt'}</h1></div>
    <nav class="tabs" aria-label="Wie willst du lernen?">${MODES.filter(([id]) => part || id === 'karten' || id === 'spiele').map(([id, name, ic]) => {
      const n = part ? (id === 'karten' ? part.cards.length : id === 'aufgaben' ? part.tasks.length : null) : null;
      return `<a class="tab" href="#/thema/${t.id}/${id}${part ? '/' + part.id : ''}" ${id === mode ? 'aria-current="page"' : ''}>${ic}<span>${name}</span>${n ? `<small>${n}</small>` : ''}</a>`;
    }).join('')}</nav>`;
    if (part) setLast({ tid: t.id, mode, pid: part.id });
  }

  let body = '', handler = null, after = null;
  if (mode === 'lernen') ({ body, handler, after } = learnMode(t, part));
  else if (mode === 'aufgaben') ({ body, handler } = taskMode(t, part));
  else if (mode === 'fehler') ({ body, handler } = errorMode(t));
  else if (mode === 'karten') ({ body, handler } = cardMode(app, t, scope));
  else ({ body, handler } = gameMode(t, scope));

  app.innerHTML = h + body + '</div>';
  app.onclick = e => { if (handler && handler(e)) return; };
  if (after) after(app);
}

// ---------- Lernpfad: alle Abschnitte Schritt für Schritt ----------
function pathView(t, s) {
  const pr = progressOf(t.parts);
  const wk = new Set(wrongKeys());
  const wrongN = t.parts.flatMap(withGen).filter(x => wk.has(x.key)).length;
  const cardsN = t.parts.reduce((a, p) => a + p.cards.length, 0);
  let h = `<div class="banner"><span class="emo big" aria-hidden="true">${subjEmoji(s.id)}</span>
    <div class="banner-b"><h1>${esc(t.title)}</h1>${t.short ? `<p>${esc(t.short)}</p>` : ''}</div>${ring(pr, 72)}</div>
  <div class="quick">
    ${cardsN ? `<a class="qa" href="#/thema/${t.id}/karten"><span aria-hidden="true">🗂️</span><b>Karteikarten</b><small>alle ${cardsN} gemischt</small></a>` : ''}
    <a class="qa" href="#/thema/${t.id}/spiele"><span aria-hidden="true">🎮</span><b>Spiele</b><small>mit dem ganzen Thema</small></a>
    ${wrongN ? `<a class="qa" href="#/thema/${t.id}/fehler"><span aria-hidden="true">🔁</span><b>Fehler wiederholen</b><small>${wrongN} Aufgabe${wrongN > 1 ? 'n' : ''}</small></a>` : ''}
  </div>
  ${t.remote ? `<p class="muted small" style="margin:-4px 0 14px">Von ${esc(t.author || 'jemandem')} aus deinem Kurs mit der KI erstellt${t.created ? ' am ' + new Date(t.created).toLocaleDateString('de-DE') : ''}. Die KI kann sich irren: Vergleiche mit deinem Material.${t.mine ? ` <button type="button" class="linkbtn" data-act="tdel">Thema löschen</button>` : ''}</p>` : ''}
  <h2 class="subtitle">Dein Lernpfad</h2>
  <p class="howto"><b>So geht's:</b> Abschnitt antippen → 🎬 Video ansehen → Merke und Beispiel lesen → üben.</p><ol class="path">`;
  let nextMarked = false;
  t.parts.forEach((p, i) => {
    const pp = progressOf([p]);
    const doneT = p.tasks.filter(x => isDone(x.key)).length;
    const complete = (p.tasks.length || p.cards.length) && pp >= 100;
    const m = mastery(p.pk), lv = level(m);
    let cls = complete ? 'done' : '';
    if (!complete && !nextMarked) { cls = 'now'; nextMarked = true; }
    const info = ['🎬 Video', p.tasks.length ? `${doneT}/${p.tasks.length} Aufgaben` : '', p.cards.length ? `${p.cards.length} Karten` : ''].filter(Boolean).join(' · ');
    const ex = p.extra;
    const exTag = ex ? `<span class="tag extra" title="Aus Material, das ${esc(ex.author || 'jemand')} am ${new Date(ex.created).toLocaleDateString('de-DE')} hochgeladen hat">➕ ${isNew(ex.created) ? 'neu' : 'ergänzt'} von ${esc(ex.author || 'der Klasse')}</span>` : '';
    h += `<li class="step ${cls}${ex ? ' extra' : ''}"><span class="node" aria-hidden="true">${complete ? '✓' : i + 1}</span>
      <div class="step-b"><a class="step-link" href="#/thema/${t.id}/lernen/${p.id}">
        <span class="step-t">${esc(p.title)}</span>
        <span class="step-m">${cls === 'now' ? '<span class="tag now">jetzt dran</span>' : ''}${exTag}${m != null && lv.id !== 'neu' ? `<span class="tag ${lv.id}">${lv.label}</span>` : ''}<span>${info}</span></span>
        ${cls === 'now' ? '<span class="b sm pri step-go">Los geht\'s ▶</span>' : '<span class="step-arr" aria-hidden="true">›</span>'}</a>
        ${ex && ex.mine ? `<button type="button" class="linkbtn small" data-act="xdel" data-id="${esc(ex.id)}">Ergänzung löschen</button>` : ''}
      </div></li>`;
  });
  h += '</ol>';
  // Was die Klasse zu diesem Thema hochgeladen hat (sehen alle im Kurs)
  const mats = t.materials || [];
  h += `<section class="panel mats needs-srv"><div class="subhead" style="margin:0 0 6px"><h2 class="t3">📎 Material der Klasse</h2><button type="button" class="b sm pri" data-act="upload">📄 Hochladen</button></div>
    ${mats.length ? `<ul class="matlist">${mats.slice(0, 8).map(m => `<li><span class="mat-t">${esc(m.title)}${isNew(m.created) ? ' <span class="tag new">neu</span>' : ''}</span><small class="muted">von ${esc(m.author || 'jemandem')} · ${new Date(m.created).toLocaleDateString('de-DE')}</small></li>`).join('')}</ul>
      <p class="muted small" style="margin:6px 0 0">Die KI nutzt dieses Material im Chat und bei neuen Aufgaben, für alle im Kurs.</p>`
    : `<p class="muted" style="margin:0">Noch nichts hochgeladen. Habt ihr ein neues Arbeitsblatt bekommen? Lad es hoch: Die KI macht daraus einen neuen Abschnitt mit Aufgaben, Karten und Spielen, und alle im Kurs sehen ihn.</p>`}</section>`;
  return h;
}
const isNew = ts => ts && Date.now() - ts < 7 * 864e5;

function easyBanner(t, part, where) {
  const m = mastery(part.pk);
  if (m == null || m >= 45) return { easy: false, html: '' };
  const html = `<div class="easy"><b>Dieser Abschnitt fällt dir noch schwer (${m} %).</b> Kein Problem, so geht es leichter:
    <ol style="margin:6px 0 0;padding-left:20px"><li>Lies den Merke-Kasten.</li><li>Geh das Beispiel <b>Schritt für Schritt</b> durch.</li><li>Starte mit den leichten Aufgaben. Der erste Tipp ist schon offen, nach einem Fehler kommt der nächste von selbst.</li></ol>
    <div class="row">${where === 'aufgaben' ? `<a class="b sm" href="#/thema/${t.id}/lernen/${part.id}">Erst Merke und Beispiel ansehen</a>` : ''}<button type="button" class="b sm pri needs-ai" data-act="ai-easy">🤖 Lass es dir von der KI einfacher erklären</button></div></div>`;
  return { easy: true, html };
}

function pager(t, part, mode) {
  const list = t.parts.filter(p => mode === 'aufgaben' ? p.tasks.length : true);
  const i = list.indexOf(part), prev = list[i - 1], next = list[i + 1];
  return `<div class="pager">${prev ? `<a class="b" href="#/thema/${t.id}/${mode}/${prev.id}">← ${esc(prev.short || prev.title)}</a>` : '<span></span>'}${next ? `<a class="b pri" href="#/thema/${t.id}/${mode}/${next.id}">Weiter: ${esc(next.short || next.title)} →</a>` : `<a class="b pri" href="#/thema/${t.id}">Zurück zum Lernpfad ✓</a>`}</div>`;
}

function partHead(part) {
  return `${part.warn ? `<div class="warnbox">${part.warn}</div>` : ''}${part.why ? `<p class="why">${part.why}</p>` : ''}`;
}

// ---------- Lernen ----------
// KI-Knöpfe passend zum Lerntyp (kommen zuerst), danach die für alle
const LT_AI = {
  visuell: [['ai-map', '🗺️ Als Übersicht zeigen']],
  auditiv: [['ai-talk', '🗣️ Wie im Gespräch erklären']],
  haptisch: [['ai-try', '✋ Mini-Aufgabe zum Ausprobieren']],
  kommunikativ: [['ai-teach', '💬 Ich erkläre es dir'], ['ai-disc', '⚖️ Diskutier mit mir']]
};
function aiButtons(lt) {
  const mine = lt.flatMap(id => LT_AI[id] || []);
  const base = [['ai-easy', 'Einfacher erklären'], ['ai-ex', 'Anderes Beispiel'], ['ai-quiz', 'Frag mich ab'], ['ai-teach', '💬 Ich erkläre es dir']];
  const seen = new Set();
  const all = [...mine.map(x => [...x, true]), ...base].filter(([a]) => !seen.has(a) && seen.add(a))
    .map(([a, l, own]) => `<button type="button" class="b${own ? ' ltb' : ''}" data-act="${a}">${l}</button>`);
  return `<div class="row">${all.slice(0, 3).join('')}</div>${all.length > 3 ? `<details class="aimore"><summary>Mehr Möglichkeiten</summary><div class="row">${all.slice(3).join('')}</div></details>` : ''}`;
}
// Vorlesen: Merke, Beispiel oder beides
function speakText(part, what) {
  const merke = part.merke.filter(m => typeof m === 'string').map(m => m.startsWith('E:') ? 'Typischer Fehler: ' + m.slice(2) : m.replace(/^[FT]:/, ''));
  const bsp = part.beispiel ? ['Beispiel: ' + part.beispiel.task, ...part.beispiel.steps.map((s, i) => `Schritt ${i + 1}: ${typeof s === 'object' ? s.t : s}`)] : [];
  return (what === 'merke' ? ['Merke.', ...merke] : what === 'bsp' ? bsp : [part.title + '.', 'Merke.', ...merke, ...bsp]).join('. ');
}
function handleSpeak(e, part) {
  const b = e.target.closest('[data-speak]');
  if (!b || !part) return false;
  speak(speakText(part, b.dataset.speak), b);
  return true;
}

// Erklärvideo ganz oben: Es wird von selbst gesucht, man muss nichts antippen.
// Schon gesuchte Videos kommen aus dem Speicher des Servers (kostet nichts), neue Suchen zählen zum Tageslimit.
function videoTop(t, part) {
  // Fach + Thema + Abschnitt, damit auch Abschnitte wie „Falldaten Athos AG“ passende Videos finden
  const tt = part.title.toLowerCase().includes(t.title.toLowerCase()) ? '' : t.title;
  const q = `${s0(t)} ${tt} ${part.title}`.replace(/[^\p{L}\p{N} ]+/gu, ' ').replace(/\s+/g, ' ').trim().slice(0, 110);
  const has = part.videos && part.videos.length;
  const yt = `<a class="b ghost sm" href="https://www.youtube.com/results?search_query=${encodeURIComponent(q)}" target="_blank" rel="noopener">Auf YouTube suchen ↗</a>`;
  const wait = hasKey() ? '<p class="muted small vwait" style="margin:0"><span class="spin" aria-hidden="true"></span> Suche passende Videos …</p>'
    : '<p class="muted small" style="margin:0">Mit dem Klassen-Passwort erscheinen hier Videos von simpleclub, Daniel Jung & Co.</p>';
  return `<section class="sec vsearch vtop" data-q="${esc(q)}"><h2 class="t3">🎬 Erst das Video</h2>
    ${has ? vidList(part.videos) : ''}<div class="vres">${has ? '' : wait}</div>
    <div class="row vlinks">${has ? `<button type="button" class="b sm needs-yt" data-act="vsearch" data-q="${esc(q)}">Weitere Videos suchen</button>` : ''}${yt}${hasKey() ? '' : '<button type="button" class="b sm" data-act="vkey">Passwort eingeben</button>'}</div></section>`;
}
async function loadVideos(app) {
  const sec = app.querySelector('.vtop');
  if (!sec || !hasKey() || !sec.querySelector('.vwait')) return;
  const box = sec.querySelector('.vres'), q = encodeURIComponent(sec.dataset.q);
  try {
    let d = await api('/api/youtube?cached=1&q=' + q);
    if (d.videos == null) d = await api('/api/youtube?q=' + q); // noch nie gesucht: jetzt suchen
    if (!sec.isConnected) return;
    box.innerHTML = d.videos.length ? vidList(d.videos) : '<p class="muted small" style="margin:0">Bei den bekannten Lern-Kanälen gab es dazu nichts Passendes. Such direkt auf YouTube.</p>';
  } catch (er) {
    if (sec.isConnected) box.innerHTML = `<p class="muted small" style="margin:0">Videos gerade nicht verfügbar${er?.message ? ': ' + esc(er.message) : '.'} Such direkt auf YouTube.</p>`;
  }
}

function learnMode(t, part) {
  const eb = easyBanner(t, part, 'lernen');
  const lt = learnTypes();
  let b = videoTop(t, part) + partHead(part) + eb.html;
  // Hört gern zu (Lerntyp „auditiv“): den ganzen Abschnitt vorlesen lassen
  if (lt.includes('auditiv') && canSpeak() && (part.merke.length || part.beispiel)) b += '<div class="row" style="margin:0 0 12px"><button type="button" class="b sm" data-speak="all">🔊 Abschnitt vorlesen</button></div>';
  if (part.html) b += part.html;
  const merke = merkeHtml(part.merke).replace('<h2 class="t3">Merke</h2>', `<h2 class="t3">Merke ${spkBtn('merke', 'Merke vorlesen')}</h2>`);
  const viz = part.visuals.map(v => renderViz(v)).join('');
  b += lt.includes('visuell') ? viz + merke : merke + viz; // visuell: erst die Grafik, dann der Text
  // haptisch: Beispiel Schritt für Schritt selbst aufdecken
  b += beispielHtml(part.beispiel, eb.easy || lt.includes('haptisch')).replace('<h2 class="t3">Beispiel</h2>', `<h2 class="t3">Beispiel ${spkBtn('bsp', 'Beispiel vorlesen')}</h2>`);
  const acts = [];
  if (part.tasks.length) acts.push(`<a class="b pri" href="#/thema/${t.id}/aufgaben/${part.id}">✏️ ${part.tasks.length} Aufgaben</a>`);
  if (part.cards.length) acts.push(`<a class="b" href="#/thema/${t.id}/karten/${part.id}">🗂️ ${part.cards.length} Karteikarten</a>`);
  if (part.tasks.length || part.cards.length) acts.push(`<a class="b" href="#/thema/${t.id}/spiele/${part.id}">🎮 Spielen</a>`);
  if (acts.length) b += `<section class="sec practice"><h2 class="t3">Jetzt üben</h2><div class="row">${acts.join('')}</div></section>`;
  b += `<section class="sec aibox needs-ai"><h2 class="t3">🤖 Noch nicht ganz klar?</h2>${aiButtons(lt)}</section>`;
  b += pager(t, part, 'lernen');
  return { body: b, handler: e => handleSpeak(e, part) || handleBeispiel(e) || handleVideo(e) || handleAi(e) || videoSearch(e) || videoKey(e), after: loadVideos };
}

// Fachname für die Videosuche (z. B. „Bio“ statt Kursname)
const s0 = t => { const m = topicMeta(t.id), c = m && course(m.course), s = c && subject(c.subject); return s ? s.name.replace(/^Bio$/, 'Biologie').replace(/^Geo$/, 'Geographie') : ''; };

// KI-Knöpfe: einfacher erklären, anderes Beispiel, abfragen
function handleAi(e) {
  const b = e.target.closest('[data-act^="ai-"]');
  if (!b || !CTX) return false;
  const p = CTX.part ? `den Abschnitt „${CTX.part}“` : `das Thema „${CTX.topic}“`;
  const txt = {
    'ai-easy': `Erklär mir ${p} ganz einfach: mit einem Beispiel aus dem Alltag, in kleinen Schritten, und erklär jedes Fachwort kurz.`,
    'ai-ex': `Zeig mir zu ${p} ein anderes, gut verständliches Beispiel und geh es Schritt für Schritt durch.`,
    'ai-quiz': `Frag mich zu ${p} ab: Stell mir eine Frage nach der anderen und warte jeweils auf meine Antwort. Fang leicht an.`,
    'ai-map': `Zeig mir ${p} als übersichtliche Struktur, wie eine Mindmap in Textform: Oberbegriffe fett, darunter kurze Stichpunkte, Zusammenhänge mit Pfeilen (→). Keine langen Sätze.`,
    'ai-talk': `Erklär mir ${p} so, als würdest du es mir im Gespräch erzählen: locker, in kurzen Sätzen, die man gut vorlesen kann, und mit einer Eselsbrücke zum Merken.`,
    'ai-try': `Gib mir zu ${p} eine kleine Aufgabe zum selbst Ausprobieren. Führ mich Schritt für Schritt hindurch und warte nach jedem Schritt auf meine Antwort.`,
    'ai-teach': `Ich möchte dir ${p} in eigenen Worten erklären. Bitte mich, anzufangen, und warte auf meine Erklärung. Stell mir danach 2–3 Rückfragen wie ein Mitschüler und sag mir, was ich gut erklärt, vergessen oder falsch gesagt habe.`,
    'ai-disc': `Stell mir eine Diskussionsfrage zu ${p} und warte auf meine Meinung mit Begründung. Halte dann mit Gegenargumenten dagegen. Am Ende sag mir, wie überzeugend meine Argumente waren.`
  }[b.dataset.act];
  if (txt) askAI(txt, CTX);
  return true;
}

// Ohne Klassen-Passwort: eingeben, dann Seite neu zeichnen (dann kommen die Videos)
function videoKey(e) {
  if (!e.target.closest('[data-act="vkey"]')) return false;
  ensureKey().then(ok => { if (ok) window.dispatchEvent(new HashChangeEvent('hashchange')); });
  return true;
}

// Weitere Videos suchen (nur bekannte Lern-Kanäle, das prüft der Server)
function videoSearch(e) {
  const btn = e.target.closest('[data-act="vsearch"]');
  if (!btn) return false;
  (async () => {
    if (!hasKey() && !(await ensureKey())) return;
    const box = btn.closest('section').querySelector('.vres');
    btn.disabled = true; btn.textContent = 'Suche …';
    try {
      const d = await api('/api/youtube?q=' + encodeURIComponent(btn.dataset.q));
      box.innerHTML = d.videos.length ? vidList(d.videos) : '<p class="muted">Bei den bekannten Lern-Kanälen gab es nichts Passendes. Probier die Suche direkt auf YouTube.</p>';
      btn.closest('section').querySelector('.vhint')?.remove();
      btn.remove();
    } catch (er) {
      box.innerHTML = errBox(er); btn.disabled = false; btn.textContent = 'Passende Videos suchen';
    }
  })();
  return true;
}

// ---------- Aufgaben ----------
function taskMode(t, part) {
  if (!part.tasks.length) return { body: `<p class="muted">Zu diesem Abschnitt gibt es keine Aufgaben.</p>`, handler: null };
  const eb = easyBanner(t, part, 'aufgaben');
  let tasks = part.tasks;
  if (eb.easy) tasks = [...tasks].sort((a, b) => (a.level || 2) - (b.level || 2));
  const tl = createTaskList(tasks, { easy: eb.easy });
  let b = partHead(part) + eb.html;
  if (!eb.easy && part.merke.length) b += `<details class="sec merke"><summary><b>Merke</b> (aufklappen)</summary>${merkeHtml(part.merke).replace('<section class="sec merke"><h2 class="t3">Merke</h2>', '').replace('</section>', '')}</details>`;
  if (eb.easy) b += merkeHtml(part.merke);
  if (part.exam && part.minutes) b += timerHtml(part.minutes);
  if (part.context) b += `<section class="sec ctx">${part.context}</section>`;
  const gen = { list: genList(part, eb.easy) };
  b += tl.html() + genSection(part) + `<div id="genlist">${gen.list.html}</div>` + pager(t, part, 'aufgaben');
  return { body: b, handler: e => handleTimer(e, part.minutes) || tl.onClick(e) || (gen.list.tl && gen.list.tl.onClick(e)) || handleGen(e, part, gen, eb.easy) || handleAi(e) };
}

// ---------- Neue Aufgaben von der KI ----------
function genList(part, easy) {
  const tasks = genTasks(part.pk).map((x, i) => normTask(x, i, part.pk));
  if (!tasks.length) return { tl: null, html: '' };
  const tl = createTaskList(tasks, { easy, extra: '<button class="b ghost" type="button" data-act="gendel">Entfernen</button>' });
  return { tl, html: `<h2 class="subtitle">🤖 Deine KI-Aufgaben <small class="muted">(die neuesten oben)</small></h2><p class="muted small" style="margin:-6px 0 12px">Die KI kann sich irren. Wenn eine Aufgabe nicht stimmt, entfern sie einfach.</p>` + tl.html().replace(/<b>Aufgabe (\d+)<\/b>/g, '<b>KI-Aufgabe $1</b>') };
}
function genSection(part) {
  const m = mastery(part.pk);
  const def = m != null && m < 45 ? 'leicht' : m != null && m >= 75 ? 'schwer' : 'mittel';
  return `<section class="sec gen needs-ai"><h2 class="t3">🎲 Neue Aufgaben von der KI</h2>
    <p class="muted small" style="margin:0 0 4px">Die KI erfindet neue Aufgaben genau zu diesem Abschnitt.${def === 'leicht' ? ' Weil er dir noch schwerfällt, ist „Leichter“ ausgewählt: mit Alltagsbeispielen und mehr Tipps.' : def === 'schwer' ? ' Das sitzt schon gut, darum ist „Schwerer“ ausgewählt.' : ''}${learnTypes().length ? ` Etwa die Hälfte passt zu deinem Lerntyp (${esc(typeNames())}).` : ''}</p>
    <div class="row" style="align-items:center"><div class="seg" role="group" aria-label="Schwierigkeit">${[['leicht', 'Leichter'], ['mittel', 'Normal'], ['schwer', 'Schwerer']].map(([k, l]) => `<button type="button" data-diff="${k}" aria-pressed="${k === def}">${l}</button>`).join('')}</div>
    <button class="b pri" type="button" data-act="gen">4 neue Aufgaben</button></div><div class="genmsg" aria-live="polite"></div></section>`;
}
function handleGen(e, part, gen, easy) {
  const d = e.target.closest('[data-diff]');
  if (d) { d.parentElement.querySelectorAll('[data-diff]').forEach(x => x.setAttribute('aria-pressed', x === d)); return true; }
  const del = e.target.closest('[data-act="gendel"]');
  if (del) {
    const art = del.closest('article'), key = art.dataset.key;
    const i = genTasks(part.pk).findIndex((x, j) => normTask(x, j, part.pk).key === key);
    if (i < 0) return true;
    const task = removeGenTask(part.pk, i), was = !!state().wrong[key], box = art.parentElement, next = art.nextSibling;
    if (was) clearWrong(key);
    art.remove(); box.hidden = !box.querySelector('article');
    toast('KI-Aufgabe entfernt.', { undo: () => { restoreGenTask(part.pk, i, task); if (was) markWrong(key); if (box.isConnected) { box.hidden = false; box.insertBefore(art, next?.parentNode === box ? next : null); } } });
    return true;
  }
  const btn = e.target.closest('[data-act="gen"]');
  if (!btn) return false;
  (async () => {
    if (!hasKey() && !(await ensureKey())) return;
    const sec = btn.closest('section'), msg = sec.querySelector('.genmsg');
    const difficulty = sec.querySelector('[data-diff][aria-pressed="true"]')?.dataset.diff || 'mittel';
    btn.disabled = true;
    const wait = waitBox(msg, 'Die KI denkt sich 4 Aufgaben aus');
    try {
      const existing = [...part.tasks, ...genTasks(part.pk).map((x, i) => normTask(x, i, part.pk))].map(x => plain(x.prompt) || plain(x.checks?.[0]?.q || '')).filter(Boolean).slice(0, 15);
      const r = await api('/api/generate', { ctx: apiCtx(), partText: partPlain(part), existing, count: 4, difficulty, abi: abiShare(), learn: learnPayload() }, { signal: wait.signal });
      wait.done();
      const stamp = Date.now().toString(36);
      addGenTasks(part.pk, r.tasks.map((x, i) => ({ ...cleanDeep(x), id: 'g' + stamp + i })));
      gen.list = genList(part, easy);
      const box = document.getElementById('genlist');
      box.innerHTML = gen.list.html; box.hidden = false; renderMath(box);
      toast(`${r.tasks.length} neue Aufgaben sind da!`);
      box.scrollIntoView({ behavior: 'smooth', block: 'start' });
    } catch (er) { wait.done(); msg.innerHTML = er.code === 'cancel' ? '<p class="muted small">Abgebrochen.</p>' : errBox(er); }
    btn.disabled = false;
  })();
  return true;
}

// ---------- Timer für Probeklausuren ----------
const mmss = s => `${String(Math.floor(s / 60)).padStart(2, '0')}:${String(s % 60).padStart(2, '0')}`;
function timerHtml(min) {
  return `<section class="sec"><h2 class="t3">Timer: ${min} Minuten</h2><div class="row" style="align-items:center;margin-top:0"><span class="clock" data-left="${min * 60}">${mmss(min * 60)}</span><button type="button" class="b pri" data-act="tstart">Start</button><button type="button" class="b" data-act="treset">Zurücksetzen</button></div>
    <p class="muted small" style="margin:8px 0 0">Erst alles auf Papier rechnen, dann Teil für Teil kontrollieren.</p></section>`;
}
let examIv = null;
function handleTimer(e, min) {
  const btn = e.target.closest('[data-act="tstart"],[data-act="treset"]');
  if (!btn) return false;
  const sec = btn.closest('section'), clock = sec.querySelector('.clock'), start = sec.querySelector('[data-act="tstart"]');
  const stop = () => { clearInterval(examIv); examIv = null; };
  const setLeft = s => { clock.dataset.left = s; clock.textContent = s > 0 ? mmss(s) : 'Zeit!'; };
  if (btn.dataset.act === 'treset') { stop(); setLeft(min * 60); start.textContent = 'Start'; return true; }
  if (examIv) { stop(); start.textContent = 'Weiter'; return true; }
  start.textContent = 'Pause';
  examIv = setInterval(() => {
    const left = +clock.dataset.left - 1;
    setLeft(left);
    if (left <= 0) { stop(); start.textContent = 'Start'; clock.dataset.left = min * 60; }
  }, 1000);
  onLeave(stop);
  return true;
}

function errorMode(t) {
  const wk = new Set(wrongKeys());
  const tasks = t.parts.flatMap(withGen).filter(x => wk.has(x.key));
  if (!tasks.length) return { body: `<div class="panel"><h2 class="t3">Keine offenen Fehler</h2><p class="muted">Alle Aufgaben, bei denen du dich vertan hattest, hast du inzwischen ohne Fehler gelöst. Stark!</p><a class="b" href="#/thema/${t.id}/aufgaben">Zu den Aufgaben</a></div>`, handler: null };
  const tl = createTaskList(tasks, { easy: true });
  return { body: `<div class="parthead"><span class="src">${esc(t.title)}</span><h1>Fehler wiederholen</h1></div><p class="muted">Diese Aufgaben haben beim ersten Mal nicht geklappt. Löst du sie jetzt ohne Fehler, verschwinden sie aus der Liste.</p>` + tl.html(), handler: e => tl.onClick(e) };
}

// ---------- Karteikarten ----------
function cardMode(app, t, scope) {
  const parts = scope === 'all' ? t.parts : t.parts.filter(p => p.id === scope);
  const all = parts.flatMap(p => p.cards);
  if (!all.length) return { body: `<p class="muted">Hier gibt es noch keine Karteikarten.</p>`, handler: null };
  let queue = shuffle(all.filter(c => isDue(c.id))).sort((a, b) => (cardState(b.id).box ? 0 : 1) - (cardState(a.id).box ? 0 : 1));
  let practice = false, cur = null, flipped = false, doneN = 0;
  // Vorlesen: Knopf für alle; wer auditiv lernt, bekommt die Karten automatisch vorgelesen (abschaltbar)
  const S0 = state();
  const auto = () => canSpeak() && (S0.autoSay ?? learnTypes().includes('auditiv'));
  const sayRow = () => canSpeak() ? `<div class="fc-say"><button type="button" class="b sm" data-act="say">🔊 Vorlesen</button><button type="button" class="b sm ghost" data-act="autosay" aria-pressed="${auto()}">${auto() ? '✓ ' : ''}Automatisch vorlesen</button></div>` : '';

  const boxes = () => {
    const n = [0, 0, 0, 0, 0, 0];
    all.forEach(c => n[cardState(c.id).box || 0]++);
    const max = Math.max(1, ...n);
    return `<div class="boxes" aria-label="Lernkartei">${n.map((x, i) => `<div><i style="height:${Math.round(x / max * 52)}px"></i>${i === 0 ? 'neu' : 'Fach ' + i}<br>${x}</div>`).join('')}</div>`;
  };

  function draw() {
    const root = app.querySelector('#fcroot');
    if (!root) return;
    cur = queue[0];
    if (!cur) {
      const next = all.map(c => cardState(c.id).due).filter(d => d > Date.now()).sort((a, b) => a - b)[0];
      root.innerHTML = `<div class="panel" style="text-align:center"><h2 class="t3">${doneN ? `Geschafft: ${doneN} Karten!` : 'Gerade ist keine Karte dran.'}</h2>
        <p class="muted">${next ? 'Die nächste Karte ist am ' + new Date(next).toLocaleDateString('de-DE', { weekday: 'long', day: 'numeric', month: 'long' }) + ' wieder dran.' : ''} Karten, die du gewusst hast, kommen in ein höheres Fach und erst nach ein paar Tagen wieder.</p>
        ${boxes()}<div class="row" style="justify-content:center"><button class="b pri" data-act="practice">Trotzdem alle üben</button></div></div>`;
      return;
    }
    flipped = false;
    const st = cardState(cur.id);
    const pt = t.parts.find(p => p.pk === cur.pk);
    root.innerHTML = `<div class="fc-info"><span>${practice ? 'Übungsrunde' : 'Noch ' + queue.length + ' dran'}${pt ? ' · ' + esc(pt.short || pt.title) : ''}</span><span>${st.box ? 'Fach ' + st.box : 'neue Karte'}</span></div>
      <button class="fc" type="button" data-act="flip" aria-label="Karte umdrehen"><div class="fc-in"><div class="fc-side"><small>Frage</small><div>${cur.f}</div></div><div class="fc-side fc-back"><small>Antwort</small><div>${cur.b}</div></div></div></button>
      <p class="muted small" style="text-align:center;margin:8px 0 0">Erst selbst überlegen, dann antippen zum Umdrehen.</p>
      <div class="fc-rate" hidden><button class="b no" data-rate="0">Wusste ich nicht</button><button class="b mid" data-rate="1">Unsicher</button><button class="b yes" data-rate="2">Wusste ich</button></div>
      ${sayRow()}${boxes()}`;
    renderMath(root);
    if (auto()) speak(cur.f, root.querySelector('[data-act="say"]'), false);
  }

  const body = `<div class="fc-wrap" id="fcroot"></div>`;
  setTimeout(draw, 0);
  const handler = e => {
    if (e.target.closest('[data-act="flip"]')) {
      const fc = app.querySelector('.fc'); flipped = !flipped; fc.classList.toggle('flip', flipped);
      app.querySelector('.fc-rate').hidden = false;
      if (auto()) speak(flipped ? cur.b : cur.f, app.querySelector('[data-act="say"]'), false);
      return true;
    }
    const sy = e.target.closest('[data-act="say"]');
    if (sy && cur) { speak(flipped ? cur.b : cur.f, sy); return true; }
    const as = e.target.closest('[data-act="autosay"]');
    if (as) {
      S0.autoSay = !auto(); save();
      as.setAttribute('aria-pressed', S0.autoSay); as.textContent = (S0.autoSay ? '✓ ' : '') + 'Automatisch vorlesen';
      toast(S0.autoSay ? 'Karten werden automatisch vorgelesen.' : 'Automatisches Vorlesen aus.');
      return true;
    }
    const r = e.target.closest('[data-rate]');
    if (r && cur) {
      const v = +r.dataset.rate;
      rateCard(cur.pk, cur.id, v); doneN++;
      queue.shift();
      if (v === 0) queue.splice(Math.min(queue.length, 3), 0, cur); // nicht gewusst: gleich nochmal
      draw(); return true;
    }
    if (e.target.closest('[data-act="practice"]')) { practice = true; queue = shuffle(all); doneN = 0; draw(); return true; }
    return false;
  };
  // Tastatur: Leertaste umdrehen, 1/2/3 bewerten
  app.onkeydown = e => {
    if (!cur || e.target.closest('input,select,textarea')) return;
    if (e.key === ' ' && document.activeElement?.classList.contains('fc')) return;
    if (['1', '2', '3'].includes(e.key) && flipped) app.querySelector(`[data-rate="${+e.key - 1}"]`)?.click();
  };
  return { body, handler };
}

// ---------- Spiele ----------
function gameMode(t, scope) {
  const gc = gameContent(t, scope);
  let b = `<p class="muted">Jedes Spiel hat eine Bestenliste. Gespielt wird mit dem Stoff ${scope === 'all' ? 'aus allen Abschnitten' : 'aus diesem Abschnitt'}.</p><div class="games">`;
  GAMES.forEach(g => {
    const why = g.available(gc);
    b += `<a class="gtile${why === true ? '' : ' off'}" href="#/spiel/${g.id}/${t.id}/${scope}" ${why === true ? '' : 'aria-disabled="true"'}>${g.icon}<b>${g.name}</b><span>${why === true ? g.desc : why}</span></a>`;
  });
  return { body: b + '</div>', handler: null };
}
