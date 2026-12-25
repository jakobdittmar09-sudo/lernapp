// Bausteine: Merke-Kasten, Beispiel, Videos, Aufgaben (inkl. Klick-Logik)
import { esc, shuffle, renderMath, toast, plain } from '../ui.js';
import { renderViz } from '../viz.js';
import { recordCheck, taskDone, isDone, markWrong, clearWrong } from '../store.js';
import { askAI, setChatTask } from '../chat.js';
import { topicMeta, course, subject } from '../data.js';
import { LISTS, listKey, detectOp, findOp, afbLabel } from '../operators.js';

// ---------- Operatoren ----------
const reEsc = s => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
const cap = s => s.charAt(0).toUpperCase() + s.slice(1);
// Welcher Operator steckt in der Aufgabe? (Angabe der KI hat Vorrang, sonst im Text suchen)
export function taskOp(t) {
  if (t._op !== undefined) return t._op;
  const sid = course(topicMeta(String(t.pk || '').split('/')[0])?.course)?.subject;
  const key = listKey(sid, subject(sid)?.name);
  let hit = t.op ? findOp(key, t.op) : null;
  if (!hit) hit = detectOp(key, t.prompt) || (t.checks?.[0] && !plain(t.prompt) ? detectOp(key, t.checks[0].q) : null);
  return (t._op = hit ? { ...hit, key, sid } : null);
}
export function opInfoHtml(op, taskAfb) {
  const L = LISTS[op.key];
  const afb = afbLabel(taskAfb) || (op.entry.afb ? 'meist ' + afbLabel(op.entry.afb) + (op.key === 'deutsch' ? ' (Richtwert)' : '') : '');
  return `<div class="opinfo"><p><b>${esc(cap(op.name))}</b>${afb ? ` <span class="pf">${esc(afb)}</span>` : ''}</p><p>${esc(op.entry.d)}</p>
    ${afb ? '' : `<p class="muted small">${esc(L.afbNote)}</p>`}
    <p class="muted small">Quelle: ${esc(L.src)} · <a href="#/operatoren/${esc(op.sid || 'x')}">Alle Operatoren üben</a></p></div>`;
}
function markOp(html, word) {
  if (!word) return html;
  return html.replace(new RegExp('(^|[\\s>(„"])(' + reEsc(word) + ')(?=[\\s,.:;!?<])'), '$1<b class="opw">$2</b>');
}

// ---------- Merke ----------
export function merkeHtml(list) {
  if (!list || !list.length) return '';
  const li = m => {
    if (typeof m === 'object') return `<li class="plain">${renderViz(m)}</li>`;
    if (m.startsWith('F:')) return `<li class="f">${m.slice(2)}</li>`;
    if (m.startsWith('E:')) return `<li><span class="err">${m.slice(2)}</span></li>`;
    if (m.startsWith('T:')) return `<li class="plain">${m.slice(2)}</li>`;
    return `<li>${m}</li>`;
  };
  return `<section class="sec merke"><h2 class="t3">Merke</h2><ul>${list.map(li).join('')}</ul></section>`;
}

// ---------- Schritte (Beispiel / Lösungsweg) ----------
export function stepsHtml(steps, stepwise = false) {
  return `<ol class="steps">${steps.map((s, i) => {
    const hid = stepwise && i > 0 ? ' class="hid"' : '';
    if (typeof s === 'object') return `<li${hid}>${s.t}${s.plot ? `<div class="plotwrap">${renderViz({ type: 'plot', bare: true, ...s.plot })}</div>` : ''}</li>`;
    return `<li${hid}>${s}</li>`;
  }).join('')}</ol>`;
}

export function beispielHtml(b, easy) {
  if (!b) return '';
  return `<section class="sec" id="bsp"><h2 class="t3">Beispiel</h2><p style="margin:0">${b.task}</p>
    <div class="bsteps">${stepsHtml(b.steps, easy)}</div>
    <div class="row">${easy ? `<button class="b pri" data-act="bstep">Nächster Schritt</button>` : `<button class="b sm" data-act="bstepmode">Schritt für Schritt ansehen</button>`}</div></section>`;
}

