// KI-Anbieter: Groq (kostenlos), Claude (Anthropic) oder "mock" (Testantworten ohne Schlüssel).
// Umstellen mit einer Einstellung: AI_PROVIDER = groq | anthropic | mock (in wrangler.toml).
import Anthropic from '@anthropic-ai/sdk';
import { HttpErr } from './http.js';

export function providerInfo(env) {
  const p = String(env.AI_PROVIDER || 'groq').toLowerCase();
  if (p === 'mock') return { provider: 'mock', ready: true, vision: false, model: 'test' };
  if (p === 'anthropic' || p === 'claude') return { provider: 'anthropic', ready: !!env.ANTHROPIC_API_KEY, vision: true, model: env.AI_MODEL || 'claude-haiku-5-5' };
  return { provider: 'groq', ready: !!env.GROQ_API_KEY, vision: false, model: env.AI_MODEL || 'openai/gpt-oss-120b' };
}

const busy = (sec) => new HttpErr(429, 'busy', `Die KI ist gerade ausgelastet. Versuch es in ${Math.max(5, Math.min(90, Math.ceil(Number(sec) || 20)))} Sekunden nochmal.`);
const broken = () => new HttpErr(502, 'ai_error', 'Die KI hat gerade nicht geantwortet. Versuch es gleich nochmal.');

// kind: chat | generate | outline | part | extract (nur für Testantworten wichtig)
// effort: low | medium (wie gründlich die KI nachdenkt)
export async function ai(env, { kind, system, messages, maxTokens = 1500, effort = 'low', json = false }) {
  const info = providerInfo(env);
  if (!info.ready) throw new HttpErr(503, 'no_ai', 'Die KI ist noch nicht eingerichtet (Schlüssel fehlt).');
  if (info.provider === 'mock') return mock(kind, system, messages);
  if (info.provider === 'anthropic') return claude(env, info.model, { system, messages, maxTokens, effort });
  return groq(env, info.model, { system, messages, maxTokens, effort, json });
}

// ---------- Groq (OpenAI-kompatible Schnittstelle) ----------
async function groq(env, model, { system, messages, maxTokens, effort, json }) {
  const body = {
    model,
    messages: [{ role: 'system', content: system }, ...messages.map(m => ({ role: m.role, content: typeof m.content === 'string' ? m.content : JSON.stringify(m.content) }))],
    max_completion_tokens: maxTokens + (/gpt-oss/.test(model) ? 1500 : 0),
    temperature: 0.5
  };
  if (/gpt-oss/.test(model)) body.reasoning_effort = effort === 'medium' ? 'medium' : 'low';
  if (json) body.response_format = { type: 'json_object' };
  let r = await call(env, body);
  // Falls das Modell kein gültiges JSON geschafft hat: einmal ohne JSON-Zwang versuchen
  if (r.status === 400 && json) { delete body.response_format; r = await call(env, body); }
  if (r.status === 429) throw busy(r.headers.get('retry-after'));
  if (r.status === 401 || r.status === 403) { console.error('groq auth', r.status); throw new HttpErr(503, 'no_ai', 'Der KI-Schlüssel stimmt nicht.'); }
  if (!r.ok) { console.error('groq', r.status, (await r.text()).slice(0, 400)); throw broken(); }
  const d = await r.json();
  return d.choices?.[0]?.message?.content || '';
}
const call = (env, body) => fetch('https://api.groq.com/openai/v1/chat/completions', {
  method: 'POST',
  headers: { authorization: `Bearer ${env.GROQ_API_KEY}`, 'content-type': 'application/json' },
  body: JSON.stringify(body)
});

