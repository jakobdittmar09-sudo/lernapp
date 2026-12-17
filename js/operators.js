// Operatoren fürs Abitur: was ein Aufgabenverb (z. B. „erläutern“) genau verlangt.
// Quellen (amtliche Listen, Erklärungen hier kurz in eigenen Worten):
//  - IQB, Gemeinsame Abituraufgabenpools: Grundstock von Operatoren Mathematik (Stand 28.02.2019),
//    Deutsch (Stand 05.01.2026), Englisch (gilt ab Prüfungsjahr 2027), Biologie/Chemie/Physik (Stand 31.03.2022)
//  - EPA-Operatorenliste Politik und Gesellschaft (ISB Bayern, nach den EPA der KMK)
// Diese Datei wird auch vom Server (Cloudflare Worker) benutzt: kein Browser-Code hier.

const IQB = 'https://www.iqb.hu-berlin.de/de/schule/sekundarstufe-ii/begleitendedokumente/';

export const LISTS = {
  mathe: {
    name: 'Mathematik',
    src: 'IQB: Grundstock von Operatoren Mathematik (Stand 28.02.2019)',
    url: IQB,
    afbNote: 'Die Mathe-Liste ordnet Operatoren keinem festen Anforderungsbereich zu. Welcher AFB gemeint ist, ergibt sich aus der Aufgabe.',
    ops: [
      { o: ['angeben', 'nennen'], d: 'Ergebnis oder Sachverhalt hinschreiben. Eine Begründung ist nicht nötig.' },
      { o: ['entscheiden'], d: 'Sich eindeutig festlegen. Eine Begründung ist nicht nötig.' },
      { o: ['beurteilen'], d: 'Ein Urteil fällen und es begründen.' },
      { o: ['beschreiben'], d: 'In ganzen Sätzen und mit Fachsprache darstellen. Eine Begründung ist nicht nötig.' },
      { o: ['erläutern'], d: 'So erklären, dass man nachvollziehen kann, wie z. B. eine Grafik oder ein Rechenweg zustande kommt.' },
      { o: ['deuten', 'interpretieren'], d: 'Ein Ergebnis, einen Term oder eine Grafik auf den Sachzusammenhang beziehen: Was bedeutet das in der Situation?' },
      { o: ['begründen', 'nachweisen', 'zeigen'], d: 'Eine Aussage durch logisches Schließen bestätigen. Weg frei wählbar (rechnerisch oder grafisch), das Vorgehen muss dastehen.' },
      { o: ['berechnen'], d: 'Rechnen, ausgehend von einem Ansatz. Der Rechenweg muss dastehen.' },
      { o: ['bestimmen', 'ermitteln'], d: 'Ergebnis finden, Weg frei wählbar (rechnerisch oder grafisch). Das Vorgehen muss dastehen.' },
      { o: ['untersuchen'], d: 'Eigenschaften prüfen, Weg frei wählbar (rechnerisch oder grafisch). Das Vorgehen muss dastehen.' },
      { o: ['zeichnen', 'grafisch darstellen'], d: 'Möglichst genau zeichnen (Achsen, Maßstab, Punkte).' },
      { o: ['skizzieren'], d: 'Nur das Wesentliche grafisch zeigen, nicht maßstabsgenau.' }
    ]
  },
  deutsch: {
    name: 'Deutsch',
    src: 'IQB: Grundstock von Operatoren Deutsch (Stand 05.01.2026)',
    url: IQB,
    afbNote: 'Die AFB-Angaben der Deutsch-Liste sind nur Richtwerte. Erwartet wird immer ein zusammenhängender Text.',
    ops: [
      { o: ['analysieren'], afb: 'I–III', d: 'Einen Text als Ganzes oder unter einem Aspekt erschließen: Inhalt, Form und Sprache im Zusammenhang, dann das Ergebnis darlegen.' },
      { o: ['beschreiben'], afb: 'I–II', d: 'Sachverhalte, Situationen oder Figuren sachlich darlegen.' },
      { o: ['beurteilen'], afb: 'II–III', d: 'Einen Sachverhalt, eine Aussage oder Figur anhand von Kriterien einschätzen.' },
      { o: ['charakterisieren'], afb: 'II–III', d: 'Die Eigenart einer Figur oder eines Sachverhalts herausarbeiten.' },
      { o: ['darstellen'], afb: 'I–II', d: 'Inhalte, Probleme und ihre Zusammenhänge aufzeigen.' },
      { o: ['einordnen'], afb: 'I–II', d: 'Mit Kontextwissen begründet in einen Zusammenhang stellen (z. B. Szene in den Handlungsverlauf).' },
      { o: ['erläutern'], afb: 'II–III', d: 'In einen Begründungszusammenhang stellen und mit zusätzlichen Infos und Beispielen veranschaulichen.' },
      { o: ['erörtern'], afb: 'I–III', d: 'Eine These oder ein Problem mit Argumenten abwägen und zu einem Urteil kommen.' },
      { o: ['in Beziehung setzen'], afb: 'II–III', d: 'Begründet Zusammenhänge zwischen zwei Dingen herstellen.' },
      { o: ['interpretieren'], afb: 'I–III', d: 'Auf Grundlage einer Analyse den Sinn erschließen und zu einer schlüssigen Deutung kommen.' },
      { o: ['sich auseinandersetzen mit'], afb: 'II–III', d: 'Eine Aussage oder ein Problem argumentativ abwägen und beurteilen.' },
      { o: ['Stellung nehmen'], afb: 'II–III', d: 'Mit Argumenten einen eigenen Standpunkt vertreten.' },
      { o: ['überprüfen'], afb: 'II–III', d: 'Aussagen kritisch hinterfragen und ihre Gültigkeit begründet einschätzen.' },
      { o: ['verfassen'], afb: 'I–III', d: 'Auf Grundlage von Material einen Text für einen bestimmten Zweck und Adressaten schreiben (z. B. Kommentar).' },
      { o: ['vergleichen'], afb: 'II–III', d: 'Gemeinsamkeiten und Unterschiede herausarbeiten und gegeneinander abwägen.' },
      { o: ['zusammenfassen'], afb: 'I–II', d: 'Inhalte knapp und auf das Wesentliche verdichtet wiedergeben.' }
    ]
  },
  englisch: {
    name: 'Englisch',
    en: true,
    src: 'IQB: Grundstock von Operatoren Englisch (gilt ab Prüfungsjahr 2027)',
    url: IQB,
    afbNote: 'Die Englisch-Liste ordnet keine festen Anforderungsbereiche zu.',
    ops: [
      { o: ['analyze', 'analyse', 'examine'], d: 'Genau beschreiben und erklären, mit Belegen aus dem Text, und den Inhalt mit Sprache und Form verbinden.' },
      { o: ['assess', 'evaluate'], d: 'Begründet einschätzen, wie wirksam, wahr oder bedeutend etwas ist, mit Belegen und Beispielen.' },
      { o: ['comment on', 'comment'], d: 'Eine begründete eigene Meinung äußern, mit Belegen, evtl. mit Gegenargumenten.' },
      { o: ['compare'], d: 'Gemeinsamkeiten und Unterschiede erklären, mit Belegen, bezogen auf Sprache und Form.' },
      { o: ['describe'], d: 'Ausführlich darstellen, wie jemand oder etwas ist.' },
      { o: ['discuss'], d: 'Begründete Meinung, dabei Argumente beider Seiten abwägen, mit Belegen und Beispielen.' },
      { o: ['explain'], d: 'Mit Bezug auf Text und Kontext klar machen, wie oder warum etwas so ist.' },
      { o: ['outline', 'summarize', 'summarise', 'sum up'], d: 'Die Hauptpunkte knapp wiedergeben, so wie die Aufgabe es eingrenzt.' },
      { o: ['point out'], d: 'Die Hauptaspekte kurz darstellen.' },
      { o: ['present'], d: 'Bei Sprachmittlung: Hauptpunkte knapp wiedergeben, kulturelle Besonderheiten erklären.' },
      { o: ['write'], d: 'Einen Text einer bestimmten Textsorte mit ihren Merkmalen schreiben (z. B. letter to the editor). Ein zweiter Operator sagt, was hinein muss.' },
      { o: ['complete', 'fill in'], d: 'Lücken oder Tabelle ergänzen. Ganze Sätze sind nicht nötig.' },
      { o: ['decide'], d: 'Entscheiden, z. B. true or false, oder welche Überschrift passt.' },
      { o: ['give evidence'], d: 'Die Entscheidung mit einer Textstelle belegen.' },
      { o: ['list', 'name', 'state'], d: 'Punkte aus dem Text aufzählen. Ganze Sätze sind nicht nötig.' },
      { o: ['match'], d: 'Aussagen passenden Überschriften zuordnen.' },
      { o: ['tick', 'choose'], d: 'Die richtige Antwort ankreuzen oder auswählen.' }
    ]
  },
  nawi: {
    name: 'Naturwissenschaften (Bio, Chemie, Physik)',
    src: 'IQB: Grundstock von Operatoren Biologie, Chemie und Physik (Stand 31.03.2022)',
    url: IQB,
    afbNote: 'Die Liste ordnet keine festen Anforderungsbereiche zu. Welcher AFB gemeint ist, ergibt sich aus der Aufgabe.',
    ops: [
      { o: ['ableiten'], d: 'Aus Erkenntnissen oder Daten sachgerechte Schlüsse ziehen.' },
      { o: ['abschätzen'], d: 'Durch begründete Überlegungen Größenwerte angeben.' },
      { o: ['analysieren'], d: 'Wichtige Bestandteile, Eigenschaften oder Zusammenhänge auf eine Frage hin herausarbeiten. (Chemie: auch experimentell prüfen.)' },
      { o: ['aufstellen', 'formulieren'], d: 'Formeln, Reaktionsgleichungen oder Reaktionsmechanismen entwickeln.' },
      { o: ['Hypothesen aufstellen'], d: 'Eine fachlich begründete Vermutung über etwas Unbekanntes formulieren.' },
      { o: ['angeben', 'nennen'], d: 'Formeln, Regeln, Begriffe oder Daten ohne Erläuterung aufzählen.' },
      { o: ['auswerten'], d: 'Beobachtungen oder Daten in einen Zusammenhang stellen und Schlüsse daraus ziehen.' },
      { o: ['begründen'], d: 'Gründe oder Argumente nachvollziehbar darstellen.' },
      { o: ['berechnen'], d: 'Rechnen, ausgehend von einem Ansatz. Der Rechenweg muss dastehen.' },
      { o: ['beschreiben'], d: 'Beobachtungen, Strukturen oder Abläufe geordnet und mit Fachsprache formulieren.' },
      { o: ['beurteilen'], d: 'Ein Sachurteil fällen und mit fachlichen Kriterien begründen.' },
      { o: ['bewerten'], d: 'Ein Werturteil fällen und mit gesellschaftlichen Werten und Normen begründen.' },
      { o: ['darstellen'], d: 'Strukturen oder Zusammenhänge geordnet mit Fachsprache formulieren, auch mit Zeichnung oder Tabelle.' },
      { o: ['diskutieren'], d: 'Argumente zu einer These gegenüberstellen und abwägen.' },
      { o: ['erklären'], d: 'Einen Sachverhalt verständlich machen, indem man ihn auf Regeln und Gesetzmäßigkeiten zurückführt.' },
      { o: ['erläutern'], d: 'Einen Sachverhalt veranschaulichen und mit zusätzlichen Informationen verständlich machen.' },
      { o: ['ermitteln'], d: 'Ein Ergebnis rechnerisch, grafisch oder experimentell bestimmen.' },
      { o: ['herleiten'], d: 'Mit bekannten Gesetzmäßigkeiten einen Zusammenhang zwischen Größen herstellen.' },
      { o: ['interpretieren', 'deuten'], d: 'Ergebnisse vor dem Hintergrund einer Frage oder Hypothese in einen Zusammenhang bringen.' },
      { o: ['ordnen'], d: 'Begriffe oder Gegenstände nach Merkmalen systematisch einteilen.' },
      { o: ['planen'], d: 'Zu einem Problem (auch experimentell) einen Lösungsweg entwickeln und aufschreiben.' },
      { o: ['skizzieren'], d: 'Abläufe, Strukturen oder Ergebnisse übersichtlich grafisch darstellen.' },
      { o: ['untersuchen'], d: 'Sachverhalte mit fachspezifischen Arbeitsweisen erschließen.' },
      { o: ['vergleichen'], d: 'Gemeinsamkeiten und Unterschiede nach Kriterien herausarbeiten.' },
      { o: ['zeichnen'], d: 'Objekte grafisch exakt darstellen.' }
    ]
  },
  gewi: {
    name: 'Gesellschaftswissenschaften (Wirtschaft, Geschichte, Geo, PB)',
    src: 'EPA-Operatorenliste Politik und Gesellschaft (ISB Bayern, nach den EPA der KMK)',
    url: 'https://www.isb.bayern.de/fileadmin/user_upload/Gymnasium/Faecher/Politik_Gesellschaft/EPA/EPA-Operatorenliste_ISB.pdf',
    afbNote: 'AFB I = wiedergeben, AFB II = erklären und anwenden, AFB III = beurteilen und eigene Lösungen. Eure Lehrkraft kann eine leicht andere Liste nutzen.',
    ops: [
      { o: ['nennen', 'aufzählen', 'wiedergeben', 'zusammenfassen'], afb: 'I', d: 'Fakten, Begriffe oder Aussagen knapp und ohne Kommentar darstellen.' },
      { o: ['benennen', 'bezeichnen'], afb: 'I', d: 'Sachverhalte, Strukturen oder Prozesse mit dem genauen Begriff aufführen.' },
      { o: ['beschreiben', 'darlegen', 'darstellen'], afb: 'I', d: 'Das Wesentliche eines Sachverhalts im logischen Zusammenhang und mit Fachsprache wiedergeben.' },
      { o: ['analysieren'], afb: 'II', d: 'Material oder Sachverhalt nach Kriterien erschließen, einordnen und Hintergründe herausarbeiten.' },
      { o: ['auswerten'], afb: 'II', d: 'Daten oder Einzelergebnisse zu einer Gesamtaussage zusammenführen.' },
      { o: ['charakterisieren'], afb: 'II', d: 'Die Eigenarten eines Sachverhalts beschreiben und unter einem Gesichtspunkt zusammenführen.' },
      { o: ['einordnen'], afb: 'II', d: 'Eine Position zuordnen oder einen Sachverhalt in einen Zusammenhang stellen.' },
      { o: ['erklären'], afb: 'II', d: 'Einen Sachverhalt mit Wissen (Theorie, Modell, Regel) in einen Zusammenhang einordnen und deuten.' },
      { o: ['erläutern'], afb: 'II', d: 'Wie erklären, aber zusätzlich mit Informationen und Beispielen veranschaulichen.' },
      { o: ['herausarbeiten', 'ermitteln', 'erschließen'], afb: 'II', d: 'Aus Material Sachverhalte herausfinden, auch wenn sie nicht direkt dastehen, und verknüpfen.' },
      { o: ['interpretieren'], afb: 'II', d: 'Sinnzusammenhänge aus Material erschließen.' },
      { o: ['vergleichen'], afb: 'II', d: 'Gegenüberstellen und Gemeinsamkeiten, Ähnlichkeiten und Unterschiede herausfinden.' },
      { o: ['widerlegen'], afb: 'II', d: 'Mit Argumenten zeigen, dass eine Behauptung oder Position nicht haltbar ist.' },
      { o: ['begründen'], afb: 'III', d: 'Grundgedanken zu einem Sachverhalt schlüssig mit Ursache und Wirkung entwickeln.' },
      { o: ['beurteilen'], afb: 'III', d: 'Den Stellenwert eines Sachverhalts bestimmen und nach Kriterien zu einem begründeten Sachurteil kommen.' },
      { o: ['bewerten', 'Stellung nehmen'], afb: 'III', d: 'Wie beurteilen, aber zusätzlich mit eigenen Wertmaßstäben zu einem begründeten Werturteil kommen.' },
      { o: ['entwerfen'], afb: 'III', d: 'Ein Konzept in seinen wesentlichen Zügen erstellen.' },
      { o: ['entwickeln'], afb: 'III', d: 'Zu einem Problem begründet einen Lösungsvorschlag, eine Gegenposition oder ein Modell skizzieren.' },
      { o: ['erörtern'], afb: 'III', d: 'Ein Problem kontrovers abwägen (Pro und Kontra) und zu einer begründeten Bewertung kommen.' },
      { o: ['gestalten'], afb: 'III', d: 'Ein eigenes Produkt erstellen, z. B. Rede, Strategie, Szenario oder Handlungsvorschlag.' },
      { o: ['problematisieren'], afb: 'III', d: 'Widersprüche herausarbeiten, Positionen oder Theorien begründet hinterfragen.' },
      { o: ['überprüfen', 'prüfen'], afb: 'III', d: 'Aussagen oder Hypothesen mit eigenem Wissen oder Material auf Richtigkeit und Logik untersuchen.' },
      { o: ['sich auseinandersetzen', 'diskutieren'], afb: 'III', d: 'Zu einer These oder einem Problem argumentieren und zu einer begründeten Bewertung kommen.' }
    ]
  }
};

