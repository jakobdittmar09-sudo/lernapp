// Widget einrichten: iPhone über die App „Scriptable“, Android über das Kalender-Widget
import { state } from '../store.js';
import { esc, toast } from '../ui.js';
import { setChatCtx } from '../chat.js';
import { isIOS, isAndroid } from '../install.js';
import { abiLine, abiYear } from '../abi.js';
import { EMO, SCRIPT_NAME, daysTo, wpref, setWpref, upcoming, payload, widgetOutdated, widgetSent, markSent, updateUrl, googleUrl, scriptCode } from '../widget.js';

let dev = null;
const left = n => n > 1 ? `noch ${n} Tage` : n === 1 ? 'morgen' : 'heute';
const fmt = d => new Date(d + 'T12:00').toLocaleDateString('de-DE', { weekday: 'short', day: 'numeric', month: 'short' });
const abiShort = () => abiLine().replace(/^Abi \d+: /, '');

// Vorschau: so sieht das Widget auf dem iPhone ungefähr aus
function previewHtml(p) {
  const x = p.dates[0], n = x && daysTo(x.d), abi = p.abi ? abiShort() : '';
  const small = x ? `<b class="wg-n${n <= 3 ? ' soon' : ''}">${n > 1 ? n + ' Tage' : n === 1 ? 'Morgen' : 'Heute'}</b><b class="wg-t">${EMO[x.k]} ${esc(x.t)}</b><small>${fmt(x.d)}</small>${abi ? `<small class="wg-f">🎓 Abi: ${esc(abi)}</small>` : ''}`
    : abi ? `<b class="wg-n">Abi ${p.abi}</b><small>${esc(abi)}</small><small class="wg-f">Keine Termine eingetragen</small>` : '<small>Keine Termine eingetragen</small>';
  const rows = p.dates.slice(0, 3).map(d => `<span class="wg-r"><span aria-hidden="true">${EMO[d.k]}</span><span class="wg-m"><b>${esc(d.t)}</b><small>${d.s ? esc(d.s) + ' · ' : ''}${fmt(d.d)}</small></span><b class="wg-l${daysTo(d.d) <= 3 ? ' soon' : ''}">${left(daysTo(d.d))}</b></span>`).join('');
  return `<div class="wgs"><div class="wg s" aria-label="Vorschau klein"><span class="wg-h">Lern-App</span>${small}</div>
    <div class="wg m" aria-label="Vorschau mittel"><span class="wg-h">Lern-App${abi ? `<small>🎓 Abi ${p.abi}: ${esc(abi)}</small>` : ''}</span>${rows || '<small>Keine Termine eingetragen</small>'}</div></div>`;
}

const addRow = '<div class="row"><a class="b sm" href="#/test/neu">＋ Test eintragen</a><a class="b sm" href="#/klausur/neu">＋ Klausur eintragen</a></div>';

function iosHtml() {
  const p = payload(), sent = widgetSent(), old = widgetOutdated();
  const empty = !p.dates.length && !p.abi;
  const upd = `<section class="panel"><h2 class="t3">🔄 ${old ? 'Deine Termine haben sich geändert' : 'Neue Termine ins Widget holen'}</h2>
    <p class="muted">${old ? 'Tippe hier, damit das Widget sie auch zeigt.' : 'Das Widget zählt die Tage selbst herunter. Nur wenn du Termine einträgst oder änderst, tippst du hier.'} Dabei öffnet sich kurz Scriptable.</p>
    <div class="row"><button type="button" class="b${old ? ' pri' : ''}" data-w="update">Widget aktualisieren</button></div>
    <p class="muted small" style="margin:8px 0 0">Passiert nichts? Dann kopiere den Code neu und ersetze damit den alten in Scriptable.</p></section>`;
  return `${old ? upd : ''}
  <section class="panel"><h2 class="t3">So sieht es aus</h2>${previewHtml(p)}
    <div class="tgls">
      <label class="tgl"><input type="checkbox" data-wp="dates" ${wpref('dates') ? 'checked' : ''}><span><b>Tests und Klausuren</b><small>Die nächsten Termine mit Countdown.</small></span></label>
      ${abiYear() ? `<label class="tgl"><input type="checkbox" data-wp="abi" ${wpref('abi') ? 'checked' : ''}><span><b>Zeit bis zum Abi</b><small>Ungefähr, gerechnet bis Mitte April ${abiYear()}.</small></span></label>` : ''}
    </div>
    ${upcoming().length ? '' : `<p class="muted" style="margin:6px 0 0">Du hast noch keinen Termin eingetragen.</p>${addRow}`}</section>
  <section class="panel devsteps"><h2>📲 Einmal einrichten (ca. 3 Minuten)</h2><ol>
    <li>Lade die kostenlose App <a href="https://apps.apple.com/de/app/scriptable/id1405459188" target="_blank" rel="noopener"><b>Scriptable</b></a> aus dem App Store. Sie ist nicht von uns, aber ein Widget geht auf dem iPhone nur über so eine App.</li>
    <li>Kopiere den Code für dein Widget:<div class="row"><button type="button" class="b pri" data-w="copy" ${empty ? 'disabled' : ''}>📋 Code kopieren</button></div>${empty ? '<span class="muted small">Schalte oben etwas ein oder trag einen Termin ein, sonst ist das Widget leer.</span>' : ''}</li>
    <li>Öffne Scriptable, tippe oben rechts auf <b>＋</b> und füge den Code ein (lange drücken → <b>Einsetzen</b>).</li>
    <li>Tippe oben auf den Namen „Untitled Script“ und nenne es genau <b>${SCRIPT_NAME}</b>. Dann auf <b>Done</b>.</li>
    <li>Halte auf dem Home-Bildschirm eine leere Stelle gedrückt → <b>Bearbeiten</b> → <b>Widget hinzufügen</b> → <b>Scriptable</b>. Wähle klein, mittel oder groß.</li>
    <li>Halte das neue Widget gedrückt → <b>„Widget bearbeiten“</b> → bei <b>Script</b> wählst du <b>${SCRIPT_NAME}</b>.</li></ol>
    <p class="note">🔒 Im Code stehen nur deine Termine und das Abi-Jahr. Sie bleiben auf deinem iPhone. Das Widget wird hell oder dunkel wie dein iPhone. Antippen öffnet Scriptable, nicht die Lern-App.</p>
    <details class="wcode"><summary>Code ansehen</summary><textarea class="in-txt" id="wcode" readonly rows="8" spellcheck="false" aria-label="Code für Scriptable">${esc(scriptCode(p))}</textarea></details></section>
  ${sent && !old ? upd : ''}`;
}

