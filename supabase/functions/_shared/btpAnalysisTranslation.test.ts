// Deno tests — contrôle des nombres et unités d'une traduction arabe (aucun appel IA).
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { checkTranslationNumbers, checkReportLineTranslation, collectReportItems, chunkReportItems } from "./btpAnalysisTranslation.ts";

Deno.test("nombre identique : traduction conforme", () => {
  assertEquals(checkTranslationNumbers("Dépose de carrelage : 12 m²", "إزالة السيراميك: 12 m²"), { ok: true });
});

Deno.test("nombre manquant : non conforme", () => {
  assertEquals(checkTranslationNumbers("Pose de 2 portes de 83 cm", "تركيب بابين 83 cm"), { ok: false, reason: "nombres différents" });
});

Deno.test("nombre ajouté : non conforme", () => {
  assertEquals(checkTranslationNumbers("Cloison placo : 8 ml", "حيطة بلاكو BA13: 8 ml"), { ok: false, reason: "nombres différents" });
});

Deno.test("virgule et point comparés par valeur", () => {
  assertEquals(checkTranslationNumbers("Enduit sur 12,50 m²", "معجون على 12.5 m²"), { ok: true });
});

Deno.test("unité modifiée : non conforme", () => {
  assertEquals(checkTranslationNumbers("Plinthes : 17 ml", "وزر: 17 m"), { ok: false, reason: "unités différentes" });
});

Deno.test("chiffres arabes-indiens refusés", () => {
  assertEquals(checkTranslationNumbers("Peinture : 30 m²", "دهان: ٣٠ m²"), { ok: false, reason: "chiffres arabes-indiens" });
});

Deno.test("« 5 cm » → « 5 سم » : accepté", () => {
  assertEquals(checkTranslationNumbers("Isolation 5 cm + placo", "عزل 5 سم + بلاكو"), { ok: true });
});

Deno.test("« 5 cm » → « 5 مم » : refusé", () => {
  assertEquals(checkTranslationNumbers("Isolation 5 cm + placo", "عزل 5 مم + بلاكو"), { ok: false, reason: "unités différentes" });
});

Deno.test("« 12 ml » → « 12 متر طولي » : accepté", () => {
  assertEquals(checkTranslationNumbers("Plinthes : 12 ml", "وزر: 12 متر طولي"), { ok: true });
});

Deno.test("« 90*50 cm » → « 90*50 سم » : accepté", () => {
  assertEquals(checkTranslationNumbers("Pose de meuble vasque complet 90*50 cm + miroir", "تركيب وحدة حوض كاملة 90*50 سم + مراية"), { ok: true });
});

Deno.test("nombre modifié : toujours refusé, même avec l'unité en arabe", () => {
  assertEquals(checkTranslationNumbers("Isolation 5 cm + placo", "عزل 6 سم + بلاكو"), { ok: false, reason: "nombres différents" });
});

Deno.test("rapport : référence de fait identique acceptée", () => {
  assertEquals(checkReportLineTranslation("Dépose de la façade jardin (A-F51, B-F7).", "فك واجهة الجنينة (A-F51, B-F7)."), { ok: true });
});

Deno.test("rapport : référence modifiée (A-F51 → A-F15) refusée", () => {
  assertEquals(checkReportLineTranslation("Dépose de la façade jardin (A-F51).", "فك واجهة الجنينة (A-F15)."), { ok: false, reason: "références différentes" });
});

Deno.test("rapport : référence manquante refusée", () => {
  assertEquals(checkReportLineTranslation("Dépose de la façade jardin (A-F51, B-F7).", "فك واجهة الجنينة (A-F51)."), { ok: false, reason: "références différentes" });
});

Deno.test("rapport : ligne avec nombres et unités acceptée", () => {
  assertEquals(checkReportLineTranslation("- Plinthe à peindre en MDF, hauteur 12 cm, 100 ml (B-F40).", "- وزرة MDF للدهان، ارتفاع 12 سم، 100 متر طولي (B-F40)."), { ok: true });
});

Deno.test("rapport : nombre modifié refusé", () => {
  assertEquals(checkReportLineTranslation("- Cloisons, 17 ml (A-F54, B-F10).", "- قواطيع، 71 ml (A-F54, B-F10)."), { ok: false, reason: "nombres différents" });
});

Deno.test("rapport : lignes non vides numérotées et morceaux sans ligne coupée", () => {
  const line = "x".repeat(900);
  const items = collectReportItems(["Titre", "", ...Array(9).fill(line)].join("\n"));
  assertEquals(items.length, 10);
  assertEquals(items[0], { id: "R1", fr: "Titre" });
  const chunks = chunkReportItems(items);
  assertEquals(chunks.flat(), items);
  assertEquals(chunks.every(c => c.reduce((n, i) => n + i.fr.length, 0) <= 4000), true);
});