// Welches Fach nutzt welche Liste
const BY_SUBJECT = { mathe: 'mathe', deutsch: 'deutsch', englisch: 'englisch', bio: 'nawi', chemie: 'nawi', physik: 'nawi' };
export function listKey(subjectId, subjectName = '') {
  if (BY_SUBJECT[subjectId]) return BY_SUBJECT[subjectId];
  const n = String(subjectName).toLowerCase();
  if (/mathe/.test(n)) return 'mathe';
  if (/deutsch/.test(n)) return 'deutsch';
  if (/englisch|english/.test(n)) return 'englisch';
  if (/bio|chemie|physik/.test(n)) return 'nawi';
  return 'gewi';
}
export const listFor = (subjectId, subjectName) => LISTS[listKey(subjectId, subjectName)];

// ---------- Operatoren im Aufgabentext erkennen ----------
// Deutsch: „Berechnen Sie …“, „Berechne …“, „Stellen Sie … dar“, „Nimm Stellung …“
const SEP = ['auseinander', 'zusammen', 'heraus', 'wieder', 'nach', 'dar', 'ein', 'aus', 'auf', 'her', 'ab', 'an'];
const IRR = { geben: ['gib'], nehmen: ['nimm'], entwerfen: ['entwirf'] };
const lc = s => s.toLocaleLowerCase('de-DE');

