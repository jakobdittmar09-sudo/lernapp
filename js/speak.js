// Vorlesen mit der Stimme des Browsers (kostenlos, ohne Server). Formeln werden grob in Wörter übersetzt.
import { plain } from './ui.js';

export const canSpeak = () => typeof window !== 'undefined' && 'speechSynthesis' in window && 'SpeechSynthesisUtterance' in window;

const SYM = [
  [/\\frac\{([^{}]*)\}\{([^{}]*)\}/g, ' $1 durch $2 '], [/\\sqrt\{([^{}]*)\}/g, ' Wurzel aus $1 '],
  [/\^\{2\}|\^2(?!\d)/g, ' Quadrat '], [/\^\{([^{}]*)\}/g, ' hoch $1 '], [/\^(\S)/g, ' hoch $1 '],
  [/_\{([^{}]*)\}/g, ' $1 '], [/_(\S)/g, ' $1 '],
  [/\\cdot|\\times/g, ' mal '], [/\\leq?(?![a-z])/g, ' kleiner gleich '], [/\\geq?(?![a-z])/g, ' größer gleich '], [/\\neq/g, ' ungleich '],
  [/\\approx/g, ' ungefähr '], [/\\to(?![a-z])|\\rightarrow|→/g, ' wird zu '], [/\\Rightarrow|⇒/g, ' daraus folgt '], [/\\infty/g, ' unendlich '],
  [/\\pm/g, ' plus minus '], [/\\%/g, ' Prozent '], [/\\[a-zA-Z]+/g, ' '], [/[{}]/g, ' '],
  [/=/g, ' gleich '], [/</g, ' kleiner als '], [/>/g, ' größer als '], [/\+/g, ' plus '], [/(\s)-(\s|\d)/g, '$1minus$2'], [/\*/g, ' mal '], [/\//g, ' durch ']
];
// HTML, Markdown und LaTeX in vorlesbaren Text verwandeln
export function speakable(s) {
  let t = plain(String(s ?? '').replace(/<br\s*\/?>|<\/(li|p|h\d)>/gi, '. '));
  t = t.replace(/\$\$?([^$]+)\$\$?/g, (m, f) => SYM.reduce((a, [re, r]) => a.replace(re, r), f));
  t = t.replace(/\*\*|__|`/g, '').replace(/^\s*[-•]\s+/gm, '').replace(/^\s*\d+[.)]\s+/gm, '').replace(/(\d),(\d)/g, '$1 Komma $2');
  return t.replace(/\s+/g, ' ').replace(/(\.\s*){2,}/g, '. ').trim();
}

let cur = null;
export function stopSpeak() {
  if (!canSpeak()) return;
  window.speechSynthesis.cancel();
  if (cur?.btn) cur.btn.classList.remove('on');
  cur = null;
}
function voice(lang) {
  const vs = window.speechSynthesis.getVoices();
  return vs.find(v => v.lang === lang && /google|natural|online/i.test(v.name)) || vs.find(v => v.lang === lang) || vs.find(v => v.lang.startsWith(lang.slice(0, 2)));
}
// Liest den Text vor. Ein zweiter Klick auf denselben Knopf hält an (toggle = false: immer neu vorlesen).
export function speak(text, btn = null, toggle = true, lang = 'de-DE') {
  if (!canSpeak()) return false;
  const again = toggle && cur && cur.btn && cur.btn === btn;
  stopSpeak();
  if (again) return false;
  const txt = speakable(text);
  if (!txt) return false;
  const u = new SpeechSynthesisUtterance(txt.slice(0, 4000));
  u.lang = lang; u.rate = 0.98;
  const v = voice(lang); if (v) u.voice = v;
  u.onend = u.onerror = () => { if (cur?.u === u) { if (btn) btn.classList.remove('on'); cur = null; } };
  cur = { u, btn };
  if (btn) btn.classList.add('on');
  window.speechSynthesis.speak(u);
  return true;
}
// Kleiner Knopf zum Vorlesen (Text steht im data-say oder wird über data-speak gefunden)
export const spkBtn = (key, label = 'Vorlesen') => canSpeak() ? `<button type="button" class="spk" data-speak="${key}" title="${label}" aria-label="${label}"><span aria-hidden="true">🔊</span></button>` : '';
if (canSpeak()) { window.speechSynthesis.getVoices(); window.addEventListener('hashchange', stopSpeak); }
