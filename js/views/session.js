// Lern-Session für zwischendurch: ca. 15–20 Minuten.
// Fällige Karteikarten zuerst, dazu Operatoren und ein paar kurze Aufgaben aus Abschnitten, die schwerfallen.
// Die Session wird gespeichert: Pause machen, App schließen, später weitermachen.
import { loadMyTopics } from './home.js';
import { subject, colorVar, subjEmoji, normTask } from '../data.js';
import { state, save, cardState, rateCard, mastery, isDone, wrongKeys, genTasks, openSession } from '../store.js';
import { esc, shuffle, renderMath, onLeave, plain, ask, toast } from '../ui.js';
import { createTaskList } from './blocks.js';
import { setChatCtx } from '../chat.js';
import { LISTS, listKey, afbLabel } from '../operators.js';

const TARGET = 17 * 60;               // Ziel: ca. 17 Minuten
const SEC = { c: 25, o: 20, t: 75 };  // geschätzte Sekunden pro Karte / Operator-Karte / Aufgabe
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const mins = s => Math.max(1, Math.round(s / 60));

// Alles, was in eine Session kommen kann
async function pool(sid) {
  const mine = (await loadMyTopics()).filter(x => !sid || x.sid === sid);
  const cards = [], tasks = [];
  const wrong = new Set(wrongKeys());
  for (const { sid: s, t } of mine) for (const p of t.parts) {
    const m = mastery(p.pk);
    const where = `${subject(s)?.name || ''} · ${t.title} › ${p.short || p.title}`;
    p.cards.forEach(k => cards.push({ t: 'c', id: k.id, f: k.f, b: k.b, pk: k.pk, sid: s, where, m }));
    if (p.exam) continue; // Probeklausuren nicht zerstückeln
    [...p.tasks, ...genTasks(p.pk).map((x, i) => normTask(x, i, p.pk))]
      .filter(x => x.kind !== 'write' && plain(x.prompt).length < 420 && (x.kind !== 'checks' || x.checks.length <= 2))
      .forEach(x => tasks.push({ t: 't', id: x.key, task: x, pk: p.pk, sid: s, where, m, wrong: wrong.has(x.key), done: isDone(x.key) }));
  }
  // Operatoren der Fächer, die in der Session vorkommen
  const keys = [...new Set(mine.map(x => listKey(x.sid, subject(x.sid)?.name)))];
  keys.forEach(k => LISTS[k].ops.forEach(e => cards.push({
    t: 'o', id: `op/${k}/${e.o[0]}`, pk: 'op/' + k, sid: null, where: 'Operatoren · ' + LISTS[k].name,
    f: `Was verlangt der Operator <b>„${esc(cap(e.o[0]))}“</b>?`, b: esc(e.d) + (e.afb ? ` <span class="pf">${esc(afbLabel(e.afb))}</span>` : '')
  })));
  return { mine, cards, tasks };
}

// Session zusammenstellen
function build(P, cardsOnly) {
  const now = Date.now(), st = x => cardState(x.id);
  const due = P.cards.filter(x => st(x).box > 0 && st(x).due <= now).sort((a, b) => st(a).due - st(b).due);
  const newOps = shuffle(P.cards.filter(x => x.t === 'o' && !st(x).box)).slice(0, cardsOnly ? 5 : 3);
  const last = state().last?.tid;
  // Neue Karten: abwechselnd aus allen Fächern, das zuletzt geöffnete Thema zuerst, schwache Abschnitte vor
  const groups = {};
  P.cards.filter(x => x.t === 'c' && !st(x).box)
    .sort((a, b) => ((b.pk.startsWith(last + '/')) - (a.pk.startsWith(last + '/'))) || ((a.m ?? 50) - (b.m ?? 50)))
    .forEach(x => (groups[x.sid] ||= []).push(x));
  const fresh = [], gl = Object.values(groups);
  for (let k = 0; gl.some(g => g.length); k++) { const g = gl[k % gl.length]; if (g.length) fresh.push(g.shift()); }
  const later = P.cards.filter(x => st(x).box > 0 && st(x).due > now).sort((a, b) => st(a).due - st(b).due);
  const tg = {};
  if (!cardsOnly) [...P.tasks].sort((a, b) => (b.wrong - a.wrong) || (a.done - b.done) || ((a.m ?? 50) - (b.m ?? 50)) || (Math.random() - 0.5))
    .forEach(x => (tg[x.sid] ||= []).push(x));
  const tasks = [], tgl = Object.values(tg);
  for (let k = 0; tasks.length < 6 && tgl.some(g => g.length); k++) { const g = tgl[k % tgl.length]; if (g.length) tasks.push(g.shift()); }

  let budget = TARGET - tasks.reduce((s, x) => s + SEC.t, 0);
  const cards = [];
  for (const x of [...due, ...newOps, ...fresh.slice(0, cardsOnly ? 45 : 30), ...later]) {
    if (budget <= 0) break;
    if (cards.some(y => y.id === x.id)) continue;
    cards.push(x); budget -= SEC[x.t];
  }
  // Mischen und alle paar Karten eine Aufgabe einstreuen
  const mixed = shuffle(cards), items = [];
  const every = tasks.length ? Math.max(2, Math.floor(mixed.length / (tasks.length + 1))) : Infinity;
  let ti = 0;
  mixed.forEach((c, i) => { items.push(c); if ((i + 1) % every === 0 && ti < tasks.length) items.push(tasks[ti++]); });
  while (ti < tasks.length) items.push(tasks[ti++]);
  return items;
}
const estimate = items => items.reduce((s, x) => s + SEC[x.t], 0);

