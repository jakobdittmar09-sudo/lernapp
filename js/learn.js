// Lerntyp: Wie lernt jemand am liebsten? (visuell, auditiv, haptisch, kommunikativ + eigene Beschreibung)
// Der bevorzugte Weg kommt zuerst und öfter dran, die anderen Wege bleiben dabei:
// Laut Lernforschung lernt man am besten, wenn man mehrere Wege mischt.
import { state } from './store.js';

export const TYPES = [
  { id: 'visuell', emo: '👀', name: 'Visuell', short: 'Ich lerne mit Bildern', desc: 'Grafiken, Mindmaps, Farben und Übersichten helfen dir.', app: 'Grafiken kommen zuerst, die KI zeigt dir Übersichten mit Pfeilen und Stichpunkten.' },
  { id: 'auditiv', emo: '👂', name: 'Auditiv', short: 'Ich lerne durch Hören', desc: 'Erklärungen anhören, laut vorlesen, Eselsbrücken.', app: 'Du kannst dir Merke-Kasten, Beispiele, Karteikarten und KI-Antworten vorlesen lassen. Die KI erklärt wie im Gespräch.' },
  { id: 'haptisch', emo: '✋', name: 'Haptisch / motorisch', short: 'Ich lerne durch Tun', desc: 'Ausprobieren, sortieren, zuordnen, selbst aufschreiben.', app: 'Beispiele gehst du Schritt für Schritt selbst durch, dazu mehr Sortier- und Zuordnen-Aufgaben und Spiele.' },
  { id: 'kommunikativ', emo: '💬', name: 'Kommunikativ', short: 'Ich lerne durch Reden', desc: 'Erklären, diskutieren, sich abfragen lassen.', app: 'Du erklärst der KI den Stoff und sie stellt Rückfragen wie ein Mitschüler. Dazu Diskussionsfragen und mehr Erklär-Aufgaben.' }
];
export const typeOf = id => TYPES.find(t => t.id === id);

// Mini-Test: 6 Fragen, jede Antwort gehört zu einem Lerntyp
export const QUIZ = [
  ['Du sollst einen neuen Fachbegriff verstehen. Was hilft dir am meisten?', ['Ein Bild oder eine Skizze dazu', 'Jemand erklärt ihn mir mündlich', 'Ich probiere ihn an einem Beispiel selbst aus', 'Ich spreche mit anderen darüber']],
  ['Vor einer Klausur lernst du am liebsten …', ['mit Mindmaps und bunten Markierungen', 'indem ich mir den Stoff laut vorlese oder Erklärvideos anhöre', 'indem ich Karteikarten schreibe und Aufgaben rechne', 'in einer Lerngruppe, in der wir uns abfragen']],
  ['Woran erinnerst du dich nach einer Stunde am besten?', ['An das Tafelbild', 'An das, was gesagt wurde', 'An das, was wir selbst gemacht haben', 'An die Diskussion']],
  ['Du baust ein neues Möbelstück auf. Du …', ['schaust dir die Bilder in der Anleitung an', 'schaust ein Video, in dem jemand alles erklärt', 'fängst einfach an und probierst', 'fragst jemanden, der es schon gemacht hat']],
  ['Du willst dir eine Jahreszahl merken. Du …', ['stellst sie dir als Bild vor', 'sagst sie dir ein paarmal vor', 'schreibst sie ein paarmal auf', 'erzählst sie jemandem']],
  ['Was nervt dich beim Lernen am meisten?', ['Lange Texte ohne Bilder', 'Wenn niemand etwas erklärt', 'Lange stillsitzen und nur lesen', 'Allein lernen ohne Austausch']]
];
// Antwort-Index i gehört zu TYPES[i]. Ergebnis: Punkte je Typ und die 1–2 stärksten Typen.
export function quizResult(answers) {
  const pts = TYPES.map(() => 0);
  // Pro Frage können mehrere Antworten gewählt sein: jede gewählte zählt einen Punkt
  answers.forEach(a => [].concat(a ?? []).forEach(i => { if (i >= 0 && i < 4) pts[i]++; }));
  const max = Math.max(...pts);
  const top = TYPES.map((t, i) => ({ id: t.id, n: pts[i] })).filter(x => x.n > 0 && x.n >= max - 1).sort((a, b) => b.n - a.n).slice(0, 2).map(x => x.id);
  return { pts, top };
}

// ---------- Profil ----------
export const learnProfile = () => state().profile?.learn || null;
export const learnTypes = () => learnProfile()?.types || [];
export const hasType = id => learnTypes().includes(id);
export const NOTE_MAX = 400;
// Was die KI erfährt (nur bei eigenen Anfragen: Chat und eigene neue Aufgaben, nie bei Themen für die ganze Klasse)
export function learnPayload() {
  const l = learnProfile();
  if (!l || (!l.types?.length && !l.note)) return null;
  return { types: l.types || [], note: String(l.note || '').slice(0, NOTE_MAX) };
}
export const typeNames = (ids = learnTypes()) => ids.map(id => typeOf(id)?.name).filter(Boolean).join(' und ');
