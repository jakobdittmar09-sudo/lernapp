// Alles, was von der KI oder von Schülern kommt, wird hier geprüft und gesäubert,
// bevor es gespeichert wird. Erlaubt sind nur einfache Text-Formatierungen ohne Attribute,
// damit niemand über ein Thema Code bei anderen ausführen kann.

const OK_TAGS = new Set(['b', 'strong', 'i', 'em', 'u', 'sub', 'sup', 'br', 'small', 'code', 'ul', 'ol', 'li', 'p']);

export function cleanStr(s, max = 2000) {
  if (s == null) return '';
  if (typeof s === 'number') return String(s);
  if (typeof s !== 'string') return '';
  s = s.slice(0, max).replace(/[\u0000-\u0008\u000b\u000c\u000e-\u001f]/g, '');
  return s.replace(/<\/?([a-zA-Z][a-zA-Z0-9]*)\b[^<>]*>|[<>]/g, (m, tag) => {
    if (!tag) return m === '<' ? '&lt;' : '&gt;';
    tag = tag.toLowerCase();
    if (!OK_TAGS.has(tag)) return '';
    return m.startsWith('</') ? `</${tag}>` : `<${tag}>`;
  }).trim();
}

// Nur Text ohne jede Formatierung (Namen, Titel)
export const plainStr = (s, max = 120) => cleanStr(s, max * 2).replace(/<[^>]*>/g, '').replace(/&lt;|&gt;/g, '').trim().slice(0, max);

const arr = x => (Array.isArray(x) ? x : []);
const int = (x, lo, hi) => { const n = Math.round(Number(x)); return Number.isFinite(n) ? Math.min(hi, Math.max(lo, n)) : null; };
const num = (x, lim = 1e4) => { const n = Number(x); return Number.isFinite(n) && Math.abs(n) <= lim ? n : null; };

export function slug(s) {
  return String(s || '').toLowerCase().replace(/ä/g, 'ae').replace(/ö/g, 'oe').replace(/ü/g, 'ue').replace(/ß/g, 'ss')
    .replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'x';
}

// ---------- Aufgaben ----------
// Kompaktes Format der App: p = Aufgabenstellung, c = Prüffragen (erste Antwort richtig),
// order = Reihenfolge, cats/items = Zuordnen, h = Tipps, s = Lösungsschritte
export function cleanTask(t) {
  if (!t || typeof t !== 'object') return null;
  const o = { p: cleanStr(t.p ?? t.prompt ?? '', 1500), level: int(t.level, 1, 3) || 2 };
  const h = arr(t.h ?? t.hints).map(x => cleanStr(x, 600)).filter(Boolean).slice(0, 4);
  const s = arr(t.s ?? t.steps).map(x => cleanStr(x, 800)).filter(Boolean).slice(0, 10);
  if (h.length) o.h = h;
  if (s.length) o.s = s;
  // Klausur-Angaben: Operator, Anforderungsbereich, Bewertungseinheiten
  const op = plainStr(t.op || '', 40);
  if (op && /^[A-Za-zÄÖÜäöüß ()]+$/.test(op)) o.op = op;
  const afb = String(t.afb || '').replace(/^AFB\s*/i, '').trim().toUpperCase();
  if (/^I{1,3}$/.test(afb)) o.afb = 'AFB ' + afb;
  const be = int(t.be, 1, 40);
  if (be && t.be != null) o.be = be;
  // Freie Antwort (wie in der Klausur): Text schreiben, dann mit Erwartungshorizont vergleichen
  if (t.write || (!t.c && !t.order && !t.cats && (t.kw || t.afb) && s.length)) {
    if (!o.p || !s.length) return null;
    const kw = arr(t.kw).filter(Array.isArray).map(k => [plainStr(k[0], 60), arr(k[1]).map(m => plainStr(m, 40)).filter(Boolean).slice(0, 6)])
      .filter(k => k[0] && k[1].length).slice(0, 8);
    if (kw.length) o.kw = kw;
    const sit = cleanStr(t.sit || '', 1500);
    if (sit) o.sit = sit;
    o.write = 1;
    if (!o.afb) o.afb = 'AFB II';
    return o;
  }
  if (Array.isArray(t.c)) {
    const c = t.c.map(q => {
      if (!q || !Array.isArray(q.o) || q.o.length < 2) return null;
      const right = cleanStr(Array.isArray(q.o[0]) ? q.o[0][0] : q.o[0], 400);
      const wrong = q.o.slice(1)
        .map(w => (Array.isArray(w) ? [cleanStr(w[0], 400), cleanStr(w[1] || '', 500)] : [cleanStr(w, 400), '']))
        .filter(w => w[0] && w[0] !== right).slice(0, 4);
      if (!right || !wrong.length) return null;
      return { q: cleanStr(q.q ?? '', 800), o: [right, ...wrong] };
    }).filter(Boolean).slice(0, 4);
    if (!c.length || (!o.p && c.every(q => !q.q))) return null;
    o.c = c;
    return o;
  }
  if (t.order && Array.isArray(t.order.items)) {
    const items = t.order.items.map(x => cleanStr(x, 300)).filter(Boolean).slice(0, 8);
    if (items.length < 3 || !o.p) return null;
    o.order = { items };
    return o;
  }
  if (Array.isArray(t.cats) && Array.isArray(t.items)) {
    const cats = t.cats.map(x => cleanStr(x, 80)).filter(Boolean).slice(0, 4);
    if (cats.length < 2 || !o.p) return null;
    const items = t.items.map(it => {
      if (!Array.isArray(it)) return null;
      const k = int(it[1], 0, cats.length - 1);
      const text = cleanStr(it[0], 200);
      return text && k != null && Number(it[1]) === k ? [text, k, cleanStr(it[2] || '', 300)] : null;
    }).filter(Boolean).slice(0, 12);
    if (items.length < 3) return null;
    o.cats = cats; o.items = items;
    return o;
  }
  return null;
}
export const cleanTasks = (list, max = 10) => arr(list).map(cleanTask).filter(Boolean).slice(0, max);