export async function sessionView(app, sid) {
  // #/session/weiter: angefangene Session direkt fortsetzen (Reiter „Weiter“ unten)
  const resumeNow = sid === 'weiter' && !!openSession();
  if (sid === 'weiter') sid = openSession()?.sid || null;
  if (sid && !subject(sid)) sid = null;
  const S = state();
  const navChanged = () => window.dispatchEvent(new CustomEvent('lernapp:nav'));
  const P = await pool(sid);
  const byId = Object.fromEntries([...P.cards, ...P.tasks].map(x => [x.id, x]));
  setChatCtx({ subject: sid ? subject(sid).name : '', label: 'Lern-Session' });
  let timer = null;
  onLeave(() => { clearInterval(timer); save(); });

  // ---------- Startseite der Session ----------
  function startScreen() {
    const open = !!openSession();
    const subs = [...new Set((P.mine.length ? P.mine : []).map(x => x.sid))];
    const allSubs = [...new Set(state().profile.subjects)].filter(x => subject(x));
    let cardsOnly = false;
    const preview = () => {
      const it = build(P, cardsOnly), sec = estimate(it);
      const nc = it.filter(x => x.t !== 't').length, nt = it.filter(x => x.t === 't').length;
      return it.length
        ? `<b>${nc} Karten${nt ? ` und ${nt} Aufgaben` : ''}</b> · etwa ${mins(sec)} Minuten${sec < 12 * 60 ? '<br><span class="muted small">Für eine volle Session fehlt noch Stoff. Mehr gibt es, wenn deine Klasse Material hochlädt oder du bei einem Abschnitt KI-Aufgaben erstellst.</span>' : ''}`
        : 'Hier gibt es noch keinen Stoff. Wähle ein anderes Fach oder lade Material hoch.';
    };
    app.innerHTML = `<div class="crumbs"><a href="#/">Start</a> › Lern-Session</div>
      <div class="banner"><span class="emo big" aria-hidden="true">⏱️</span><div class="banner-b"><h1>Lern-Session</h1>
      <p class="muted" style="margin:4px 0 0">15–20 Minuten für zwischendurch. Fällige Karten kommen zuerst, dazu Operatoren und kurze Aufgaben aus Abschnitten, die dir noch schwerfallen.</p></div></div>
      ${open ? `<div class="panel sess-resume"><div><b>Du hast eine Session angefangen</b><small>${S.session.i} von ${S.session.items.length} erledigt · ${mins(S.session.elapsed / 1000)} Min.</small></div><button class="b pri" data-s="resume">Weitermachen</button></div>` : ''}
      <div class="panel">
        <h2 class="t3" style="margin-top:0">Welches Fach?</h2>
        <div class="chips">${[['', 'Alle meine Fächer'], ...allSubs.map(x => [x, subjEmoji(x) + ' ' + subject(x).name])].map(([id, n]) => `<a class="chip${(sid || '') === id ? ' on' : ''}${id && !subs.includes(id) ? ' off' : ''}" href="#/session${id ? '/' + id : ''}">${esc(n)}</a>`).join('')}</div>
        <h2 class="t3">Wie?</h2>
        <div class="seg" role="radiogroup"><button type="button" role="radio" aria-pressed="true" data-s="mix">Karten + kurze Aufgaben</button><button type="button" role="radio" aria-pressed="false" data-s="cards">Nur Karteikarten</button></div>
        <p id="sprev" style="margin:14px 0">${preview()}</p>
        <button class="b pri big" data-s="go">Session starten</button>
      </div>`;
    app.onclick = e => {
      const a = e.target.closest('[data-s]')?.dataset.s;
      if (a === 'mix' || a === 'cards') {
        cardsOnly = a === 'cards';
        app.querySelectorAll('[data-s="mix"],[data-s="cards"]').forEach(b => b.setAttribute('aria-pressed', String(b.dataset.s === a)));
        app.querySelector('#sprev').innerHTML = preview();
      } else if (a === 'go') {
        const it = build(P, cardsOnly);
        if (!it.length) return;
        S.session = { sid: sid || '', cardsOnly, items: it.map(x => ({ t: x.t, id: x.id })), i: 0, elapsed: 0, started: Date.now(), r: { k2: 0, k1: 0, k0: 0, ok: 0, skip: 0 }, miss: [] };
        save(); run(); navChanged();
      } else if (a === 'resume') run();
    };
  }

  // ---------- Session läuft ----------
  function run() {
    const ss = S.session;
    let paused = false, solved = false;
    const items = ss.items.map(x => byId[x.id]).filter(Boolean);
    if (items.length !== ss.items.length) { ss.items = items.map(x => ({ t: x.t, id: x.id })); ss.i = Math.min(ss.i, items.length); }
    let t0 = Date.now();
    const tickTime = () => { if (!paused && !document.hidden) { ss.elapsed += Date.now() - t0; } t0 = Date.now(); };
    const est = estimate(items);
    const bar = () => {
      const sec = ss.elapsed / 1000, done = ss.i;
      return `<div class="sessbar"><div class="sb-t"><span>⏱ ${mins(sec)} / ~${mins(est)} Min.</span><span>${done} / ${items.length}</span></div>
        <div class="sb-p"><i style="width:${Math.min(100, done / items.length * 100).toFixed(1)}%"></i></div>
        <div class="sb-b"><button class="b sm" data-s="pause">${paused ? 'Weiter' : 'Pause'}</button><button class="b sm" data-s="leave" title="Speichern und verlassen, später weitermachen">💾 Später weiter</button><button class="b sm ghost" data-s="end">Beenden</button></div></div>`;
    };
    clearInterval(timer);
    timer = setInterval(() => { tickTime(); const t = app.querySelector('.sb-t span'); if (t) t.textContent = `⏱ ${mins(ss.elapsed / 1000)} / ~${mins(est)} Min.`; if (Date.now() % 10000 < 1000) save(); }, 1000);

    let tl = null;
    const draw = () => {
      tickTime(); save();
      if (ss.i >= items.length) return summary();
      const x = items[ss.i];
      solved = false;
      let body;
      const head = `<p class="sess-where" style="--c:${colorVar(x.sid || '')}">${x.t === 't' ? '✏️ Kurze Aufgabe' : x.t === 'o' ? '🎯 Operator' : '🗂️ Karteikarte'} · ${esc(x.where)}</p>`;
      if (x.t === 't') {
        tl = createTaskList([x.task], { easy: (x.m ?? 60) < 45 });
        body = `${tl.html()}<div class="row sess-next"><button class="b" data-s="skip">Überspringen</button></div>`;
      } else {
        tl = null;
        body = `<div class="fc-wrap"><button class="fc" type="button" data-s="flip" aria-label="Karte umdrehen"><div class="fc-in"><div class="fc-side"><small>${x.t === 'o' ? 'Operator' : 'Frage'}</small><div>${x.f}</div></div><div class="fc-side fc-back"><small>Antwort</small><div>${x.b}</div></div></div></button>
          <p class="muted small" style="text-align:center;margin:8px 0 0">Erst selbst überlegen, dann antippen zum Umdrehen.</p>
          <div class="fc-rate" hidden><button class="b no" data-r="0">Wusste ich nicht</button><button class="b mid" data-r="1">Unsicher</button><button class="b yes" data-r="2">Wusste ich</button></div></div>`;
      }
      app.innerHTML = `<div style="--c:${colorVar(x.sid || '')}">${bar()}${paused ? `<div class="panel emptyst"><span class="emo big" aria-hidden="true">☕</span><h2 class="t3">Pause</h2><p class="muted">Die Zeit läuft gerade nicht. Du kannst die App auch schließen und später weitermachen.</p><button class="b pri" data-s="pause">Weiter</button></div>` : head + body}</div>`;
      app.querySelector('article.task')?.classList.remove('done');
      renderMath(app);
    };
    const next = () => { ss.i++; draw(); window.scrollTo(0, 0); };
    // Aufgabe gelöst? (die Aufgaben melden das über dieses Ereignis)
    const onProg = () => {
      const x = items[ss.i];
      if (!x || x.t !== 't' || solved) return;
      if (!app.querySelector('article.task.done')) return; // Ereignis kam von einer Karte davor
      solved = true; ss.r.ok++;
      const nx = app.querySelector('.sess-next');
      if (nx) nx.innerHTML = `<button class="b pri" data-s="next">Weiter →</button>`;
    };
    window.addEventListener('lernapp:progress', onProg);
    // Seite verlassen (Pfeil, Menü, „Später weiter“): alles bleibt gespeichert, die Session lässt sich fortsetzen
    onLeave(() => {
      clearInterval(timer); window.removeEventListener('lernapp:progress', onProg); tickTime(); save();
      if (!ss.end && ss.i < items.length) toast(`💾 Session gespeichert (${ss.i} von ${items.length}). Über „Weiter“ unten machst du später weiter.`);
    });

    app.onclick = e => {
      if (tl && tl.onClick(e)) return;
      const r = e.target.closest('[data-r]');
      const a = e.target.closest('[data-s]')?.dataset.s;
      const x = items[ss.i];
      if (a === 'flip') { const fc = app.querySelector('.fc'); fc.classList.toggle('flip'); app.querySelector('.fc-rate').hidden = false; }
      else if (r && x && x.t !== 't') {
        const v = +r.dataset.r;
        rateCard(x.pk, x.id, v); ss.r['k' + v]++;
        if (v < 2 && !ss.miss.includes(x.pk)) ss.miss.push(x.pk);
        next();
      } else if (a === 'skip') { ss.r.skip++; if (!ss.miss.includes(x.pk)) ss.miss.push(x.pk); next(); }
      else if (a === 'next') next();
      else if (a === 'pause') { tickTime(); paused = !paused; draw(); }
      else if (a === 'leave') location.hash = '#/';
      else if (a === 'end') {
        if (ss.i === 0) summary();
        else ask('Was du bis jetzt gemacht hast, zählt trotzdem.', { title: 'Session beenden?', ok: 'Beenden', cancel: 'Weitermachen', emoji: '⏱️' })
          .then(yes => { if (yes && !ss.end && location.hash.startsWith('#/session')) summary(); });
      }
    };
    app.onkeydown = e => {
      const x = items[ss.i];
      if (!x || x.t === 't' || paused || e.target.closest('input,textarea,select')) return;
      if (e.key === ' ' || e.key === 'Enter') { if (document.activeElement?.classList.contains('fc')) return; e.preventDefault(); app.querySelector('[data-s="flip"]')?.click(); }
      if (['1', '2', '3'].includes(e.key) && !app.querySelector('.fc-rate').hidden) app.querySelector(`[data-r="${+e.key - 1}"]`)?.click();
    };
    draw();
  }

  // ---------- Zusammenfassung ----------
  function summary() {
    clearInterval(timer);
    const ss = S.session;
    ss.end = Date.now(); save(); navChanged();
    app.onkeydown = null;
    const r = ss.r, k = r.k0 + r.k1 + r.k2, nt = ss.items.filter(x => x.t === 't').length;
    const miss = ss.miss.filter(pk => !pk.startsWith('op/')).slice(0, 5);
    const all = P.mine.flatMap(x => x.t.parts.map(p => ({ p, t: x.t, sid: x.sid })));
    app.innerHTML = `<div class="crumbs"><a href="#/">Start</a> › Lern-Session</div>
      <div class="panel emptyst"><span class="emo big" aria-hidden="true">${ss.i >= ss.items.length ? '🎉' : '👍'}</span><h2 style="margin:6px 0">${ss.i >= ss.items.length ? 'Session geschafft!' : 'Session beendet'}</h2>
      <p class="muted">${mins(ss.elapsed / 1000)} ${mins(ss.elapsed / 1000) === 1 ? 'Minute' : 'Minuten'} gelernt · ${ss.i} von ${ss.items.length} Schritten</p>
      <div class="sess-sum">${k ? `<div><b>${r.k2}</b><small>Karten gewusst</small></div><div><b>${r.k1}</b><small>unsicher</small></div><div><b>${r.k0}</b><small>nicht gewusst</small></div>` : ''}${nt ? `<div><b>${r.ok}/${nt}</b><small>Aufgaben gelöst</small></div>` : ''}</div></div>
      ${miss.length ? `<h2 class="subtitle">Schau dir das nochmal an</h2><div class="reps">${miss.map(pk => { const f = all.find(y => y.p.pk === pk); return f ? `<a class="rep" href="#/thema/${f.t.id}/lernen/${f.p.id}" style="--c:${colorVar(f.sid)}"><span class="rep-i" aria-hidden="true">📖</span><span><b>${esc(f.p.title)}</b><small>${esc(f.t.title)}</small></span></a>` : ''; }).join('')}</div>` : ''}
      ${ss.miss.some(pk => pk.startsWith('op/')) ? `<p class="muted small">Bei manchen Operatoren warst du unsicher. Die kommen in der nächsten Session wieder.</p>` : ''}
      <div class="row" style="margin-top:18px"><button class="b pri" data-s="again">Noch eine Session</button><a class="b" href="#/">Zur Startseite</a></div>`;
    app.onclick = e => { if (e.target.closest('[data-s="again"]')) { delete S.session; save(); startScreen(); } };
  }

  if (resumeNow) run(); else startScreen();
}
