// Message de précisions au client, construit sans IA à partir de step_results.quote_lines.data.
// Retourne null quand il n'y a rien à confirmer.

type ClientMessageData = {
  points_to_confirm?: Array<{ text?: unknown }> | null;
  lines?: Array<{ status?: unknown; designation_fr?: unknown; quantity?: unknown; unit?: unknown }> | null;
} | null | undefined;

export function buildClientMessage(data: ClientMessageData): string | null {
  const items: string[] = [];
  const add = (text: string) => { if (text && !items.includes(text)) items.push(text); };

  for (const p of Array.isArray(data?.points_to_confirm) ? data.points_to_confirm : []) {
    if (typeof p?.text === 'string') add(p.text.trim());
  }
  for (const l of Array.isArray(data?.lines) ? data.lines : []) {
    if (l?.status !== 'a_verifier' || typeof l.designation_fr !== 'string') continue;
    const hasQuantity = typeof l.quantity === 'number' && Number.isFinite(l.quantity);
    const unit = typeof l.unit === 'string' && l.unit.trim() ? ` ${l.unit.trim()}` : '';
    const quantity = hasQuantity ? ` (${String(l.quantity).replace('.', ',')}${unit})` : '';
    add(`Pouvez-vous confirmer la quantité de « ${l.designation_fr.trim()} »${quantity} ?`);
  }

  if (!items.length) return null;
  return [
    'Bonjour,',
    '',
    'Pour finaliser votre devis, pouvez-vous me confirmer ou me préciser les points suivants :',
    '',
    ...items.map((t, i) => `${i + 1}. ${t}`),
    '',
    "Merci d'avance pour votre retour.",
    '',
    'Cordialement',
  ].join('\n');
}
