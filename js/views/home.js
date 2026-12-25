// Startseite: Weiter lernen, Tagesziel, eigene Fächer mit Fortschritt, was wiederholt werden sollte
import { subject, course, courses, topicsOf, topic, topicMeta, colorVar, subjEmoji } from '../data.js';
import { state, save, mastery, wrongKeys, cardState, progressOf, streak, bestStreak, PAUSES, pref, todayCount, goal, lastDays, openSession } from '../store.js';
import { esc, ring, cleanDeep, toast } from '../ui.js';
import { api, hasKey } from '../api.js';
import { openUpload } from '../upload.js';
import { isIOS, isAndroid } from '../install.js';
import { widgetOutdated } from '../widget.js';

export async function loadMyTopics() {
  const p = state().profile;
  const jobs = [];
  for (const sid of p.subjects) {
    const c = course(p.courses[sid]);
    if (!c) continue;
    for (const meta of topicsOf(c.id)) jobs.push(topic(meta.id).then(t => ({ sid, c, t }), () => null)); // fehlt / offline: überspringen
  }
  return (await Promise.all(jobs)).filter(Boolean);
}

const WD = ['So', 'Mo', 'Di', 'Mi', 'Do', 'Fr', 'Sa'];

export async function home(app) {
  const S = state(), p = S.profile;
  const mine = await loadMyTopics();
  const n = todayCount(), g = goal(), s = streak();

  // ---------- Begrüßung ----------
  let msg;
  if (n >= g) msg = 'Tagesziel geschafft, stark! Für heute reicht das.';
  else if (n > 0) msg = `Noch ${g - n} Lernschritt${g - n > 1 ? 'e' : ''} bis zum Tagesziel.`;
  else msg = 'Schön, dass du da bist. Ein paar Minuten reichen schon.';
  let h = `<div class="hero"><h1>Hi ${esc(p.nick)} <span aria-hidden="true">👋</span></h1><p>${msg}</p></div>`;

  // ---------- Kurs gibt es nicht mehr ----------
  // Hat das Fach nur noch einen Kurs (z. B. Wirtschaft gibt es nur als LK): still umstellen, auch eingetragene Klausuren.
  let moved = false;
  p.subjects.forEach(sid => {
    const old = p.courses[sid], cs = courses(sid);
    if (!subject(sid) || course(old) || cs.length !== 1) return;
    p.courses[sid] = cs[0].id; moved = true;
    (state().exams || []).forEach(x => { if (x.sid === sid && !course(x.cid)) x.cid = cs[0].id; });
  });
  if (moved) save();
  // Mehrere Kurse zur Wahl (z. B. Seminarkurs wurde in zwei Kurse geteilt): einmal nachfragen
  const askCourse = p.subjects.filter(sid => subject(sid) && !course(p.courses[sid]) && courses(sid).length);
  askCourse.forEach(sid => {
    const sj = subject(sid), sem = /seminar/i.test(sj.name);
    h += `<section class="panel askcourse" style="--c:${colorVar(sid)};--cb:color-mix(in srgb,var(--c) 12%,var(--card))">
      <h2>${subjEmoji(sid)} ${sem ? 'In welchem Seminarkurs bist du?' : `In welchem Kurs bist du in ${esc(sj.name)}?`}</h2>
      <p class="muted small">${sem ? 'Den Seminarkurs gibt es jetzt zweimal.' : 'Dein bisheriger Kurs wurde aufgeteilt.'} Wähl deinen aus, dann bekommst du das passende Material und die KI kennt euren Stoff.</p>
      <div class="pick">${courses(sid).map(c => `<button type="button" class="pickb" data-askc="${esc(c.id)}" data-s="${esc(sid)}">${esc(c.name)}</button>`).join('')}</div></section>`;
  });

  // ---------- Weiter lernen ----------
  let cont = null;
  const last = S.last && mine.find(x => x.t.id === S.last.tid);
  if (last) {
    const pt = last.t.parts.find(x => x.id === S.last.pid);
    cont = { x: last, pt, href: `#/thema/${last.t.id}${S.last.mode ? '/' + S.last.mode : ''}${pt ? '/' + pt.id : ''}`, label: 'Weiter lernen' };
  } else if (mine.length) {
    const x = mine[0];
    cont = { x, pt: x.t.parts[0], href: `#/thema/${x.t.id}`, label: 'Hier anfangen' };
  }
  h += `<div class="duo">`;
  if (cont) {
    const { x, pt } = cont, pr = progressOf(x.t.parts);
    h += `<a class="cont" href="${cont.href}" style="--c:${colorVar(x.sid)}">
      <span class="cont-emo" aria-hidden="true">${subjEmoji(x.sid)}</span>
      <span class="cont-l">${cont.label}</span>
      <span class="cont-t">${esc(pt ? pt.title : x.t.title)}</span>
      <span class="cont-m">${subjEmoji(x.sid)} ${esc(subject(x.sid).name)} · ${esc(x.t.title)}</span>
      <span class="cont-f"><span class="pill">Los geht's →</span><span class="cont-p">${pr} % vom Thema geschafft</span></span>
    </a>`;
  } else {
    h += `<div class="cont empty"><span class="cont-l">Noch keine Themen</span><span class="cont-t">In deinen Kursen gibt es noch keinen Stoff.</span><span class="cont-m">Sobald Material hochgeladen ist, geht es hier los.</span><span class="cont-f"><a class="pill" href="#/start">Fächer und Kurse ändern</a></span></div>`;
  }
  const week = lastDays(7);
  h += `<section class="goalcard">
    <div class="goal-top">${ring(n / g * 100, 74, `${Math.min(n, g)}<small>/${g}</small>`, `${Math.min(n, g)} von ${g} Lernschritten heute`)}
      <div><h2>Tagesziel</h2><p>${n >= g ? 'Geschafft! 🎉' : `${g} Lernschritte am Tag`}</p><p class="muted small">${n >= g ? 'Du kannst für heute aufhören. Weitermachen ist freiwillig.' : 'Jede gelöste Aufgabe, jede Karteikarte und jedes Spiel zählt.'}</p></div></div>
    <div class="week" aria-label="Deine letzten 7 Tage">${week.map((d, i) => `<span class="wd ${d.n >= g ? 'full' : d.n ? 'some' : ''}${i === 6 ? ' today' : ''}" title="${d.d.toLocaleDateString('de-DE')}: ${d.n} Lernschritte"><i></i>${WD[d.d.getDay()]}</span>`).join('')}</div>
    ${pref('streak') ? `<p class="streakline">🔥 <b>${s} ${s === 1 ? 'Lerntag' : 'Lerntage'}</b> in Serie${bestStreak() > s ? ` · Rekord: ${bestStreak()}` : ''}</p>
    <p class="msnext muted small">${PAUSES} freie Tage pro Woche sind okay, die Serie läuft weiter.</p>` : ''}
  </section></div>`;

  // ---------- Termine (Tests und Klausuren) und Wege: jede Sache steht nur einmal da ----------
  const ss = S.session, open = !!openSession();
  // Nächste Klausur (ab heute)
  const today0 = new Date(); today0.setHours(0, 0, 0, 0);
  // Alle kommenden Klausuren (man kann beliebig viele eintragen, jede hat ihren eigenen Lernplan)
  const upAll = (S.exams || []).map(x => ({ x, n: Math.round((new Date(x.date + 'T00:00') - today0) / 864e5) })).filter(o => o.n >= 0).sort((a, b) => a.n - b.n);
  const upEx = upAll.filter(o => o.x.type !== 'test'), upTs = upAll.filter(o => o.x.type === 'test');
  const leftTxt = n => n > 1 ? `noch ${n} Tage` : n === 1 ? 'morgen' : 'heute';
  // Eingetragene Tests und Klausuren stehen als Termine da, „… vorbereiten“ nur, solange es noch keinen gibt
  const dateRow = o => `<a class="rep excard" href="#/${o.x.type === 'test' ? 'test' : 'klausur'}/${esc(o.x.id)}" style="--c:${colorVar(o.x.sid)}"><span class="rep-i" aria-hidden="true">${o.x.type === 'abi' ? '🎓' : o.x.type === 'test' ? '📋' : '🎯'}</span>
    <span><b>${esc(o.x.title)}</b><small>${esc(subject(o.x.sid)?.name || '')} · ${o.x.type === 'test' ? 'Mini-Plan, Übungstest' : 'Lernplan, Probeklausur'}</small></span><span class="exleft${o.n <= 3 ? ' soon' : ''}">${leftTxt(o.n)}</span></a>`;
  if (upAll.length) h += `<h2 class="subtitle">Deine Termine</h2><div class="reps">${upAll.slice(0, 3).map(dateRow).join('')}</div>
    ${upAll.length > 3 ? `<details class="moredates"><summary>${upAll.length === 4 ? '1 weiteren Termin' : `${upAll.length - 3} weitere Termine`} anzeigen</summary><div class="reps">${upAll.slice(3).map(dateRow).join('')}</div></details>` : ''}
    <div class="row adddates">${upTs.length ? '<a class="b sm" href="#/test/neu">＋ Test eintragen</a>' : ''}${upEx.length ? '<a class="b sm" href="#/klausur/neu">＋ Klausur eintragen</a>' : ''}${isIOS || isAndroid ? `<a class="b sm${widgetOutdated() ? '' : ' ghost'}" href="#/widget">📱 ${widgetOutdated() ? 'Widget aktualisieren' : 'Als Widget'}</a>` : ''}</div>`;
  if (mine.length) h += `<div class="ways">
    <a class="way" href="#/session${open ? '/weiter' : ''}"><span class="way-i" aria-hidden="true">⏱️</span><span><b>${open ? 'Session fortsetzen' : 'Lern-Session'}</b><small>${open ? `${ss.i} von ${ss.items.length} erledigt` : '15–20 Min. für zwischendurch: Karten + kurze Aufgaben'}</small></span><span class="go" aria-hidden="true">›</span></a>
    ${upTs.length ? '' : '<a class="way" href="#/test"><span class="way-i" aria-hidden="true">📋</span><span><b>Test vorbereiten</b><small>Einzelne Abschnitte, Mini-Plan, Übungstest</small></span><span class="go" aria-hidden="true">›</span></a>'}
    ${upEx.length ? '' : '<a class="way" href="#/klausur"><span class="way-i" aria-hidden="true">🎯</span><span><b>Klausur vorbereiten</b><small>Lernplan bis zum Termin und Probeklausur</small></span><span class="go" aria-hidden="true">›</span></a>'}</div>`;

  // ---------- Wiederholen: was gerade hakt, kommt vor der Fächerliste ----------
  const wrong = new Set(wrongKeys()), rep = [];
  mine.forEach(({ sid, t }) => {
    t.parts.forEach(pt => {
      const m = mastery(pt.pk);
      if (m != null && m < 45) rep.push({ prio: m, html: `<a class="rep" href="#/thema/${t.id}/lernen/${pt.id}" style="--c:${colorVar(sid)}"><span class="rep-i" aria-hidden="true">🧩</span><span><b>${esc(pt.title)}</b><small>${esc(t.title)} · fällt dir noch schwer, jetzt einfacher erklärt</small></span></a>` });
    });
    const w = t.parts.flatMap(pt => pt.tasks).filter(x => wrong.has(x.key)).length;
    if (w) rep.push({ prio: 50, html: `<a class="rep" href="#/thema/${t.id}/fehler" style="--c:${colorVar(sid)}"><span class="rep-i" aria-hidden="true">🔁</span><span><b>Fehler wiederholen</b><small>${esc(t.title)} · ${w} Aufgabe${w > 1 ? 'n' : ''}</small></span></a>` });
    const due = t.parts.flatMap(pt => pt.cards).filter(c => { const st = cardState(c.id); return st.box > 0 && st.due <= Date.now(); }).length;
    if (due) rep.push({ prio: 60, html: `<a class="rep" href="#/thema/${t.id}/karten" style="--c:${colorVar(sid)}"><span class="rep-i" aria-hidden="true">🗂️</span><span><b>${due} Karteikarte${due > 1 ? 'n' : ''} wiederholen</b><small>${esc(t.title)}</small></span></a>` });
  });
  if (rep.length) h += `<h2 class="subtitle">Zum Wiederholen</h2><div class="reps">${rep.sort((a, b) => a.prio - b.prio).slice(0, 3).map(x => x.html).join('')}</div>`;

  // ---------- Neu: Lerntyp (für alle, die schon vorher eingerichtet hatten) ----------
  if (!p.learn && !S.ltHintOff) h += `<section class="panel lthint"><span class="lt-emo" aria-hidden="true">🧠</span><div><b>Neu: Wie lernst du am besten?</b>
    <p class="muted small" style="margin:2px 0 0">Visuell, durch Hören, durch Tun oder durch Reden? Dann passen sich Erklärungen und KI-Aufgaben an dich an. Dauert 1 Minute.</p>
    <div class="row" style="margin-top:8px"><a class="b sm pri" href="#/lerntyp/start">Lerntyp festlegen</a><button type="button" class="b sm ghost" data-act="lthide">Nicht jetzt</button></div></div></section>`;
  // (Wie man die App auf den Home-Bildschirm holt, steht jetzt in der Einrichtung und im Profil)

  // ---------- Fächer ----------
  const withT = [], without = [];
  p.subjects.forEach(sid => {
    const sj = subject(sid), c = course(p.courses[sid]);
    if (!sj || !c) return;
    const ts = mine.filter(x => x.c.id === c.id);
    (ts.length ? withT : without).push({ sid, sj, c, ts });
  });
  // ---------- Neu von der Klasse (wird nachgeladen) ----------
  h += `<div id="news"></div>`;

  h += `<div class="subhead"><h2 class="subtitle">Deine Fächer</h2><button type="button" class="b sm needs-srv" data-act="upload">📄 Material hochladen</button></div><div class="subjects">`;
  withT.forEach(({ sid, sj, c, ts }) => {
    const pr = progressOf(ts.flatMap(x => x.t.parts));
    h += `<a class="subj" href="#/fach/${sid}" style="--c:${colorVar(sid)}">
      <span class="emo" aria-hidden="true">${subjEmoji(sid)}</span>
      <span class="subj-b"><b>${esc(sj.name)}</b><span class="lvl ${c.level}">${c.level}</span><small>${ts.length} ${ts.length === 1 ? 'Thema' : 'Themen'}</small></span>
      ${ring(pr, 54)}
    </a>`;
  });
  h += `</div>`;
  if (without.length) {
    h += `<div class="later"><span class="muted small">Noch ohne Themen:</span>${without.map(({ sid, sj }) => `<a class="mini" href="#/fach/${sid}" style="--c:${colorVar(sid)}"><span aria-hidden="true">${subjEmoji(sid)}</span> ${esc(sj.name)}</a>`).join('')}</div>`;
  }

  h += `<p class="row" style="margin-top:26px"><a class="b ghost sm" href="#/start">Fächer oder Kurse ändern</a></p>`;
  app.innerHTML = h;
  app.onclick = e => {
    const ac = e.target.closest('[data-askc]');
    if (ac) {
      const sid = ac.dataset.s, cid = ac.dataset.askc;
      S.profile.courses[sid] = cid;
      // Klausuren aus dem alten Kurs gehören jetzt zum gewählten
      (S.exams || []).forEach(x => { if (x.sid === sid && !course(x.cid)) x.cid = cid; });
      save();
      toast(`Gespeichert: ${course(cid)?.name || 'Kurs'}`);
      home(app);
      return;
    }
    if (e.target.closest('[data-act="upload"]')) openUpload({});
    if (e.target.closest('[data-act="lthide"]')) { S.ltHintOff = true; save(); e.target.closest('.lthint')?.remove(); }
    if (e.target.closest('[data-act="insthide"]')) { S.installHintOff = true; save(); e.target.closest('.insthint')?.remove(); }
  };
  showNews(app.querySelector('#news'));
}

