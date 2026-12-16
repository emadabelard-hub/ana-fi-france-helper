// Message de précisions au client, construit sans IA à partir de step_results.quote_lines.data.
// Retourne null quand il n'y a aucune question à poser au client.

type ClientPoint = { text?: string; client_question?: unknown };
type ClientMessageData = {
  points_to_confirm?: ClientPoint[] | null;
} | null | undefined;

export function getPointsWithoutClientQuestion(data: ClientMessageData): ClientPoint[] {
  const points = Array.isArray(data?.points_to_confirm) ? data.points_to_confirm : [];
  return points.filter(p => typeof p?.client_question !== 'string' || !p.client_question.trim());
}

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
