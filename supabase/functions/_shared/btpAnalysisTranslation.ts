// Traduction arabe « lecture seule » des lignes de devis : collecte des textes, empreinte,
// lecture du JSON renvoyé par l'IA et contrôle des nombres et unités. Module pur, sans appel IA.

export type TranslationItem = { id: string; fr: string };
export type TranslationCheck = { ok: boolean; reason?: string };
export type StoredTranslationItem = { ar: string | null; ok: boolean; a_verifier?: boolean; reason?: string };

// Version du format enregistré : une traduction sans ce numéro est périmée et recalculée au prochain clic.
export const TRANSLATION_VERSION = 2;

const clean = (v: unknown): string => (typeof v === 'string' ? v.trim() : '');

export function distinctLots(lines: any[]): string[] {
  return [...new Set(lines.map(l => clean(l?.lot)).filter(Boolean))];
}

export const lineDesignationId = (index: number) => `L${index + 1}.d`;
export const lineNoteId = (index: number) => `L${index + 1}.n`;
export const lotId = (index: number) => `LOT${index + 1}`;
export const pointTextId = (index: number) => `P${index + 1}.t`;
export const pointQuestionId = (index: number) => `P${index + 1}.q`;

// Textes à traduire, lus dans step_results.quote_lines.data.
export function collectTranslationItems(data: any): TranslationItem[] {
  const items: TranslationItem[] = [];
  const lines: any[] = Array.isArray(data?.lines) ? data.lines : [];
  const points: any[] = Array.isArray(data?.points_to_confirm) ? data.points_to_confirm : [];
  distinctLots(lines).forEach((lot, k) => items.push({ id: lotId(k), fr: lot }));
  lines.forEach((l, i) => {
    if (clean(l?.designation_fr)) items.push({ id: lineDesignationId(i), fr: clean(l.designation_fr) });
    if (clean(l?.note)) items.push({ id: lineNoteId(i), fr: clean(l.note) });
  });
  points.forEach((p, i) => {
    if (clean(p?.client_question)) items.push({ id: pointQuestionId(i), fr: clean(p.client_question) });
    else if (clean(p?.text)) items.push({ id: pointTextId(i), fr: clean(p.text) });
  });
  return items;
}

// Empreinte des textes français : change dès qu'un texte ou son identifiant change.
export async function translationHash(items: TranslationItem[]): Promise<string> {
  const bytes = new TextEncoder().encode(JSON.stringify(items.map(i => [i.id, i.fr])));
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return [...new Uint8Array(digest)].map(b => b.toString(16).padStart(2, '0')).join('');
}

// JSON attendu : {"translations":[{"id":"L1.d","ar":"..."}]}. Retourne null si invalide.
export function parseTranslationJson(text: string): Map<string, string> | null {
  const raw = text.trim().replace(/^```(?:json)?\s*/i, '').replace(/\s*```$/, '');
  let parsed: any;
  try { parsed = JSON.parse(raw); } catch { return null; }
  if (!parsed || !Array.isArray(parsed.translations)) return null;
  const out = new Map<string, string>();
  for (const t of parsed.translations) {
    if (!t || typeof t.id !== 'string' || typeof t.ar !== 'string') return null;
    out.set(t.id, t.ar.trim());
  }
  return out;
}

const normalizeUnits = (s: string) => s.replace(/(?<![\p{L}])m2(?![\p{L}\d])/giu, 'm²').replace(/(?<![\p{L}])m3(?![\p{L}\d])/giu, 'm³');

// Équivalents arabes acceptés pour chaque unité (table fermée) : ramenés à l'unité latine avant comparaison.
const AR_WORD = (w: string) => new RegExp(`(?<![\\p{L}\\p{M}])${w}(?![\\p{L}\\p{M}])`, 'gu');
const ARABIC_UNITS: Array<[RegExp, string]> = [
  [AR_WORD('متر\\s+مربع'), 'm²'], [AR_WORD('متر\\s+مكعب'), 'm³'], [AR_WORD('متر\\s+طولي'), 'ml'],
  [AR_WORD('م\\.ط'), 'ml'], [/(?<![\p{L}\p{M}])م²/gu, 'm²'], [/(?<![\p{L}\p{M}])م³/gu, 'm³'],
  [AR_WORD('سم'), 'cm'], [AR_WORD('مم'), 'mm'], [AR_WORD('كجم'), 'kg'], [AR_WORD('كيلو'), 'kg'], [/٪/g, '%'],
  [AR_WORD('متر'), 'm'], [/(?<=\d\s*)م(?![\p{L}\p{M}²³.])/gu, 'm'],
];
const arabicUnitsToLatin = (s: string) => ARABIC_UNITS.reduce((out, [re, unit]) => out.replace(re, unit), s);

// Nombres comparés par valeur : « 2,50 », « 2.5 » et « 2,5 » sont identiques.
function numbersOf(s: string): number[] {
  return (s.match(/\d+(?:[.,]\d+)?/g) ?? []).map(n => Number(n.replace(',', '.'))).sort((a, b) => a - b);
}

// Unités sans ambiguïté partout dans le texte ; unités courtes (m, u, l, h…) seulement collées à un nombre.
function unitsOf(s: string): string[] {
  const units: string[] = [];
  for (const m of s.matchAll(/(?<![\p{L}])(m²|m³|ml|mm|cm|%)(?![\p{L}\d²³])/giu)) units.push(m[1].toLowerCase());
  for (const m of s.matchAll(/\d\s*(dm|kg|m|u|l|h|€)(?![\p{L}\d²³])/giu)) units.push(m[1].toLowerCase());
  return units.sort();
}

const sameList = (a: Array<string | number>, b: Array<string | number>) => a.length === b.length && a.every((v, i) => v === b[i]);

// Vérifie que la traduction garde les mêmes nombres (chiffres latins) et les mêmes unités que le français
// (unité latine identique ou équivalent arabe de la table ci-dessus).
export function checkTranslationNumbers(fr: string, ar: string): TranslationCheck {
  if (/[\u0660-\u0669\u06F0-\u06F9]/.test(ar)) return { ok: false, reason: 'chiffres arabes-indiens' };
  const f = normalizeUnits(fr);
  const a = normalizeUnits(arabicUnitsToLatin(ar));
  if (!sameList(numbersOf(f), numbersOf(a))) return { ok: false, reason: 'nombres différents' };
  if (!sameList(unitsOf(f), unitsOf(a))) return { ok: false, reason: 'unités différentes' };
  return { ok: true };
}
