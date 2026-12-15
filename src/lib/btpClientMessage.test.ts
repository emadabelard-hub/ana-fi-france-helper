import { describe, it, expect } from 'vitest';
import { buildClientMessage } from './btpClientMessage';

describe('buildClientMessage', () => {
  it('liste les points à confirmer puis les lignes à vérifier, numérotation continue', () => {
    const message = buildClientMessage({
      points_to_confirm: [
        { text: 'Confirmer le nombre de fenêtres.', facts: ['A-F106', 'B-F11'] } as any,
        { text: 'Préciser la teinte des portes.', facts: ['A-F12'] } as any,
      ],
      lines: [
        { status: 'ecrite', designation_fr: 'Dépose du carrelage', quantity: 12, unit: 'm²' },
        { status: 'a_preciser', designation_fr: 'Peinture des plafonds', quantity: null, unit: 'm²' },
        { status: 'a_verifier', designation_fr: 'Pose de plinthes', quantity: 4.2, unit: 'ml', source_facts: ['A-F7'] } as any,
      ],
    });
    expect(message).toBe([
      'Bonjour,',
      '',
      'Pour finaliser votre devis, pouvez-vous me confirmer ou me préciser les points suivants :',
      '',
      '1. Confirmer le nombre de fenêtres.',
      '2. Préciser la teinte des portes.',
      '3. Pouvez-vous confirmer la quantité de « Pose de plinthes » (4,2 ml) ?',
      '',
      "Merci d'avance pour votre retour.",
      '',
      'Cordialement',
    ].join('\n'));
    expect(message).not.toMatch(/[A-Z]-F\d+/);
    expect(message).not.toContain('Peinture des plafonds');
  });

  it('supprime les doublons exacts', () => {
    const message = buildClientMessage({
      points_to_confirm: [{ text: 'Confirmer la surface.' }, { text: 'Confirmer la surface.' }],
      lines: [
        { status: 'a_verifier', designation_fr: 'Cloison', quantity: 6, unit: 'ml' },
        { status: 'a_verifier', designation_fr: 'Cloison', quantity: 6, unit: 'ml' },
      ],
    })!;
    expect(message.split('\n').filter(l => /^\d+\. /.test(l))).toEqual([
      '1. Confirmer la surface.',
      '2. Pouvez-vous confirmer la quantité de « Cloison » (6 ml) ?',
    ]);
  });

  it('retourne null sans point ni ligne à vérifier', () => {
    expect(buildClientMessage({ points_to_confirm: [], lines: [{ status: 'a_preciser', designation_fr: 'Sol', quantity: null, unit: 'm²' }] })).toBeNull();
    expect(buildClientMessage(null)).toBeNull();
  });

  it("n'écrit pas les parenthèses quand la quantité est absente", () => {
    const message = buildClientMessage({ lines: [{ status: 'a_verifier', designation_fr: 'Faux plafond', quantity: null, unit: 'm²' }] })!;
    expect(message).toContain('1. Pouvez-vous confirmer la quantité de « Faux plafond » ?');
    expect(message).not.toContain('(');
  });
});
