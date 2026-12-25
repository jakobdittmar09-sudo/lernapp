// Verbindung zum Server: Klassen-Passwort, KI, geteilte Themen, Videos, Bestenliste.
// Ohne Server (oder offline) läuft die App weiter, nur ohne diese Funktionen.
import { API_URL } from './config.js';
import { state, save } from './store.js';
import { esc } from './ui.js';

export class ApiErr extends Error { constructor(code, msg) { super(msg); this.code = code; } }

// Zufällige Kennung pro Gerät (für Bestenliste und Tageslimits, kein Name)
export function clientId() {
  const s = state();
  if (!s.client) {
    const a = new Uint8Array(12); crypto.getRandomValues(a);
    s.client = [...a].map(b => (b % 36).toString(36)).join('');
    save();
  }
  return s.client;
}
export const hasKey = () => !!state().key;

// Was kann der Server? (ohne Passwort abrufbar)
let helloP = null, helloAt = 0;
export function hello() {
  if (helloP && (Date.now() - helloAt < 60000 || helloP.ok)) return helloP.p;
  helloAt = Date.now();
  const p = (async () => {
    if (!API_URL) return { ok: false };
    try {
      const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), 4000);
      const r = await fetch(API_URL + '/api/hello', { signal: ctrl.signal }); clearTimeout(t);
      const d = await r.json();
      helloP.ok = !!d.ok;
      return d;
    } catch (e) { return { ok: false }; }
  })();
  helloP = { p, ok: false };
  return p;
}
// KI nutzbar? (Server erreichbar, KI eingerichtet)
export const aiReady = async () => { const h = await hello(); return !!(h.ok && h.ai); };

export async function api(path, data, { timeout = 90000, method, signal } = {}) {
  if (!API_URL) throw new ApiErr('offline', 'Der Server ist noch nicht eingerichtet.');
  if (!state().key) throw new ApiErr('nokey', 'Dafür brauchst du das Klassen-Passwort.');
  const ctrl = new AbortController(); const t = setTimeout(() => ctrl.abort(), timeout);
  signal?.addEventListener('abort', () => ctrl.abort(), { once: true }); // „Abbrechen“ gedrückt
  let r;
  try {
    r = await fetch(API_URL + path, {
      method: method || (data ? 'POST' : 'GET'),
      headers: { 'content-type': 'application/json', 'x-lernapp-key': state().key, 'x-lernapp-client': clientId() },
      body: data ? JSON.stringify(data) : undefined,
      signal: ctrl.signal
    });
  } catch (e) {
    if (signal?.aborted) throw new ApiErr('cancel', 'Abgebrochen.');
    throw new ApiErr('offline', e.name === 'AbortError' ? 'Der Server hat zu lange gebraucht. Versuch es nochmal.' : 'Keine Verbindung zum Server. Bist du online?');
  } finally { clearTimeout(t); }
  let d = {};
  try { d = await r.json(); } catch (e) { /* leer */ }
  if (r.status === 401) { state().key = null; save(); throw new ApiErr('auth', d.message || 'Das Klassen-Passwort stimmt nicht.'); }
  if (!r.ok) throw new ApiErr(d.error || 'error', d.message || 'Das hat nicht geklappt.');
  return d;
}

export async function login(key) {
  const old = state().key;
  state().key = key;
  try { await api('/api/login', {}); save(); return true; } catch (e) { state().key = old; save(); throw e; }
}

// Fragt nach dem Klassen-Passwort, falls es noch fehlt. Gibt true zurück, wenn es danach passt.
export function ensureKey(reason = '') {
  if (state().key) return Promise.resolve(true);
  return new Promise(resolve => {
    const dlg = document.createElement('dialog');
    dlg.className = 'dlg';
    dlg.innerHTML = `<form method="dialog" class="dlg-in">
      <h2>🔑 Klassen-Passwort</h2>
      <p class="muted">${esc(reason || 'Für die KI, die Themen deiner Klasse und die Bestenliste brauchst du das Passwort deiner Klasse.')} Du gibst es nur einmal ein.</p>
      <label class="small" for="kpw">Passwort</label>
      <input class="in-txt" id="kpw" type="password" autocomplete="current-password" required>
      <p class="msg no" id="kerr" hidden></p>
      <div class="row"><button class="b pri" value="ok" id="kok">Freischalten</button><button class="b" value="cancel" formnovalidate>Später</button></div>
    </form>`;
    document.body.appendChild(dlg);
    const done = ok => { dlg.close(); dlg.remove(); resolve(ok); };
    dlg.addEventListener('cancel', () => done(false));
    dlg.querySelector('form').addEventListener('submit', async e => {
      if (e.submitter?.value === 'cancel') { e.preventDefault(); done(false); return; }
      e.preventDefault();
      const v = dlg.querySelector('#kpw').value.trim(), err = dlg.querySelector('#kerr'), btn = dlg.querySelector('#kok');
      if (!v) return;
      btn.disabled = true; btn.textContent = 'Prüfe …';
      try { await login(v); done(true); window.dispatchEvent(new CustomEvent('lernapp:login')); }
      catch (x) { err.hidden = false; err.textContent = x.message; btn.disabled = false; btn.textContent = 'Freischalten'; }
    });
    dlg.showModal();
    dlg.querySelector('#kpw').focus();
  });
}

// Freundliche Fehlermeldung als HTML-Kasten
export const errBox = e => `<p class="msg no">${esc(e && e.message || 'Das hat nicht geklappt.')}</p>`;
