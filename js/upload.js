// Material hochladen: PDF, Fotos oder Text -> Text erkennen (im Browser) -> für den Kurs speichern
// -> auf Wunsch macht die KI daraus ein neues Thema (Merke, Beispiel, Grafik, Karteikarten, Aufgaben, Spiele).
import { api, ensureKey, hasKey, hello, errBox } from './api.js';
import { syncCatalog, subject, course, topicsOf, topic, refreshTopic } from './data.js';
import { state } from './store.js';
import { esc, toast } from './ui.js';

const PDFJS = 'https://cdn.jsdelivr.net/npm/pdfjs-dist@4.10.38/build/';
const TESS = 'https://cdn.jsdelivr.net/npm/tesseract.js@5.1.1/dist/tesseract.min.js';

// o = { course?, topicId? } – ohne Kurs wählt man im Fenster selbst das Fach
export async function openUpload(o = {}) {
  if (!hasKey() && !(await ensureKey('Hochladen geht nur mit dem Klassen-Passwort.'))) return;
  const h = await hello();
  const p = state().profile;
  const mine = p.subjects.map(sid => ({ s: subject(sid), c: course(p.courses[sid]) })).filter(x => x.s && x.c);
  if (!mine.length) { toast('Wähl zuerst deine Fächer und Kurse (Profil).'); return; }
  let cid = o.course && mine.some(x => x.c.id === o.course) ? o.course : mine[0].c.id;
  const topicOpts = (c, sel) => topicsOf(c).map(t => `<option value="${esc(t.id)}" ${t.id === sel ? 'selected' : ''}>${esc(t.title)}</option>`).join('');
  const dlg = document.createElement('dialog');
  dlg.className = 'dlg wide';
  dlg.innerHTML = `<form class="dlg-in" novalidate>
    <h2>📄 Material hochladen</h2>
    <p class="muted">Arbeitsblatt, Tafelbild oder Heftseite aus dem Unterricht. <b>Alle in deinem Kurs</b> sehen danach, was dazugekommen ist, und bekommen passende Aufgaben.</p>
    <label class="small" for="upc">Fach und Kurs</label>
    <select class="in-txt" id="upc">${mine.map(x => `<option value="${esc(x.c.id)}" ${x.c.id === cid ? 'selected' : ''}>${esc(x.s.name)} · ${esc(x.c.name)}</option>`).join('')}</select>
    <label class="small" for="upt">Titel</label>
    <input class="in-txt" id="upt" maxlength="90" placeholder="z. B. Arbeitsblatt 3: Exponentielles Wachstum">
    <label class="drop" for="upfile"><span aria-hidden="true">📎</span><b>Datei auswählen</b><small>PDF, Fotos (auch mehrere Seiten) oder Textdatei</small></label>
    <input type="file" id="upfile" accept=".pdf,.txt,.md,image/*" multiple class="sr-only">
    <p class="small upstat" id="upstat" aria-live="polite"></p>
    <label class="small" for="uptext">Text (wird automatisch erkannt, du kannst ihn korrigieren oder selbst einfügen)</label>
    <textarea class="in-txt" id="uptext" rows="7" placeholder="Hier erscheint der erkannte Text …"></textarea>
    <fieldset class="upmode"><legend class="small">Was soll damit passieren?</legend>
      <label><input type="radio" name="mode" value="add" ${h.ai ? '' : 'disabled'}> <span><b>Zu einem Thema dazu:</b> Die KI macht daraus einen neuen Abschnitt mit Merke, Karteikarten, Aufgaben und Spielen.
        <select class="in-txt sm" id="uptopic" aria-label="Thema">${topicOpts(cid, o.topicId)}</select></span></label>
      <label><input type="radio" name="mode" value="topic" ${h.ai ? '' : 'disabled'}> <span><b>Neues Thema</b> daraus machen (wenn ihr etwas ganz Neues anfangt).</span></label>
      <label><input type="radio" name="mode" value="know"> <span><b>Nur als Wissen für die KI</b>, ohne neue Aufgaben. Chat und Aufgaben-Generator nutzen es trotzdem.</span></label>
      <label><input type="radio" name="mode" value="exam"> <span><b>Alte Klausur oder Abi-Aufgabe:</b> Die KI nimmt sie als Vorlage für Probeklausuren und Aufgaben im gleichen Stil. Schreib Jahr und Fach in den Titel.</span></label>
    </fieldset>
    ${h.ai ? '' : '<p class="note small">Die KI ist gerade nicht eingerichtet. Du kannst das Material trotzdem speichern.</p>'}
    <p class="note small">Bitte nur Unterrichtsmaterial hochladen: keine Fotos von Personen, keine privaten Daten.</p>
    <div class="upmsg" aria-live="polite"></div>
    <div class="row"><button class="b pri" id="upgo">Hochladen</button><button class="b" type="button" data-x="close">Abbrechen</button></div>
  </form>`;
  document.body.appendChild(dlg);
  const $ = s => dlg.querySelector(s);
  let working = false, saved = null;
  const close = () => { if (working) return; dlg.close(); dlg.remove(); };
  dlg.addEventListener('cancel', e => { e.preventDefault(); close(); });
  $('[data-x="close"]').onclick = close;
  const stat = t => { $('#upstat').textContent = t; };
  // Voreinstellung: beim Thema → dazu, sonst neues Thema; ohne KI → nur Wissen
  const setMode = () => {
    const hasTopics = !!$('#uptopic').options.length;
    const add = dlg.querySelector('[value="add"]');
    add.disabled = !h.ai || !hasTopics;
    $('#uptopic').disabled = !hasTopics;
    if (!hasTopics) $('#uptopic').innerHTML = '<option>noch kein Thema im Kurs</option>';
    const want = o.mode === 'exam' ? 'exam' : !h.ai ? 'know' : o.topicId && hasTopics ? 'add' : 'topic';
    if (!dlg.querySelector('[name="mode"]:checked') || dlg.querySelector('[name="mode"]:checked').disabled) dlg.querySelector(`[value="${want}"]`).checked = true;
  };
  setMode();
  $('#upc').onchange = () => { cid = $('#upc').value; $('#uptopic').innerHTML = topicOpts(cid); dlg.querySelectorAll('[name="mode"]').forEach(r => { r.checked = false; }); o.topicId = null; setMode(); };
  $('#uptopic').onchange = () => { dlg.querySelector('[value="add"]').checked = true; };

  $('#upfile').addEventListener('change', async e => {
    const files = [...e.target.files];
    if (!files.length) return;
    if (!$('#upt').value.trim()) $('#upt').value = files[0].name.replace(/\.[^.]+$/, '').replace(/[_-]+/g, ' ').slice(0, 90);
    $('#upgo').disabled = true;
    try {
      const txt = await extractFiles(files, stat, !!h.vision);
      $('#uptext').value = ($('#uptext').value.trim() ? $('#uptext').value.trim() + '\n\n' : '') + txt.trim();
      stat(txt.trim().length < 40 ? 'Es wurde kaum Text erkannt. Ist das Foto scharf und gerade? Du kannst den Text auch selbst eintippen.' : `Fertig: ${txt.trim().length.toLocaleString('de-DE')} Zeichen erkannt. Lies kurz drüber, ob alles stimmt.`);
    } catch (er) { stat(er.message || 'Die Datei konnte nicht gelesen werden.'); }
    $('#upgo').disabled = false;
    e.target.value = '';
  });

  dlg.querySelector('form').addEventListener('submit', async e => {
    e.preventDefault();
    if (working) return;
    const mode = dlg.querySelector('[name="mode"]:checked')?.value || 'know';
    let title = $('#upt').value.trim();
    const text = $('#uptext').value.trim();
    // Prüfungsaufgaben bekommen ein festes Kennwort im Titel, damit die KI sie als Vorlage findet
    if (mode === 'exam' && title.length >= 2 && !/^Prüfungsaufgabe/i.test(title)) title = ('Prüfungsaufgabe: ' + title).slice(0, 90);
    const msg = $('.upmsg');
    if (title.length < 2) { msg.innerHTML = '<p class="msg no">Gib dem Material einen Titel.</p>'; $('#upt').focus(); return; }
    if (text.length < 40) { msg.innerHTML = '<p class="msg no">Da steht noch zu wenig Text drin.</p>'; $('#uptext').focus(); return; }
    const c = course(cid), s = c && subject(c.subject);
    const tid = mode === 'add' ? $('#uptopic').value : null;
    let base = null;
    if (tid) { try { base = await topic(tid); } catch (er) { msg.innerHTML = `<p class="msg no">Das Thema konnte nicht geladen werden.</p>`; return; } }
    working = true;
    const lock = dlg.querySelectorAll('input,textarea,button,select');
    lock.forEach(x => { x.disabled = true; });
    const step = t => { msg.innerHTML = `<p class="msg"><span class="spin" aria-hidden="true"></span> ${esc(t)}</p>`; };
    const ctx = { course: c.id, subject: s?.name || '', level: c.level, courseName: c.name, topicId: tid, topic: base?.title || '' };
    const nick = state().profile?.nick || '';
    try {
      // Nach einem Fehler nicht doppelt speichern: gleiches Material wiederverwenden
      const same = saved && saved.text === text && saved.cid === cid && saved.tid === tid;
      if (!same) step('Speichere das Material …');
      const m = same ? saved : await api('/api/material', { ctx, title, text, topic: tid, nick });
      saved = { ...m, text, cid, tid };
      if (mode === 'know' || mode === 'exam') {
        working = false; close();
        toast(mode === 'exam' ? 'Gespeichert! Die KI nutzt die Aufgabe jetzt als Vorlage für Probeklausuren, für alle im Kurs.' : 'Gespeichert! Die KI kennt das Material jetzt, für alle im Kurs.');
        window.dispatchEvent(new CustomEvent('lernapp:catalog'));
        return;
      }
      if (mode === 'add') {
        // Ergänzung: 1–2 neue Abschnitte, die zum vorhandenen Thema passen
        step('Die KI vergleicht das Material mit dem Thema …');
        const existing = base.parts.map(x => x.title);
        const ol = await retry(() => api('/api/topic/outline', { ctx, materialId: m.id, title, existing }, { timeout: 150000 }), step);
        const parts = [];
        for (let i = 0; i < ol.parts.length; i++) {
          step(`Neuer Abschnitt ${i + 1} von ${ol.parts.length} („${ol.parts[i].title}“): Karteikarten, Aufgaben und Spiele …`);
          const x = await retry(() => api('/api/topic/part', { ctx, materialId: m.id, part: ol.parts[i] }, { timeout: 150000 }), step);
          parts.push({ ...ol.parts[i], ...x });
        }
        step('Speichere die Ergänzung für deinen Kurs …');
        await api('/api/topic/extend', { ctx, materialId: m.id, nick, title, parts });
        refreshTopic(tid);
        working = false; close();
        toast(`${parts.length === 1 ? 'Ein neuer Abschnitt ist' : parts.length + ' neue Abschnitte sind'} im Thema, für alle im Kurs!`);
        if (location.hash === '#/thema/' + tid) window.dispatchEvent(new HashChangeEvent('hashchange'));
        else location.hash = '#/thema/' + tid;
        return;
      }
      step('Die KI liest das Material und plant die Abschnitte …');
      const ol = await retry(() => api('/api/topic/outline', { ctx, materialId: m.id, title }, { timeout: 150000 }), step);
      const parts = [];
      for (let i = 0; i < ol.parts.length; i++) {
        step(`Abschnitt ${i + 1} von ${ol.parts.length} („${ol.parts[i].title}“): Karteikarten, Aufgaben und Spiele …`);
        const x = await retry(() => api('/api/topic/part', { ctx, materialId: m.id, part: ol.parts[i] }, { timeout: 150000 }), step);
        parts.push({ ...ol.parts[i], ...x });
      }
      step('Speichere das Thema für deinen Kurs …');
      const nt = await api('/api/topic/save', { ctx, materialId: m.id, nick, topic: { title: ol.title || title, short: ol.short, parts } });
      await syncCatalog();
      working = false; close();
      toast('Neues Thema ist fertig, für alle im Kurs!');
      location.hash = '#/thema/' + nt.id;
    } catch (er) {
      working = false;
      lock.forEach(x => { x.disabled = false; });
      setMode();
      msg.innerHTML = errBox(er);
    }
  });

  dlg.showModal();
}

