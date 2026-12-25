// KI-Chat: Knopf unten rechts, Fenster mit dem Gespräch.
// Der Chat weiß, welches Fach, Thema und welcher Abschnitt gerade offen ist,
// und der Server gibt der KI dazu passende Stellen aus dem hochgeladenen Material.
import { api, aiReady, ensureKey, hasKey } from './api.js';
import { state } from './store.js';
import { esc, mdLite, renderMath, toast } from './ui.js';
import { learnTypes, learnPayload } from './learn.js';
import { speak, canSpeak } from './speak.js';

// Erster Vorschlag im Chat passend zum Lerntyp (für den offenen Abschnitt)
const LT_CHIP = {
  visuell: 'Zeig mir den Abschnitt als Übersicht mit Pfeilen und Stichpunkten.',
  auditiv: 'Erklär mir den Abschnitt wie im Gespräch, mit einer Eselsbrücke.',
  haptisch: 'Gib mir eine kleine Aufgabe zum Ausprobieren und führ mich Schritt für Schritt hindurch.',
  kommunikativ: 'Ich erkläre dir den Abschnitt in eigenen Worten. Stell mir danach Rückfragen.'
};

let ctx = null, lastLabel = null, busy = false, stopper = null;
let task = null;   // Aufgabe, an der gerade gearbeitet wird (Text, eigene Antwort, Tipps …)
let locked = '';   // z. B. während der Probeklausur: Chat gesperrt bis zur Abgabe
const msgs = []; // { role: 'user' | 'assistant', content }
let panel, fab, list, input;

export function setChatCtx(c) { ctx = c; if (!c) task = null; if (panel) drawHead(); }
// Wird von den Aufgaben aufgerufen, sobald man eine Aufgabe anklickt oder darin schreibt
export function setChatTask(t) { task = t; if (panel && !panel.hidden) drawHead(); }
export function lockChat(reason) { locked = reason || 'Der Chat ist gerade gesperrt.'; if (panel && !panel.hidden) toggle(false); refreshChat(); }
export function unlockChat() { locked = ''; refreshChat(); }

export function initChat() {
  fab = document.createElement('button');
  fab.type = 'button'; fab.className = 'fab'; fab.hidden = true;
  fab.innerHTML = '<span aria-hidden="true">🤖</span><span class="fab-l">Frag die KI</span>';
  fab.setAttribute('aria-label', 'Frag die KI');
  panel = document.createElement('aside');
  panel.className = 'chat'; panel.hidden = true; panel.setAttribute('aria-label', 'KI-Chat');
  panel.innerHTML = `<div class="chat-h"><div class="chat-t"><b>🤖 Frag die KI</b><small id="chatctx"></small></div>
      <button type="button" class="b sm" data-chat="new" title="Neues Gespräch">Neu</button>
      <button type="button" class="b sm" data-chat="close" aria-label="Chat schließen">✕</button></div>
    <div class="chat-m" id="chatm" aria-live="polite"></div>
    <div class="chat-q" id="chatq"></div>
    <form class="chat-f" id="chatf"><textarea id="chatin" rows="1" maxlength="2000" placeholder="Deine Frage …" aria-label="Deine Frage"></textarea><button class="b pri" aria-label="Senden">➤</button></form>
    <p class="chat-note">Die KI kann sich irren. Prüf Wichtiges im Material nach.</p>`;
  document.body.append(fab, panel);
  list = panel.querySelector('#chatm'); input = panel.querySelector('#chatin');

  fab.onclick = () => toggle(true);
  document.getElementById('navai')?.addEventListener('click', () => toggle(panel.hidden));
  panel.addEventListener('click', e => {
    const a = e.target.closest('[data-chat]');
    if (a?.dataset.chat === 'close') toggle(false);
    else if (a?.dataset.chat === 'stop') stopper?.abort();
    else if (a?.dataset.chat === 'new') { msgs.length = 0; lastLabel = null; list.innerHTML = ''; drawEmpty(); }
    else if (a?.dataset.chat === 'retry') { const q = a.dataset.q; a.closest('.cm')?.remove(); send(q); }
    const q = e.target.closest('[data-q]');
    if (q && !a) send(q.dataset.q);
  });
  panel.querySelector('#chatf').addEventListener('submit', e => { e.preventDefault(); const v = input.value; input.value = ''; grow(); send(v); });
  input.addEventListener('keydown', e => { if (e.key === 'Enter' && !e.shiftKey) { e.preventDefault(); panel.querySelector('#chatf').requestSubmit(); } });
  input.addEventListener('input', grow);
  document.addEventListener('keydown', e => { if (e.key === 'Escape' && !panel.hidden) toggle(false); });
  window.addEventListener('lernapp:login', refreshChat);
  refreshChat();
}

const grow = () => {
  input.style.height = 'auto';
  const h = input.scrollHeight + 4; // + Rahmen, sonst erscheint eine Scrollleiste
  input.style.height = Math.min(140, h) + 'px';
  input.style.overflowY = h > 140 ? 'auto' : 'hidden';
};

// Knopf nur zeigen, wenn die KI erreichbar ist
export async function refreshChat() {
  const ok = await aiReady();
  fab.hidden = !ok || !state().profile || !!locked;
  document.body.classList.toggle('chat-locked', !!locked);
  // Nur schließen, wenn das Fenster offen ist: toggle(false) ruft wieder refreshChat() auf.
  // Ohne diese Prüfung lief das ohne Internet endlos und die ganze App fror ein.
  if (!ok && !panel.hidden) toggle(false);
}

function toggle(on) {
  if (on && locked) { toast(locked); on = false; }
  panel.hidden = !on; fab.hidden = on || fab.dataset.off === '1' || !!locked;
  document.body.classList.toggle('chat-open', on);
  if (on) { drawHead(); if (!list.children.length) drawEmpty(); input.focus(); }
  else refreshChat();
}

