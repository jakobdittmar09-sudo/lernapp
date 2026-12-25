// Start der App: Seitenwechsel über die Adresse (#/…), damit es auch auf GitHub Pages läuft.
import { loadIndex, syncCatalog } from './data.js';
import { state, streak, bestStreak, pref, todayCount, goal, openSession } from './store.js';
import { esc, renderMath, runCleanup, toast } from './ui.js';
import { hello, hasKey } from './api.js';
import { initChat, setChatCtx, refreshChat } from './chat.js';
import { home } from './views/home.js';
import { onboarding } from './views/onboarding.js';
import { subjectView } from './views/subject.js';
import { topicView } from './views/topic.js';
import { statsView } from './views/stats.js';
import { profileView } from './views/profile.js';
import { gameView } from './games/index.js';
import { opsView } from './views/operators.js';
import { sessionView } from './views/session.js';
import { examView, testView } from './views/exam.js';
import { learnTypeView } from './views/learntype.js';
import { widgetView } from './views/widget.js';
import { celebrateStreak, flushPendingMilestone } from './milestone.js';

const app = document.getElementById('app');
const routes = [
  [/^\/?$/, home, 'home'],
  [/^\/start$/, onboarding, ''],
  [/^\/fach\/([^/]+)$/, subjectView, 'home'],
  [/^\/thema\/([^/]+)(?:\/([^/]+))?(?:\/([^/]+))?$/, topicView, 'home'],
  [/^\/spiel\/([^/]+)\/([^/]+)(?:\/([^/]+))?$/, gameView, 'home'],
  [/^\/operatoren\/([^/]+)(?:\/([^/]+))?$/, opsView, 'home'],
  [/^\/session(?:\/([^/]+))?$/, sessionView, 'home'],
  [/^\/klausur(?:\/([^/]+))?(?:\/([^/]+))?$/, examView, 'home'],
  [/^\/test(?:\/([^/]+))?(?:\/([^/]+))?$/, testView, 'home'],
  [/^\/lerntyp(?:\/([^/]+))?$/, learnTypeView, 'profil'],
  [/^\/statistik$/, statsView, 'stats'],
  [/^\/widget$/, widgetView, 'profil'],
  [/^\/profil$/, profileView, 'profil']
];

