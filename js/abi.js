// Abitur: Jahr im Profil, daraus der Anteil an Aufgaben im Abi-Stil.
// Die schriftlichen Prüfungen in Brandenburg liegen im Frühjahr (April/Mai). Ohne genaues Datum
// rechnet die App mit Mitte April des Abi-Jahres und schreibt deshalb immer „ca.“ dazu.
import { state } from './store.js';

export const abiYear = () => state().profile?.abi || null;
export function abiDate() { const y = abiYear(); return y ? new Date(y, 3, 15) : null; }
export function monthsToAbi() { const d = abiDate(); return d ? (d - Date.now()) / (30.4 * 864e5) : null; }
// Anteil der KI-Aufgaben im Abi-Stil: ab 12 Monaten vorher langsam mehr
export function abiShare() {
  const m = monthsToAbi();
  if (m == null || m < -2) return 0;
  return m > 12 ? 0 : m > 6 ? 0.2 : m > 3 ? 0.35 : 0.5;
}
export function abiLine() {
  const y = abiYear(), m = monthsToAbi();
  if (!y) return '';
  if (m < -2) return `Abi ${y} ist geschafft.`;
  const when = m > 1.5 ? `noch ca. ${Math.round(m)} Monate` : m > 0 ? `noch ca. ${Math.max(1, Math.round(m * 4.3))} Wochen` : 'gerade Prüfungszeit';
  return `Abi ${y}: ${when}`;
}
// Amtliche Seite mit den Prüfungsschwerpunkten je Fach und Kurs (Bildungsserver Berlin-Brandenburg, je Abi-Jahr)
export const abiInfoUrl = (y = abiYear()) => `https://bildungsserver.berlin-brandenburg.de/unterricht/pruefungen/abitur-brandenburg/zentrale-schriftliche-abiturpruefung-${y || new Date().getFullYear() + 1}`;
