// Operatoren eines Fachs: Liste, Karteikarten und Quiz, damit man sie sich für Klausur und Abi einprägt
import { subject, colorVar, subjEmoji } from '../data.js';
import { cardState, rateCard, isDue } from '../store.js';
import { esc, shuffle, toast } from '../ui.js';
import { setChatCtx } from '../chat.js';
import { LISTS, listKey, afbLabel } from '../operators.js';

const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
const names = e => e.o.map(cap).join(' / ');

export function opsView(app, sid, mode = 'liste') {
  const s = subject(sid);
  const key = listKey(sid, s?.name), L = LISTS[key];
  const pk = 'op/' + key;
  const cid = e => `${pk}/${e.o[0]}`;
  setChatCtx({ subject: s?.name || '', label: 'Operatoren' + (s ? ' in ' + s.name : '') });

  const tabs = [['liste', 'Liste'], ['karten', 'Karteikarten'], ['quiz', 'Quiz']];
  let h = `<div style="--c:${colorVar(sid)}"><div class="crumbs"><a href="#/">Start</a> › ${s ? `<a href="#/fach/${esc(sid)}">${esc(s.name)}</a> › ` : ''}Operatoren</div>
    <div class="banner"><span class="emo big" aria-hidden="true">🎯</span><div class="banner-b"><h1>Operatoren${s ? ' in ' + esc(s.name) : ''}</h1>
    <p class="muted" style="margin:4px 0 0">Das Verb am Anfang der Aufgabe sagt, was du tun musst. Wer das weiß, verschenkt keine Punkte.</p></div></div>
    <div class="seg" role="tablist" style="margin:0 0 16px">${tabs.map(([m, l]) => `<a role="tab" class="${m === mode ? 'on' : ''}" aria-selected="${m === mode}" href="#/operatoren/${esc(sid)}/${m}">${l}</a>`).join('')}</div>
    <div id="opmain"></div>
    <p class="muted small" style="margin-top:22px">Quelle: <a href="${esc(L.url)}" target="_blank" rel="noopener">${esc(L.src)}</a>. Die Erklärungen sind kurz in eigenen Worten. ${esc(L.afbNote)}</p></div>`;
  app.innerHTML = h;
  const main = app.querySelector('#opmain');

  if (mode === 'karten') return cards(main, L, pk, cid);
  if (mode === 'quiz') return quiz(main, L, pk, cid);

  // ---------- Liste ----------
  const row = e => `<div class="oprow"><div class="oprow-h"><b>${esc(names(e))}</b>${e.afb ? `<span class="pf">${esc(afbLabel(e.afb))}</span>` : ''}${cardState(cid(e)).box >= 3 ? '<span class="pf ok">sitzt</span>' : ''}</div><p>${esc(e.d)}</p></div>`;
  if (L.ops.some(e => e.afb === 'I')) {
    const g = { I: 'AFB I · Wiedergeben', II: 'AFB II · Erklären und anwenden', III: 'AFB III · Beurteilen und eigene Lösungen' };
    main.innerHTML = Object.entries(g).map(([k, t]) => `<h2 class="subtitle">${t}</h2><div class="oplist">${L.ops.filter(e => e.afb === k).map(row).join('')}</div>`).join('');
  } else {
    main.innerHTML = `<div class="oplist">${[...L.ops].sort((a, b) => a.o[0].localeCompare(b.o[0], 'de')).map(row).join('')}</div>`;
  }
  main.insertAdjacentHTML('beforeend', `<div class="row" style="margin-top:16px"><a class="b pri" href="#/operatoren/${esc(sid)}/karten">Mit Karteikarten lernen</a><a class="b" href="#/operatoren/${esc(sid)}/quiz">Quiz starten</a></div>`);
}

