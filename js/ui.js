// Kleine Helfer für die Oberfläche
export const esc = s => String(s ?? '').replace(/[&<>"']/g, c => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));

export function shuffle(a) {
  a = [...a];
  for (let i = a.length - 1; i > 0; i--) { const j = Math.floor(Math.random() * (i + 1)); [a[i], a[j]] = [a[j], a[i]]; }
  return a;
}

export const sample = (a, n) => shuffle(a).slice(0, n);

// Formeln ($...$) mit KaTeX setzen, sobald KaTeX geladen ist
export function renderMath(el) {
  if (!el) return;
  const run = () => window.renderMathInElement(el, {
    delimiters: [{ left: '$$', right: '$$', display: true }, { left: '$', right: '$', display: false }],
    // Dezimalkomma ohne Leerzeichen danach: 0,5 statt 0, 5
    preProcess: m => m.replace(/(\d),(?=\d)/g, '$1{,}'),
    throwOnError: false
  });
  if (window.renderMathInElement) run();
  else window.addEventListener('load', () => { if (window.renderMathInElement) run(); }, { once: true });
}

// Aufräumen (z. B. laufende Spiel-Timer), bevor die nächste Seite kommt
let cleanupFn = null;
export function onLeave(fn) { cleanupFn = fn; }
export function runCleanup() { if (cleanupFn) { try { cleanupFn(); } catch (e) { /* egal */ } cleanupFn = null; } }

// Kurze Meldung unten; mit undo (Funktion) gibt es einen Knopf „Rückgängig“ und mehr Zeit
let toastT = 0;
export function toast(msg, { undo } = {}) {
  const t = document.getElementById('toast');
  t.textContent = msg; t.classList.add('show'); t.classList.toggle('act', !!undo);
  const hide = () => { clearTimeout(toastT); t.classList.remove('show', 'act'); };
  if (undo) {
    const b = document.createElement('button');
    b.type = 'button'; b.textContent = 'Rückgängig';
    b.addEventListener('click', () => { hide(); undo(); });
    t.append(b);
  }
  clearTimeout(toastT); toastT = setTimeout(hide, undo ? 7000 : 2600);
}

// Warten auf die KI: zeigt, dass etwas passiert, wie lange schon, und lässt sich abbrechen.
// const w = waitBox(el, 'Die KI denkt nach'); … api(…, { signal: w.signal }) … w.done();
export function waitBox(el, text) {
  const ctrl = new AbortController(), t0 = Date.now();
  el.innerHTML = `<div class="waitbox"><span class="spin" aria-hidden="true"></span><span>${esc(text)} …</span><span class="wt" aria-hidden="true"></span><button type="button" class="b sm">Abbrechen</button></div>`;
  const wt = el.querySelector('.wt');
  const iv = setInterval(() => { if (!wt.isConnected) { clearInterval(iv); return; } wt.textContent = Math.round((Date.now() - t0) / 1000) + ' s'; }, 1000);
  el.querySelector('button').addEventListener('click', ev => { ev.stopPropagation(); ctrl.abort(); });
  return { signal: ctrl.signal, done() { clearInterval(iv); el.querySelector('.waitbox')?.remove(); } };
}

// Eigene Nachfrage statt confirm(): sieht aus wie die App und klappt überall
// (manche eingebetteten Browser blockieren confirm() und werten es still als „Nein“).
// Gibt ein Promise<boolean> zurück. Escape, „Abbrechen“ und Tippen daneben = Nein.
export function ask(text, { title = '', ok = 'OK', cancel = 'Abbrechen', danger = false, emoji = '' } = {}) {
  document.querySelector('dialog.ask[open]')?.close();
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg ask';
    dlg.setAttribute('aria-labelledby', 'askT');
    dlg.innerHTML = `<form method="dialog" class="dlg-in">
      ${emoji ? `<span class="ask-emo" aria-hidden="true">${emoji}</span>` : ''}
      <h2 id="askT">${esc(title || text)}</h2>${title ? `<p class="muted">${esc(text)}</p>` : ''}
      <div class="ask-row"><button class="b" value="no">${esc(cancel)}</button><button class="b ${danger ? 'danger' : 'pri'}" value="yes">${esc(ok)}</button></div>
    </form>`;
    document.body.appendChild(dlg);
    // Sofort entfernen, sobald geantwortet ist (nicht erst beim späteren „close“-Ereignis)
    let settled = false;
    const finish = v => { if (settled) return; settled = true; if (dlg.open) dlg.close(); dlg.remove(); resolve(v); };
    dlg.querySelector('form').addEventListener('submit', e => { e.preventDefault(); finish(e.submitter?.value === 'yes'); });
    dlg.addEventListener('click', e => { if (e.target === dlg) finish(false); });
    dlg.addEventListener('close', () => finish(false)); // Escape oder von außen geschlossen
    dlg.showModal();
    // Bei gefährlichen Aktionen liegt der Fokus auf „Abbrechen“, damit Enter nichts aus Versehen löscht
    dlg.querySelector(`button[value="${danger ? 'no' : 'yes'}"]`).focus();
  });
}

