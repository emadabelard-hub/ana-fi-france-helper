// Deno tests — contrôle des nombres et unités d'une traduction arabe (aucun appel IA).
import { assertEquals } from "https://deno.land/std@0.224.0/assert/mod.ts";
import { checkTranslationNumbers } from "./btpAnalysisTranslation.ts";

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
  assertEquals(checkTranslationNumbers("Plinthes : 17 ml", "وزر: 17 متر طولي"), { ok: false, reason: "unités différentes" });
});

Deno.test("chiffres arabes-indiens refusés", () => {
  assertEquals(checkTranslationNumbers("Peinture : 30 m²", "دهان: ٣٠ m²"), { ok: false, reason: "chiffres arabes-indiens" });
});