function duForm(v) {
  if (IRR[v]) return IRR[v];
  if (v.endsWith('eln')) return [v.slice(0, -3) + 'le', v.slice(0, -1)];
  if (v.endsWith('ern')) return [v.slice(0, -1) + 'e', v.slice(0, -1)];
  return [v.slice(0, -1)];
}

// Für eine Operator-Angabe: erlaubte erste Wörter und Pflicht-Wörter, die später im Satz stehen müssen
function patterns(op, en) {
  let w = lc(op).replace(/\(.*?\)/g, '').replace(/^sich /, '').replace(/ mit$/, '').trim().split(/\s+/);
  if (en) return [{ first: [w[0]], need: w.slice(1) }];
  let verb = w.pop();
  const need = w.filter(x => x !== 'grafisch').map(x => x === 'hypothesen' ? 'hypothese' : x);
  const pre = SEP.find(p => verb.startsWith(p) && verb.length > p.length + 3);
  const out = [];
  if (pre) {
    const base = verb.slice(pre.length);
    out.push({ first: [base, ...duForm(base)], need: [...need, pre] });
  }
  out.push({ first: [verb, ...duForm(verb)], need });
  return out;
}

const CACHE = {};
function matcher(key) {
  if (CACHE[key]) return CACHE[key];
  const L = LISTS[key];
  const rows = [];
  L.ops.forEach(entry => entry.o.forEach(name => patterns(name, L.en).forEach(p => rows.push({ entry, name, ...p }))));
  return (CACHE[key] = rows);
}