// Inhalte vom Server (Themen der Klasse) nochmal säubern: nur einfache Formatierung ohne Attribute
const OK_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'sub', 'sup', 'br', 'small', 'code', 'ul', 'ol', 'li', 'p']);
export const safeHtml = s => String(s ?? '').replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*>|[<>]/g, (m, tag) => {
  if (!tag) return m === '<' ? '&lt;' : '&gt;';
  tag = tag.toLowerCase();
  return OK_TAGS.has(tag) ? (m.startsWith('</') ? `</${tag}>` : `<${tag}>`) : '';
});
export function cleanDeep(x) {
  if (typeof x === 'string') return safeHtml(x);
  if (Array.isArray(x)) return x.map(cleanDeep);
  if (x && typeof x === 'object') { const o = {}; for (const k of Object.keys(x)) if (k !== 'html') o[k] = cleanDeep(x[k]); return o; }
  return x;
}

// Antworten der KI: Text sicher machen, dann einfache Markdown-Formatierung (fett, Listen, Absätze)
export function mdLite(txt) {
  const lines = esc(txt).replace(/\r/g, '').split('\n');
  let h = '', list = null;
  const inline = s => s.replace(/\*\*(.+?)\*\*/g, '<b>$1</b>').replace(/(^|[\s(])\*(?!\s)([^*]+?)\*(?=[\s).,!?:;]|$)/g, '$1<i>$2</i>').replace(/`([^`]+)`/g, '<code>$1</code>');
  const close = () => { if (list) { h += `</${list}>`; list = null; } };
  for (const raw of lines) {
    const l = raw.trimEnd();
    const ul = l.match(/^\s*[-*•]\s+(.*)/), ol = l.match(/^\s*\d+[.)]\s+(.*)/);
    if (ul || ol) {
      const want = ul ? 'ul' : 'ol';
      if (list !== want) { close(); h += `<${want}>`; list = want; }
      h += `<li>${inline((ul || ol)[1])}</li>`;
    } else if (!l.trim()) close();
    else { close(); h += `<p>${inline(l.replace(/^#+\s*/, ''))}</p>`; }
  }
  close();
  return h;
}

// Text ohne HTML und Formelzeichen (z. B. für Spiele, Vergleiche)
export function plain(s) {
  const d = document.createElement('div'); d.innerHTML = String(s ?? '');
  return d.textContent.trim();
}

// Fortschrittsring mit Prozentzahl in der Mitte
// label: true = Prozent anzeigen, Text = eigener Inhalt in der Mitte, false = leer
export function ring(pct, size = 56, label = true, aria = '') {
  const r = 15.5, c = 2 * Math.PI * r, p = Math.max(0, Math.min(100, Math.round(pct || 0)));
  const mid = label === true ? `<b>${p}<small>%</small></b>` : label ? `<b>${label}</b>` : '';
  return `<span class="ring" style="width:${size}px;height:${size}px" role="img" aria-label="${aria || p + ' Prozent geschafft'}"><svg viewBox="0 0 36 36" aria-hidden="true"><circle cx="18" cy="18" r="${r}" class="ring-bg"/>${p ? `<circle cx="18" cy="18" r="${r}" class="ring-fg" stroke-dasharray="${(c * p / 100).toFixed(1)} ${c.toFixed(1)}"/>` : ''}</svg>${mid}</span>`;
}

export const T = (head, rows, cls = '') => `<div class="scroll"><table class="${cls}"><thead><tr>${head.map(h => `<th>${h}</th>`).join('')}</tr></thead><tbody>${rows.map(r => `<tr>${r.map(c => `<td>${c}</td>`).join('')}</tr>`).join('')}</tbody></table></div>`;

export const icons = {
  learn: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M4 19.5A2.5 2.5 0 0 1 6.5 17H20V3H6.5A2.5 2.5 0 0 0 4 5.5z"/><path d="M4 19.5A2.5 2.5 0 0 0 6.5 22H20v-5"/></svg>',
  cards: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="3" y="6" width="14" height="14" rx="2"/><path d="M7 2h12a2 2 0 0 1 2 2v12"/></svg>',
  tasks: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><path d="M9 11l3 3 8-8"/><path d="M20 12v7a2 2 0 0 1-2 2H6a2 2 0 0 1-2-2V5a2 2 0 0 1 2-2h9"/></svg>',
  games: '<svg viewBox="0 0 24 24" fill="none" stroke="currentColor" stroke-width="2" stroke-linecap="round" stroke-linejoin="round" aria-hidden="true"><rect x="2" y="7" width="20" height="12" rx="4"/><path d="M7 11v4M5 13h4"/><circle cx="16" cy="12" r="1"/><circle cx="18" cy="14" r="1"/></svg>',
  play: '<svg width="28" height="20" viewBox="0 0 28 20" aria-hidden="true"><rect width="28" height="20" rx="5" fill="currentColor"/><path d="M11 5.5v9l8-4.5z" fill="#fff"/></svg>'
};
