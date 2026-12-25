// Profil: Spitzname, Fächer, Kurse ändern; Fortschritt sichern oder löschen
import { subject, course, colorVar, subjEmoji } from '../data.js';
import { state, exportData, importData, resetAll, setProfile, GOALS, goal, PAUSES, pref, setPref } from '../store.js';
import { esc, toast, ask } from '../ui.js';
import { ensureKey, hasKey, hello } from '../api.js';
import { abiLine, abiInfoUrl } from '../abi.js';
import { learnProfile, typeOf } from '../learn.js';
import { installHtml } from '../install.js';
import { THEMES, theme, setTheme, applyTheme } from '../theme.js';

function learnPanel() {
  const l = learnProfile(), ts = (l?.types || []).map(typeOf).filter(Boolean);
  return `<section class="panel"><h2 class="t3">🧠 Dein Lerntyp</h2>
    ${ts.length ? `<div class="ltchips">${ts.map(t => `<span class="ltchip">${t.emo} ${esc(t.name)}</span>`).join('')}</div>` : `<p class="muted">${l ? 'Kein Lerntyp ausgewählt.' : 'Noch nicht festgelegt.'} Sag der App, wie du am besten lernst, dann passen sich Erklärungen und KI-Aufgaben an.</p>`}
    ${l?.note ? `<p class="lt-quote">„${esc(l.note)}“</p>` : ''}
    <div class="row"><a class="b${ts.length || l?.note ? '' : ' pri'}" href="#/lerntyp">${ts.length || l?.note ? 'Lerntyp ändern' : 'Lerntyp festlegen'}</a></div></section>`;
}

