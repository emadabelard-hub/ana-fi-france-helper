// Contrôles déterministes des lignes de devis (Prompt n°3, project_docs_releve).
// Fonctions pures : aucun réseau, aucune IA. Non branché (phase 1).

export type ReleveFact = { id: string; text: string };

export const QUOTE_LINE_STATUSES = ['ecrite', 'a_preciser', 'a_verifier', 'd_apres_dessin'] as const;
export const QUOTE_LINE_SUPPLIES = ['fourniture', 'pose', 'fourniture_et_pose', 'fourni_par_la_cliente'] as const;
export type QuoteLineStatus = typeof QUOTE_LINE_STATUSES[number];
export type QuoteLineSupply = typeof QUOTE_LINE_SUPPLIES[number];

export type QuoteLine = {
  lot: string; designation_fr: string; quantity: number | null; unit: string | null;
  status: QuoteLineStatus; supply: QuoteLineSupply | null; source_facts: string[]; note: string;
};
export type QuoteLinesData = {
  lines: QuoteLine[];
  ignored_facts: { facts: string[]; reason: string }[];
  points_to_confirm: { text: string; facts: string[]; client_question: string | null }[];
};
export type QuoteLinesDiagnostic =
  | { code: 'uncovered_facts'; facts: string[] }
  | { code: 'unknown_fact_ids'; facts: string[] }
  | { code: 'quantity_not_in_facts'; lineIndex: number; quantity: number; unit: string | null; facts: string[] };

// Même structure de ligne que RELEVE_FACT_ROW_RE (btp-analysis-job/index.ts), préfixe de document toléré.
const FACT_ROW_RE = /^(\s*\|?\s*)(?:([A-Z])-)?F(\d+)(\s*\|)/;

/** Extrait les faits d'un relevé : [{ id: "A-F12", text: ligne complète }]. */
export function extractReleveFacts(prefix: string, releveText: string): ReleveFact[] {
  const out: ReleveFact[] = [];
  for (const line of (releveText ?? '').split('\n')) {
    const m = FACT_ROW_RE.exec(line);
    if (!m) continue;
    out.push({ id: `${m[2] ?? prefix}-F${m[3]}`, text: line });
  }
  return out;
}

const isStr = (v: unknown): v is string => typeof v === 'string';
const isStrArr = (v: unknown): v is string[] => Array.isArray(v) && v.every(isStr);

/** Lit et valide le JSON du Prompt n°3 (bloc Markdown accepté). */
export function parseQuoteLinesJson(raw: string): { ok: boolean; data?: QuoteLinesData; errors: string[] } {
  const errors: string[] = [];
  let txt = (raw ?? '').trim();
  const fence = /^```[a-zA-Z]*\s*\n?([\s\S]*?)\n?```\s*$/.exec(txt);
  if (fence) txt = fence[1].trim();
  let obj: any;
  try { obj = JSON.parse(txt); } catch (e) { return { ok: false, errors: [`JSON invalide : ${(e as Error).message}`] }; }
  if (!obj || typeof obj !== 'object' || Array.isArray(obj)) return { ok: false, errors: ['La racine doit être un objet.'] };
  if (!Array.isArray(obj.lines)) errors.push('lines doit être un tableau.');
  else obj.lines.forEach((l: any, i: number) => {
    const p = `lines[${i}]`;
    if (!l || typeof l !== 'object') { errors.push(`${p} doit être un objet.`); return; }
    if (!isStr(l.lot)) errors.push(`${p}.lot doit être une chaîne.`);
    if (!isStr(l.designation_fr)) errors.push(`${p}.designation_fr doit être une chaîne.`);
    if (!(l.quantity === null || (typeof l.quantity === 'number' && Number.isFinite(l.quantity)))) errors.push(`${p}.quantity doit être un nombre ou null.`);
    if (!(l.unit === null || isStr(l.unit))) errors.push(`${p}.unit doit être une chaîne ou null.`);
    if (!QUOTE_LINE_STATUSES.includes(l.status)) errors.push(`${p}.status invalide.`);
    if (!(l.supply === null || QUOTE_LINE_SUPPLIES.includes(l.supply))) errors.push(`${p}.supply invalide.`);
    if (!isStrArr(l.source_facts) || l.source_facts.length === 0) errors.push(`${p}.source_facts doit être un tableau non vide de chaînes.`);
    if (!isStr(l.note)) errors.push(`${p}.note doit être une chaîne.`);
  });
  if (!Array.isArray(obj.ignored_facts)) errors.push('ignored_facts doit être un tableau.');
  else obj.ignored_facts.forEach((g: any, i: number) => {
    if (!g || !isStrArr(g.facts) || !isStr(g.reason)) errors.push(`ignored_facts[${i}] doit contenir facts (chaînes) et reason.`);
  });
  if (!Array.isArray(obj.points_to_confirm)) errors.push('points_to_confirm doit être un tableau.');
  else obj.points_to_confirm.forEach((g: any, i: number) => {
    if (!g || !isStr(g.text) || !isStrArr(g.facts)) errors.push(`points_to_confirm[${i}] doit contenir text et facts (chaînes).`);
    else g.client_question = isStr(g.client_question) && g.client_question.trim() ? g.client_question : null;
  });
  if (errors.length) return { ok: false, errors };
  return { ok: true, data: obj as QuoteLinesData, errors };
}