export function handleBeispiel(e) {
  const nx = e.target.closest('[data-act="bstep"]');
  if (nx) {
    const sec = nx.closest('section');
    const hidden = sec.querySelector('ol.steps li.hid');
    if (hidden) { hidden.classList.remove('hid'); renderMath(hidden); }
    if (!sec.querySelector('ol.steps li.hid')) { nx.textContent = 'Alle Schritte gezeigt'; nx.disabled = true; }
    return true;
  }
  const md = e.target.closest('[data-act="bstepmode"]');
  if (md) {
    const sec = md.closest('section');
    sec.querySelectorAll('ol.steps li').forEach((li, i) => { if (i > 0) li.classList.add('hid'); });
    md.outerHTML = `<button class="b pri" data-act="bstep">Nächster Schritt</button>`;
    return true;
  }
  return false;
}

// ---------- Videos (laden erst beim Klick, aus Datenschutzgründen über youtube-nocookie) ----------
export function vidList(videos) {
  return `<div class="vids">${videos.map(v => `<div class="vid"><button type="button" data-act="video" data-id="${esc(v.id)}">
    <svg width="28" height="20" viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5" fill="currentColor"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>
    <span><b>${esc(v.title)}</b><small>${esc(v.channel || 'YouTube')}</small>${v.note ? `<em>${esc(v.note)}</em>` : ''}</span></button></div>`).join('')}</div>
    <p class="muted small" style="margin:8px 0 0">Das Video wird erst beim Antippen von YouTube geladen.</p>`;
}
export function videosHtml(videos) {
  if (!videos || !videos.length) return '';
  return `<section class="sec"><h2 class="t3">Videos</h2>${vidList(videos)}</section>`;
}
// Vollbild: Laptop und Android über den Knopf, iPhone über das ⛶ im YouTube-Player (dort geht es nur so)
const canFull = () => !!(document.fullscreenEnabled || document.webkitFullscreenEnabled);
const isIPhone = () => /iPhone|iPod/.test(navigator.userAgent);
async function goFull(el) {
  const req = el.requestFullscreen || el.webkitRequestFullscreen;
  if (!req) return;
  const nope = () => toast('Vollbild geht hier nicht. Nimm das ⛶ unten rechts im Video.');
  const slow = setTimeout(() => { if (!document.fullscreenElement && !document.webkitFullscreenElement) nope(); }, 1500);
  try { await req.call(el, { navigationUI: 'hide' }); } catch { clearTimeout(slow); nope(); return; }
  clearTimeout(slow);
  // Handy: im Vollbild quer stellen (Laptops lehnen das ab, das ist egal)
  try { await screen.orientation?.lock?.('landscape'); } catch { /* geht nicht überall */ }
}
document.addEventListener('fullscreenchange', () => { if (!document.fullscreenElement) try { screen.orientation?.unlock?.(); } catch { /* egal */ } });

export function handleVideo(e) {
  const fb = e.target.closest('[data-act="vfull"]');
  if (fb) { const f = fb.closest('.vid')?.querySelector('.vframe'); if (f) goFull(f); return true; }
  const b = e.target.closest('[data-act="video"]');
  if (!b) return false;
  const id = b.dataset.id.replace(/[^\w-]/g, '');
  const box = b.parentElement;
  // Immer nur ein Video gleichzeitig: ein anderes laufendes wird wieder zum Knopf
  document.querySelectorAll('.vid.playing').forEach(o => { if (o.dataset.btn) { o.innerHTML = o.dataset.btn; o.classList.remove('playing'); } });
  box.dataset.btn = box.innerHTML;
  box.classList.add('playing');
  const tip = isIPhone() ? 'Vollbild: im Video unten rechts auf ⛶ tippen und das Handy quer drehen.' : canFull() ? '' : 'Vollbild: im Video unten rechts auf ⛶ tippen.';
  box.innerHTML = `<div class="vframe"><iframe src="https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0&fs=1" title="YouTube-Video" allow="autoplay; encrypted-media; picture-in-picture; fullscreen" allowfullscreen></iframe></div>
    <div class="vbar">${canFull() && !isIPhone() ? '<button type="button" class="b sm pri" data-act="vfull">⛶ Vollbild</button>' : ''}${tip ? `<span class="muted small">${tip}</span>` : ''}</div>`;
  return true;
}

