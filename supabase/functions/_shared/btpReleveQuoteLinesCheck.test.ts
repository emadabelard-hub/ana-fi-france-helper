// Deno tests — contrôles purs des lignes de devis (aucun appel IA).
import { assertEquals, assert } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { extractReleveFacts, parseQuoteLinesJson, checkQuoteLines } from "./btpReleveQuoteLinesCheck.ts";

const RELEVE = [
  '| Id | Fait |', '|---|---|',
  '| F1 | Dépose de carrelage : 12,5 m² |',
  '| F2 | Cloison placo : 8 ml |',
  '| F3 | Peinture des murs |',
  '| F4 | 2 portes intérieures |',
  '| F5 | Client : Exemple |',
  '| F6 | Échelle 1/50 |',
  'FIN DU RELEVÉ — 6 faits relevés, dont 0 ILLISIBLE.',
].join('\n');
const facts = extractReleveFacts('A', RELEVE);
const line = (o: Record<string, unknown>) => ({ lot: 'Dépose', designation_fr: 'x', quantity: null, unit: null, status: 'a_preciser', supply: null, source_facts: ['A-F1'], note: '', ...o });
const valid = {
  lines: [
    line({ quantity: 12.5, unit: 'm²', status: 'ecrite', source_facts: ['A-F1'] }),
    line({ lot: 'Création et cloisons', quantity: 8, unit: 'ml', status: 'ecrite', source_facts: ['A-F2'] }),
    line({ lot: 'Enduits, peintures et finitions', source_facts: ['A-F3'] }),
    line({ lot: 'Menuiseries et portes', quantity: 2, unit: 'u', status: 'd_apres_dessin', supply: 'pose', source_facts: ['A-F4'] }),
  ],
  ignored_facts: [{ facts: ['A-F5', 'A-F6'], reason: 'cartouche' }],
  points_to_confirm: [],
};

Deno.test('extractReleveFacts préfixe et garde déjà-préfixés', () => {
  assertEquals(facts.map((f) => f.id), ['A-F1', 'A-F2', 'A-F3', 'A-F4', 'A-F5', 'A-F6']);
  assertEquals(extractReleveFacts('A', '| B-F7 | x |')[0].id, 'B-F7');
});
Deno.test('JSON valide', () => {
  const r = parseQuoteLinesJson(JSON.stringify(valid));
  assert(r.ok); assertEquals(r.errors, []);
});
Deno.test('JSON dans un bloc Markdown', () => {
  assert(parseQuoteLinesJson('```json\n' + JSON.stringify(valid) + '\n```').ok);
});
Deno.test('JSON invalide et schéma invalide', () => {
  assertEquals(parseQuoteLinesJson('{ "lines": [ }').ok, false);
  const bad = parseQuoteLinesJson(JSON.stringify({ ...valid, lines: [line({ source_facts: [], status: 'autre' })] }));
  assertEquals(bad.ok, false); assertEquals(bad.errors.length, 2);
});
Deno.test('jeu valide : aucun diagnostic, quantité décimale avec virgule acceptée', () => {
  const r = checkQuoteLines(valid as any, facts);
  assertEquals(r.diagnostics, []); assertEquals(r.lines[0].status, 'ecrite');
});
Deno.test('fait non couvert', () => {
  const d = { ...valid, ignored_facts: [{ facts: ['A-F5'], reason: 'cartouche' }] };
  assertEquals(checkQuoteLines(d as any, facts).diagnostics, [{ code: 'uncovered_facts', facts: ['A-F6'] }]);
});
Deno.test('identifiant inconnu', () => {
  const d = { ...valid, points_to_confirm: [{ text: 't', facts: ['A-F99'] }] };
  assertEquals(checkQuoteLines(d as any, facts).diagnostics, [{ code: 'unknown_fact_ids', facts: ['A-F99'] }]);
});
Deno.test('quantité absente des faits → a_verifier', () => {
  const d = { ...valid, lines: [line({ quantity: 15, unit: 'm²', status: 'ecrite' }), ...valid.lines.slice(1)] };
  const r = checkQuoteLines(d as any, facts);
  assertEquals(r.lines[0].status, 'a_verifier');
  assertEquals(r.diagnostics[0].code, 'quantity_not_in_facts');
});
Deno.test('unité différente → a_verifier', () => {
  const d = { ...valid, lines: [line({ quantity: 12.5, unit: 'ml', status: 'ecrite' }), ...valid.lines.slice(1)] };
  assertEquals(checkQuoteLines(d as any, facts).lines[0].status, 'a_verifier');
});
Deno.test('comptages', () => {
  const r = checkQuoteLines(valid as any, facts);
  assertEquals(r.counts.total, 4); assertEquals(r.counts.withoutQuantity, 1);
  assertEquals(r.counts.byStatus, { ecrite: 2, a_preciser: 1, a_verifier: 0, d_apres_dessin: 1 });
  assertEquals(r.counts.byLot['Dépose'], 1);
});

