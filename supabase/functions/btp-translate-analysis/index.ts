// Traduction arabe « lecture seule » des lignes de devis et du rapport d'une analyse terminée (project_docs_releve).
// Le français reste la seule référence : la traduction est enregistrée sous step_results.translation_ar.
import { createClient } from 'npm:@supabase/supabase-js@2';
import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { z } from 'npm:zod@3';
import { anthropicCompatFetch } from '../_shared/anthropic-compat.ts';
import {
  collectTranslationItems, translationHash, parseTranslationJson, checkTranslationNumbers, TRANSLATION_VERSION,
  collectReportItems, chunkReportItems, isReportTextLine, checkReportLineTranslation, REPORT_TRANSLATION_VERSION,
  type StoredTranslationItem, type TranslationItem,
} from '../_shared/btpAnalysisTranslation.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL') ?? '';
const MAX_TOKENS = 16000;
const REPORT_MAX_TOKENS = 8000;
// Durée maximale d'un appel de traduction d'un morceau du rapport.
const REPORT_CALL_TIMEOUT_MS = 110_000;

// Copie du glossaire de btp-translate (BTP_GLOSSARY) : une fonction ne peut pas importer le dossier d'une autre.
const BTP_GLOSSARY = `
Glossaire BTP obligatoire (terminologie chantier France, à respecter strictement):
- دهان / بوية → peinture acrylique
- معجون → enduit de lissage
- بلاط / سيراميك → carrelage
- سقف مستعار → faux plafond
- كهربا / كهرباء → installation électrique conforme NF
- سباكة → plomberie sanitaire
- هدم → travaux de démolition
- عزل → travaux d'isolation
- نجارة → menuiserie
- جبس / جبصين → plaque de plâtre (BA13)
- شبابيك → fenêtres / menuiseries extérieures
- باب / أبواب → portes / blocs-portes
- أرضية → sol / revêtement de sol
- حيطة / حائط → mur / cloison
- سقف → plafond
- أسمنت → ciment
- رمل → sable
- مونة → mortier
- ترميم → rénovation
- ورشة → chantier
- مقاول → artisan / entrepreneur
- صنفرة → ponçage
- سوسكوش → sous-couche
- كارلاج → carrelage
- فايونس → faïence
- جوانت → joint
- روبيني → robinet
- شوفاج → chauffage
- بالون ديو → chauffe-eau
- بيتون → béton
- بارباين → parpaing
- دالاج → dallage
- بلاكو → placo
- متر مربع / م² → mètre carré (m²)
- متر طولي / م.ط → mètre linéaire (ml)
- مان دوفر → main-d'œuvre
- ماتيريو → matériaux / fournitures
- فورنيتور → fournitures
- دوفي → devis
- فاتورة → facture
`;

const VOCABULARY_RULES = `- « à prévoir » = « يجب حسابه » (pas « يجب توقعه »).
- « mobilier » = « تجهيزات » ou « أثاث » (pas « أجهزة »).`;

const SYSTEM_PROMPT = `Tu traduis du français vers l'arabe des textes de devis BTP, pour qu'un artisan égyptien puisse les LIRE.
Arabe simple et naturel, compréhensible par un artisan égyptien.
${BTP_GLOSSARY}
RÈGLES STRICTES
- Garde tous les chiffres en chiffres LATINS (0-9). N'utilise jamais de chiffres arabes-indiens.
- Ne traduis et ne modifie AUCUN nombre : recopie-les à l'identique.
- Unités : recopie l'unité telle quelle (m², ml, cm, mm, m, u, %, kg…) OU écris-la avec son équivalent arabe de cette table, et aucune autre forme : cm = سم ; mm = مم ; m² = م² ou متر مربع ; m³ = م³ ou متر مكعب ; ml = م.ط ou متر طولي ; m = م ou متر ; kg = كجم ou كيلو ; % = % ou ٪. Ne remplace jamais une unité par une autre.
- N'ajoute rien, ne retire rien, n'interprète rien. Une traduction par texte, même sens, même niveau de détail.
- Conserve le sens exact de « fourniture » (توريد) et de « pose » (تركيب) ; ne les confonds pas et ne les fusionne pas.
- Les références techniques et noms propres (BA13, DTU, marques, repères de plan) restent tels quels.
${VOCABULARY_RULES}

ENTRÉE : un tableau JSON d'objets {"id","fr"}.
SORTIE : uniquement un objet JSON valide, sans texte autour, de la forme {"translations":[{"id":"...","ar":"..."}]}, avec exactement un élément par identifiant reçu, dans le même ordre.`;