const stripHtml = s => String(s || '').replace(/<[^>]*>/g, ' ').replace(/\$[^$]*\$/g, ' x ').replace(/&nbsp;/g, ' ').replace(/\s+/g, ' ').trim();

// Liefert { name, entry, word } oder null. word = das Wort, wie es im Text steht (zum Hervorheben)
export function detectOp(key, text) {
  const rows = matcher(key);
  const sentences = stripHtml(text).split(/(?<=[.!?:;])\s+|\s+(?=[a-h]\)\s)/);
  for (const s0 of sentences) {
    const s = s0.replace(/^(\(?[a-h0-9]{1,2}[).]\s*)+/i, '').trim();
    const m = s.match(/^[A-Za-zÄÖÜäöüß]+/);
    if (!m) continue;
    const first = lc(m[0]);
    const rest = ' ' + lc(s.slice(m[0].length)) + ' ';
    let best = null;
    for (const r of rows) {
      if (!r.first.includes(first)) continue;
      if (!r.need.every(n => new RegExp('[\\s(„"\']' + n.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).test(rest))) continue;
      if (!best || r.need.length > best.need.length) best = r;
    }
    if (best) return { name: best.name, entry: best.entry, word: m[0] };
  }
  return null;
}

// Eintrag zu einem Operator-Namen (z. B. vom Server: t.op = "erläutern")
export function findOp(key, name) {
  const n = lc(String(name || '').trim());
  if (!n) return null;
  for (const entry of LISTS[key].ops) {
    const hit = entry.o.find(x => lc(x) === n);
    if (hit) return { name: hit, entry, word: '' };
  }
  return null;
}

// Alle Operator-Namen einer Liste (für die KI-Anweisung)
export const opNames = key => LISTS[key].ops.map(e => e.o.join('/')).join(', ');

// Kurze Anzeige des AFB: Aufgabe hat Vorrang, sonst Angabe der Liste
export function afbLabel(v) {
  if (!v) return '';
  const s = String(v).replace(/^AFB\s*/i, '').trim();
  return /^(I{1,3})(\s*[–-]\s*I{1,3})?$/.test(s) ? 'AFB ' + s.replace('-', '–') : '';
}