const UNIT_PATTERNS: Record<string, RegExp> = {
  ml: /(?:^|[^a-zà-ÿ])(?:ml|m\.l\.?|m\s+lin[ée]aires?|m[eè]tres?\s+lin[ée]aires?)(?![a-zà-ÿ])/i,
  'm²': /(?:m²|m2(?!\d)|m[eè]tres?\s+carr[ée]s?)/i,
  'm³': /(?:m³|m3(?!\d)|m[eè]tres?\s+cubes?)/i,
};
function normUnit(u: string | null): string | null {
  if (!u) return null;
  const s = u.trim().toLowerCase().replace(/\s+/g, '');
  if (s === 'ml' || s === 'm.l' || s === 'm.l.') return 'ml';
  if (s === 'm²' || s === 'm2') return 'm²';
  if (s === 'm³' || s === 'm3') return 'm³';
  if (s === 'u' || s === 'u.') return 'u';
  return s;
}
function numberAppears(n: number, text: string): boolean {
  const numbers = text.matchAll(/(?<![\d.,])\d+(?:[.,]\d+)?(?![\d]|[.,]\d)/g);
  for (const match of numbers) {
    if (Number(match[0].replace(',', '.')) === n) return true;
  }
  return false;
}

/** Contrôles par le code : couverture, identifiants, quantités, comptages. */
export function checkQuoteLines(data: QuoteLinesData, facts: ReleveFact[]) {
  const byId = new Map(facts.map((f) => [f.id, f]));
  const cited = new Set<string>();
  const all: string[] = [];
  data.lines.forEach((l) => l.source_facts.forEach((id) => { cited.add(id); all.push(id); }));
  data.ignored_facts.forEach((g) => g.facts.forEach((id) => { cited.add(id); all.push(id); }));
  data.points_to_confirm.forEach((g) => g.facts.forEach((id) => { cited.add(id); all.push(id); }));

  const diagnostics: QuoteLinesDiagnostic[] = [];
  const uncovered = facts.map((f) => f.id).filter((id) => !cited.has(id));
  if (uncovered.length) diagnostics.push({ code: 'uncovered_facts', facts: uncovered });
  const unknown = [...new Set(all.filter((id) => !byId.has(id)))];
  if (unknown.length) diagnostics.push({ code: 'unknown_fact_ids', facts: unknown });

  const lines: QuoteLine[] = data.lines.map((l, i) => {
    if (l.status !== 'ecrite' || l.quantity === null) return { ...l };
    const unit = normUnit(l.unit);
    const found = l.source_facts.some((id) => {
      const f = byId.get(id);
      if (!f || !numberAppears(l.quantity as number, f.text)) return false;
      const pat = unit ? UNIT_PATTERNS[unit] : undefined;
      return pat ? pat.test(f.text) : true;
    });
    if (found) return { ...l };
    diagnostics.push({ code: 'quantity_not_in_facts', lineIndex: i, quantity: l.quantity, unit: l.unit, facts: l.source_facts });
    return { ...l, status: 'a_verifier' as const };
  });

  const byStatus: Record<string, number> = { ecrite: 0, a_preciser: 0, a_verifier: 0, d_apres_dessin: 0 };
  const byLot: Record<string, number> = {};
  for (const l of lines) { byStatus[l.status]++; byLot[l.lot] = (byLot[l.lot] ?? 0) + 1; }
  const counts = { total: lines.length, withoutQuantity: lines.filter((l) => l.quantity === null).length, byStatus, byLot };
  return { lines, diagnostics, counts };
}
