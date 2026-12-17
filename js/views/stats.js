// Statistik: Was sitzt, was wackelt – pro Fach, Thema und Abschnitt
import { subject, course, colorVar } from '../data.js';
import { state, mastery, masteryOf, level, lastActivity, histCount } from '../store.js';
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
    return `<div class="mrow" style="--c:${colorVar(sid)}"><a class="name" href="#/thema/${t.id}/lernen/${pt.id}">${esc(pt.title)}<br><span class="muted small">${esc(t.title)}${lastActivity(pt.pk) ? ' · zuletzt ' + ago(lastActivity(pt.pk)) : ''}</span></a><div class="bar" style="max-width:160px"><i style="width:${m ?? 0}%"></i></div><span class="ms ${lv.id}">${m != null ? m + ' %' : lv.label}</span></div>`;
  };

  let h = `<div class="pagehead"><h1>Deine Statistik</h1><p>Hier siehst du, welche Themen schon sitzen und wo es noch hakt. Alles bleibt auf deinem Gerät.</p></div>
  <div class="kpis"><div class="kpi"><b>${S.count.tasks}</b><span>Aufgaben gelöst</span></div><div class="kpi"><b>${S.count.cards}</b><span>Karteikarten abgefragt</span></div><div class="kpi"><b>${S.count.games}</b><span>Spiele gespielt</span></div><div class="kpi"><b>${fit.length}</b><span>Abschnitte sitzen</span></div></div>`;

  h += `<div class="grid" style="margin-top:14px;grid-template-columns:repeat(auto-fit,minmax(300px,1fr))">
    <section class="panel" style="margin:0"><h3>Hier hakt es noch</h3>${weak.length ? weak.slice(0, 6).map(row).join('') : '<p class="muted">Noch nichts Wackeliges. Entweder alles läuft gut, oder du hast noch nicht genug geübt.</p>'}</section>
    <section class="panel" style="margin:0"><h3>Hier bist du fit</h3>${fit.length ? fit.slice(0, 6).map(row).join('') : '<p class="muted">Noch kein Abschnitt sitzt sicher. Üb ein bisschen, dann füllt sich das.</p>'}</section></div>`;

  p.subjects.forEach(sid => {
    const s = subject(sid), c = course(p.courses[sid]);
    if (!s || !c) return;
    const ts = mine.filter(x => x.c.id === c.id);
    const m = masteryOf(ts.flatMap(x => x.t.parts.map(pt => pt.pk)));
    h += `<section class="panel subjstat" style="--c:${colorVar(sid)}"><div class="row" style="margin:0;justify-content:space-between"><h3>${esc(s.name)} <span class="lvl ${c.level}">${c.level}</span></h3><span class="ms ${level(m).id}">${m != null ? m + ' %' : 'neu'}</span></div>`;
    if (!ts.length) h += `<p class="muted">Noch keine Themen in ${esc(c.name)}.</p>`;
    ts.forEach(({ t }) => {
      h += `<h4 style="margin:12px 0 2px">${esc(t.title)}</h4>`;
      h += t.parts.filter(pt => pt.tasks.length || pt.cards.length).map(pt => row({ sid, t, pt, m: mastery(pt.pk) })).join('');
    });
    h += `</section>`;
  });

  h += `<details class="panel"><summary><b>Wie wird das gemessen?</b></summary><p>Jede Antwort zählt: Aufgaben am stärksten, dann Karteikarten, dann Spiele. Richtig beim ersten Versuch bringt am meisten. Tipps und der Lösungsweg zählen etwas weniger. Neuere Ergebnisse wiegen schwerer als alte, du kannst dich also immer verbessern. Bei wenigen Antworten bleibt der Wert vorsichtig in der Mitte.</p>
  <p>Unter 45 % gilt ein Abschnitt als <b>wackelig</b>. Dann zeigt dir die App einen einfacheren Weg: erst Merke und Beispiel Schritt für Schritt, leichte Aufgaben zuerst, Tipps automatisch. Ab 75 % <b>sitzt</b> er.</p>
  <p class="muted small">Ergebnisse gesamt: ${parts.reduce((a, x) => a + histCount(x.pt.pk), 0)}</p></details>`;
  app.innerHTML = h;
}
