// Fach-Seite: Themen des eigenen Kurses
import { subject, course, courses, topicsOf, topic, colorVar, subjEmoji } from '../data.js';
import { state, setProfile, mastery, progressOf, isDone } from '../store.js';
import { esc, ring } from '../ui.js';
import { setChatCtx, openChat } from '../chat.js';
import { openUpload } from '../upload.js';
import { ensureKey, api, hasKey } from '../api.js';

// Wie viele Dateien die KI für diesen Kurs schon kennt (Material, das nur als Wissen dient)
async function showKnowledge(box, s, c, upBtn) {
  if (!box) return;
  let d;
  try { d = await api('/api/materials?course=' + encodeURIComponent(c.id), null, { timeout: 8000 }); } catch (e) { return; }
  if (!d?.count || !box.isConnected) return;
  const n = d.count, names = d.items.map(x => String(x.title || '').replace(/^.*›\s*/, '').trim()).filter(Boolean);
  box.innerHTML = `<span class="emo big" aria-hidden="true">🧠</span><h2 class="t3">Die KI kennt schon ${n} ${n === 1 ? 'Datei' : 'Dateien'} aus eurem Unterricht</h2>
    <p class="muted">Fertige Themen mit Lernpfad, Karteikarten und Spielen gibt es in ${esc(c.name)} noch nicht. Im Chat kannst du die KI aber schon zu eurem Stoff fragen, sie antwortet mit eurem Material.</p>
    <div class="row" style="justify-content:center"><button type="button" class="b pri" data-act="askai">🤖 KI zum Stoff fragen</button>${upBtn.replace(' pri', '')}</div>
    <details class="kfiles"><summary>Welche Dateien?</summary><ul>${names.map(t => `<li>${esc(t)}</li>`).join('')}</ul></details>`;
}

export async function subjectView(app, sid) {
  const s = subject(sid);
  const p = state().profile;
  if (!s) { location.replace('#/'); return; }
  const cid = p.courses[sid];
  const c = course(cid);
  const metas = c ? topicsOf(c.id) : [];
  const ts = (await Promise.all(metas.map(m => topic(m.id).catch(() => null)))).filter(Boolean);
  const missing = metas.length - ts.length; // z. B. Themen der Klasse, aber offline oder ohne Passwort
  const pr = progressOf(ts.flatMap(t => t.parts));
  if (c) setChatCtx({ subjectId: sid, subject: s.name, level: c.level, course: c.id, courseName: c.name, label: c.name });
  const upBtn = `<button type="button" class="b pri needs-srv" data-act="upload">📄 Material hochladen</button>`;

  let h = `<div style="--c:${colorVar(sid)}"><div class="crumbs"><a href="#/">Start</a> › ${esc(s.name)}</div>
  <div class="banner"><span class="emo big" aria-hidden="true">${subjEmoji(sid)}</span>
    <div class="banner-b"><h1>${esc(s.name)}</h1>
      <div class="row" style="margin-top:6px"><label class="small" for="csel">Dein Kurs</label>
      <select id="csel" class="in-txt sm">${courses(sid).map(x => `<option value="${x.id}" ${x.id === cid ? 'selected' : ''}>${esc(x.name)} (${x.level})</option>`).join('')}</select>
      <a class="small" href="#/start">Kurs anlegen</a></div></div>
    ${ts.length ? ring(pr, 72) : ''}</div>`;

  const lock = missing ? `<p class="note">${missing === 1 ? 'Ein Thema deiner Klasse' : missing + ' Themen deiner Klasse'} ${state().key ? 'konnte gerade nicht geladen werden. Bist du online?' : 'siehst du erst mit dem Klassen-Passwort.'}${state().key ? '' : ' <button type="button" class="linkbtn" data-act="key">Passwort eingeben</button>'}</p>` : '';
  if (!ts.length) {
    h += `<div class="panel emptyst" id="emptyst"><span class="emo big" aria-hidden="true">📭</span><h2 class="t3">Noch keine Themen in ${esc(c?.name || s.name)}</h2>
    <p class="muted">Lade Material aus dem Unterricht hoch (Arbeitsblatt, Foto, PDF). Die KI macht daraus ein Thema mit Merke, Karteikarten, Aufgaben und Spielen, für alle im Kurs.</p>
    <div class="row" style="justify-content:center">${upBtn}</div>${lock}</div>`;
  } else {
    h += `<div class="subhead"><h2 class="subtitle">Themen</h2>${upBtn}</div><div class="topics">`;
    ts.forEach(t => {
      const tp = progressOf(t.parts);
      const tasks = t.parts.flatMap(pt => pt.tasks), done = tasks.filter(x => isDone(x.key)).length;
      const weakN = t.parts.filter(pt => { const x = mastery(pt.pk); return x != null && x < 45; }).length;
      const fresh = t.remote && t.created && Date.now() - t.created < 7 * 864e5;
      const added = (t.extras || []).filter(x => Date.now() - x.created < 7 * 864e5).length;
      h += `<a class="topic" href="#/thema/${t.id}">
        ${ring(tp, 60)}
        <span class="topic-b"><b>${esc(t.title)}${fresh ? ' <span class="tag new">neu</span>' : ''}</b><small>${esc(t.short || '')}</small>
        <span class="tags"><span class="tag">${t.parts.length} Abschnitte</span><span class="tag">${done}/${tasks.length} Aufgaben</span>${weakN ? `<span class="tag warn">${weakN} wackelig</span>` : ''}${t.remote ? `<span class="tag">🤖 von ${esc(t.author || 'der Klasse')}</span>` : ''}${added ? `<span class="tag extra">➕ ${added === 1 ? 'neuer Abschnitt' : added + ' neue Abschnitte'}</span>` : ''}</span></span>
        <span class="go" aria-hidden="true">›</span>
      </a>`;
    });
    h += `</div>${lock}`;
  }
  h += `<h2 class="subtitle">Für Klausur und Abi</h2><div class="reps">
    ${ts.length ? `<a class="rep" href="#/session/${esc(sid)}"><span class="rep-i" aria-hidden="true">⏱️</span><span><b>Lern-Session nur ${esc(s.name)}</b><small>15–20 Min.: fällige Karten + kurze Aufgaben</small></span></a>
    <a class="rep" href="#/klausur/${esc(sid)}"><span class="rep-i" aria-hidden="true">📝</span><span><b>Klausur vorbereiten</b><small>Lernplan bis zum Termin und Probeklausur</small></span></a>` : ''}
    <a class="rep" href="#/operatoren/${esc(sid)}"><span class="rep-i" aria-hidden="true">🎯</span><span><b>Operatoren üben</b><small>Was „erläutern“, „beurteilen“ & Co. genau verlangen</small></span></a></div>`;
  h += '</div>';
  app.innerHTML = h;
  // Noch keine Themen, aber vielleicht schon Wissen für die KI (z. B. Dateien aus Teams): das zeigen
  if (!ts.length && c && hasKey()) showKnowledge(app.querySelector('#emptyst'), s, c, upBtn);
  app.onclick = async e => {
    if (e.target.closest('[data-act="askai"]') && c) openChat({ subjectId: sid, subject: s.name, level: c.level, course: c.id, courseName: c.name, label: c.name });
    if (e.target.closest('[data-act="upload"]') && c) openUpload({ course: c.id });
    if (e.target.closest('[data-act="key"]') && await ensureKey()) subjectView(app, sid);
  };

  app.onchange = e => {
    if (e.target.id === 'csel') {
      const prof = { ...p, courses: { ...p.courses, [sid]: e.target.value } };
      setProfile(prof);
      subjectView(app, sid);
    }
  };
}