// ---------- Karteikarten: Operator vorne, Bedeutung hinten ----------
function cards(main, L, pk, cid) {
  const due = L.ops.filter(e => isDue(cid(e)));
  const queue = shuffle(due.length ? due : L.ops);
  let i = 0, shown = false, done = 0;
  const draw = () => {
    if (i >= queue.length) {
      main.innerHTML = `<div class="panel emptyst"><span class="emo big" aria-hidden="true">🎉</span><h2 class="t3">Alle Karten durch</h2><p class="muted">${done} Operatoren wiederholt. Was du nicht wusstest, kommt bald wieder dran.</p><div class="row" style="justify-content:center"><button class="b pri" data-op="again">Nochmal alle</button></div></div>`;
      return;
    }
    const e = queue[i], st = cardState(cid(e));
    main.innerHTML = `<div class="fc-wrap"><div class="fc-info"><span>Karte ${i + 1} von ${queue.length}${due.length ? '' : ' · nichts fällig, du übst alle'}</span><span>${st.box ? 'Fach ' + st.box : 'neue Karte'}</span></div>
      <button class="fc${shown ? ' flip' : ''}" type="button" data-op="show" aria-label="Karte umdrehen"><div class="fc-in"><div class="fc-side"><small>Was verlangt …</small><div><b>${esc(names(e))}</b></div></div>
      <div class="fc-side fc-back"><small>Bedeutung${e.afb ? ' · ' + esc(afbLabel(e.afb)) : ''}</small><div>${esc(e.d)}</div></div></div></button>
      <p class="muted small" style="text-align:center;margin:8px 0 0">Erst selbst überlegen, dann antippen zum Umdrehen.</p>
      <div class="fc-rate"${shown ? '' : ' hidden'}><button class="b no" data-op="r0">Wusste ich nicht</button><button class="b mid" data-op="r1">Unsicher</button><button class="b yes" data-op="r2">Wusste ich</button></div></div>`;
  };
  main.onclick = ev => {
    const a = ev.target.closest('[data-op]')?.dataset.op;
    if (!a) return;
    if (a === 'show') { shown = !shown; main.querySelector('.fc')?.classList.toggle('flip', shown); main.querySelector('.fc-rate').hidden = false; }
    else if (a === 'again') { queue.splice(0, queue.length, ...shuffle(L.ops)); i = 0; done = 0; shown = false; draw(); }
    else if (a[0] === 'r') { rateCard(pk, cid(queue[i]), +a[1]); done++; i++; shown = false; draw(); }
  };
  draw();
}

// ---------- Quiz: Bedeutung → Operator (und umgekehrt) ----------
function quiz(main, L, pk, cid) {
  const N = Math.min(10, L.ops.length);
  const qs = shuffle(L.ops).slice(0, N).map((e, k) => {
    const others = shuffle(L.ops.filter(x => x !== e)).slice(0, 3);
    return k % 2
      ? { e, q: `Was verlangt <b>„${esc(cap(e.o[0]))}“</b>?`, opts: shuffle([e, ...others]).map(x => ({ t: esc(x.d), ok: x === e })) }
      : { e, q: `Welcher Operator passt? <i>„${esc(e.d)}“</i>`, opts: shuffle([e, ...others]).map(x => ({ t: esc(names(x)), ok: x === e })) };
  });
  let i = 0, right = 0, answered = false;
  const draw = () => {
    if (i >= qs.length) {
      main.innerHTML = `<div class="panel emptyst"><span class="emo big" aria-hidden="true">${right >= N * 0.8 ? '🏆' : '💪'}</span><h2 class="t3">${right} von ${N} richtig</h2><p class="muted">${right >= N * 0.8 ? 'Stark, die Operatoren sitzen!' : 'Schau dir die Liste nochmal an und versuch es gleich wieder.'}</p><div class="row" style="justify-content:center"><button class="b pri" data-q="again">Neue Runde</button></div></div>`;
      return;
    }
    const x = qs[i];
    main.innerHTML = `<p class="muted small">Frage ${i + 1} von ${N} · ${right} richtig</p><div class="panel"><p class="qq">${x.q}</p>
      <div class="opts">${x.opts.map((o, k) => `<button class="opt" type="button" data-q="o${k}">${o.t}<span class="fb"></span></button>`).join('')}</div>
      <div class="row" style="margin-top:10px"><button class="b pri" data-q="next" hidden>Weiter</button></div></div>`;
    answered = false;
  };
  main.onclick = ev => {
    const b = ev.target.closest('[data-q]');
    if (!b) return;
    const a = b.dataset.q;
    if (a === 'again') { opsQuizRestart(main, L, pk, cid); return; }
    if (a === 'next') { i++; draw(); return; }
    if (a[0] === 'o' && !answered) {
      answered = true;
      const x = qs[i], o = x.opts[+a.slice(1)];
      main.querySelectorAll('.opt').forEach((el, k) => { if (x.opts[k].ok) el.classList.add('y'); });
      if (o.ok) { right++; b.querySelector('.fb').textContent = 'Richtig!'; }
      else { b.classList.add('n'); b.querySelector('.fb').textContent = 'Leider falsch.'; }
      rateCard(pk, cid(x.e), o.ok ? 2 : 0);
      main.querySelector('[data-q="next"]').hidden = false;
      if (i === qs.length - 1 && o.ok && right === N) toast('Alles richtig!');
    }
  };
  draw();
}
const opsQuizRestart = (main, L, pk, cid) => quiz(main, L, pk, cid);
