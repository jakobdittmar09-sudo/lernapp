// Widget für den Home-Bildschirm.
// Eine Web-App darf auf iPhone und Android kein eigenes Widget anlegen. Deshalb gibt es zwei Wege:
//  - iPhone: ein kleines Skript für die kostenlose App „Scriptable“. Es zeigt die Termine als richtiges Widget.
//    Die Termine stehen im Skript selbst und bleiben auf dem Handy, kein Server ist beteiligt.
//    Neue Termine übergibt die App später über einen Link (scriptable:///run?scriptName=…&d=…).
//  - Android: Termine in den Google-Kalender, dessen Widget zeigt sie an.
import { state, save } from './store.js';
import { subject } from './data.js';
import { abiYear } from './abi.js';

export const SCRIPT_NAME = 'Lern-App';
export const EMO = { abi: '🎓', test: '📋', klausur: '🎯' };
const MAX = 8;

const day0 = d => { const x = new Date(d); x.setHours(0, 0, 0, 0); return x; };
export const daysTo = date => Math.round((day0(date + 'T00:00') - day0(Date.now())) / 864e5);

// Was das Widget zeigt (beides an, bis man es abschaltet)
export const wpref = k => state().prefs.widget?.[k] ?? true;
export function setWpref(k, v) { state().prefs.widget = { ...state().prefs.widget, [k]: v }; save(); }

export function upcoming() {
  return (state().exams || []).filter(x => daysTo(x.date) >= 0).sort((a, b) => a.date.localeCompare(b.date))
    .map(x => ({ t: x.title, s: subject(x.sid)?.name || '', d: x.date, k: EMO[x.type] ? x.type : 'klausur' }));
}
// Daten für das Widget: nur Titel, Fach, Datum und Abi-Jahr. Kein Name, keine Ergebnisse.
export function payload() {
  return { v: 1, at: Date.now(), abi: wpref('abi') ? abiYear() : null, dates: wpref('dates') ? upcoming().slice(0, MAX) : [] };
}

// Hat sich seit dem letzten Übertragen etwas geändert? Vergangene Termine zählen nicht, die blendet das Widget selbst aus.
const sig = p => JSON.stringify([p.abi, p.dates.filter(x => daysTo(x.d) >= 0)]);
export const widgetSent = () => state().widget || null;
export const widgetOutdated = () => !!state().widget && sig(state().widget) !== sig(payload());
export function markSent(p) { state().widget = p; save(); }

export const updateUrl = p => `scriptable:///run?scriptName=${encodeURIComponent(SCRIPT_NAME)}&d=${encodeURIComponent(JSON.stringify(p))}`;

// Termin (ganzer Tag) im Google-Kalender anlegen: öffnet dort das ausgefüllte Formular, gespeichert wird erst dort
export function googleUrl(x) {
  const a = new Date(x.d + 'T12:00'), b = new Date(a); b.setDate(b.getDate() + 1);
  const f = d => `${d.getFullYear()}${String(d.getMonth() + 1).padStart(2, '0')}${String(d.getDate()).padStart(2, '0')}`;
  return 'https://calendar.google.com/calendar/render?' + new URLSearchParams({ action: 'TEMPLATE', text: `${EMO[x.k]} ${x.t}`, dates: `${f(a)}/${f(b)}`, details: `${x.s} · eingetragen aus der Lern-App` });
}

// ---------- Das Skript für Scriptable ----------
export const scriptCode = p => `// Lern-App: Widget mit deinen Terminen
// Dieses Skript muss in Scriptable genau „${SCRIPT_NAME}“ heißen.
const START = ${JSON.stringify(p)};
${SCRIPT.trim()}
`;