const REPORT_SYSTEM_PROMPT = `Tu traduis du français vers l'arabe les lignes d'un rapport d'analyse de dossier BTP, pour qu'un artisan égyptien puisse les LIRE.
Arabe simple et naturel, compréhensible par un artisan égyptien.
${BTP_GLOSSARY}
RÈGLES STRICTES
- Garde tous les chiffres en chiffres LATINS (0-9). N'utilise jamais de chiffres arabes-indiens.
- Ne traduis et ne modifie AUCUN nombre : recopie-les à l'identique. Ne recalcule rien.
- Unités : recopie l'unité telle quelle (m², ml, cm, mm, m, u, %, kg…) OU écris-la avec son équivalent arabe de cette table, et aucune autre forme : cm = سم ; mm = مم ; m² = م² ou متر مربع ; m³ = م³ ou متر مكعب ; ml = م.ط ou متر طولي ; m = م ou متر ; kg = كجم ou كيلو ; % = % ou ٪. Ne remplace jamais une unité par une autre.
- Les références de faits (A-F51, B-F9, A-F41 à A-F50…) sont recopiées À L'IDENTIQUE, en lettres latines, le même nombre de fois, sans en ajouter ni en retirer.
- N'ajoute rien, ne retire rien, n'interprète rien. Une traduction par ligne, même sens, même niveau de détail.
- Chaque ligne reçue reste UNE ligne : ne fusionne pas deux lignes, ne coupe pas une ligne. Un titre de rubrique est traduit et reste seul sur sa propre ligne.
- Conserve tels quels les signes de mise en forme en début et dans la ligne (numéro de rubrique, tiret, #, |, **).
- Conserve le sens exact de « fourniture » (توريد) et de « pose » (تركيب) ; ne les confonds pas et ne les fusionne pas.
- Les références techniques et noms propres (BA13, DTU, marques, repères de plan) restent tels quels.
${VOCABULARY_RULES}

ENTRÉE : un tableau JSON d'objets {"id","fr"} ; "id" est le numéro de la ligne (R1, R2…).
SORTIE : uniquement un objet JSON valide, sans texte autour, de la forme {"translations":[{"id":"...","ar":"..."}]}, avec exactement un élément par identifiant reçu, dans le même ordre.`;

// Traduit un morceau du rapport ; lève une erreur si l'appel échoue, dépasse la durée, est tronqué ou incomplet.
async function translateReportChunk(chunk: TranslationItem[]): Promise<Map<string, string>> {
  let timer: number | undefined;
  const timeout = new Promise<never>((_, reject) => { timer = setTimeout(() => reject(new Error('durée dépassée')), REPORT_CALL_TIMEOUT_MS); });
  try {
    const resp = await Promise.race([anthropicCompatFetch({
      body: JSON.stringify({
        model: 'claude-sonnet-5-5',
        max_tokens: REPORT_MAX_TOKENS,
        thinking: { type: 'between_tools' },
        messages: [
          { role: 'system', content: REPORT_SYSTEM_PROMPT },
          { role: 'user', content: JSON.stringify(chunk) },
        ],
      }),
    }), timeout]);
    if (!resp.ok) throw new Error(`service ${resp.status}`);
    const choice = (await resp.json())?.choices?.[0];
    if (choice?.finish_reason === 'max_tokens') throw new Error('traduction tronquée');
    const translated = parseTranslationJson(typeof choice?.message?.content === 'string' ? choice.message.content : '');
    if (!translated) throw new Error('JSON invalide');
    if (chunk.some(item => !translated.get(item.id))) throw new Error('ligne absente');
    return translated;
  } finally { clearTimeout(timer); }
}

const BodySchema = z.object({ jobId: z.string().uuid() });

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), { status, headers: { ...corsHeaders, 'Content-Type': 'application/json' } });

