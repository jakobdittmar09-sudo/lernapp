// Einrichtung beim ersten Start (und später zum Ändern): Spitzname, Lerntyp, Fächer, Kurs pro Fach
import { subjects, courses, addSubject, addCourse, colorVar, subject, subjEmoji } from '../data.js';
import { state, setProfile, ABI_DEFAULT } from '../store.js';
import { esc, toast } from '../ui.js';
import { hello, login, hasKey } from '../api.js';
import { ltState, ltHtml, ltClick, ltInput, ltValue } from './learntype.js';
import { isIOS, isAndroid, standalone } from '../install.js';

export async function onboarding(app) {
  const p = state().profile;
  const srv = (await hello()).ok; // Server erreichbar? Dann gleich nach dem Klassen-Passwort fragen
  const d = { nick: p?.nick || '', subjects: [...(p?.subjects || [])], courses: { ...(p?.courses || {}) }, abi: p ? (p.abi || null) : ABI_DEFAULT };
  const lt = ltState(p?.learn);
  const y0 = new Date().getFullYear();
  // Neue Einrichtung im Browser: zuerst das Gerät wählen und zeigen, wie man die App auf den Home-Bildschirm holt.
  // Schon als App geöffnet (vom Home-Bildschirm) oder nur „Profil ändern“: Schritt fällt weg.
  const withDev = !p && !standalone();
  let dev = isIOS ? 'ios' : isAndroid ? 'android' : 'pc'; // vorausgewählt nach Gerät, man kann es ändern
  let step = withDev ? -1 : 0;
  const N = withDev ? 5 : 4, off = withDev ? 1 : 0;

  const ind = () => `<div class="steps-ind" aria-hidden="true">${Array.from({ length: N }, (_, i) => `<i class="${i <= step + off ? 'on' : ''}"></i>`).join('')}</div>`;

  function devHtml() {
    const opt = (id, emo, name) => `<button type="button" class="pickb" style="--c:var(--acc)" data-dev="${id}" aria-pressed="${dev === id}"><span aria-hidden="true" style="font-size:22px">${emo}</span>${name}</button>`;
    let h = `<h1>Hi! Auf welchem Gerät bist du?</h1><p>Dann zeige ich dir, wie du die Lern-App wie eine richtige App auf den Home-Bildschirm holst.</p></div>${ind()}
      <div class="pick devpick">${opt('ios', '📱', 'iPhone / iPad')}${opt('android', '🤖', 'Android')}${opt('pc', '💻', 'Laptop / PC')}</div>`;
    if (dev === 'ios') h += `<section class="panel devsteps"><h2>📲 So kommt die App auf dein iPhone</h2><ol>
        <li>Öffne diese Seite in <b>Safari</b>.</li>
        <li>Tippe unten auf <b>Teilen</b> <span aria-hidden="true">⬆️</span>. Im neuen Safari tippst du erst auf <b>•••</b>.</li>
        <li>Tippe auf <b>„Zum Home-Bildschirm“</b> und dann oben rechts auf <b>„Hinzufügen“</b>.</li>
        <li>Öffne die Lern-App über das neue Symbol auf dem Home-Bildschirm und richte dich <b>dort</b> ein.</li></ol>
        <p class="note">⚠️ <b>Wichtig:</b> Die App auf dem Home-Bildschirm hat ihren <b>eigenen Speicher</b>, getrennt von Safari. Was du hier im Browser einrichtest und lernst, ist in der App nicht da. Richte dich deshalb gleich in der App ein.</p></section>`;
    else if (dev === 'android') h += `<section class="panel devsteps"><h2>📲 So kommt die App auf dein Android-Handy</h2><ol>
        <li>Öffne diese Seite in <b>Chrome</b>.</li>
        <li>Tippe oben rechts auf <b>⋮</b>.</li>
        <li>Tippe auf <b>„App installieren“</b> oder <b>„Zum Startbildschirm hinzufügen“</b> und bestätige.</li>
        <li>Öffne die Lern-App ab jetzt über das neue Symbol auf dem Startbildschirm.</li></ol>
        <p class="note">💡 Auf Android teilt sich die App den Speicher mit Chrome. Dein Fortschritt ist in beiden gleich, du kannst also auch hier schon weitermachen.</p></section>`;
    else if (dev === 'pc') h += `<section class="panel devsteps"><h2>💻 Auf dem Laptop</h2>
        <p>Du kannst einfach hier im Browser weitermachen. In <b>Chrome</b> oder <b>Edge</b> kannst du die Lern-App auch installieren: oben in der Adressleiste auf das Symbol <b>„App installieren“</b> klicken. Dann öffnet sie sich in einem eigenen Fenster.</p>
        <p class="note">💡 Dein Fortschritt bleibt auf diesem Gerät. Handy und Laptop zählen getrennt.</p></section>`;
    h += `<div class="row" style="margin-top:18px">${dev ? `<button class="b pri" style="--c:var(--acc)" data-go="0">${dev === 'ios' ? 'Trotzdem im Browser weiter' : 'Weiter'}</button>` : '<span class="muted small">Tippe dein Gerät an.</span>'}</div>`;
    return h;
  }

  function draw() {
    let h = `<div class="pagehead"><div class="crumbs">${p ? 'Profil ändern' : 'Willkommen'} · Schritt ${step + 1 + off} von ${N}</div>`;
    if (step === -1) {
      h += devHtml();
    } else if (step === 0) {
      h += `<h1>${p ? 'Dein Spitzname' : 'Hi! Kurz einrichten'}</h1><p>Jeder lernt hier in seinem eigenen Tempo. Dein Fortschritt bleibt auf diesem Gerät. Deinen Spitznamen sieht die Klasse nur, wenn du Material hochlädst oder bei den Bestenlisten der Spiele mitmachst. Ein echter Name ist nicht nötig.</p></div>${ind()}
      <form id="f0"><div class="field"><label for="nick">Spitzname</label>
      <input class="in-txt" id="nick" maxlength="20" autocomplete="nickname" value="${esc(d.nick)}" placeholder="z. B. Matheheld" required></div>
      <div class="field"><label for="abi0">Wann schreibst du Abi? <span class="muted small">(freiwillig)</span></label>
      <select class="in-txt" id="abi0" style="max-width:220px"><option value="">weiß ich nicht / kein Abi</option>${[0, 1, 2, 3].map(i => y0 + i).map(v => `<option ${v === d.abi ? 'selected' : ''}>${v}</option>`).join('')}</select>
      <p class="muted small" style="margin:4px 0 0">Je näher das Abi rückt, desto mehr Aufgaben im Abi-Stil mischt die App dazu.</p></div>
      ${srv && !hasKey() ? `<div class="field"><label for="kpw0">Klassen-Passwort</label>
      <input class="in-txt" id="kpw0" type="password" autocomplete="current-password" placeholder="Für KI, Themen der Klasse und Bestenliste">
      <p class="muted small" style="margin:4px 0 0">Ohne Passwort geht es auch, dann aber ohne KI und ohne die Themen deiner Klasse.</p></div>` : ''}
      <div class="row">${withDev ? '<button type="button" class="b" data-go="-1">Zurück</button>' : ''}<button class="b pri" style="--c:var(--acc)" id="next0">Weiter</button></div><p class="msg no" id="err0" hidden></p></form>`;
    } else if (step === 1) {
      h += `<h1>Wie lernst du am besten?</h1><p>Tipp 1–2 Lerntypen an, die zu dir passen. Die App und die KI richten sich danach. Du kannst das später im Profil ändern.</p></div>${ind()}
      ${ltHtml(lt)}
      ${lt.quiz ? '' : `<div class="row" style="margin-top:18px"><button class="b" data-go="0">Zurück</button><button class="b pri" style="--c:var(--acc)" data-go="2">${lt.types.length || lt.note.trim() ? 'Weiter' : 'Überspringen'}</button></div>`}`;
    } else if (step === 2) {
      h += `<h1>Deine Fächer</h1><p>Tippe alle Fächer an, die du hast. Fehlt eins, kannst du es unten hinzufügen.</p></div>${ind()}
      <div class="pick">${subjects().map(s => `<button type="button" class="pickb" style="--c:${colorVar(s.id)}" data-sub="${s.id}" aria-pressed="${d.subjects.includes(s.id)}"><span aria-hidden="true" style="font-size:22px">${subjEmoji(s.id)}</span>${esc(s.name)}</button>`).join('')}</div>
      <form id="fsub" class="row"><input class="in-txt" id="newsub" maxlength="30" placeholder="Anderes Fach, z. B. Physik" style="max-width:280px"><button class="b">Fach hinzufügen</button></form>
      <div class="row" style="margin-top:22px"><button class="b" data-go="1">Zurück</button><button class="b pri" style="--c:var(--acc)" data-go="3" ${d.subjects.length ? '' : 'disabled'}>Weiter</button></div>`;
    } else {
      h += `<h1>Deine Kurse</h1><p>Wähle pro Fach deinen Kurs. Kurse mit unterschiedlichem Stoff (z. B. zwei Bio-Kurse bei verschiedenen Lehrern) bekommen eigene Themen und eigene Aufgaben.</p></div>${ind()}`;
      d.subjects.forEach(sid => {
        const s = subject(sid); if (!s) return;
        const cs = courses(sid);
        if (d.courses[sid] && !cs.some(c => c.id === d.courses[sid])) delete d.courses[sid]; // Kurs gibt es nicht mehr (z. B. Seminarkurs aufgeteilt): neu wählen
        if (!d.courses[sid] && cs.length === 1) d.courses[sid] = cs[0].id; // nur ein Kurs: gleich auswählen
        const long = cs.some(c => c.name.length > 18); // lange Kursnamen: untereinander, damit nichts abgeschnitten wird
        h += `<section class="course-sel" style="--c:${colorVar(sid)}"><h2 class="t3"><span aria-hidden="true">${subjEmoji(sid)}</span> ${esc(s.name)}</h2><div class="pick${long ? ' long' : ''}">${cs.map(c => `<button type="button" class="pickb" data-course="${c.id}" data-s="${sid}" aria-pressed="${d.courses[sid] === c.id}">${esc(c.name)}<span class="lvl ${c.level}">${c.level}</span></button>`).join('')}</div>
        <form class="row" data-newcourse="${sid}"><input class="in-txt" name="n" maxlength="40" placeholder="Neuer Kurs, z. B. ${esc(s.name)} ${(s.levels || ["GK"])[0]} 2" style="max-width:260px" required>
        <select class="in-txt" name="l" style="max-width:90px" aria-label="Niveau">${(s.levels || ['GK', 'LK']).map(l => `<option>${l}</option>`).join('')}</select><button class="b">Kurs anlegen</button></form></section>`;
      });
      const ok = d.subjects.every(sid => d.courses[sid]);
      h += `<p class="note">${hasKey() ? 'Neue Fächer und Kurse sehen auch die anderen aus deiner Klasse.' : 'Neue Fächer und Kurse werden nur auf diesem Gerät gespeichert, bis du das Klassen-Passwort eingibst.'}</p>
      <div class="row"><button class="b" data-go="2">Zurück</button><button class="b pri" style="--c:var(--acc)" id="finish" ${ok ? '' : 'disabled'}>Fertig</button>${ok ? '' : '<span class="muted small">Wähle noch für jedes Fach einen Kurs.</span>'}</div>`;
    }
    app.innerHTML = h;
    const nick = app.querySelector('#nick'); if (nick) nick.focus();
  }

  app.onsubmit = async e => {
    e.preventDefault();
    const f = e.target;
    if (f.id === 'f0') {
      const v = f.querySelector('#nick').value.trim();
      if (v.length < 2) { toast('Bitte mindestens 2 Zeichen.'); return; }
      const pw = f.querySelector('#kpw0')?.value.trim();
      if (pw) {
        const btn = f.querySelector('#next0'), err = f.querySelector('#err0');
        btn.disabled = true; btn.textContent = 'Prüfe Passwort …';
        try { await login(pw); window.dispatchEvent(new CustomEvent('lernapp:login')); }
        catch (x) { err.hidden = false; err.textContent = x.message; btn.disabled = false; btn.textContent = 'Weiter'; return; }
      }
      d.nick = v; d.abi = +f.querySelector('#abi0').value || null; step = 1; draw();
    } else if (f.id === 'fsub') {
      const v = f.querySelector('#newsub').value.trim();
      if (v.length < 2) return;
      const ex = subjects().find(s => s.name.toLowerCase() === v.toLowerCase());
      const s = ex || addSubject(v);
      if (!d.subjects.includes(s.id)) d.subjects.push(s.id);
      draw();
    } else if (f.dataset.newcourse) {
      const sid = f.dataset.newcourse;
      const n = f.elements.n.value.trim(), l = f.elements.l.value;
      if (n.length < 2) return;
      const c = addCourse(sid, l, n);
      d.courses[sid] = c.id; draw();
    }
  };

  app.oninput = e => { if (step === 1 && ltInput(e, lt)) { const nx = app.querySelector('[data-go="2"]'); if (nx) nx.textContent = lt.types.length || lt.note.trim() ? 'Weiter' : 'Überspringen'; } };
  app.onclick = e => {
    if (step === 1 && ltClick(e, lt)) { draw(); if (lt.quiz) app.querySelector('.ltq')?.scrollIntoView({ block: 'nearest' }); return; }
    const dv = e.target.closest('[data-dev]');
    if (dv) { dev = dv.dataset.dev; draw(); app.querySelector('.devsteps')?.scrollIntoView({ behavior: 'smooth', block: 'nearest' }); return; }
    const sb = e.target.closest('[data-sub]');
    if (sb) {
      const id = sb.dataset.sub;
      d.subjects = d.subjects.includes(id) ? d.subjects.filter(x => x !== id) : [...d.subjects, id];
      draw(); return;
    }
    const cb = e.target.closest('[data-course]');
    if (cb) { d.courses[cb.dataset.s] = cb.dataset.course; draw(); return; }
    const go = e.target.closest('[data-go]');
    if (go) { step = +go.dataset.go; draw(); return; }
    if (e.target.closest('#finish')) {
      const prof = { ...(p || {}), nick: d.nick, abi: d.abi, learn: ltValue(lt), subjects: d.subjects, courses: {}, created: p?.created || Date.now() };
      d.subjects.forEach(sid => { prof.courses[sid] = d.courses[sid]; });
      setProfile(prof);
      toast(p ? 'Gespeichert.' : `Los geht's, ${d.nick}!`);
      location.hash = '#/';
    }
  };

  draw();
}