export async function profileView(app) {
  const p = state().profile;
  const h = await hello();
  const srvLine = !h.ok ? 'Der Server ist gerade nicht erreichbar. Alles Eingebaute funktioniert trotzdem.'
    : hasKey() ? `✅ Freigeschaltet: KI${h.ai ? '' : ' (noch nicht eingerichtet)'}, Themen der Klasse${h.youtube ? ', Videosuche' : ''} und Bestenliste der Klasse.`
      : 'Noch nicht freigeschaltet. Mit dem Klassen-Passwort bekommst du die KI, die Themen deiner Klasse und die gemeinsame Bestenliste.';
  app.innerHTML = `<div class="pagehead"><h1>Profil</h1><p>Spitzname: <b>${esc(p.nick)}</b></p></div>${installHtml()}
  <section class="panel"><h2 class="t3">🔑 Klasse</h2><p class="muted">${srvLine}</p>
    ${h.ok ? `<div class="row"><button class="b${hasKey() ? '' : ' pri'}" data-act="key">${hasKey() ? 'Anderes Passwort eingeben' : 'Klassen-Passwort eingeben'}</button></div>` : ''}</section>
  <section class="panel"><h2 class="t3">🌙 Aussehen</h2>
    <p class="muted">„Automatisch“ richtet sich nach deinem Gerät.</p>
    <div class="seg" role="group" aria-label="Aussehen">${THEMES.map(([id, emo, name]) => `<button type="button" data-theme="${id}" aria-pressed="${theme() === id}"><span aria-hidden="true">${emo}</span> ${name}</button>`).join('')}</div></section>
  <section class="panel"><h2 class="t3">📱 Widget</h2>
    <p class="muted">Deine nächsten Tests und Klausuren und die Zeit bis zum Abi direkt auf dem Home-Bildschirm.</p>
    <div class="row"><a class="b" href="#/widget">Widget einrichten</a></div></section>
  ${learnPanel()}
  <section class="panel"><h2 class="t3">🎯 Ziel und Motivation</h2>
    <p class="muted">Wie viele Lernschritte willst du pro Tag schaffen? Jede gelöste Aufgabe, jede Karteikarte und jedes Spiel zählt.</p>
    <div class="seg" role="group" aria-label="Tagesziel">${GOALS.map(n => `<button type="button" data-goal="${n}" aria-pressed="${goal() === n}">${n}<span class="sm-hide"> am Tag</span></button>`).join('')}</div>
    <div class="tgls">
      <label class="tgl"><input type="checkbox" data-pref="streak" ${pref('streak') ? 'checked' : ''}><span><b>Serie anzeigen 🔥</b><small>Zählt Tage mit geschafftem Ziel. ${PAUSES} freie Tage pro Woche sind okay.</small></span></label>
      <label class="tgl"><input type="checkbox" data-pref="fx" ${pref('fx') ? 'checked' : ''}><span><b>Kurze Animation bei Meilensteinen</b><small>Zum Beispiel nach 7 oder 30 Lerntagen.</small></span></label>
      <label class="tgl"><input type="checkbox" data-pref="board" ${pref('board') ? 'checked' : ''}><span><b>Bei den Bestenlisten der Klasse mitmachen</b><small>Die Klasse sieht deinen Spitznamen und deine Punkte in den Spielen. Alte Einträge bleiben stehen, wenn du es ausschaltest.</small></span></label>
    </div></section>
  <section class="panel"><h2 class="t3">🎓 Abitur</h2>
    <p class="muted">${p.abi ? esc(abiLine()) + '. ' : ''}Je näher das Abi rückt, desto mehr Aufgaben im Stil der Abiturprüfung mischt die KI dazu. <a href="${esc(abiInfoUrl())}" target="_blank" rel="noopener">Prüfungsschwerpunkte ${p.abi || ''} (Bildungsserver Berlin-Brandenburg)</a></p>
    <label class="small">Abi-Jahr <select class="in-txt sm" id="abiy"><option value="">nicht festgelegt</option>${[0, 1, 2, 3].map(i => new Date().getFullYear() + i).map(v => `<option ${v === p.abi ? 'selected' : ''}>${v}</option>`).join('')}</select></label></section>
  <section class="panel"><h2 class="t3">Fächer und Kurse</h2>
    ${p.subjects.map(sid => { const s = subject(sid), c = course(p.courses[sid]); return s ? `<div class="mrow" style="--c:${colorVar(sid)}"><span class="name"><span aria-hidden="true" style="margin-right:8px">${subjEmoji(sid)}</span>${esc(s.name)}</span><span class="muted cname">${esc(c?.name || '–')}</span>${c ? `<span class="lvl ${c.level}">${c.level}</span>` : ''}</div>` : ''; }).join('')}
    <div class="row"><a class="b pri" href="#/start">Spitzname, Fächer oder Kurse ändern</a></div></section>
  <section class="panel"><h2 class="t3">Fortschritt sichern</h2>
    <p class="muted">Dein Fortschritt liegt nur in diesem Browser. Mit einer Sicherungsdatei kannst du ihn auf ein anderes Gerät mitnehmen.</p>
    <div class="row"><button class="b" data-act="export">Sicherung herunterladen</button><label class="b">Sicherung laden<input type="file" accept=".json,application/json" id="imp" hidden></label></div></section>
  <section class="panel"><h2 class="t3">Alles zurücksetzen</h2><p class="muted">Löscht Profil, Fortschritt, Statistik und Spielergebnisse auf diesem Gerät.</p>
    <div class="row"><button class="b" data-act="reset" style="color:var(--red);border-color:var(--red)">Alles löschen</button></div></section>`;

  app.onclick = async e => {
    if (e.target.closest('[data-act="key"]')) {
      const old = state().key;
      state().key = null;
      if (await ensureKey()) { toast('Freigeschaltet!'); profileView(app); } else state().key = old;
      return;
    }
    const gb = e.target.closest('[data-goal]');
    if (gb) {
      setProfile({ ...state().profile, goal: +gb.dataset.goal });
      app.querySelectorAll('[data-goal]').forEach(b => b.setAttribute('aria-pressed', b === gb));
      window.dispatchEvent(new CustomEvent('lernapp:progress'));
      toast(`Tagesziel: ${gb.dataset.goal} Lernschritte am Tag`);
      return;
    }
    const tb = e.target.closest('[data-theme]');
    if (tb) {
      setTheme(tb.dataset.theme);
      app.querySelectorAll('[data-theme]').forEach(b => b.setAttribute('aria-pressed', b === tb));
      return;
    }
    if (e.target.closest('[data-act="export"]')) {
      const blob = new Blob([exportData()], { type: 'application/json' });
      const a = document.createElement('a');
      a.href = URL.createObjectURL(blob); a.download = `lernapp-sicherung-${new Date().toISOString().slice(0, 10)}.json`;
      a.click(); setTimeout(() => URL.revokeObjectURL(a.href), 1000);
    }
    const r = e.target.closest('[data-act="reset"]');
    if (r) {
      ask('Profil, Fortschritt, Statistik und Spielergebnisse auf diesem Gerät werden gelöscht. Das lässt sich nicht rückgängig machen.', { title: 'Wirklich alles löschen?', ok: 'Alles löschen', danger: true, emoji: '⚠️' })
        .then(yes => { if (yes) { resetAll(); applyTheme(); location.hash = '#/start'; } });
    }
  };
  app.onchange = async e => {
    const pr = e.target.dataset.pref;
    if (pr) { setPref(pr, e.target.checked); window.dispatchEvent(new CustomEvent('lernapp:progress')); return; }
    if (e.target.id === 'abiy') { setProfile({ ...state().profile, abi: +e.target.value || null }); toast(e.target.value ? `Abi ${e.target.value} gespeichert.` : 'Abi-Jahr entfernt.'); profileView(app); return; }
    if (e.target.id !== 'imp' || !e.target.files[0]) return;
    try { importData(await e.target.files[0].text()); applyTheme(); toast('Sicherung geladen.'); location.hash = '#/'; }
    catch (err) { toast('Diese Datei passt nicht.'); }
  };
}