// ---------- Grafiken ----------
const pairList = (x, min, max, l1 = 200, l2 = 400) => arr(x).map(p => (Array.isArray(p) ? [cleanStr(p[0], l1), cleanStr(p[1] ?? '', l2)] : [cleanStr(p, l1), ''])).filter(p => p[0]).slice(0, max);

export function cleanVisual(v) {
  if (!v || typeof v !== 'object') return null;
  const title = cleanStr(v.title || '', 160);
  const note = cleanStr(v.note || '', 300);
  const base = o => ({ ...o, ...(title ? { title } : {}), ...(note ? { note } : {}) });
  switch (v.type) {
    case 'flow': {
      const steps = pairList(v.steps, 2, 8, 120, 300);
      return steps.length >= 2 ? base({ type: 'flow', steps }) : null;
    }
    case 'timeline': {
      const events = pairList(v.events, 2, 16, 40, 300);
      return events.length >= 2 ? base({ type: 'timeline', events }) : null;
    }
    case 'table': {
      const head = arr(v.head).map(x => cleanStr(x, 80)).slice(0, 6);
      if (head.length < 2) return null;
      const rows = arr(v.rows).filter(Array.isArray).slice(0, 14).map(r => head.map((_, i) => cleanStr(r[i] ?? '', 200)));
      return rows.length ? base({ type: 'table', head, rows, num: false }) : null;
    }
    case 'mindmap': {
      const center = cleanStr(v.center || '', 80);
      const branches = arr(v.branches).filter(Array.isArray).slice(0, 6)
        .map(b => [cleanStr(b[0], 80), arr(b[1]).map(i => cleanStr(i, 160)).filter(Boolean).slice(0, 6)])
        .filter(b => b[0] && b[1].length);
      return center && branches.length >= 2 ? base({ type: 'mindmap', center, branches }) : null;
    }
    case 'plot': {
      const [xmin, xmax, ymin, ymax] = [num(v.xmin), num(v.xmax), num(v.ymin), num(v.ymax)];
      if ([xmin, xmax, ymin, ymax].some(x => x == null) || xmin >= xmax || ymin >= ymax) return null;
      // Funktionen nur aus Zahlen, x, Rechenzeichen und wenigen Mathe-Funktionen (die App prüft das nochmal)
      const curves = arr(v.curves).slice(0, 3).map((c, i) => {
        const f = String(c?.f || '').replace(/\s+/g, '').replace(/,/g, '.').slice(0, 100)
          .replace(/x\^([2-6])/g, (_, n) => '(' + Array(+n).fill('x').join('*') + ')') // x^3 -> (x*x*x)
          .replace(/(\d)(?=[x(])/g, '$1*').replace(/\)(?=[x(\d])/g, ')*').replace(/x(?=[(\d])/g, 'x*'); // 2x -> 2*x
        const rest = f.replace(/(Math\.)?(sqrt|sin|cos|tan|exp|log|abs)\(/g, '(').replace(/x/g, '');
        if (!f || /[^0-9.+\-*/()]/.test(rest)) return null;
        return { f, ...(c.label ? { label: plainStr(c.label, 30) } : {}), c: i + 1 };
      }).filter(Boolean);
      const pts = arr(v.pts).slice(0, 8).map(p => [num(p?.[0]), num(p?.[1]), plainStr(p?.[2] || '', 20)]).filter(p => p[0] != null && p[1] != null);
      return curves.length ? base({ type: 'plot', xmin, xmax, ymin, ymax, curves, ...(pts.length ? { pts } : {}) }) : null;
    }
    default: return null;
  }
}

// ---------- Themen ----------
export function cleanPart(p, i = 0) {
  if (!p || typeof p !== 'object') return null;
  const title = plainStr(p.title, 90);
  if (!title) return null;
  const id = typeof p.id === 'string' && /^[a-z0-9-]{2,40}$/.test(p.id) ? p.id : slug(title).slice(0, 30) + '-' + i;
  const o = { id, title, short: plainStr(p.short || title, 40) };
  o.merke = arr(p.merke).map(m => cleanStr(m, 600)).filter(Boolean).slice(0, 10);
  const b = p.beispiel || p.bsp;
  if (b && typeof b === 'object') {
    const a = cleanStr(b.a ?? b.aufgabe ?? '', 800), s = arr(b.s ?? b.steps).map(x => cleanStr(x, 600)).filter(Boolean).slice(0, 10);
    if (a && s.length) o.bsp = { a, s };
  }
  const vis = arr(p.visuals).concat(p.visual ? [p.visual] : []).map(cleanVisual).filter(Boolean).slice(0, 2);
  if (vis.length) o.visuals = vis;
  const cards = arr(p.cards).filter(Array.isArray).map(c => [cleanStr(c[0], 300), cleanStr(c[1], 500)]).filter(c => c[0] && c[1]).slice(0, 15);
  if (cards.length) o.cards = cards;
  const terms = arr(p.terms).filter(Array.isArray).map(t => [plainStr(t[0], 40), cleanStr(t[1], 200)]).filter(t => t[0] && t[1] && t[0].length >= 3).slice(0, 12);
  if (terms.length) o.terms = terms;
  const groups = arr(p.groups).slice(0, 2).map(g => {
    const cats = arr(g?.cats).map(x => cleanStr(x, 80)).filter(Boolean).slice(0, 4);
    const items = arr(g?.items).filter(Array.isArray).map(it => [cleanStr(it[0], 120), int(it[1], 0, cats.length - 1)]).filter(it => it[0] && it[1] != null).slice(0, 16);
    return cats.length >= 2 && items.length >= 4 ? { title: cleanStr(g.title || 'Ordne zu', 120), cats, items } : null;
  }).filter(Boolean);
  if (groups.length) o.groups = groups;
  const tasks = cleanTasks(p.tasks, 10);
  if (tasks.length) o.tasks = tasks;
  return o;
}

export function cleanTopic(t) {
  if (!t || typeof t !== 'object') return null;
  const title = plainStr(t.title, 90);
  const parts = arr(t.parts).slice(0, 8).map(cleanPart).filter(Boolean);
  parts.forEach((p, i) => { if (parts.findIndex(x => x.id === p.id) !== i) p.id += '-' + i; }); // IDs eindeutig
  if (!title || !parts.length) return null;
  return { title, short: plainStr(t.short || '', 160), parts };
}
