// Lerntyp festlegen: 1–2 Typen antippen, wer unsicher ist macht den Mini-Test, dazu eine eigene Beschreibung.
// Wird in der Einrichtung (Schritt 2) und als eigene Seite (#/lerntyp, aus Profil und Startseite) benutzt.
import { TYPES, QUIZ, quizResult, typeOf, NOTE_MAX } from '../learn.js';
import { state, setProfile } from '../store.js';
import { esc, shuffle, toast } from '../ui.js';

export const ltState = (l = state().profile?.learn) => ({ types: [...(l?.types || [])], note: l?.note || '', quiz: null, result: null });

export function ltHtml(st) {
  if (st.quiz) {
    const q = st.quiz, [qt, opts] = QUIZ[q.i], sel = q.ans[q.i] || [], last = q.i === QUIZ.length - 1;
    return `<section class="panel ltq" aria-live="polite"><div class="crumbs">Frage ${q.i + 1} von ${QUIZ.length}</div>
      <div class="steps-ind" aria-hidden="true">${QUIZ.map((_, i) => `<i class="${i <= q.i ? 'on' : ''}"></i>`).join('')}</div>
      <h2 class="t3">${esc(qt)}</h2><p class="muted small" style="margin:-6px 0 10px">Du kannst auch mehrere antippen.</p>
      <div class="ltq-opts">${q.ord[q.i].map(j => `<button type="button" class="ltq-o" data-qa="${j}" aria-pressed="${sel.includes(j)}"><span class="ltq-box" aria-hidden="true">${sel.includes(j) ? '✓' : ''}</span><span>${esc(opts[j])}</span></button>`).join('')}</div>
      <div class="row ltq-nav"><button type="button" class="b sm" data-lt="qback">← Zurück</button><button type="button" class="b sm ghost" data-lt="qcancel">Test abbrechen</button>
        <button type="button" class="b pri ltq-next" data-lt="qnext" ${sel.length ? '' : 'disabled'}>${last ? 'Ergebnis zeigen' : 'Weiter →'}</button></div></section>`;
  }
  let h = '';
  if (st.result) {
    const max = Math.max(1, ...st.result.pts);
    h += `<section class="panel ltres"><h2 class="t3">Dein Test-Ergebnis</h2>${TYPES.map((t, i) => `<div class="ltbar-row"><span>${t.emo} ${esc(t.name)}</span><i style="--w:${Math.round(st.result.pts[i] / max * 100)}%"></i><b>${st.result.pts[i]}</b></div>`).join('')}
      <p class="muted small" style="margin:8px 0 0">${st.result.top.length ? `Vorschlag: <b>${esc(st.result.top.map(id => typeOf(id).name).join(' und '))}</b>. Ist unten schon ausgewählt, du kannst es ändern.` : 'Kein klares Ergebnis. Wähl unten einfach aus, was zu dir passt.'}</p></section>`;
  }
  h += `<div class="lt-grid">${TYPES.map(t => `<button type="button" class="ltcard" data-lt-type="${t.id}" aria-pressed="${st.types.includes(t.id)}">
      <span class="lt-emo" aria-hidden="true">${t.emo}</span><span class="lt-b"><b>${esc(t.name)}</b><span class="lt-s">${esc(t.short)}</span><small>${esc(t.desc)}</small></span></button>`).join('')}</div>
    <div class="row" style="margin-top:10px"><button type="button" class="b${st.result ? ' sm' : ''}" data-lt="quiz">🤔 ${st.result ? 'Test nochmal machen' : 'Weiß ich nicht: kurzer Test (6 Fragen)'}</button></div>`;
  if (st.types.length) h += `<section class="sec ltapp"><h2 class="t3">So passt sich die App an</h2><ul>${st.types.map(id => { const t = typeOf(id); return `<li><b>${t.emo} ${esc(t.name)}:</b> ${esc(t.app)}</li>`; }).join('')}</ul></section>`;
  h += `<div class="field"><label for="ltnote">Beschreib in eigenen Worten, wie du am besten lernst <span class="muted small">(freiwillig)</span></label>
    <textarea class="in-txt lt-note" id="ltnote" rows="3" maxlength="${NOTE_MAX}" placeholder="z. B. Ich brauche kurze Erklärungen mit Beispielen aus dem Fußball. Lange Texte überfordern mich. Eselsbrücken helfen mir.">${esc(st.note)}</textarea>
    <p class="muted small" style="margin:0"><span id="ltcount">${st.note.length}</span>/${NOTE_MAX} Zeichen. Die KI richtet ihre Erklärungen und deine KI-Aufgaben danach aus. Das bleibt auf diesem Gerät und wird nur bei deinen eigenen KI-Anfragen mitgeschickt. Schreib keine Namen oder privaten Daten hinein.</p></div>
    <p class="note">💡 Gut zu wissen: Am besten lernt man, wenn man mehrere Wege mischt. Darum kommt dein Lerntyp zuerst und öfter dran, die anderen Wege bleiben aber dabei.</p>`;
  return h;
}