const ML_FACTS = extractReleveFacts('A', ['| F1 | 6 m linéaires environs |', '| F2 | 2ml |'].join('\n'));
const mlData = (o: Record<string, unknown>) => ({ lines: [line({ status: 'ecrite', ...o })], ignored_facts: [], points_to_confirm: [] });
const hasQtyDiag = (d: unknown, f = ML_FACTS) => checkQuoteLines(d as any, f).diagnostics.some((x) => x.code === 'quantity_not_in_facts');
Deno.test('« 6 m linéaires environs » + ligne 6 ml → aucun quantity_not_in_facts', () => {
  assertEquals(hasQtyDiag(mlData({ quantity: 6, unit: 'ml', source_facts: ['A-F1'] })), false);
});
Deno.test('« 6 m linéaires environs » + ligne 6 m² → quantity_not_in_facts conservé', () => {
  assertEquals(hasQtyDiag(mlData({ quantity: 6, unit: 'm²', source_facts: ['A-F1'] })), true);
});
Deno.test('« 2ml » + ligne 2 ml → aucun diagnostic quantity_not_in_facts', () => {
  assertEquals(hasQtyDiag(mlData({ quantity: 2, unit: 'ml', source_facts: ['A-F2'] })), false);
});

const DECIMAL_FACTS = extractReleveFacts('A', ['| F1 | 4,20 ml x 2,50 m |', '| F2 | 56,40 m² |', '| F3 | 17 ml |'].join('\n'));
Deno.test('« 4,20 ml x 2,50 m » + ligne 4.2 ml → aucun diagnostic quantity_not_in_facts', () => {
  assertEquals(hasQtyDiag(mlData({ quantity: 4.2, unit: 'ml', source_facts: ['A-F1'] }), DECIMAL_FACTS), false);
});
Deno.test('« 56,40 m² » + ligne 56.4 m² → aucun diagnostic quantity_not_in_facts', () => {
  assertEquals(hasQtyDiag(mlData({ quantity: 56.4, unit: 'm²', source_facts: ['A-F2'] }), DECIMAL_FACTS), false);
});
Deno.test('« 4,20 ml » + ligne 4.5 ml → quantity_not_in_facts conservé', () => {
  assertEquals(hasQtyDiag(mlData({ quantity: 4.5, unit: 'ml', source_facts: ['A-F1'] }), DECIMAL_FACTS), true);
});
Deno.test('« 17 ml » + ligne 17 ml → aucun diagnostic quantity_not_in_facts', () => {
  assertEquals(hasQtyDiag(mlData({ quantity: 17, unit: 'ml', source_facts: ['A-F3'] }), DECIMAL_FACTS), false);
});
Deno.test('client_question : chaîne non vide conservée, toute autre valeur → null', () => {
  const d = { ...valid, points_to_confirm: [
    { text: 'a', facts: ['A-F1'], client_question: 'Qui fournira les luminaires : vous ou l\'entreprise ?' },
    { text: 'b', facts: ['A-F2'] },
    { text: 'c', facts: ['A-F3'], client_question: '' },
    { text: 'd', facts: ['A-F4'], client_question: 12 },
    { text: 'e', facts: ['A-F5'], client_question: null },
  ] };
  const r = parseQuoteLinesJson(JSON.stringify(d));
  assert(r.ok);
  assertEquals(r.data!.points_to_confirm.map((p) => p.client_question),
    ["Qui fournira les luminaires : vous ou l'entreprise ?", null, null, null, null]);
});
