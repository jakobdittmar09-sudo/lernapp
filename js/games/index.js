// Spiele-Rahmen: Auswahl, Ergebnis, Bestenliste (vorerst nur auf diesem Gerät)
import { topic, topicMeta, course, subject, colorVar, gameContent } from '../data.js';
import { saveGame, gameScores, state, pref, setPref } from '../store.js';
import { esc, onLeave, renderMath } from '../ui.js';
import { api, hasKey, hello } from '../api.js';
import * as memory from './memory.js';
import * as sort from './sort.js';
import * as whack from './whack.js';
import * as hangman from './hangman.js';
import * as quiz from './quiz.js';

const ic = d => `<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true">${d}</svg>`;

export const GAMES = [
  { id: 'memory', name: 'Memory', desc: 'Begriff und Erklärung als Paar finden', icon: ic('<rect x="3" y="3" width="7" height="9" rx="1.5"/><rect x="14" y="3" width="7" height="9" rx="1.5"/><rect x="3" y="14" width="7" height="7" rx="1.5"/><rect x="14" y="14" width="7" height="7" rx="1.5"/>'), mod: memory,
    available: gc => gc.pairs.length >= 4 || 'Zu wenig Begriffspaare' },
  { id: 'sortieren', name: 'Gruppen sortieren', desc: 'Jeden Begriff in die richtige Gruppe', icon: ic('<path d="M4 6h16M4 12h10M4 18h6"/><path d="M17 15l3 3-3 3"/>'), mod: sort,
    available: gc => gc.groups.some(g => g.items.length >= 4) || 'Keine Gruppen zum Sortieren' },
  { id: 'maulwurf', name: 'Maulwurf hauen', desc: 'Nur die richtigen Begriffe treffen', icon: ic('<circle cx="12" cy="11" r="6"/><path d="M3 21h18"/><circle cx="10" cy="10" r=".6"/><circle cx="14" cy="10" r=".6"/>'), mod: whack,
    available: gc => whack.usable(gc) || 'Keine passenden Gruppen' },
  { id: 'galgen', name: 'Galgenmännchen', desc: 'Fachbegriff Buchstabe für Buchstabe erraten', icon: ic('<path d="M4 21h10M7 21V3h8v3"/><circle cx="15" cy="9" r="2.5"/><path d="M15 11.5V16M13 14h4"/>'), mod: hangman,
    available: gc => gc.terms.length >= 3 || 'Zu wenig Fachbegriffe' },
  { id: 'quiz', name: 'Quiz-Show', desc: '10 Fragen gegen die Zeit', icon: ic('<circle cx="12" cy="13" r="8"/><path d="M12 9v4l2 2M10 2h4"/>'), mod: quiz,
    available: gc => gc.questions.length >= 4 || 'Zu wenig Fragen' }
];