// Klicks im Lerntyp-Teil. Gibt true zurück, wenn neu gezeichnet werden muss.
export function ltClick(e, st) {
  const tb = e.target.closest('[data-lt-type]');
  if (tb) {
    const id = tb.dataset.ltType;
    if (st.types.includes(id)) st.types = st.types.filter(x => x !== id);
    else if (st.types.length >= 2) { toast('Wähl höchstens 2 Lerntypen, deine stärksten.'); return false; }
    else st.types = [...st.types, id];
    return true;
  }
  const a = e.target.closest('[data-lt]')?.dataset.lt;
  if (a === 'quiz') { st.quiz = { i: 0, ans: [], ord: QUIZ.map(() => shuffle([0, 1, 2, 3])) }; return true; }
  if (a === 'qcancel') { st.quiz = null; return true; }
  if (a === 'qback') { if (st.quiz.i === 0) st.quiz = null; else st.quiz.i--; return true; }
  if (a === 'qnext' && st.quiz) {
    if (!(st.quiz.ans[st.quiz.i] || []).length) return false;
    if (st.quiz.i < QUIZ.length - 1) st.quiz.i++;
    else { st.result = quizResult(st.quiz.ans); if (st.result.top.length) st.types = st.result.top; st.quiz = null; }
    return true;
  }
  // Antwort an- oder abwählen (mehrere pro Frage möglich), weiter geht es erst mit „Weiter“
  const qa = e.target.closest('[data-qa]');
  if (qa && st.quiz) {
    const j = +qa.dataset.qa, cur = st.quiz.ans[st.quiz.i] || [];
    st.quiz.ans[st.quiz.i] = cur.includes(j) ? cur.filter(x => x !== j) : [...cur, j];
    return true;
  }
  return false;
}
export function ltInput(e, st) {
  if (e.target.id !== 'ltnote') return false;
  st.note = e.target.value.slice(0, NOTE_MAX);
  const c = document.getElementById('ltcount'); if (c) c.textContent = st.note.length;
  return true;
}
export const ltValue = st => ({ types: st.types, note: st.note.replace(/\s+/g, ' ').trim().slice(0, NOTE_MAX), at: Date.now() });

// Eigene Seite: #/lerntyp (aus dem Profil) oder #/lerntyp/start (von der Startseite)
export function learnTypeView(app, from) {
  const st = ltState();
  const back = from === 'start' ? '#/' : '#/profil';
  const draw = () => {
    app.innerHTML = `<div class="pagehead"><div class="crumbs"><a href="${back}">${from === 'start' ? 'Start' : 'Profil'}</a> › Lerntyp</div><h1>Wie lernst du am besten?</h1>
      <p>Tipp 1–2 Lerntypen an, die zu dir passen. Die App und die KI richten sich danach.</p></div>${ltHtml(st)}
      ${st.quiz ? '' : `<div class="row"><button type="button" class="b pri" style="--c:var(--acc)" data-lt="save">Speichern</button><a class="b" href="${back}">Abbrechen</a></div>`}`;
  };
  app.onclick = e => {
    if (e.target.closest('[data-lt="save"]')) {
      setProfile({ ...state().profile, learn: ltValue(st) });
      toast(st.types.length || st.note.trim() ? 'Lerntyp gespeichert. Die App passt sich jetzt an.' : 'Gespeichert.');
      location.hash = back; return;
    }
    if (ltClick(e, st)) { draw(); if (st.quiz) app.querySelector('.ltq')?.scrollIntoView({ block: 'nearest' }); }
  };
  app.oninput = e => ltInput(e, st);
  draw();
}