// Was die anderen in deinen Kursen hochgeladen haben (letzte 30 Tage)
let seenAtLoad = null;
async function showNews(box) {
  if (!box || !hasKey()) return;
  const S = state(), p = S.profile;
  const cs = p.subjects.map(sid => p.courses[sid]).filter(Boolean);
  if (!cs.length) return;
  let items;
  try { items = cleanDeep(await api('/api/news?courses=' + encodeURIComponent(cs.join(',')), null, { timeout: 8000 })).items; } catch (e) { return; }
  if (!items.length || !box.isConnected) return;
  if (seenAtLoad == null) seenAtLoad = S.newsSeen || 0; // „neu“ bleibt sichtbar, bis die App neu geöffnet wird
  const seen = seenAtLoad;
  const sidOf = cid => { const c = courses().find(x => x.id === cid); return c ? c.subject : null; };
  const ago = ts => { const d = Math.floor((Date.now() - ts) / 864e5); return d <= 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`; };
  const what = { topic: ['🆕', 'Neues Thema'], extra: ['➕', 'Neuer Abschnitt'], material: ['📄', 'Material für die KI'] };
  const unseen = items.filter(x => x.created > seen).length;
  box.innerHTML = `<section class="panel news"><div class="subhead" style="margin:0 0 8px"><h2 class="subtitle" style="margin:0">📣 Neu von deiner Klasse${unseen ? ` <span class="tag new">${unseen} neu</span>` : ''}</h2></div>
    <ul class="newslist">${items.slice(0, 5).map(x => {
      const sid = sidOf(x.course), tm = x.topic && topicMeta(x.topic);
      const href = tm ? `#/thema/${x.topic}` : sid ? `#/fach/${sid}` : '#/';
      const [ic, label] = what[x.kind] || what.material;
      return `<li><a href="${href}" style="--c:${colorVar(sid || '')}" class="${x.created > seen ? 'unseen' : ''}"><span class="ni" aria-hidden="true">${ic}</span>
        <span><b>${esc(x.title)}</b><small>${label}${tm && x.kind !== 'topic' ? ' in „' + esc(tm.title) + '“' : ''} · ${sid ? subjEmoji(sid) + ' ' + esc(subject(sid)?.name || '') + ' · ' : ''}von ${esc(x.author || 'jemandem')} · ${ago(x.created)}</small></span><span class="go" aria-hidden="true">›</span></a></li>`;
    }).join('')}</ul></section>`;
  S.newsSeen = Math.max(seen, ...items.map(x => x.created)); save();
}