// Bei „KI ausgelastet“ kurz warten und nochmal versuchen (höchstens 3-mal)
async function retry(fn, step) {
  for (let i = 0; ; i++) {
    try { return await fn(); } catch (e) {
      if (e.code !== 'busy' || i >= 3) throw e;
      const sec = Math.max(10, Number((e.message.match(/(\d+) Sekunden/) || [])[1]) || 20);
      for (let s = sec; s > 0; s--) { step(`Die KI ist gerade ausgelastet. Ich versuche es in ${s} Sekunden nochmal …`); await new Promise(r => setTimeout(r, 1000)); }
    }
  }
}

// ---------- Text aus Dateien holen ----------
async function extractFiles(files, stat, vision) {
  const out = [];
  for (let i = 0; i < files.length; i++) {
    const f = files[i], label = files.length > 1 ? `Datei ${i + 1} von ${files.length}` : 'Datei';
    if (f.size > 25 * 1024 * 1024) throw new Error(`„${f.name}“ ist zu groß (höchstens 25 MB).`);
    if (f.type === 'application/pdf' || /\.pdf$/i.test(f.name)) out.push(await pdfText(f, stat, vision, label));
    else if (f.type.startsWith('image/')) out.push(await canvasText(await fileToCanvas(f), stat, vision, label));
    else out.push(await f.text());
  }
  return out.filter(Boolean).join('\n\n');
}