// ---------- Claude (offizielle Anthropic-Bibliothek) ----------
async function claude(env, model, { system, messages, maxTokens, effort }) {
  const client = new Anthropic({ apiKey: env.ANTHROPIC_API_KEY, maxRetries: 1 });
  try {
    const res = await client.messages.create({
      model,
      max_tokens: maxTokens + 2000, // Platz für das Nachdenken
      system,
      messages,
      output_config: { effort }
    });
    if (res.stop_reason === 'refusal') throw new HttpErr(422, 'refusal', 'Dazu kann die KI leider nichts sagen.');
    return res.content.filter(b => b.type === 'text').map(b => b.text).join('');
  } catch (e) {
    if (e instanceof HttpErr) throw e;
    if (e instanceof Anthropic.RateLimitError) throw busy(e.headers?.get?.('retry-after'));
    if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError) { console.error('claude auth', e.status); throw new HttpErr(503, 'no_ai', 'Der KI-Schlüssel stimmt nicht.'); }
    if (e instanceof Anthropic.APIError) { console.error('claude', e.status, e.message); if (e.status === 529) throw busy(30); throw broken(); }
    throw e;
  }
}

// JSON aus der Antwort holen (auch wenn die KI ```json … ``` drumherum schreibt)
export function parseJson(txt) {
  let s = String(txt || '').trim().replace(/^```(?:json)?\s*/i, '').replace(/```\s*$/, '');
  const a = s.indexOf('{'), b = s.lastIndexOf('}');
  if (a < 0 || b <= a) throw new HttpErr(502, 'ai_format', 'Die KI hat keine brauchbare Antwort geliefert. Versuch es nochmal.');
  try { return JSON.parse(s.slice(a, b + 1)); } catch (e) {
    throw new HttpErr(502, 'ai_format', 'Die KI hat keine brauchbare Antwort geliefert. Versuch es nochmal.');
  }
}