function androidHtml() {
  const list = upcoming();
  return `<section class="panel devsteps"><h2>1. Termine in den Google-Kalender</h2>
    <p class="muted" style="margin:0 0 10px">Android erlaubt einer Web-App kein eigenes Widget. Das Widget vom Google-Kalender kann deine Termine aber zeigen. Tippe jeden Termin einmal an und dann im Kalender auf <b>Speichern</b>.</p>
    ${list.length ? `<div class="reps">${list.map(x => `<a class="rep" href="${esc(googleUrl(x))}" target="_blank" rel="noopener"><span class="rep-i" aria-hidden="true">${EMO[x.k]}</span><span><b>${esc(x.t)}</b><small>${x.s ? esc(x.s) + ' · ' : ''}${fmt(x.d)} · in den Kalender ↗</small></span><span class="exleft${daysTo(x.d) <= 3 ? ' soon' : ''}">${left(daysTo(x.d))}</span></a>`).join('')}</div>
      <p class="note">Titel, Fach und Datum stehen danach in deinem Google-Konto. Änderst du den Termin hier, musst du ihn im Kalender auch ändern.</p>`
    : `<p>Du hast noch keinen Termin eingetragen.</p>${addRow}`}</section>
  <section class="panel devsteps"><h2>2. Kalender-Widget auf den Startbildschirm</h2><ol>
    <li>Halte eine leere Stelle auf dem Startbildschirm gedrückt und tippe auf <b>Widgets</b>.</li>
    <li>Such <b>Google Kalender</b> und zieh das Widget mit der Terminliste auf den Startbildschirm.</li></ol></section>
  <section class="panel devsteps"><h2>⚡ Dazu: Direktlinks am App-Symbol</h2>
    <p class="muted" style="margin:0">Hast du die Lern-App installiert? Dann halte ihr Symbol gedrückt. Du kommst direkt zu <b>Lern-Session</b>, <b>Tests</b> und <b>Klausuren</b>. Hattest du sie schon vorher installiert, kann es ein paar Tage dauern, bis die Links da sind.</p></section>`;
}

async function copy(txt) {
  try { await navigator.clipboard.writeText(txt); return true; } catch (e) { return false; }
}

export async function widgetView(app) {
  setChatCtx({ label: 'Widget einrichten' });
  dev ||= isAndroid ? 'android' : 'ios';
  const phone = isIOS || isAndroid;
  const draw = () => {
    app.innerHTML = `<div class="pagehead"><div class="crumbs"><a href="#/profil">Profil</a> › Widget</div><h1>Widget einrichten</h1><p>Deine Termine direkt auf dem Home-Bildschirm.</p></div>
      ${phone ? '' : '<p class="note">💻 Widgets gibt es nur auf dem Handy. Öffne dort die Lern-App und geh auf <b>Profil → Widget</b>. Es zeigt die Termine, die du auf dem Handy eingetragen hast.</p>'}
      <div class="seg wdev" role="group" aria-label="Dein Handy"><button type="button" data-dev="ios" aria-pressed="${dev === 'ios'}">iPhone</button><button type="button" data-dev="android" aria-pressed="${dev === 'android'}">Android</button></div>
      ${dev === 'ios' ? iosHtml() : androidHtml()}`;
  };
  draw();
  app.onclick = async e => {
    const d = e.target.closest('[data-dev]');
    if (d) { dev = d.dataset.dev; draw(); app.querySelector(`[data-dev="${dev}"]`).focus(); return; }
    const w = e.target.closest('[data-w]')?.dataset.w;
    if (w === 'copy') {
      const p = payload(), code = scriptCode(p);
      if (await copy(code)) { markSent(p); draw(); toast('Code kopiert. Weiter in Scriptable.'); return; }
      // Kopieren gesperrt: Code zeigen und markieren, damit man ihn selbst kopieren kann
      const box = app.querySelector('#wcode');
      box.value = code; box.closest('details').open = true; box.focus(); box.select(); box.scrollIntoView({ block: 'center' });
      markSent(p);
      toast('Bitte den markierten Code selbst kopieren.');
    }
    if (w === 'update') { const p = payload(); location.href = updateUrl(p); markSent(p); setTimeout(draw, 800); }
  };
  app.onchange = e => {
    const k = e.target.dataset.wp;
    if (!k) return;
    setWpref(k, e.target.checked); draw(); app.querySelector(`[data-wp="${k}"]`)?.focus();
  };
}
