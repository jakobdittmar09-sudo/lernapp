// Aussehen: automatisch wie das Gerät, immer hell oder immer dunkel.
// Alle Farben in css/app.css sind mit light-dark() angelegt, deshalb reicht es, color-scheme am <html> umzustellen.
// Beim Start macht das schon das kleine Skript in index.html (window.lernTheme), damit nichts aufblitzt.
import { state, setPref } from './store.js';

export const THEMES = [['auto', '🌗', 'Automatisch'], ['light', '☀️', 'Hell'], ['dark', '🌙', 'Dunkel']];
export const theme = () => (['light', 'dark'].includes(state().prefs?.theme) ? state().prefs.theme : 'auto');
export function applyTheme() { window.lernTheme?.(theme()); }
export function setTheme(t) { setPref('theme', t === 'auto' ? undefined : t); applyTheme(); }