export async function gameView(app, gid, tid, scope = 'all') {
  const g = GAMES.find(x => x.id === gid);
  const t = await topic(tid);
  const meta = topicMeta(tid), c = course(meta.course), s = subject(c.subject);
  if (!g) { location.replace(`#/thema/${tid}/spiele`); return; }
  const part = t.parts.find(p => p.id === scope);
  const gc = gameContent(t, scope);
  const key = `${gid}|${tid}|${scope}`;
  const back = `#/thema/${tid}/spiele${scope !== 'all' ? '/' + scope : ''}`;

  app.innerHTML = `<div style="--c:${colorVar(s.id)}"><div class="crumbs"><a href="#/">Start</a> › <a href="#/fach/${s.id}">${esc(s.name)}</a> › <a href="${back}">${esc(t.title)}</a></div>
    <div class="ghead"><div><h1 style="font-size:clamp(24px,4vw,32px)">${g.name}</h1><span class="muted small">${esc(part ? part.title : 'Alle Abschnitte')}</span></div><a class="b sm" href="${back}">Andere Spiele</a></div>
    <div id="groot"></div><div id="lbroot"></div></div>`;
  const root = app.querySelector('#groot');
  let week = true;
  const online = hasKey() && (await hello()).ok;
  const q = `game=${gid}&topic=${encodeURIComponent(tid)}&scope=${encodeURIComponent(scope)}`;

  // Bestenliste: online die ganze Klasse (pro Person das beste Ergebnis), sonst nur dieses Gerät
  async function board(mine) {
    const box = app.querySelector('#lbroot');
    let list, cls = false, note = 'Nur deine Runden auf diesem Gerät. Mit dem Klassen-Passwort siehst du hier deine Klasse.';
    if (online) {
      try {
        list = (await api(`/api/scores?${q}&range=${week ? 'week' : 'all'}`, null, { timeout: 8000 })).list;
        cls = true; note = 'Alle, die mitmachen, pro Person das beste Ergebnis. Die Woche startet jeden Montag neu.';
        const own = gameScores(key)[0];
        if (pref('board') === false) note += ` Du machst nicht mit.${own ? ` Dein bestes Ergebnis auf diesem Gerät: ${own.score.toLocaleString('de-DE')}.` : ''} Ändern kannst du das im <a href="#/profil">Profil</a>.`;
      } catch (e) { note = 'Gerade offline: nur deine Runden auf diesem Gerät.'; }
    }
    if (!list) list = gameScores(key, week).slice(0, 10).map(e => ({ ...e, me: mine && e.at === mine.at }));
    if (!box.isConnected) return;
    const medal = i => ['🥇', '🥈', '🥉'][i] || `${i + 1}.`;
    box.innerHTML = `<section class="panel"><div class="row" style="margin:0;justify-content:space-between"><h2 class="t3">🏆 Bestenliste${cls ? ' der Klasse' : ''}</h2>
      <div class="seg" role="group" aria-label="Zeitraum"><button data-week="1" aria-pressed="${week}">Diese Woche</button><button data-week="0" aria-pressed="${!week}">Allzeit</button></div></div>
      ${list.length ? `<table class="lb"><thead><tr><th>Platz</th><th>Name</th><th class="r">Punkte</th><th class="r">Datum</th></tr></thead><tbody>${list.map((e, i) => `<tr class="${e.me ? 'me' : ''}"><td style="width:40px">${medal(i)}</td><td>${esc(e.nick)}${e.me && cls ? ' <span class="muted small">(du)</span>' : ''}</td><td style="text-align:right;font-variant-numeric:tabular-nums">${Number(e.score).toLocaleString('de-DE')}</td><td class="muted small" style="text-align:right">${new Date(e.at).toLocaleDateString('de-DE')}</td></tr>`).join('')}</tbody></table>` : `<p class="muted">${week ? 'Diese Woche gibt es noch keine Ergebnisse.' : 'Noch keine Ergebnisse.'}</p>`}
      <p class="muted small" style="margin:8px 0 0">${note}</p></section>`;
  }
  let lastMine = null;
  app.onclick = e => {
    const w = e.target.closest('[data-week]');
    if (w) { week = w.dataset.week === '1'; board(lastMine); return; }
    if (e.target.closest('[data-act="again"]')) { start(); return; }
    // Bestenliste: einmal fragen, ob man mitmachen will (gilt dann für alle Spiele, im Profil änderbar)
    const bq = e.target.closest('[data-board]');
    if (bq) {
      const yes = bq.dataset.board === '1';
      setPref('board', yes);
      root.querySelector('.bask')?.remove();
      (async () => { if (yes && lastMine) await post(lastMine.score); board(lastMine); })();
      return;
    }
    if (handler) handler(e);
  };

  const post = score => api('/api/score', { game: gid, topic: tid, scope, nick: state().profile?.nick || 'Anonym', score }).catch(() => {});
  let handler = null, stop = null;
  function start() {
    if (stop) stop();
    root.innerHTML = '';
    const r = g.mod.start(root, gc, async (score, line) => {
      lastMine = saveGame(key, score);
      const best = gameScores(key)[0];
      root.innerHTML = `<div class="panel result"><div class="muted">Deine Punkte</div><div class="big">${score.toLocaleString('de-DE')}</div>
        <p>${line || ''}${best && best.at === lastMine.at ? ' <b>Neue Bestleistung!</b>' : ''}</p>
        <div class="row" style="justify-content:center"><button class="b pri" data-act="again">Nochmal spielen</button><a class="b" href="${back}">Anderes Spiel</a></div>
        ${online && pref('board') === undefined ? `<div class="bask"><p><b>In die Bestenliste der Klasse eintragen?</b><br><span class="muted small">Die Klasse sieht dann deinen Spitznamen „${esc(state().profile?.nick || 'Anonym')}“ und deine Punkte, auch bei den nächsten Runden. Du kannst das jederzeit im Profil ändern.</span></p>
        <div class="row"><button type="button" class="b" data-board="1">Ja, mitmachen</button><button type="button" class="b" data-board="0">Nein, nur für mich</button></div></div>` : ''}</div>`;
      if (online && pref('board')) await post(score);
      board(lastMine);
    });
    handler = r.onClick || null;
    stop = r.stop || null;
    renderMath(root);
  }
  onLeave(() => { if (stop) stop(); });
  start();
  board(null);
}