async function pdfText(file, stat, vision, label) {
  stat(`${label}: PDF wird geöffnet …`);
  const pdfjs = await import(PDFJS + 'pdf.min.mjs');
  pdfjs.GlobalWorkerOptions.workerSrc = PDFJS + 'pdf.worker.min.mjs';
  const doc = await pdfjs.getDocument({ data: await file.arrayBuffer() }).promise;
  const n = Math.min(doc.numPages, 30), pages = [];
  for (let i = 1; i <= n; i++) {
    stat(`${label}: Seite ${i} von ${n} …`);
    const page = await doc.getPage(i);
    const tc = await page.getTextContent();
    let txt = tc.items.map(it => it.str + (it.hasEOL ? '\n' : ' ')).join('').replace(/[ \t]+\n/g, '\n').replace(/\n{3,}/g, '\n\n').trim();
    if (txt.length < 40) { // eingescannte Seite: Text auf dem Bild erkennen
      const vp = page.getViewport({ scale: 2 });
      const cv = document.createElement('canvas');
      cv.width = Math.round(vp.width); cv.height = Math.round(vp.height);
      await page.render({ canvasContext: cv.getContext('2d'), viewport: vp }).promise;
      txt = await canvasText(cv, stat, vision, `${label}, Seite ${i}`);
    }
    pages.push(txt);
  }
  if (doc.numPages > n) pages.push(`[Nur die ersten ${n} Seiten wurden gelesen.]`);
  return pages.join('\n\n');
}

