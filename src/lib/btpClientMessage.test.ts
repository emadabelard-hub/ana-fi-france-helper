import { describe, it, expect } from 'vitest';
import { buildClientMessage } from './btpClientMessage';

const numbered = (message: string) => message.split('\n').filter(l => /^\d+\. /.test(l));

describe('buildClientMessage', () => {
  it('liste uniquement les questions pour le client, numérotation continue', () => {
    const message = buildClientMessage({
      points_to_confirm: [
        { text: 'Luminaires : fourniture non précisée.', facts: ['A-F106'], client_question: "Qui fournira les luminaires : vous ou l'entreprise ?" },
        { text: 'Cote illisible sur le plan.', facts: ['C-F4'], client_question: null },
        { text: 'Teinte des portes à définir.', facts: ['A-F12'], client_question: 'Quelle teinte souhaitez-vous pour les portes ?' },
      ],
      lines: [{ status: 'a_verifier', designation_fr: 'Pose de plinthes', quantity: 4.2, unit: 'ml' }],
    } as any);
    expect(message).toBe([
      'Bonjour,',
      '',
      'Pour finaliser votre devis, pourriez-vous répondre aux questions suivantes :',
      '',
      "1. Qui fournira les luminaires : vous ou l'entreprise ?",
      '2. Quelle teinte souhaitez-vous pour les portes ?',
      '',
      "Merci d'avance pour votre retour.",
      '',
      'Cordialement',
    ].join('\n'));
    expect(message).not.toMatch(/[A-Z]-F\d+/);
    expect(message).not.toContain('Pose de plinthes');
    expect(message).not.toContain('Cote illisible');
  });

  it('ignore les points dont la question est null, vide ou absente', () => {
    const message = buildClientMessage({
      points_to_confirm: [
        { client_question: null }, { client_question: '' }, { client_question: '   ' }, {},
        { client_question: 'Quelle est l\'adresse du chantier ?' },
      ],
    })!;
    expect(numbered(message)).toEqual(["1. Quelle est l'adresse du chantier ?"]);
  });

  it('retourne null pour un ancien résultat sans le champ client_question', () => {
    expect(buildClientMessage({
      points_to_confirm: [{ text: 'Confirmer le nombre de fenêtres.', facts: ['A-F106', 'B-F11'] }],
      lines: [{ status: 'a_verifier', designation_fr: 'Cloison', quantity: 6, unit: 'ml' }],
    } as any)).toBeNull();
  });

  it('supprime les doublons exacts', () => {
    const message = buildClientMessage({
      points_to_confirm: [
        { client_question: 'Qui fournira le carrelage ?' },
        { client_question: 'Qui fournira le carrelage ?' },
        { client_question: 'Qui fournira la faïence ?' },
      ],
    })!;
    expect(numbered(message)).toEqual(['1. Qui fournira le carrelage ?', '2. Qui fournira la faïence ?']);
  });

  it('retourne null quand il n\'y a aucune question', () => {
    expect(buildClientMessage({ points_to_confirm: [] })).toBeNull();
    expect(buildClientMessage({})).toBeNull();
    expect(buildClientMessage(null)).toBeNull();
  });
});