// ---------- Testantworten (AI_PROVIDER = mock) ----------
// Damit sich die App ohne KI-Schlüssel ausprobieren lässt. Inhalte sind absichtlich als Test erkennbar.
function mock(kind, system, messages) {
  const last = messages[messages.length - 1];
  const q = typeof last?.content === 'string' ? last.content : 'Bild';
  const sec = (system.match(/Abschnitt: (.+)/) || [])[1] || 'diesem Abschnitt';
  const mcq = (i, lvl) => ({
    p: `(Test) Bestimmen Sie die richtige Antwort zu Aufgabe ${i} („${sec}“).`, op: 'bestimmen', afb: 'II', be: 2, level: lvl,
    c: [{ q: 'Welche Antwort ist richtig?', o: ['Die richtige Antwort', ['Eine falsche Antwort', 'Hier steht, warum das falsch ist.'], ['Noch eine falsche', 'Typischer Denkfehler.']] }],
    h: ['Tipp 1: Lies die Frage genau.', 'Tipp 2: Die richtige Antwort heißt „Die richtige Antwort“.'],
    s: ['Schritt 1: Frage lesen.', 'Schritt 2: Antwort wählen.']
  });
  switch (kind) {
    case 'generate': {
      const n = Number((system.match(/genau (\d+) NEUE/) || [])[1]) || 4;
      const lvl = /LEICHT/.test(system) ? 1 : /SCHWER/.test(system) ? 3 : 2;
      const tasks = Array.from({ length: n }, (_, i) => mcq(i + 1, lvl));
      if (n >= 3) tasks[n - 1] = { p: `(Test) Erläutern Sie, worum es in „${sec}“ geht.`, op: 'erläutern', afb: 'II', be: 4, level: lvl, write: 1,
        s: ['Erwartung 1: Kernbegriff nennen und erklären', 'Erwartung 2: ein Beispiel geben', 'Erwartung 3: Zusammenhang herstellen'], kw: [['Beispiel', ['beispiel', 'z. b.']], ['weil', ['weil', 'denn', 'da ']]] };
      return JSON.stringify({ tasks });
    }
    case 'outline': {
      const txt = (system.match(/<material>\n([\s\S]*?)<\/material>/) || [])[1] || q;
      const lines = txt.split('\n').map(s => s.trim()).filter(s => s.length > 3 && !s.startsWith('##'));
      return JSON.stringify({
        title: 'Test-Thema', short: 'Automatisch erzeugt (Testmodus ohne KI)',
        parts: [1, 2].map(i => ({
          title: `Teil ${i}: ${(lines[i - 1] || 'Grundlagen').slice(0, 50)}`, short: `Teil ${i}`,
          merke: lines.slice((i - 1) * 3, i * 3).length ? lines.slice((i - 1) * 3, i * 3) : ['Merksatz aus dem Material'],
          beispiel: { a: 'Ein Beispiel aus dem Material', s: ['Erster Schritt', 'Zweiter Schritt'] },
          visual: { type: 'flow', title: 'Ablauf (Test)', steps: [['Start', 'Material lesen'], ['Mitte', 'Merke lernen'], ['Ende', 'Aufgaben lösen']] }
        }))
      });
    }
    case 'part':
      return JSON.stringify({
        cards: [['Testfrage 1?', 'Antwort 1'], ['Testfrage 2?', 'Antwort 2'], ['Testfrage 3?', 'Antwort 3'], ['Testfrage 4?', 'Antwort 4']],
        terms: [['Fachbegriff', 'Ein Begriff zum Testen'], ['Merkwort', 'Noch ein Begriff'], ['Lernziel', 'Was man können soll']],
        groups: [{ title: 'Ordne zu (Test)', cats: ['Gruppe A', 'Gruppe B'], items: [['Apfel', 0], ['Birne', 0], ['Hund', 1], ['Katze', 1], ['Kirsche', 0], ['Maus', 1]] }],
        tasks: [mcq(1, 1), mcq(2, 2), { p: 'Bring die Schritte in die richtige Reihenfolge.', level: 2, order: { items: ['Erstens', 'Zweitens', 'Drittens'] } }]
      });
    case 'extract':
      return '(Test) Erkannter Text vom Bild.';
    case 'exam':
      return JSON.stringify({
        title: '(Test) Probeklausur', sit: 'Material (Test): Ein Unternehmen stellt Fahrräder her. Die Fixkosten betragen 20 000 €, die variablen Stückkosten 150 €.',
        tasks: [
          { p: 'a) Nennen Sie zwei Kostenarten aus dem Material.', op: 'nennen', afb: 'I', be: 4, s: ['Fixkosten', 'variable Kosten'], kw: [['Fixkosten', ['fixkosten', 'fixe kosten']], ['variable Kosten', ['variable']]] },
          { p: 'b) Erläutern Sie, wie sich die Stückkosten bei steigender Menge entwickeln.', op: 'erläutern', afb: 'II', be: 8, s: ['Fixkosten verteilen sich auf mehr Stück', 'Stückkosten sinken (Fixkostendegression)', 'Beispiel mit Zahlen'] },
          { p: 'c) Beurteilen Sie, ob das Unternehmen die Produktion ausweiten sollte.', op: 'beurteilen', afb: 'III', be: 8, s: ['Kriterien nennen', 'Pro und Kontra abwägen', 'begründetes Urteil'] }
        ]
      });
    case 'grade': {
      const n = (q.match(/### Aufgabe/g) || []).length || 1;
      const be = [...q.matchAll(/\((\d+) BE\)/g)].map(m => +m[1]);
      return JSON.stringify({ results: Array.from({ length: n }, (_, i) => ({ points: Math.floor((be[i] || 4) / 2), fb: '(Test) Die Hälfte der Punkte: Ansatz stimmt, aber die Begründung fehlt.' })) });
    }
    default: {
      const aufg = (system.match(/<aufgabe>\n([\s\S]*?)\n<\/aufgabe>/) || [])[1];
      const ops = (system.match(/Operator: „([^“]+)“/) || [])[1];
      const known = aufg ? `\n\nIch weiß, an welcher Aufgabe du sitzt: „${aufg.slice(0, 120)}“${ops ? ` (Operator: ${ops})` : ''}` : '';
      const lts = [...system.matchAll(/\n- (visuell|auditiv|haptisch\/motorisch|kommunikativ):/g)].map(m => m[1]);
      const wish = /<lernwunsch>/.test(system);
      const lt = lts.length || wish ? `\n\nDein Lerntyp ist angekommen: ${lts.join(' und ') || 'nur eigene Beschreibung'}${wish && lts.length ? ' + eigene Beschreibung' : ''}.` : '';
      return `**Testantwort** (die KI ist im Testmodus).\n\nDu hast gefragt: „${q.slice(0, 200)}“${known}${lt}\n\n1. Erst kommt ein kurzer Tipp.\n2. Dann eine Formel: $f(x) = 2x^2 + 0{,}5$\n\n- Abschnitt: ${sec}`;
    }
  }
}