// ---------- Aufgaben ----------
const norm = s => s.toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss');
const AFB = {
  'AFB I': 'Wiedergeben: so ausführlich wie möglich, Fachbegriffe erklären, zusammenhängender Fließtext.',
  'AFB II': 'Anwenden: Einleitung, Hauptteil, Schluss. Material systematisch auswerten und mit Fachwissen verknüpfen. Nichts dazudichten.',
  'AFB III': 'Beurteilen: Einleitung, Hauptteil, Schluss. Mehrere Perspektiven, Pro und Kontra, begründetes Fazit.'
};
const stars = n => n ? `<span class="stars" aria-label="Schwierigkeit ${n} von 3">${'★'.repeat(n)}${'☆'.repeat(3 - n)}</span>` : '';

export function createTaskList(tasks, { easy = false, extra = '' } = {}) {
  const byKey = {};
  const prog = {};
  const idx = {};
  tasks.forEach((t, i) => { byKey[t.key] = t; idx[t.key] = i; prog[t.key] = { solved: new Set(), wrongs: {}, totalWrong: 0, hints: 0, sol: false, order: [], tried: [] }; });

  function taskHtml(t, i) {
    const op = taskOp(t);
    const afb = t.kind === 'write' ? '' : afbLabel(t.afb);
    const opBtn = op ? `<button type="button" class="opchip" data-act="op" aria-expanded="false" title="Was verlangt dieser Operator?">${esc(cap(op.name))} <span aria-hidden="true">ⓘ</span></button>` : '';
    let h = `<article class="task${isDone(t.key) ? ' done' : ''}" id="t-${esc(t.key)}" data-key="${esc(t.key)}"><div class="th"><b>Aufgabe ${i + 1}</b>${opBtn}${stars(t.level)}${t.pflicht === false ? '<span class="pf">Zusatz</span>' : ''}${afb ? `<span class="pf">${afb}</span>` : ''}${t.be ? `<span class="pf">${t.be} BE</span>` : ''}<span class="badge">✓ gelöst</span></div><div class="opbox" hidden></div><div class="prompt">${markOp(t.prompt, op?.word)}</div>`;
    if (t.data) h += `<div class="data">${typeof t.data === 'object' ? renderViz(t.data) : t.data}</div>`;
    if (t.kind === 'write') {
      const w = t.write;
      if (w.sit) h += `<div class="data sit">${w.sit}</div>`;
      if (w.afb) h += `<p class="muted small"><b>${esc(w.afb)}:</b> ${AFB[w.afb] || ''}</p>`;
      h += `<textarea class="in-txt wr" rows="${w.afb ? 7 : 4}" placeholder="${w.kw.length ? 'Deine Antwort …' : 'Gliederung oder Antwort in Stichpunkten …'}" aria-label="Deine Antwort"></textarea>
        <div class="row"><button class="b pri" type="button" data-act="wcheck">${w.kw.length ? 'Prüfen' : 'Mit Musterlösung vergleichen'}</button></div><div class="wres"></div>`;
    } else if (t.kind === 'sort') {
      h += `<div class="cls">${t.sort.items.map((it, k) => `<div class="cr" data-i="${k}"><span>${it.text}</span><div class="cb">${t.sort.cats.map((c, j) => `<button class="opt" type="button" data-act="cls" data-i="${k}" data-j="${j}">${c}</button>`).join('')}</div><span class="fb"></span></div>`).join('')}</div>`;
    } else if (t.kind === 'order') {
      h += `<div class="ord"><ol></ol><div class="pool">${shuffle(t.order.items.map((x, k) => [x, k])).map(([x, k]) => `<button class="opt" type="button" data-act="ord" data-k="${k}">${x}</button>`).join('')}</div><div class="msg"></div></div>`;
    } else {
      h += t.checks.map((c, ci) => `<div class="chk"><div class="q">${c.q}</div><div class="opts">${shuffle(c.options.map((o, oi) => [o, oi])).map(([o, oi]) => `<button class="opt" type="button" data-act="opt" data-c="${ci}" data-o="${oi}">${o.t}<span class="fb"></span></button>`).join('')}</div></div>`).join('');
    }
    const btn = [];
    if (t.hints.length) btn.push(`<button class="b" type="button" data-act="hint" ${easy && t.hints.length < 2 ? 'disabled' : ''}>${easy ? 'Nächster Tipp' : 'Tipp'}</button>`);
    if (t.steps.length && t.kind !== 'write') btn.push(`<button class="b" type="button" data-act="sol" aria-expanded="false">Lösungsweg zeigen</button>`);
    btn.push(`<button class="b ghost needs-ai" type="button" data-act="askai" title="Die KI gibt dir einen Tipp, ohne gleich die Lösung zu verraten">🤖 Frag die KI</button>`);
    if (extra) btn.push(extra);
    h += `<div class="row">${btn.join('')}</div>`;
    h += `<div class="hints">${easy && t.hints.length ? `<p>${t.hints[0]}</p>` : ''}</div>`;
    if (t.steps.length && t.kind !== 'write') h += `<div class="sol" hidden><h3 class="t4">Lösungsweg</h3>${stepsHtml(t.steps)}</div>`;
    if (easy && t.hints.length) prog[t.key].hints = 1;
    return h + '</article>';
  }

  const html = () => tasks.map(taskHtml).join('');

  function finish(t) {
    const pr = prog[t.key];
    const need = t.kind === 'sort' ? t.sort.items.length : (t.kind === 'order' || t.kind === 'write') ? 1 : t.checks.length;
    if (pr.solved.size < need) return;
    if (t.kind === 'sort' || t.kind === 'order') recordCheck(t.pk, { wrongs: Math.min(2, pr.totalWrong), hints: pr.hints, sol: pr.sol });
    if (pr.totalWrong === 0) clearWrong(t.key);
    if (!isDone(t.key)) toast('Aufgabe gelöst!');
    taskDone(t.key);
    document.getElementById('t-' + t.key)?.classList.add('done');
  }

  // Dem Chat sagen, an welcher Aufgabe gerade gearbeitet wird
  function noteTask(art) {
    const t = byKey[art.dataset.key];
    if (!t) return;
    const pr = prog[t.key], op = taskOp(t);
    const parts = [plain(t.prompt)];
    if (t.data && typeof t.data === 'string') parts.push(plain(t.data));
    if (t.kind === 'write' && t.write.sit) parts.push(plain(t.write.sit));
    if (t.kind === 'checks') t.checks.forEach((c, ci) => parts.push(`Frage ${ci + 1}: ${plain(c.q)} Auswahl: ${c.options.map(o => plain(o.t)).join(' | ')}`));
    if (t.kind === 'sort') parts.push(`Zuordnen zu: ${t.sort.cats.map(plain).join(' | ')}. Begriffe: ${t.sort.items.map(x => plain(x.text)).join(' | ')}`);
    if (t.kind === 'order') parts.push(`In die richtige Reihenfolge bringen: ${t.order.items.map(plain).join(' | ')}`);
    setChatTask({
      label: `Aufgabe ${idx[t.key] + 1}`,
      text: parts.filter(Boolean).join(' '),
      op: op ? op.name : '', opDef: op ? op.entry.d : '',
      get answer() { const ta = art.querySelector('textarea.wr'); return ta ? ta.value : ''; },
      get tried() { return pr.tried.join('; '); },
      get hints() { return pr.hints; },
      get sol() { return pr.sol; }
    });
  }

  function onClick(e) {
    const anyArt = e.target.closest('article.task');
    if (anyArt) noteTask(anyArt);
    const el = e.target.closest('[data-act]');
    if (!el) return false;
    const art = el.closest('article.task');
    if (!art) return false;
    const t = byKey[art.dataset.key];
    if (!t) return false;
    const pr = prog[t.key];
    const a = el.dataset.act;
    if (a === 'askai') {
      askAI(`Ich hänge bei Aufgabe ${idx[t.key] + 1}. Gib mir bitte einen Tipp, wie ich anfange, aber verrate noch nicht die Lösung.`);
    } else if (a === 'op') {
      const box = art.querySelector('.opbox'), op = taskOp(t);
      if (!box || !op) return true;
      if (box.hidden) box.innerHTML = opInfoHtml(op, t.afb);
      box.hidden = !box.hidden;
      el.setAttribute('aria-expanded', String(!box.hidden));
    } else if (a === 'hint') {
      const box = art.querySelector('.hints');
      const n = box.children.length;
      if (n < t.hints.length) { box.insertAdjacentHTML('beforeend', `<p>${t.hints[n]}</p>`); pr.hints++; renderMath(box.lastElementChild); }
      if (box.children.length >= t.hints.length) el.disabled = true; else el.textContent = 'Nächster Tipp';
    } else if (a === 'sol') {
      const s = art.querySelector('.sol');
      s.hidden = !s.hidden; if (!s.hidden) { pr.sol = true; renderMath(s); }
      el.textContent = s.hidden ? 'Lösungsweg zeigen' : 'Lösungsweg ausblenden';
      el.setAttribute('aria-expanded', String(!s.hidden));
    } else if (a === 'opt') {
      const ci = +el.dataset.c, box = el.parentElement;
      if (box.dataset.solved) return true;
      const o = t.checks[ci].options[+el.dataset.o];
      const fb = el.querySelector('.fb');
      if (o.ok) {
        el.classList.remove('n'); el.classList.add('y'); fb.innerHTML = 'Richtig! ' + (o.why || ''); if (o.why) renderMath(fb);
        box.dataset.solved = 1; pr.solved.add(ci); pr.tried.push(`Frage ${ci + 1}: richtig gelöst`);
        recordCheck(t.pk, { wrongs: pr.wrongs[ci] || 0, hints: pr.hints, sol: pr.sol });
        finish(t);
      } else {
        el.classList.add('n'); fb.innerHTML = o.why || 'Leider falsch.'; renderMath(fb);
        pr.tried.push(`Frage ${ci + 1}: falsch „${plain(o.t)}“`);
        pr.wrongs[ci] = (pr.wrongs[ci] || 0) + 1; pr.totalWrong++;
        markWrong(t.key);
        if (easy) revealHint(art, t, pr);
      }
    } else if (a === 'cls') {
      const row = el.closest('.cr');
      if (row.dataset.solved) return true;
      const it = t.sort.items[+el.dataset.i];
      const fb = row.querySelector('.fb');
      row.querySelectorAll('.opt').forEach(x => x.classList.remove('n'));
      if (+el.dataset.j === it.cat) {
        el.classList.add('y'); fb.className = 'fb ok'; fb.innerHTML = 'Richtig. ' + (it.why || '');
        row.dataset.solved = 1; pr.solved.add(+el.dataset.i); finish(t);
      } else {
        el.classList.add('n'); fb.className = 'fb no'; fb.innerHTML = 'Nicht ganz. ' + (it.why || '');
        pr.tried.push(`„${plain(it.text)}“ falsch zu „${plain(t.sort.cats[+el.dataset.j])}“`);
        pr.totalWrong++; markWrong(t.key);
      }
      renderMath(fb);
    } else if (a === 'ord') {
      const k = +el.dataset.k;
      const msg = art.querySelector('.ord .msg');
      if (k === pr.order.length) {
        pr.order.push(k);
        art.querySelector('.ord ol').insertAdjacentHTML('beforeend', `<li>${t.order.items[k]}</li>`);
        renderMath(art.querySelector('.ord ol').lastElementChild);
        el.remove();
        if (pr.order.length === t.order.items.length) { msg.className = 'msg ok'; msg.textContent = 'Richtige Reihenfolge!'; pr.solved.add(0); finish(t); }
        else { msg.className = 'msg'; msg.textContent = ''; }
      } else {
        el.classList.remove('shake'); void el.offsetWidth; el.classList.add('shake');
        msg.className = 'msg no'; msg.textContent = 'Das kommt noch nicht dran. Was muss vorher passieren?';
        pr.tried.push(`zu früh gewählt: „${plain(t.order.items[k])}“`);
        pr.totalWrong++; markWrong(t.key);
        if (easy) revealHint(art, t, pr);
      }
    } else if (a === 'wcheck') {
      const ta = art.querySelector('textarea.wr');
      if (ta.value.trim().length < 3) { toast('Schreib erst deine Antwort.'); ta.focus(); return true; }
      if (pr.wdone) return true;
      pr.wdone = true; ta.readOnly = true; el.remove();
      const res = art.querySelector('.wres');
      const kw = t.write.kw;
      let h = '';
      if (kw.length) {
        const ans = norm(ta.value.replace(/\s+/g, ' ') + ' ');
        const hits = kw.map(k => ({ label: k.label, hit: k.m.some(m => ans.includes(norm(m))) }));
        const miss = hits.filter(x => !x.hit).length;
        h += `<div class="kw">${hits.map(x => `<span class="${x.hit ? 'hit' : 'miss'}">${x.hit ? '✓' : '✗'} ${esc(x.label)}</span>`).join('')}</div>`;
        h += `<p class="msg ${miss ? 'no' : 'ok'}">${miss ? `${hits.length - miss} von ${hits.length} Punkten gefunden.` : 'Alle wichtigen Punkte drin!'}</p>`;
        if (t.steps.length) h += `<div class="sol"><h3 class="t4">Musterlösung</h3>${stepsHtml(t.steps)}</div>`;
        res.innerHTML = h; renderMath(res);
        if (miss) markWrong(t.key);
        recordCheck(t.pk, { wrongs: miss === 0 ? 0 : miss <= hits.length / 2 ? 1 : 2, hints: pr.hints, sol: false });
        pr.solved.add(0); finish(t);
      } else {
        h += `<div class="sol"><h3 class="t4">Das sollte drin sein</h3><ul class="chk-list">${t.steps.map(s => `<li>${s}</li>`).join('')}</ul></div>
          <p style="margin:10px 0 6px"><b>Vergleiche ehrlich: Wie viel davon hattest du?</b></p>
          <div class="row"><button class="b" type="button" data-act="wrate" data-r="2">Fast alles</button><button class="b" type="button" data-act="wrate" data-r="1">Etwa die Hälfte</button><button class="b" type="button" data-act="wrate" data-r="0">Wenig</button></div>`;
        res.innerHTML = h; renderMath(res);
      }
    } else if (a === 'wrate') {
      const r = +el.dataset.r;
      recordCheck(t.pk, { wrongs: 2 - r, hints: pr.hints, sol: false });
      if (r < 2) markWrong(t.key);
      el.parentElement.innerHTML = `<p class="msg ${r === 2 ? 'ok' : ''}">${r === 2 ? 'Stark!' : 'Schreib die fehlenden Punkte nochmal mit eigenen Worten auf. Die Aufgabe kommt bei „Fehler wiederholen“ wieder.'}</p>`;
      pr.solved.add(0); finish(t);
    } else return false;
    return true;
  }

  function revealHint(art, t, pr) {
    const box = art.querySelector('.hints');
    const n = box.children.length;
    if (n < t.hints.length) { box.insertAdjacentHTML('beforeend', `<p>${t.hints[n]}</p>`); pr.hints++; renderMath(box.lastElementChild); }
  }

  return { html, onClick };
}