async function fileToCanvas(file, max = 2200) {
  const img = await createImageBitmap(file);
  const k = Math.min(1, max / Math.max(img.width, img.height));
  const cv = document.createElement('canvas');
  cv.width = Math.round(img.width * k); cv.height = Math.round(img.height * k);
  cv.getContext('2d').drawImage(img, 0, 0, cv.width, cv.height);
  return cv;
}

async function canvasText(cv, stat, vision, label) {
  if (vision) {
    // Claude kann Bilder lesen (auch Handschrift und Formeln besser)
    const k = Math.min(1, 1600 / Math.max(cv.width, cv.height));
    const s = document.createElement('canvas');
    s.width = Math.round(cv.width * k); s.height = Math.round(cv.height * k);
    s.getContext('2d').drawImage(cv, 0, 0, s.width, s.height);
    stat(`${label}: Die KI liest den Text …`);
    const d = await api('/api/extract', { image: s.toDataURL('image/jpeg', 0.85).split(',')[1], mime: 'image/jpeg' }, { timeout: 120000 });
    return d.text;
  }
  stat(`${label}: Texterkennung startet (beim ersten Mal werden ca. 10 MB geladen) …`);
  const T = await loadTesseract();
  const worker = await T.createWorker(['deu', 'eng'], 1, {
    logger: m => { if (m.status === 'recognizing text') stat(`${label}: Text wird erkannt … ${Math.round(m.progress * 100)} %`); }
  });
  try { return (await worker.recognize(cv)).data.text; } finally { await worker.terminate(); }
}

let tessP = null;
function loadTesseract() {
  if (window.Tesseract) return Promise.resolve(window.Tesseract);
  return (tessP ||= new Promise((res, rej) => {
    const s = document.createElement('script');
    s.src = TESS; s.async = true;
    s.onload = () => res(window.Tesseract);
    s.onerror = () => { tessP = null; rej(new Error('Die Texterkennung konnte nicht geladen werden. Bist du online?')); };
    document.head.append(s);
  }));
}