// Serie und Tagesziel oben in der Kopfzeile
function updateHeader() {
  const box = document.getElementById('hstats');
  if (!state().profile) { box.hidden = true; return; }
  const s = streak(), n = todayCount(), g = goal();
  box.hidden = false;
  const st = document.getElementById('hstreak');
  st.innerHTML = `<span aria-hidden="true">🔥</span> ${s}<span class="hl"> ${s === 1 ? 'Tag' : 'Tage'}</span>`;
  st.classList.toggle('cold', s === 0);
  st.hidden = !pref('streak');
  st.setAttribute('aria-label', `Serie: ${s} ${s === 1 ? 'Lerntag' : 'Lerntage'}`);
  const gl = document.getElementById('hgoal');
  gl.innerHTML = `<span aria-hidden="true">🎯</span> ${Math.min(n, g)}/${g}`;
  gl.classList.toggle('done', n >= g);
  gl.setAttribute('aria-label', `Tagesziel: ${Math.min(n, g)} von ${g} Lernschritten`);
}
window.addEventListener('lernapp:progress', () => { updateHeader(); updateCont(decodeURIComponent(location.hash.replace(/^#/, '')) || '/'); });
window.addEventListener('lernapp:goal', () => {
  const s = streak();
  bestStreak(); // Rekord merken
  // Bei einem Serien-Meilenstein kommt statt der normalen Meldung die kurze Feier (nie beides)
  if (!celebrateStreak(s)) toast('🎯 Tagesziel geschafft! Für heute reicht das.');
  const gl = document.getElementById('hgoal');
  gl.classList.remove('pop'); void gl.offsetWidth; gl.classList.add('pop');
});

// Welche Server-Funktionen gibt es? Als Klassen am <body>, damit Knöpfe dafür nur dann erscheinen.
async function features() {
  const h = await hello();
  document.body.classList.toggle('srv-on', !!h.ok);
  document.body.classList.toggle('ai-on', !!(h.ok && h.ai));
  document.body.classList.toggle('yt-on', !!(h.ok && h.youtube));
  document.body.classList.toggle('key-on', hasKey());
}
// Geteilte Themen der Klasse holen; wenn neu, Seite neu zeichnen
async function sync() {
  // Nur Übersichtsseiten neu zeichnen, damit niemand mitten in einer Aufgabe oder einem Spiel gestört wird
  if (await syncCatalog() && /^#?\/?$|^#\/fach\//.test(location.hash)) route();
}
window.addEventListener('lernapp:login', () => { features(); sync(); });
window.addEventListener('lernapp:catalog', () => sync());

// ---------- Reiter „Weiter“: führt zu dem, was gerade läuft ----------
// Laufende Probeklausur > angefangene Lern-Session > zuletzt geöffneter Abschnitt
function contTarget() {
  const S = state();
  const ex = (S.exams || []).find(x => x.run && !x.run.done);
  if (ex) return ex.type === 'test' ? { href: `#/test/${ex.id}/probe`, emo: '📝', label: 'Test', title: 'Übungstest fortsetzen', live: true }
    : { href: `#/klausur/${ex.id}/probe`, emo: '📝', label: 'Klausur', title: 'Probeklausur fortsetzen', live: true };
  const ss = openSession();
  if (ss) return { href: '#/session/weiter', emo: '⏱️', label: 'Session', title: `Lern-Session fortsetzen (${ss.i} von ${ss.items.length})`, live: true };
  if (S.last?.tid) return { href: `#/thema/${S.last.tid}${S.last.mode ? '/' + S.last.mode : ''}${S.last.pid ? '/' + S.last.pid : ''}`, emo: '▶️', label: 'Weiter', title: 'Weiter lernen, wo du aufgehört hast' };
  return null;
}
function updateCont(path) {
  const a = document.getElementById('navcont');
  if (!a) return;
  const t = contTarget();
  a.href = t ? t.href : '#/';
  a.title = t ? t.title : 'Hier erscheint, was du gerade lernst';
  a.classList.toggle('idle', !t);
  a.classList.toggle('live', !!t?.live);
  a.innerHTML = `<span class="ni" aria-hidden="true">${t ? t.emo : '▶️'}</span><span class="nl">${t ? t.label : 'Weiter'}</span>`;
  a.setAttribute('aria-label', t ? t.title : 'Weiter: noch nichts angefangen');
  // Bin ich gerade dort? Dann ist dieser Reiter markiert statt „Start“
  const here = t && path && (t.href.startsWith('#/session') ? path.startsWith('/session') : /^#\/(klausur|test)\//.test(t.href) ? path === t.href.slice(1) : path.split('/').slice(0, 3).join('/') === t.href.slice(1).split('/').slice(0, 3).join('/'));
  if (here) { document.querySelectorAll('[data-nav]').forEach(x => x.removeAttribute('aria-current')); a.setAttribute('aria-current', 'page'); }
  else a.removeAttribute('aria-current');
}
window.addEventListener('lernapp:nav', () => updateCont(decodeURIComponent(location.hash.replace(/^#/, '')) || '/'));

// ---------- Pfeil oben links: zurück zur vorigen Seite ----------
// Reiter und Abschnitte desselben Themas zählen als eine Seite (der Pfeil springt nicht durch jeden Reiter).
const navStack = [];
const pageKey = p => { const s = p.split('/'); return s[1] === 'thema' ? s.slice(0, 3).join('/') + (s[3] ? '/·' : '') : s.slice(0, 3).join('/'); };
function parentOf(p) {
  const s = p.split('/');
  if (s[1] === 'thema' && s[3]) return `/thema/${s[2]}`;
  if (s[1] === 'spiel') return `/thema/${s[2]}`;
  if ((s[1] === 'klausur' || s[1] === 'test') && s[3]) return `/${s[1]}/${s[2]}`;
  if (s[1] === 'lerntyp' || s[1] === 'start' || s[1] === 'widget') return '/profil';
  return '/';
}
function trackNav(path) {
  if (path === '/') { navStack.length = 0; navStack.push('/'); }
  else if (navStack.length > 1 && pageKey(navStack[navStack.length - 2]) === pageKey(path)) navStack.pop(); // Zurück-Taste des Browsers
  else if (navStack.length && pageKey(navStack[navStack.length - 1]) === pageKey(path)) navStack[navStack.length - 1] = path;
  else { navStack.push(path); if (navStack.length > 40) navStack.shift(); }
  document.getElementById('hback').hidden = path === '/' || (path === '/start' && !state().profile);
}
document.getElementById('hback').addEventListener('click', () => {
  const cur = navStack.pop() || decodeURIComponent(location.hash.replace(/^#/, '')) || '/';
  const prev = navStack.pop();
  location.hash = '#' + (prev || parentOf(cur));
});

let lastPath = '';
async function route() {
  const path = decodeURIComponent(location.hash.replace(/^#/, '')) || '/';
  if (!state().profile && path !== '/start') { location.replace('#/start'); return; }
  trackNav(path);
  updateHeader();
  runCleanup();
  setChatCtx(null);
  app.onclick = app.oninput = app.onchange = app.onsubmit = app.onkeydown = null;
  for (const [re, view, nav] of routes) {
    const m = path.match(re);
    if (!m) continue;
    document.querySelectorAll('[data-nav]').forEach(a => { if (a.dataset.nav === nav) a.setAttribute('aria-current', 'page'); else a.removeAttribute('aria-current'); });
    try {
      await view(app, ...m.slice(1));
    } catch (err) {
      console.error(err);
      const gone = /nicht gefunden/.test(err.message || '');
      app.innerHTML = gone ? `<div class="panel"><h1 class="t3">Das gibt es hier nicht (mehr)</h1><p>Vielleicht wurde das Thema gelöscht. Dein Fortschritt in den anderen Themen ist gespeichert.</p><div class="row"><a class="b pri" href="#/">Zur Startseite</a></div></div>`
        : `<div class="panel"><h1 class="t3">Diese Seite konnte nicht geladen werden</h1><p>Dein Fortschritt ist gespeichert. Prüf kurz dein Internet und versuch es nochmal.</p>
        <div class="row"><button type="button" class="b pri" data-retry>Nochmal versuchen</button><a class="b" href="#/">Zur Startseite</a></div><p class="muted small">Fehler: ${esc(err.message || err)}</p></div>`;
      if (!gone) app.querySelector('[data-retry]').onclick = () => route();
    }
    renderMath(app);
    updateCont(path); // nach der Seite: die merkt sich z. B. den zuletzt geöffneten Abschnitt
    const samePage = path.split('/').slice(0, 3).join('/') === lastPath.split('/').slice(0, 3).join('/');
    if (!samePage) { window.scrollTo(0, 0); app.focus({ preventScroll: true }); }
    lastPath = path;
    flushPendingMilestone();
    return;
  }
  location.replace('#/');
}

window.addEventListener('hashchange', () => { route(); refreshChat(); });
// Höhe der Kopfzeile merken: daran kleben die Reiter beim Scrollen (ohne Spalt, auf jedem Gerät)
const topBar = document.querySelector('.top');
if (topBar && window.ResizeObserver) new ResizeObserver(() => document.documentElement.style.setProperty('--toph', topBar.offsetHeight + 'px')).observe(topBar);
initChat();
features();
// Offline-Ersatz und „App installieren“ (nur online über https, nicht beim lokalen Testen)
if ('serviceWorker' in navigator && location.protocol === 'https:') navigator.serviceWorker.register('sw.js').catch(() => {});
loadIndex().then(route).then(sync).catch(err => {
  app.innerHTML = `<div class="panel"><h1 class="t3">Die App konnte nicht geladen werden</h1><p>Dein Fortschritt ist gespeichert. Prüf kurz dein Internet und versuch es nochmal.</p>
    <div class="row"><button type="button" class="b pri" data-retry>Nochmal versuchen</button></div><p class="muted small">Fehler: ${esc(err.message || err)}</p></div>`;
  app.querySelector('[data-retry]').onclick = () => location.reload();
});