const short = (s, n) => (s = String(s || '').replace(/\s+/g, ' ').trim()).length > n ? s.slice(0, n - 1) + '…' : s;

function drawHead() {
  const head = panel.querySelector('#chatctx');
  const tt = task ? task.text.replace(/\$|\\[a-z]+/g, '') : '';
  head.textContent = task ? `Gerade: ${task.label} · ${short(tt, 60)}` : ctx?.label ? 'Gerade offen: ' + ctx.label : 'Stell eine Frage zu deinem Stoff';
  head.title = tt;
  const chips = task
    ? ['Gib mir einen Tipp für diese Aufgabe, aber verrate nicht die Lösung.', ...(task.op ? [`Was verlangt der Operator „${task.op}“ bei dieser Aufgabe?`] : []), 'Prüf meinen Ansatz: Bin ich auf dem richtigen Weg?']
    : ctx?.part
      ? [...learnTypes().map(id => LT_CHIP[id]).filter(Boolean), 'Erklär mir diesen Abschnitt ganz einfach, mit einem Alltagsbeispiel.', 'Was sind hier typische Fehler?', 'Stell mir eine Übungsfrage dazu und warte auf meine Antwort.'].slice(0, 4)
      : ctx?.topic
        ? ['Worum geht es in diesem Thema? Erklär es kurz.', 'Was muss ich für die Klausur dazu können?']
        : ['Wie lerne ich am besten für eine Klausur?', 'Erklär mir einen Fachbegriff.'];
  panel.querySelector('#chatq').innerHTML = chips.map(c => `<button type="button" class="chip" data-q="${esc(c)}">${esc(c.replace(/ und warte auf meine Antwort\./, '.').replace(/, aber verrate nicht die Lösung\./, '.'))}</button>`).join('');
}

// Was der Server über die aktuelle Aufgabe erfährt (die eigene Antwort wird erst beim Senden gelesen)
function taskPayload() {
  if (!task) return null;
  return { label: task.label, text: short(task.text, 1500), op: task.op || '', opDef: task.opDef || '', answer: short(task.answer, 1500), tried: short(task.tried, 400), hints: task.hints || 0, sol: !!task.sol };
}
function drawEmpty() {
  list.innerHTML = `<div class="cm sys"><p>Hi${state().profile?.nick ? ' ' + esc(state().profile.nick) : ''}! Ich helfe dir beim Lernen. Ich kenne das Thema, das gerade offen ist, und das Material, das deine Klasse hochgeladen hat.</p><p>Tipp: Frag ruhig „Erklär's nochmal einfacher“, wenn etwas unklar bleibt.</p></div>`;
}

function bubble(role, html, extra = '') {
  const d = document.createElement('div');
  d.className = 'cm ' + role;
  d.innerHTML = html + extra;
  list.appendChild(d);
  list.scrollTop = list.scrollHeight;
  return d;
}

// Von außen: Chat nur öffnen (z. B. von der Fachseite)
export function openChat(c) { if (c) setChatCtx(c); toggle(true); }

// Von außen: Chat öffnen und gleich eine Frage stellen (z. B. „einfacher erklären“, „Hilfe zur Aufgabe“)
export function askAI(text, c) {
  if (c) setChatCtx(c);
  toggle(true);
  send(text);
}

async function send(text) {
  text = String(text || '').trim();
  if (!text || busy) return;
  if (locked) { toast(locked); return; }
  if (!hasKey() && !(await ensureKey('Die KI ist für deine Klasse freigeschaltet.'))) return;
  if (list.querySelector('.cm.sys')) list.innerHTML = '';
  const label = task ? `${ctx?.label ? ctx.label + ' · ' : ''}${task.label}` : ctx?.label || '';
  if (label !== lastLabel && label) bubble('div', `<span>${esc(label)}</span>`);
  lastLabel = label;
  msgs.push({ role: 'user', content: text });
  bubble('user', `<p>${esc(text)}</p>`);
  busy = true;
  const wait = bubble('assistant wait', '<span class="dots" aria-label="Die KI schreibt"><i></i><i></i><i></i></span>', '<button type="button" class="linkbtn" data-chat="stop">Abbrechen</button>');
  stopper = new AbortController();
  try {
    const d = await api('/api/chat', {
      ctx: { course: ctx?.course, subject: ctx?.subject, level: ctx?.level, courseName: ctx?.courseName, topic: ctx?.topic, topicId: ctx?.topicId, part: ctx?.part },
      partText: ctx?.partText || '',
      task: taskPayload(),
      learn: learnPayload(),
      messages: msgs.slice(-12)
    }, { signal: stopper.signal });
    wait.remove();
    msgs.push({ role: 'assistant', content: d.answer });
    const src = d.sources?.length ? `<p class="src">📄 Aus eurem Material: ${d.sources.map(esc).join(', ')}</p>` : '';
    const spk = canSpeak() ? `<button type="button" class="spk sm" title="Antwort vorlesen" aria-label="Antwort vorlesen"><span aria-hidden="true">🔊</span></button>` : '';
    const b = bubble('assistant', mdLite(d.answer), src + spk);
    b.querySelector('.spk')?.addEventListener('click', ev => speak(d.answer, ev.currentTarget));
    renderMath(b);
  } catch (e) {
    wait.remove();
    msgs.pop();
    bubble('assistant err', `<p>${esc(e.message)}</p>`, e.code === 'auth' || e.code === 'nokey' ? '' : `<button type="button" class="b sm" data-chat="retry" data-q="${esc(text)}">Nochmal versuchen</button>`);
    if (e.code === 'auth') ensureKey();
  } finally { busy = false; }
}