const SCRIPT = String.raw`
const EMO = { abi: '🎓', test: '📋', klausur: '🎯' };
const TAGE = ['So.', 'Mo.', 'Di.', 'Mi.', 'Do.', 'Fr.', 'Sa.'];
const MONATE = ['Jan.', 'Feb.', 'März', 'Apr.', 'Mai', 'Juni', 'Juli', 'Aug.', 'Sept.', 'Okt.', 'Nov.', 'Dez.'];
const farbe = (hell, dunkel) => Color.dynamic(new Color(hell), new Color(dunkel));
const BG = farbe('#ffffff', '#1e1b2b'), INK = farbe('#24213a', '#eceaf5'), MUT = farbe('#625e79', '#a9a5bf');
const ACC = farbe('#534ab7', '#b3adf0'), RED = farbe('#c93a2e', '#ff8b7e');

// Neue Termine aus der Lern-App übernehmen (Knopf „Widget aktualisieren“)
const fm = FileManager.local();
const datei = fm.joinPath(fm.documentsDirectory(), 'lernapp-widget.json');
const lesen = txt => { try { return JSON.parse(txt); } catch (e) { return JSON.parse(decodeURIComponent(txt)); } };
let neu = null;
const uebergabe = (args.queryParameters || {}).d;
if (uebergabe) {
  try {
    const x = lesen(uebergabe);
    if (x && x.v === 1 && Array.isArray(x.dates)) { fm.writeString(datei, JSON.stringify(x)); neu = true; } else neu = false;
  } catch (e) { neu = false; }
}
let daten = START;
try {
  if (fm.fileExists(datei)) { const x = JSON.parse(fm.readString(datei)); if (x.at > daten.at) daten = x; }
} catch (e) { /* Datei kaputt: dann gelten die Termine aus dem Skript */ }

const tag = d => { const t = d.split('-').map(Number); return new Date(t[0], t[1] - 1, t[2]); };
const heute = new Date(); heute.setHours(0, 0, 0, 0);
const tageBis = d => Math.round((tag(d).getTime() - heute.getTime()) / 864e5);
const nochTxt = n => n > 1 ? 'noch ' + n + ' Tage' : n === 1 ? 'morgen' : 'heute';
const datumTxt = d => { const x = tag(d); return TAGE[x.getDay()] + ' ' + x.getDate() + '. ' + MONATE[x.getMonth()]; };
const termine = daten.dates.filter(x => tageBis(x.d) >= 0).sort((a, b) => a.d < b.d ? -1 : 1);

// Bis zum Abi: ungefähr, gerechnet bis Mitte April
function abiTxt() {
  if (!daten.abi) return '';
  const m = (new Date(daten.abi, 3, 15).getTime() - Date.now()) / (30.4 * 864e5);
  if (m < -2) return '';
  if (m > 1.5) return 'noch ca. ' + Math.round(m) + ' Monate';
  if (m > 0) return 'noch ca. ' + Math.max(1, Math.round(m * 4.3)) + ' Wochen';
  return 'Prüfungszeit';
}
const abi = abiTxt();

function text(ziel, t, groesse, farbton, fett, zeilen) {
  const x = ziel.addText(t);
  x.font = fett ? Font.boldSystemFont(groesse) : Font.systemFont(groesse);
  if (farbton) x.textColor = farbton;
  x.lineLimit = zeilen || 1;
  x.minimumScaleFactor = 0.75;
  return x;
}

function klein(w) {
  text(w, 'Lern-App', 12, ACC, true);
  w.addSpacer(6);
  const x = termine[0];
  if (x) {
    const n = tageBis(x.d);
    text(w, n > 1 ? n + ' Tage' : n === 1 ? 'Morgen' : 'Heute', 28, n <= 3 ? RED : INK, true);
    text(w, EMO[x.k] + ' ' + x.t, 14, INK, true, 2);
    text(w, datumTxt(x.d), 12, MUT);
    w.addSpacer();
    if (abi) text(w, '🎓 Abi: ' + abi, 11, MUT);
  } else if (abi) {
    text(w, 'Abi ' + daten.abi, 24, INK, true);
    text(w, abi, 14, MUT, false, 2);
    w.addSpacer();
    text(w, 'Keine Termine eingetragen', 11, MUT, false, 2);
  } else {
    text(w, 'Keine Termine eingetragen', 14, MUT, false, 3);
    w.addSpacer();
  }
}

function liste(w, anzahl) {
  const kopf = w.addStack();
  kopf.layoutHorizontally();
  kopf.centerAlignContent();
  text(kopf, 'Lern-App', 13, ACC, true);
  kopf.addSpacer();
  if (abi) text(kopf, '🎓 Abi ' + daten.abi + ': ' + abi, 12, MUT);
  w.addSpacer(8);
  if (!termine.length) text(w, 'Keine Termine eingetragen. Trag in der Lern-App einen Test oder eine Klausur ein.', 14, MUT, false, 3);
  termine.slice(0, anzahl).forEach((x, i) => {
    if (i) w.addSpacer(6);
    const n = tageBis(x.d), z = w.addStack();
    z.layoutHorizontally();
    z.centerAlignContent();
    text(z, EMO[x.k], 17);
    z.addSpacer(8);
    const mitte = z.addStack();
    mitte.layoutVertically();
    text(mitte, x.t, 14, INK, true);
    text(mitte, (x.s ? x.s + ' · ' : '') + datumTxt(x.d), 11, MUT);
    z.addSpacer();
    text(z, nochTxt(n), 13, n <= 3 ? RED : ACC, true);
  });
  w.addSpacer();
}

function bauen(form) {
  const w = new ListWidget(), x = termine[0];
  // Kurz nach Mitternacht neu rechnen (den genauen Zeitpunkt bestimmt iOS, deshalb steht immer auch das Datum da)
  const morgen = new Date(heute); morgen.setDate(morgen.getDate() + 1); morgen.setMinutes(1);
  w.refreshAfterDate = morgen;
  if (form === 'accessoryInline') {
    text(w, x ? EMO[x.k] + ' ' + x.t + ': ' + nochTxt(tageBis(x.d)) : abi ? '🎓 Abi: ' + abi : 'Keine Termine', 12);
  } else if (form === 'accessoryCircular') {
    w.addAccessoryWidgetBackground = true;
    const a = text(w, x ? String(tageBis(x.d)) : '–', 20, null, true); a.centerAlignText();
    const b = text(w, x && tageBis(x.d) === 1 ? 'Tag' : 'Tage', 10); b.centerAlignText();
  } else if (form === 'accessoryRectangular') {
    text(w, x ? EMO[x.k] + ' ' + x.t : 'Keine Termine', 14, null, true);
    if (x) text(w, nochTxt(tageBis(x.d)) + ' · ' + datumTxt(x.d), 12);
    if (abi) text(w, 'Abi: ' + abi, 12);
  } else {
    w.backgroundColor = BG;
    w.setPadding(14, 14, 12, 14);
    if (form === 'small') klein(w); else liste(w, form === 'large' || form === 'extraLarge' ? 7 : 3);
  }
  return w;
}

if (config.runsInWidget || config.runsInAccessoryWidget) {
  Script.setWidget(bauen(config.widgetFamily || 'small'));
} else {
  if (neu !== null) {
    const a = new Alert();
    a.title = neu ? 'Widget aktualisiert' : 'Das hat nicht geklappt';
    a.message = neu ? 'Termine übernommen: ' + termine.length + '. Auf dem Home-Bildschirm kann es ein paar Minuten dauern.' : 'Kopiere den Code in der Lern-App neu und füge ihn hier noch einmal ein.';
    a.addAction('OK');
    await a.present();
  }
  await bauen('medium').presentMedium();
}
Script.complete();
`;
