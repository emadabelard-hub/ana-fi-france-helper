// Message de précisions au client, construit sans IA à partir de step_results.quote_lines.data.
// Retourne null quand il n'y a aucune question à poser au client.

type ClientMessageData = {
  points_to_confirm?: Array<{ client_question?: unknown }> | null;
} | null | undefined;

export function buildClientMessage(data: ClientMessageData): string | null {
  const items: string[] = [];
  const add = (text: string) => { if (text && !items.includes(text)) items.push(text); };

  for (const p of Array.isArray(data?.points_to_confirm) ? data.points_to_confirm : []) {
    if (typeof p?.client_question === 'string') add(p.client_question.trim());
  }

  if (!items.length) return null;
  return [
    'Bonjour,',
    '',
    'Pour finaliser votre devis, pourriez-vous répondre aux questions suivantes :',
    '',
    ...items.map((t, i) => `${i + 1}. ${t}`),
    '',
    "Merci d'avance pour votre retour.",
    '',
    'Cordialement',
  ].join('\n');
}
