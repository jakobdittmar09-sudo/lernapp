// Statistik: Was sitzt, was wackelt – pro Fach, Thema und Abschnitt
import { subject, course, colorVar } from '../data.js';
import { state, mastery, masteryOf, level, lastActivity, histCount, weekStats, goal } from '../store.js';
import { esc } from '../ui.js';
import { loadMyTopics } from './home.js';

const ago = at => {
  if (!at) return '';
  const d = Math.floor((Date.now() - at) / 864e5);
  return d === 0 ? 'heute' : d === 1 ? 'gestern' : `vor ${d} Tagen`;
};

export async function statsView(app) {
  const S = state(), p = S.profile;
  const mine = await loadMyTopics();
  const parts = mine.flatMap(({ sid, t }) => t.parts.filter(pt => pt.tasks.length || pt.cards.length).map(pt => ({ sid, t, pt, m: mastery(pt.pk) })));
  const weak = parts.filter(x => x.m != null && x.m < 45).sort((a, b) => a.m - b.m);
  const fit = parts.filter(x => x.m != null && x.m >= 75).sort((a, b) => b.m - a.m);

  const row = ({ sid, t, pt, m }) => {
    const lv = level(m);
    return `<div class="mrow" style="--c:${colorVar(sid)}"><a class="name" href="#/thema/${t.id}/lernen/${pt.id}">${esc(pt.title)}<br><span class="muted small">${esc(t.title)}${lastActivity(pt.pk) ? ` · zuletzt ${ago(lastActivity(pt.pk))} · ${histCount(pt.pk)} ${histCount(pt.pk) === 1 ? 'Antwort' : 'Antworten'}` : ''}</span></a><div class="bar" style="max-width:160px"><i style="width:${m ?? 0}%"></i></div><span class="ms ${lv.id}">${m != null ? m + ' %' : lv.label}</span></div>`;
  };

  const wk = weekStats(), tillDay = wk.len === 7 ? '' : ` bis ${new Date().toLocaleDateString('de-DE', { weekday: 'long' })}`;
  let h = `<div class="pagehead"><h1>Deine Statistik</h1><p>Hier siehst du, welche Themen schon sitzen und wo es noch hakt. Alles bleibt auf deinem Gerät.</p></div>
  <div class="kpis k3"><div class="kpi"><span>Abschnitte sitzen</span><b>${fit.length} <small>von ${parts.length}</small></b><em>${weak.length ? `${weak.length} ${weak.length === 1 ? 'ist' : 'sind'} noch wackelig` : 'ab 75 % sitzt ein Abschnitt'}</em></div>
    <div class="kpi"><span>Lernschritte diese Woche</span><b>${wk.now.steps}</b><em>letzte Woche${tillDay}: ${wk.prev.steps}</em></div>
    <div class="kpi"><span>Tagesziel geschafft</span><b>${wk.now.full} <small>von ${wk.len} ${wk.len === 1 ? 'Tag' : 'Tagen'}</small></b><em>letzte Woche${tillDay}: ${wk.prev.full}</em></div></div>
  <p class="muted small" style="margin:8px 2px 0">Insgesamt: ${S.count.tasks} Aufgaben gelöst, ${S.count.cards} Karteikarten abgefragt, ${S.count.games} Spiele gespielt. Dein Tagesziel: ${goal()} Lernschritte.</p>`;

  h += `<div class="grid" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <section class="panel" style="margin:0"><h2 class="t3">Hier hakt es noch</h2>${weak.length ? weak.slice(0, 6).map(row).join('') : '<p class="muted">Noch nichts Wackeliges. Entweder alles läuft gut, oder du hast noch nicht genug geübt.</p>'}</section>
    <section class="panel" style="margin:0"><h2 class="t3">Hier bist du fit</h2>${fit.length ? fit.slice(0, 6).map(row).join('') : '<p class="muted">Noch kein Abschnitt sitzt sicher. Üb ein bisschen, dann füllt sich das.</p>'}</section></div>`;

  // Fächer sind zugeklappt: erst der Überblick, Einzelheiten auf Antippen
  const none = [];
  h += `<h2 class="subtitle">Alle Fächer</h2>`;
  p.subjects.forEach(sid => {
    const s = subject(sid), c = course(p.courses[sid]);
    if (!s || !c) return;
    const ts = mine.filter(x => x.c.id === c.id);
    if (!ts.length) { none.push(s.name); return; }
    const m = masteryOf(ts.flatMap(x => x.t.parts.map(pt => pt.pk)));
    const ps = parts.filter(x => x.sid === sid), ok = ps.filter(x => x.m != null && x.m >= 75).length;
    h += `<details class="panel subjstat" style="--c:${colorVar(sid)}"><summary><span class="ss-t"><b>${esc(s.name)}</b> <span class="lvl ${c.level}">${c.level}</span><small>${ok} von ${ps.length} Abschnitten sitzen</small></span><span class="ms ${level(m).id}">${m != null ? m + ' %' : 'neu'}</span></summary>`;
    ts.forEach(({ t }) => {
      h += `<h3 class="t4" style="margin:12px 0 2px">${esc(t.title)}</h3>`;
      h += t.parts.filter(pt => pt.tasks.length || pt.cards.length).map(pt => row({ sid, t, pt, m: mastery(pt.pk) })).join('');
    });
    h += `</details>`;
  });
  if (none.length) h += `<p class="muted small">Noch ohne Themen: ${none.map(esc).join(', ')}</p>`;

  h += `<details class="panel"><summary><b>Wie wird das gemessen?</b></summary><p>Jede Antwort zählt: Aufgaben am stärksten, dann Karteikarten, dann Spiele. Richtig beim ersten Versuch bringt am meisten. Tipps und der Lösungsweg zählen etwas weniger. Neuere Ergebnisse wiegen schwerer als alte, du kannst dich also immer verbessern. Bei wenigen Antworten bleibt der Wert vorsichtig in der Mitte.</p>
  <p>Unter 45 % gilt ein Abschnitt als <b>wackelig</b>. Dann zeigt dir die App einen einfacheren Weg: erst Merke und Beispiel Schritt für Schritt, leichte Aufgaben zuerst, Tipps automatisch. Ab 75 % <b>sitzt</b> er.</p>
  <p class="muted small">Ergebnisse gesamt: ${parts.reduce((a, x) => a + histCount(x.pt.pk), 0)}</p></details>`;
  app.innerHTML = h;
}