Deno.serve(async (req: Request) => {
  if (req.method === 'OPTIONS') return new Response('ok', { headers: corsHeaders });
  if (req.method !== 'POST') return json({ error: 'Méthode non autorisée.' }, 405);

  try {
    const authHeader = req.headers.get('Authorization') ?? '';
    if (!authHeader.startsWith('Bearer ')) return json({ error: 'Connexion requise.' }, 401);
    const anon = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_ANON_KEY') ?? '');
    const { data: { user }, error: authError } = await anon.auth.getUser(authHeader.slice(7));
    if (authError || !user || user.is_anonymous) return json({ error: 'Connexion requise.' }, 401);

    const db = createClient(SUPABASE_URL, Deno.env.get('SUPABASE_SERVICE_ROLE_KEY') ?? '', { auth: { persistSession: false } });

    // Même vérification que btp-analysis-job pour project_docs_releve.
    const adminEmail = (Deno.env.get('ADMIN_EMAIL') ?? '').trim().toLowerCase();
    const { data: isAdmin } = await db.rpc('is_admin', { _user_id: user.id });
    const emailMatch = !!adminEmail && (user.email ?? '').trim().toLowerCase() === adminEmail;
    if (isAdmin !== true && !emailMatch) return json({ error: "Cette traduction est actuellement réservée à l'administrateur." }, 403);

    const parsed = BodySchema.safeParse(await req.json().catch(() => null));
    if (!parsed.success) return json({ error: parsed.error.flatten().fieldErrors }, 400);
    const { jobId } = parsed.data;

    const { data: job, error: jobError } = await db.from('btp_analysis_jobs')
      .select('id, status, ql:step_results->quote_lines, tr:step_results->translation_ar, report:step_results->global_analysis->data->reportText')
      .eq('id', jobId).eq('user_id', user.id).maybeSingle();
    if (jobError) { console.error('[btp-translate-analysis] lecture', jobError.message); return json({ error: 'Lecture de l’analyse impossible.' }, 500); }
    if (!job) return json({ error: 'Analyse introuvable.' }, 404);
    const ql = (job as any).ql;
    if (job.status !== 'completed' || ql?.status !== 'completed' || !ql?.data) return json({ error: "L'analyse n'est pas terminée." }, 409);

    const items = collectTranslationItems(ql.data);
    const hash = await translationHash(items);
    const reportItems = collectReportItems((job as any).report);
    const reportHash = await translationHash(reportItems);
    const existing = (job as any).tr;
    // Seuls les blocs manquants ou périmés sont recalculés.
    const itemsCurrent = existing?.version === TRANSLATION_VERSION && existing?.hash === hash;
    const reportCurrent = !reportItems.length
      || (existing?.report?.version === REPORT_TRANSLATION_VERSION && existing?.report?.hash === reportHash);
    if (itemsCurrent && reportCurrent) return json({ translation: existing, cached: true, items_ok: true, report_ok: true });

    const translateItems = async (): Promise<Record<string, StoredTranslationItem>> => {
      const results: Record<string, StoredTranslationItem> = {};
      if (!items.length) return results;
      const resp = await anthropicCompatFetch({
        body: JSON.stringify({
          model: 'claude-sonnet-5-5',
          max_tokens: MAX_TOKENS,
          thinking: { type: 'between_tools' },
          messages: [
            { role: 'system', content: SYSTEM_PROMPT },
            { role: 'user', content: JSON.stringify(items) },
          ],
        }),
      });
      if (!resp.ok) {
        console.error('[btp-translate-analysis] IA', resp.status, (await resp.text()).slice(0, 300));
        throw new Error('Le service de traduction a refusé la demande.');
      }
      const data = await resp.json();
      const choice = data?.choices?.[0];
      const text = typeof choice?.message?.content === 'string' ? choice.message.content : '';
      if (choice?.finish_reason === 'max_tokens') throw new Error('Traduction tronquée : rien n’a été enregistré.');
      const translated = parseTranslationJson(text);
      if (!translated) throw new Error('Traduction illisible (JSON invalide) : rien n’a été enregistré.');

      for (const item of items) {
        const ar = translated.get(item.id);
        if (!ar) { results[item.id] = { ar: null, ok: false, reason: 'traduction absente' }; continue; }
        const check = checkTranslationNumbers(item.fr, ar);
        // Contrôle en échec : la traduction est conservée, marquée « à vérifier » avec la raison.
        results[item.id] = check.ok ? { ar, ok: true } : { ar, ok: false, a_verifier: true, reason: check.reason };
      }
      return results;
    };

    // Rapport : un appel par morceau, en parallèle ; un seul morceau en échec et le rapport n'est pas enregistré.
    const translateReport = async (): Promise<StoredTranslationItem[]> => {
      const chunks = chunkReportItems(reportItems.filter(item => isReportTextLine(item.fr)));
      const translated = new Map<string, string>();
      for (const part of await Promise.all(chunks.map(translateReportChunk))) part.forEach((ar, id) => translated.set(id, ar));
      return reportItems.map(item => {
        const ar = translated.get(item.id);
        if (!ar) return { ar: null, ok: true };
        const check = checkReportLineTranslation(item.fr, ar);
        return check.ok ? { ar, ok: true } : { ar, ok: false, a_verifier: true, reason: check.reason };
      });
    };

    const [itemsRun, reportRun] = await Promise.allSettled([
      itemsCurrent ? Promise.resolve(null) : translateItems(),
      reportCurrent ? Promise.resolve(null) : translateReport(),
    ]);
    const translatedAt = new Date().toISOString();
    const newItems = itemsRun.status === 'fulfilled' && itemsRun.value
      ? { version: TRANSLATION_VERSION, hash, translated_at: translatedAt, items: itemsRun.value } : null;
    const newReport = reportRun.status === 'fulfilled' && reportRun.value
      ? { version: REPORT_TRANSLATION_VERSION, hash: reportHash, translated_at: translatedAt, lines: reportRun.value } : null;
    const itemsError = itemsRun.status === 'rejected' ? String((itemsRun.reason as Error)?.message ?? itemsRun.reason) : null;
    const reportError = reportRun.status === 'rejected'
      ? `Traduction du rapport impossible (${String((reportRun.reason as Error)?.message ?? reportRun.reason)}) : le rapport traduit n’a pas été enregistré.` : null;
    if (itemsError) console.error('[btp-translate-analysis] lignes', itemsError);
    if (reportError) console.error('[btp-translate-analysis] rapport', reportError);
    if (!newItems && !newReport) return json({ error: itemsError ?? reportError ?? 'Traduction impossible.' }, 502);

    // Fusion de la seule clé translation_ar : relecture juste avant l'écriture, et écriture refusée
    // si l'analyse a changé entre-temps (updated_at), pour ne jamais écraser une étape modifiée.
    const { data: fresh, error: freshError } = await db.from('btp_analysis_jobs')
      .select('status, updated_at, step_results').eq('id', jobId).eq('user_id', user.id).maybeSingle();
    if (freshError || !fresh) return json({ error: 'Enregistrement impossible.' }, 500);
    const freshSteps = fresh.step_results as any;
    if (fresh.status !== 'completed'
      || await translationHash(collectTranslationItems(freshSteps?.quote_lines?.data)) !== hash
      || await translationHash(collectReportItems(freshSteps?.global_analysis?.data?.reportText)) !== reportHash) {
      return json({ error: "L'analyse a changé pendant la traduction : rien n’a été enregistré." }, 409);
    }
    // Les blocs déjà enregistrés et non recalculés restent intacts ; le rapport garde sa propre clé.
    const translation = { ...(freshSteps?.translation_ar ?? {}), ...(newItems ?? {}), ...(newReport ? { report: newReport } : {}) };
    const { data: written, error: writeError } = await db.from('btp_analysis_jobs')
      .update({ step_results: { ...(fresh.step_results as Record<string, unknown>), translation_ar: translation } })
      .eq('id', jobId).eq('user_id', user.id).eq('status', 'completed').eq('updated_at', fresh.updated_at)
      .select('id');
    if (writeError || !written?.length) {
      console.error('[btp-translate-analysis] écriture', writeError?.message ?? 'analyse modifiée');
      return json({ error: 'Enregistrement impossible : rien n’a été enregistré.' }, 409);
    }

    return json({
      translation, cached: false,
      items_ok: itemsCurrent || !!newItems, report_ok: reportCurrent || !!newReport,
      ...(itemsError ? { items_error: itemsError } : {}), ...(reportError ? { report_error: reportError } : {}),
    });
  } catch (err) {
    console.error('[btp-translate-analysis]', err);
    return json({ error: 'Erreur interne.' }, 500);
  }
});
