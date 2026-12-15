import { corsHeaders } from 'npm:@supabase/supabase-js@2/cors';
import { createClient } from 'npm:@supabase/supabase-js@2';
import { anthropicCompatFetch } from '../_shared/anthropic-compat.ts';
import { BTP_PROJECT_FACTUAL_EXTRACTION_PROMPT } from '../_shared/btpFactualPrompt.ts';
import {
  processSingleDocument,
  isApiSizeLimitError,
  DocumentTooLargeError,
  RESPONSE_MAX_TOKENS,
  type ProjectDocument,
} from '../_shared/btpDocumentSequence.ts';
import { buildProjectFactsDossier, type ProjectFactsDossier } from '../_shared/btpProjectDossier.ts';
import { runGlobalAnalysis, type GlobalAnalysisMessages } from '../_shared/btpGlobalAnalysisPrompt.ts';
import { BTP_PROJECT_RELEVE_FACTUEL_PROMPT } from '../_shared/btpRelevePrompt.ts';
import { BTP_RELEVE_GLOBAL_ANALYSIS_PROMPT } from '../_shared/btpReleveGlobalAnalysisPrompt.ts';
import { BTP_RELEVE_QUOTE_LINES_PROMPT } from '../_shared/btpReleveQuoteLinesPrompt.ts';
import { extractReleveFacts, parseQuoteLinesJson, checkQuoteLines } from '../_shared/btpReleveQuoteLinesCheck.ts';

const SUPABASE_URL = Deno.env.get('SUPABASE_URL')!;
const SUPABASE_ANON_KEY = Deno.env.get('SUPABASE_ANON_KEY')!;
const SUPABASE_SERVICE_ROLE_KEY = Deno.env.get('SUPABASE_SERVICE_ROLE_KEY')!;

const UUID_RE = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

// Battement de coeur : prouve que le worker est vivant pendant un appel IA long.
// Le cron "stale" utilise un seuil de 3 minutes ; 30 s laisse une marge de 6x.
const HEARTBEAT_MS = 30_000;

// Lot DOCX : 50 lignes maximum par appel IA (aucun chevauchement).
const DOCX_BATCH_SIZE = 50;
const DOCX_MAX_ROWS = 2000;

// « Analyse complète » (project_docs_releve).
const RELEVE_MAX_DOCUMENTS = 8;
const RELEVE_DOC_MAX_TOKENS = 20000;
const RELEVE_GLOBAL_MAX_TOKENS = 24000;
const RELEVE_QUOTE_LINES_MAX_TOKENS = 20000;
const RELEVE_INTERRUPTED_MESSAGE = 'Analyse interrompue — vous pouvez la reprendre';

const json = (body: unknown, status = 200) =>
  new Response(JSON.stringify(body), {
    status,
    headers: { ...corsHeaders, 'Content-Type': 'application/json' },
  });

const admin = () =>
  createClient(SUPABASE_URL, SUPABASE_SERVICE_ROLE_KEY, {
    auth: { persistSession: false, autoRefreshToken: false },
  });

type Db = ReturnType<typeof admin>;
type StepName = string;

type SourceRow = {
  sourceLineIndex: number;
  tableIndex: number;
  rowIndex: number;
  headers: string[];
  cells: string[];
};

/**
 * Source de vérité = step_results. current_step n'est qu'un indicateur.
 * Si un worker meurt après avoir écrit une étape mais avant de mettre à jour
 * current_step, la reprise ne rejoue pas l'étape.
 */
function nextStepTest(stepResults: Record<string, unknown> | null): StepName {
  const sr = stepResults ?? {};
  if (!('prepare' in sr)) return 'prepare';
  if (!('ai_test' in sr)) return 'ai_test';
  if (!('final' in sr)) return 'finalize';
  return 'completed';
}

function nextStepDocx(stepResults: Record<string, unknown> | null, batchCount: number): StepName {
  const sr = stepResults ?? {};
  if (!('prepare' in sr)) return 'prepare';
  for (let i = 0; i < batchCount; i++) {
    if (!(`extract:${i}` in sr)) return `extract:${i}`;
  }
  if (!('merge' in sr)) return 'merge';
  if (!('final' in sr)) return 'finalize';
  return 'completed';
}

// ------------------------------------------------------- validation DOCX input
function asStringArray(v: unknown, maxLen: number): string[] | null {
  if (!Array.isArray(v) || v.length > maxLen) return null;
  const out: string[] = [];
  for (const c of v) {
    if (typeof c !== 'string') return null;
    out.push(c.slice(0, 2000));
  }
  return out;
}

function validateSourceRows(v: unknown): { rows: SourceRow[] } | { error: string } {
  if (!Array.isArray(v) || v.length === 0) return { error: 'sourceRows vide.' };
  if (v.length > DOCX_MAX_ROWS) return { error: 'Document trop volumineux.' };
  const rows: SourceRow[] = [];
  const seen = new Set<number>();
  for (const r of v) {
    if (!r || typeof r !== 'object') return { error: 'Ligne source invalide.' };
    const o = r as Record<string, unknown>;
    const idx = o.sourceLineIndex;
    if (typeof idx !== 'number' || !Number.isInteger(idx) || idx < 0) {
      return { error: 'sourceLineIndex invalide.' };
    }
    if (seen.has(idx)) return { error: 'sourceLineIndex en doublon.' };
    seen.add(idx);
    const headers = asStringArray(o.headers, 60);
    const cells = asStringArray(o.cells, 60);
    if (!headers || !cells) return { error: 'headers/cells invalides.' };
    const tableIndex = typeof o.tableIndex === 'number' && Number.isInteger(o.tableIndex) ? o.tableIndex : 0;
    const rowIndex = typeof o.rowIndex === 'number' && Number.isInteger(o.rowIndex) ? o.rowIndex : 0;
    rows.push({ sourceLineIndex: idx, tableIndex, rowIndex, headers, cells });
  }
  rows.sort((a, b) => a.sourceLineIndex - b.sourceLineIndex);
  for (let i = 0; i < rows.length; i++) {
    if (rows[i].sourceLineIndex !== i) return { error: 'Index des lignes non continus.' };
  }
  return { rows };
}

function buildPlan(rowCount: number) {
  const batchCount = Math.ceil(rowCount / DOCX_BATCH_SIZE);
  const batches: { index: number; start: number; end: number }[] = [];
  for (let i = 0; i < batchCount; i++) {
    batches.push({
      index: i,
      start: i * DOCX_BATCH_SIZE,
      end: Math.min(rowCount, (i + 1) * DOCX_BATCH_SIZE) - 1,
    });
  }
  return { batchSize: DOCX_BATCH_SIZE, batchCount, rowCount, batches };
}

// ---------------------------------------------------------------- mode create
async function handleCreate(req: Request): Promise<Response> {
  const authHeader = req.headers.get('Authorization') ?? '';
  if (!authHeader.toLowerCase().startsWith('bearer ')) {
    return json({ error: 'Authentification requise.' }, 401);
  }

  const userClient = createClient(SUPABASE_URL, SUPABASE_ANON_KEY, {
    global: { headers: { Authorization: authHeader } },
    auth: { persistSession: false, autoRefreshToken: false },
  });

  const { data: userData, error: userError } = await userClient.auth.getUser();
  const user = userData?.user;
  if (userError || !user) {
    return json({ error: 'Session invalide.' }, 401);
  }

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }

  const language = body.language === 'ar' ? 'ar' : 'fr';
  const wantsDocx = body.kind === 'docx_quote_batch';

  // ---- Job DOCX de devis : payload validé et IMPOSÉ par le serveur ----------
  if (wantsDocx) {
    const fileName = typeof body.fileName === 'string' ? body.fileName.trim().slice(0, 300) : '';
    if (!fileName) return json({ error: 'fileName manquant.' }, 400);

    const validated = validateSourceRows(body.sourceRows);
    if ('error' in validated) return json({ error: validated.error }, 400);
    const rows = validated.rows;
    const plan = buildPlan(rows.length);

    const { data, error } = await admin()
      .from('btp_analysis_jobs')
      .insert({
        // user_id vient EXCLUSIVEMENT du JWT.
        user_id: user.id,
        status: 'queued',
        language,
        documents: [],
        user_text: null,
        current_step: 'prepare',
        progress: 0,
        // Marqueur et données imposés par le serveur : le client ne peut injecter
        // ni status, ni step_results, ni lease, ni user_id.
        payload: {
          phase: 4,
          kind: 'docx_quote_batch',
          fileName,
          sourceRows: rows,
          plan,
          attempts: 0,
        },
        step_results: {},
        attempts: 0,
      })
      .select('id, status')
      .single();

    if (error || !data) {
      console.error('create docx failed', error?.message);
      return json({ error: "Création du job impossible." }, 500);
    }

    // Démarrage immédiat best effort ; le cron reste la garantie.
    triggerNext(admin(), data.id).catch(() => {});
    return json({ jobId: data.id, status: data.status, batchCount: plan.batchCount, rowCount: rows.length });
  }

  // ---- « Analyse complète » (relevé factuel) : réservé à l'administrateur ----
  if (body.kind === 'project_docs_releve') {
    const adminEmail = (Deno.env.get('ADMIN_EMAIL') ?? '').trim().toLowerCase();
    const { data: isAdmin } = await admin().rpc('is_admin', { _user_id: user.id });
    const emailMatch = !!adminEmail && (user.email ?? '').trim().toLowerCase() === adminEmail;
    if (isAdmin !== true && !emailMatch) {
      return json({ error: "Ce type d'analyse est actuellement réservé à l'administrateur." }, 403);
    }
    const list = Array.isArray(body.documents) ? body.documents : [];
    if (list.length === 0 || list.length > RELEVE_MAX_DOCUMENTS) {
      return json({ error: `documents invalides (1 à ${RELEVE_MAX_DOCUMENTS} documents).` }, 400);
    }
    const documents: ProjectDocument[] = [];
    for (let i = 0; i < list.length; i++) {
      const d = list[i] as Record<string, unknown>;
      const kind = d?.kind;
      if (kind !== 'image' && kind !== 'pdf' && kind !== 'docx' && kind !== 'text') {
        return json({ error: `Document ${i} : type invalide.` }, 400);
      }
      const fileName = typeof d.fileName === 'string' ? d.fileName.trim().slice(0, 300) : '';
      if (!fileName) return json({ error: `Document ${i} : nom manquant.` }, 400);
      if (d.unreadable === true) return json({ error: `Document ${i} : illisible, non accepté pour ce type d'analyse.` }, 400);
      const text = typeof d.text === 'string' ? d.text : undefined;
      const dataUrl = typeof d.dataUrl === 'string' && d.dataUrl.startsWith('data:image/') ? d.dataUrl : undefined;
      const pageImages = Array.isArray(d.pageImages)
        ? (d.pageImages as unknown[]).filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/'))
        : [];
      const nums = (v: unknown) => Array.isArray(v) ? (v as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) > 0) : [];
      const c = (d.coverage ?? null) as Record<string, unknown> | null;
      const coverage = c && typeof c === 'object' ? {
        totalPages: Number.isInteger(c.totalPages) ? c.totalPages as number : undefined,
        textPages: nums(c.textPages), imagePages: nums(c.imagePages), unreadPages: nums(c.unreadPages),
      } : undefined;
      if (!text && !dataUrl && pageImages.length === 0) return json({ error: `Document ${i} : contenu manquant.` }, 400);
      documents.push({ docId: `doc${i + 1}`, fileName, kind, text, dataUrl, pageImages: pageImages.length ? pageImages : undefined, coverage });
    }
    const { data, error } = await admin()
      .from('btp_analysis_jobs')
      .insert({
        user_id: user.id,
        status: 'queued',
        language,
        documents: documents.map((d) => ({ docId: d.docId, fileName: d.fileName, kind: d.kind })),
        user_text: null,
        current_step: 'doc:0',
        progress: 0,
        payload: { phase: 6, kind: 'project_docs_releve', documents },
        step_results: {},
        attempts: 0,
      })
      .select('id, status')
      .single();
    if (error || !data) return json({ error: 'Création du job impossible.' }, 500);
    triggerNext(admin(), data.id).catch(() => {});
    return json({ jobId: data.id, status: data.status, documentCount: documents.length });
  }

  // ---- « Analyser mon projet » Étape 1 : un job, N documents séquentiels ----
  if (body.kind === 'project_docs_facts') {
    const list = Array.isArray(body.documents) ? body.documents : [];
    if (list.length === 0 || list.length > 20) return json({ error: 'documents invalides.' }, 400);
    const documents: ProjectDocument[] = [];
    for (let i = 0; i < list.length; i++) {
      const d = list[i] as Record<string, unknown>;
      const kind = d?.kind;
      if (kind !== 'image' && kind !== 'pdf' && kind !== 'docx' && kind !== 'text') {
        return json({ error: `Document ${i} : type invalide.` }, 400);
      }
      const fileName = typeof d.fileName === 'string' ? d.fileName.trim().slice(0, 300) : '';
      const text = typeof d.text === 'string' ? d.text : undefined;
      const dataUrl = typeof d.dataUrl === 'string' && d.dataUrl.startsWith('data:image/') ? d.dataUrl : undefined;
      const pageImages = Array.isArray(d.pageImages)
        ? (d.pageImages as unknown[]).filter((x): x is string => typeof x === 'string' && x.startsWith('data:image/'))
        : [];
      const nums = (v: unknown) => Array.isArray(v) ? (v as unknown[]).filter((n): n is number => Number.isInteger(n) && (n as number) > 0) : [];
      const c = (d.coverage ?? null) as Record<string, unknown> | null;
      const coverage = c && typeof c === 'object' ? {
        totalPages: Number.isInteger(c.totalPages) ? c.totalPages as number : undefined,
        textPages: nums(c.textPages), imagePages: nums(c.imagePages), unreadPages: nums(c.unreadPages),
      } : undefined;
      if (!fileName) return json({ error: `Document ${i} : nom manquant.` }, 400);
      if (d.unreadable === true) {
        // Conservé dans la liste (ordre et visibilité), jamais envoyé à l'IA.
        const reason = typeof d.unreadableReason === 'string' ? d.unreadableReason.slice(0, 300) : undefined;
        documents.push({ docId: `doc${i + 1}`, fileName, kind, unreadable: true, unreadableReason: reason, coverage });
        continue;
      }
      if (!text && !dataUrl && pageImages.length === 0) return json({ error: `Document ${i} : contenu manquant.` }, 400);
      documents.push({ docId: `doc${i + 1}`, fileName, kind, text, dataUrl, pageImages: pageImages.length ? pageImages : undefined, coverage });
    }
    const { data, error } = await admin()
      .from('btp_analysis_jobs')
      .insert({
        user_id: user.id,
        status: 'queued',
        language,
        documents: documents.map((d) => ({ docId: d.docId, fileName: d.fileName, kind: d.kind })),
        user_text: null,
        current_step: 'doc:0',
        progress: 0,
        payload: { phase: 5, kind: 'project_docs_facts', documents },
        step_results: {},
        attempts: 0,
      })
      .select('id, status')
      .single();
    if (error || !data) return json({ error: 'Création du job impossible.' }, 500);
    triggerNext(admin(), data.id).catch(() => {});
    return json({ jobId: data.id, status: data.status, documentCount: documents.length });
  }

  // ---- Test technique Phase 3 (inchangé) -----------------------------------
  const userText = typeof body.userText === 'string' ? body.userText.slice(0, 4000) : null;

  const { data, error } = await admin()
    .from('btp_analysis_jobs')
    .insert({
      user_id: user.id,
      status: 'queued',
      language,
      documents: [],
      user_text: userText,
      current_step: 'prepare',
      progress: 0,
      // Marqueur imposé par le serveur : le client ne peut rien injecter dans payload.
      payload: { phase: 3, kind: 'persistent_ui_test' },
      step_results: {},
      attempts: 0,
    })
    .select('id, status')
    .single();

  if (error || !data) {
    console.error('create failed', error?.message);
    return json({ error: "Création du job impossible." }, 500);
  }

  return json({ jobId: data.id, status: data.status });
}

// ------------------------------------------------------------------ mode work
async function getWorkerToken(db: Db): Promise<string | null> {
  const { data, error } = await db.rpc('get_analysis_worker_token');
  if (error || typeof data !== 'string' || data.length < 16) {
    console.error('worker token unavailable', error?.message);
    return null;
  }
  return data;
}

async function assertWorkerAuthorized(req: Request, db: Db): Promise<boolean> {
  const provided = req.headers.get('x-worker-token') ?? '';
  if (!provided) return false;
  const data = await getWorkerToken(db);
  if (!data) return false;
  if (provided.length !== data.length) return false;
  // comparaison à temps constant
  let diff = 0;
  for (let i = 0; i < data.length; i++) diff |= provided.charCodeAt(i) ^ data.charCodeAt(i);
  return diff === 0;
}

/**
 * Enchaînement rapide BEST EFFORT : une seule invocation supplémentaire, jamais
 * récursive dans la même exécution. En cas d'échec, le cron reprend le job ;
 * si l'appel immédiat et le cron arrivent ensemble, le lock atomique arbitre.
 */
async function triggerNext(db: Db, jobId: string): Promise<void> {
  const token = await getWorkerToken(db);
  if (!token) return;
  try {
    await fetch(`${SUPABASE_URL}/functions/v1/btp-analysis-job?mode=work`, {
      method: 'POST',
      headers: {
        'Content-Type': 'application/json',
        Authorization: `Bearer ${SUPABASE_SERVICE_ROLE_KEY}`,
        'x-worker-token': token,
      },
      body: JSON.stringify({ jobId }),
    });
  } catch (e) {
    console.log('trigger_next_failed_ignored', jobId, e instanceof Error ? e.message : String(e));
  }
}

class TerminalStepError extends Error {}

/** Un seul petit appel IA déterministe, via le fournisseur déjà utilisé dans le projet. */
async function runAiTest(jobId: string, owner: string): Promise<{ persistentJobTest: true }> {
  console.log('ai_test:provider_call', JSON.stringify({ jobId, owner, at: new Date().toISOString() }));

  const resp = await anthropicCompatFetch({
    body: JSON.stringify({
      max_tokens: 64,
      temperature: 0,
      messages: [
        {
          role: 'user',
          content:
            'Réponds uniquement avec le JSON suivant :\n{"persistentJobTest":true}\nN\'écris rien d\'autre.',
        },
      ],
    }),
  });

  if (!resp.ok) {
    const text = (await resp.text()).slice(0, 300);
    if (resp.status === 401 || resp.status === 402 || resp.status === 403) {
      throw new TerminalStepError(`IA refus permanent ${resp.status}: ${text}`);
    }
    throw new Error(`IA erreur ${resp.status}: ${text}`);
  }

  const data = await resp.json();
  const raw = data?.choices?.[0]?.message?.content;
  const text = typeof raw === 'string' ? raw.trim() : '';
  const match = text.match(/\{[\s\S]*\}/);
  if (!match) throw new Error(`Réponse IA non exploitable: ${text.slice(0, 200)}`);

  let parsed: unknown;
  try {
    parsed = JSON.parse(match[0]);
  } catch {
    throw new Error(`JSON IA invalide: ${match[0].slice(0, 200)}`);
  }
  if (!parsed || typeof parsed !== 'object' || (parsed as Record<string, unknown>).persistentJobTest !== true) {
    throw new Error(`Contrat ai_test non respecté: ${match[0].slice(0, 200)}`);
  }
  return { persistentJobTest: true };
}

// ------------------------------------------- extraction DOCX : anti-invention
const normText = (s: string) =>
  s
    .replace(/\u00a0/g, ' ')
    .replace(/\s+/g, ' ')
    .trim()
    .toLowerCase();

/** Normalisation de présentation uniquement (m2 → m²), déjà utilisée dans ANAFYPRO. */
const normUnit = (s: string) => normText(s).replace(/m2/g, 'm²').replace(/m3/g, 'm³');

/** Tous les nombres RÉELLEMENT écrits dans les cellules de la ligne source. */
function numbersInCells(cells: string[]): number[] {
  const out: number[] = [];
  for (const cell of cells) {
    const cleaned = cell.replace(/\u00a0/g, ' ');
    const tokens = cleaned.match(/\d[\d .,']*\d|\d/g) ?? [];
    for (const tok of tokens) {
      // séparateur décimal = dernier ',' ou '.' suivi de 1 à 2 chiffres ; le
      // reste est un séparateur de milliers.
      let t = tok.replace(/[ ']/g, '');
      const dec = t.match(/[.,](\d{1,2})$/);
      if (dec) {
        const head = t.slice(0, t.length - dec[0].length).replace(/[.,]/g, '');
        t = `${head}.${dec[1]}`;
      } else {
        t = t.replace(/[.,]/g, '');
      }
      const n = Number(t);
      if (Number.isFinite(n)) out.push(n);
    }
  }
  return out;
}

const numberSupported = (value: number, pool: number[]) =>
  pool.some((n) => Math.abs(n - value) < 0.005);

function rowSupportsUnit(cells: string[], unit: string): boolean {
  const u = normUnit(unit);
  if (!u) return false;
  return cells.some((c) => normUnit(c).split(/[^a-z0-9²³%€.]+/).includes(u)) ||
    cells.some((c) => normUnit(c) === u);
}

type QuoteItem = {
  sourceLineIndex: number;
  description: string;
  quantity: number | null;
  unit: string | null;
  unitPrice: number | null;
  total: number | null;
  priceSource: 'document' | 'missing';
  lot: string | null;
  sourceFile: string;
  evidenceText: string;
};

const BATCH_SYSTEM_PROMPT = `Tu es un moteur d'EXTRACTION LIGNE À LIGNE d'un tableau de devis BTP. Tu reçois un LOT de lignes déjà découpées et déjà indexées. Tu ne relis aucun fichier, tu ne recomposes rien.

INTERDICTIONS ABSOLUES :
- ne jamais créer, estimer, recalculer, arrondir ni déduire un prix ;
- ne jamais calculer unitPrice = total / quantity ;
- ne jamais calculer total = quantity × unitPrice ;
- ne jamais inventer une quantité ni une unité ;
- ne jamais inventer, fusionner, diviser, réordonner ni supprimer une ligne.

RÈGLES :
1. Tu renvoies EXACTEMENT un item par sourceLineIndex reçu, ni plus ni moins.
2. "sourceLineIndex" : recopie EXACTEMENT celui reçu.
3. "description" : la désignation réellement écrite dans la ligne, rien d'autre.
4. "quantity" : la valeur numérique réellement écrite dans la ligne, sinon null.
5. "unit" : l'unité réellement écrite dans la ligne, sinon null.
6. "unitPrice" : le prix unitaire réellement écrit (« 48,00 € » → 48), sinon null.
7. "total" : le total de ligne réellement écrit (« 1 200,00 € » → 1200), sinon null.
8. "priceSource" : "document" si un prix est réellement écrit, sinon "missing".
9. "lot" : uniquement si un lot est explicitement identifiable dans la ligne ou ses en-têtes, sinon null.
10. "sourceFile" : le nom de fichier fourni.
11. "evidenceText" : le contenu réel de la ligne source.

SORTIE : JSON strict uniquement, sans markdown, sans texte avant ni après :
{"items":[{"sourceLineIndex":0,"description":"","quantity":null,"unit":null,"unitPrice":null,"total":null,"priceSource":"missing","lot":null,"sourceFile":"","evidenceText":""}]}`;

async function runDocxBatch(
  jobId: string,
  owner: string,
  batchIndex: number,
  fileName: string,
  chunk: SourceRow[],
): Promise<{ items: QuoteItem[] }> {
  console.log('extract:provider_call', JSON.stringify({
    jobId, owner, batchIndex, rows: chunk.length, provider: 'anthropic', at: new Date().toISOString(),
  }));

  const userText = `LOT ${batchIndex} — fichier : ${fileName}
Chaque ligne est indivisible. "cells" suit l'ordre de "headers" DE SA PROPRE LIGNE.

${JSON.stringify(
    chunk.map((r) => ({
      sourceLineIndex: r.sourceLineIndex,
      headers: r.headers,
      cells: r.cells,
    })),
    null,
    1,
  )}

Réponds uniquement par { "items": [...] } avec exactement un item par sourceLineIndex reçu.`;

  const resp = await anthropicCompatFetch({
    body: JSON.stringify({
      max_tokens: 16000,
      temperature: 0,
      messages: [
        { role: 'system', content: BATCH_SYSTEM_PROMPT },
        { role: 'user', content: userText },
      ],
    }),
  });

  if (!resp.ok) {
    const text = (await resp.text()).slice(0, 300);
    if (resp.status === 401 || resp.status === 402 || resp.status === 403) {
      throw new TerminalStepError(`IA refus permanent ${resp.status}: ${text}`);
    }
    throw new Error(`IA erreur ${resp.status}: ${text}`);
  }

  const data = await resp.json();
  const raw = data?.choices?.[0]?.message?.content;
  const text = typeof raw === 'string' ? raw : '';
  const start = text.indexOf('{');
  const end = text.lastIndexOf('}');
  if (start === -1 || end <= start) throw new Error(`Réponse IA non exploitable (lot ${batchIndex}).`);

  let parsed: any;
  try {
    parsed = JSON.parse(text.slice(start, end + 1));
  } catch {
    throw new Error(`JSON IA invalide (lot ${batchIndex}).`);
  }
  const list = Array.isArray(parsed?.items) ? parsed.items : null;
  if (!list) throw new Error(`Contrat de lot non respecté (lot ${batchIndex}).`);

  const byIndex = new Map<number, SourceRow>(chunk.map((r) => [r.sourceLineIndex, r]));
  const seen = new Set<number>();
  const items: QuoteItem[] = [];

  for (const it of list) {
    const idx = typeof it?.sourceLineIndex === 'number' ? it.sourceLineIndex : NaN;
    const src = byIndex.get(idx);
    if (!src) throw new Error(`Index hors lot ${batchIndex} : ${String(it?.sourceLineIndex)}`);
    if (seen.has(idx)) throw new Error(`Index en doublon dans le lot ${batchIndex} : ${idx}`);
    seen.add(idx);

    const pool = numbersInCells(src.cells);
    const rowText = src.cells.join(' | ');

    const num = (v: unknown, label: string): number | null => {
      if (v === null || v === undefined || v === '') return null;
      const n = typeof v === 'number' ? v : Number(String(v).replace(/[^\d.,-]/g, '').replace(',', '.'));
      if (!Number.isFinite(n)) throw new Error(`${label} non numérique (ligne ${idx}).`);
      if (!numberSupported(n, pool)) {
        throw new Error(`${label} absent de la ligne source ${idx} (valeur inventée).`);
      }
      return n;
    };

    const unitRaw = typeof it?.unit === 'string' && it.unit.trim() ? it.unit.trim() : null;
    if (unitRaw && !rowSupportsUnit(src.cells, unitRaw)) {
      throw new Error(`Unité absente de la ligne source ${idx} (valeur inventée).`);
    }

    const quantity = num(it?.quantity, 'quantity');
    const unitPrice = num(it?.unitPrice, 'unitPrice');
    const total = num(it?.total, 'total');

    const description = typeof it?.description === 'string' ? it.description.trim() : '';
    // Le lot n'est retenu que s'il est réellement écrit dans la ligne ou ses
    // en-têtes : aucune catégorie déduite par le modèle n'est acceptée.
    const lotRaw = typeof it?.lot === 'string' && it.lot.trim() ? it.lot.trim().slice(0, 200) : null;
    const lotHay = normText([...src.cells, ...src.headers].join(' | '));
    const lot = lotRaw && lotHay.includes(normText(lotRaw)) ? lotRaw : null;
    const evidence = typeof it?.evidenceText === 'string' && it.evidenceText.trim()
      ? it.evidenceText.trim().slice(0, 1000)
      : rowText.slice(0, 1000);

    items.push({
      sourceLineIndex: idx,
      description,
      quantity,
      unit: unitRaw ? unitRaw.slice(0, 40) : null,
      unitPrice,
      total,
      priceSource: unitPrice !== null || total !== null ? 'document' : 'missing',
      lot,
      sourceFile: fileName,
      evidenceText: evidence,
    });
  }

  if (seen.size !== chunk.length) {
    throw new Error(`Lot ${batchIndex} incomplet : ${seen.size}/${chunk.length} lignes.`);
  }

  items.sort((a, b) => a.sourceLineIndex - b.sourceLineIndex);
  return { items };
}

/** Fusion déterministe : aucune IA, tri par sourceLineIndex uniquement. */
function mergeExtracts(stepResults: Record<string, unknown>, batchCount: number, rowCount: number): QuoteItem[] {
  const all: QuoteItem[] = [];
  for (let i = 0; i < batchCount; i++) {
    const step = stepResults[`extract:${i}`] as { items?: QuoteItem[] } | undefined;
    const items = Array.isArray(step?.items) ? step!.items! : null;
    if (!items) throw new TerminalStepError(`Lot ${i} manquant à la fusion.`);
    all.push(...items);
  }
  all.sort((a, b) => a.sourceLineIndex - b.sourceLineIndex);
  const seen = new Set<number>();
  for (const it of all) {
    if (seen.has(it.sourceLineIndex)) {
      throw new TerminalStepError(`Ligne ${it.sourceLineIndex} en doublon après fusion.`);
    }
    seen.add(it.sourceLineIndex);
  }
  for (let i = 0; i < rowCount; i++) {
    if (!seen.has(i)) throw new TerminalStepError(`Ligne ${i} manquante après fusion.`);
  }
  return all;
}

async function handleWork(req: Request): Promise<Response> {
  const db = admin();

  if (!(await assertWorkerAuthorized(req, db))) {
    return json({ error: 'Non autorisé.' }, 403);
  }

  let body: Record<string, unknown> = {};
  try {
    body = await req.json();
  } catch {
    body = {};
  }
  const jobId = typeof body.jobId === 'string' ? body.jobId : '';
  if (!UUID_RE.test(jobId)) {
    return json({ error: 'jobId invalide.' }, 400);
  }

  // Lease atomique côté serveur : queued -> running + propriétaire enregistré.
  const owner = crypto.randomUUID();
  const { data: locked, error: lockError } = await db.rpc('claim_analysis_job', {
    _job_id: jobId,
    _owner: owner,
  });

  if (lockError) {
    console.error('lock error', lockError.message);
    return json({ error: 'Verrouillage impossible.' }, 500);
  }
  // PostgREST peut renvoyer un enregistrement composite entièrement nul lorsque la
  // fonction ne retourne aucune ligne : l'absence d'id est le seul test fiable.
  const job = (locked ?? {}) as Record<string, unknown>;
  if (!job.id) {
    // Job inexistant, lease encore détenu par un worker vivant, ou statut terminal.
    return json({ skipped: true, reason: 'not_lockable' });
  }

  const payload = (job.payload ?? {}) as Record<string, unknown>;
  if (payload.kind === 'docx_quote_batch') {
    return await workDocx(db, jobId, owner, job, payload);
  }
  if (payload.kind === 'project_docs_facts') {
    return await workProjectDocs(db, jobId, owner, job, payload);
  }
  if (payload.kind === 'project_docs_releve') {
    return await workProjectDocsReleve(db, jobId, owner, job, payload);
  }
  return await workTest(db, jobId, owner, job);
}

// ------------------------------------------------- worker : job DOCX de devis
async function workDocx(
  db: Db,
  jobId: string,
  owner: string,
  job: Record<string, unknown>,
  payload: Record<string, unknown>,
): Promise<Response> {
  const stepResults = (job.step_results ?? {}) as Record<string, unknown>;
  const sourceRows = Array.isArray(payload.sourceRows) ? (payload.sourceRows as SourceRow[]) : [];
  const fileName = typeof payload.fileName === 'string' ? payload.fileName : '';
  const plan = (payload.plan ?? {}) as { batchCount?: number; rowCount?: number };
  const rowCount = typeof plan.rowCount === 'number' ? plan.rowCount : sourceRows.length;
  const batchCount = typeof plan.batchCount === 'number' && plan.batchCount > 0
    ? plan.batchCount
    : Math.ceil(rowCount / DOCX_BATCH_SIZE);

  const step = nextStepDocx(stepResults, batchCount);

  let heartbeat: number | undefined;
  let leaseLost = false;

  const finish = async (executed: string, status: string, progress: number, extra?: Record<string, unknown>) => {
    if (status === 'queued') triggerNext(db, jobId).catch(() => {});
    return json({ jobId, executed, status, progress, ...(extra ?? {}) });
  };

  try {
    if (step === 'prepare') {
      // Contrôles déterministes, aucun appel IA.
      if (sourceRows.length === 0 || sourceRows.length !== rowCount) {
        throw new TerminalStepError('Lignes source incohérentes avec le plan.');
      }
      for (let i = 0; i < sourceRows.length; i++) {
        if (sourceRows[i]?.sourceLineIndex !== i) {
          throw new TerminalStepError(`Index source non continu à la position ${i}.`);
        }
      }
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId,
        _owner: owner,
        _step: 'prepare',
        _result: { ok: true, rowCount, batchCount, batchSize: DOCX_BATCH_SIZE },
        _progress: 5,
        _current_step: 'extract:0',
        _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      return await finish('prepare', 'queued', 5);
    }

    if (step.startsWith('extract:')) {
      const i = Number(step.slice('extract:'.length));
      const start = i * DOCX_BATCH_SIZE;
      const chunk = sourceRows.slice(start, start + DOCX_BATCH_SIZE);
      if (chunk.length === 0) throw new TerminalStepError(`Lot ${i} vide.`);

      heartbeat = setInterval(async () => {
        const hb = await db.rpc('heartbeat_analysis_job', { _job_id: jobId, _owner: owner });
        if (hb.data !== true) {
          leaseLost = true;
          console.error('extract:lease_lost', jobId, owner, i);
        }
      }, HEARTBEAT_MS) as unknown as number;

      const result = await runDocxBatch(jobId, owner, i, fileName, chunk);
      clearInterval(heartbeat);
      heartbeat = undefined;
      if (leaseLost) throw new Error(`Lease perdu pendant le lot ${i}.`);

      const progress = 5 + Math.round((85 * (i + 1)) / batchCount);
      const nextName = i + 1 < batchCount ? `extract:${i + 1}` : 'merge';
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId,
        _owner: owner,
        _step: step,
        _result: result,
        _progress: progress,
        _current_step: nextName,
        _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      return await finish(step, 'queued', progress, { items: result.items.length });
    }

    if (step === 'merge') {
      const merged = mergeExtracts(stepResults, batchCount, rowCount);
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId,
        _owner: owner,
        _step: 'merge',
        _result: { ok: true, count: merged.length },
        _progress: 95,
        _current_step: 'finalize',
        _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      return await finish('merge', 'queued', 95);
    }

    if (step === 'finalize') {
      const merged = mergeExtracts(stepResults, batchCount, rowCount);
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId,
        _owner: owner,
        _step: 'final',
        _result: {
          kind: 'quote_items',
          data: { sourceFile: fileName, sourceRowCount: rowCount, items: merged },
        },
        _progress: 100,
        _current_step: 'completed',
        _status: 'completed',
        _final_report: 'Extraction du devis terminée',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      return json({ jobId, executed: 'finalize', status: 'completed', progress: 100 });
    }

    const { error } = await db
      .from('btp_analysis_jobs')
      .update({
        progress: 100,
        current_step: 'completed',
        status: 'completed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', jobId)
      .eq('status', 'running');
    if (error) throw new Error(error.message);
    return json({ jobId, executed: 'none', status: 'completed', progress: 100 });
  } catch (e) {
    if (heartbeat !== undefined) clearInterval(heartbeat);
    const terminal = e instanceof TerminalStepError;
    const message = e instanceof Error ? e.message : 'Erreur inconnue';
    console.error('docx step failed', step, terminal ? '(terminal)' : '(retryable)', message);
    const { data: newStatus } = await db.rpc('fail_analysis_step', {
      _job_id: jobId,
      _owner: owner,
      _message: message,
      _terminal: terminal,
    });
    if (newStatus === 'queued') triggerNext(db, jobId).catch(() => {});
    return json({ jobId, executed: step, status: newStatus ?? 'unchanged', error: true }, 500);
  }
}

// ------------------------ worker : « Analyser mon projet » — Étape 1
/** Prochaine étape = premier document sans résultat (step_results fait foi). */
export function nextStepProjectDocs(stepResults: Record<string, unknown> | null, docCount: number): string {
  const sr = stepResults ?? {};
  for (let i = 0; i < docCount; i++) if (!(`doc:${i}` in sr)) return `doc:${i}`;
  if (!('dossier' in sr)) return 'dossier';
  if (!('global_analysis' in sr)) return 'global_analysis';
  if (!('final' in sr)) return 'finalize';
  return 'completed';
}

/** Prompt n°2 : UN appel, uniquement le dossier consolidé (aucun document original). */
async function callGlobalAnalysis(messages: GlobalAnalysisMessages): Promise<string> {
  const resp = await anthropicCompatFetch({
    body: JSON.stringify({ max_tokens: RESPONSE_MAX_TOKENS, temperature: 0, messages }),
  });
  if (!resp.ok) {
    const full = await resp.text();
    const t = full.slice(0, 300);
    // 413, ou 400 avec message explicite de taille/contexte uniquement.
    if (isApiSizeLimitError(resp.status, full)) throw new DocumentTooLargeError(`HTTP ${resp.status}: ${t}`);
    if (resp.status === 401 || resp.status === 402 || resp.status === 403) {
      throw new TerminalStepError(`IA refus permanent ${resp.status}: ${t}`);
    }
    throw new Error(`IA erreur ${resp.status}: ${t}`);
  }
  const data = await resp.json();
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length' || choice?.finish_reason === 'max_tokens') throw new Error('Analyse globale tronquée (longueur maximale).');
  return typeof choice?.message?.content === 'string' ? choice.message.content : '';
}

/** Un seul document par appel IA : Prompt n°1 + la seule pièce concernée. */
async function callFactualForOneDocument(doc: ProjectDocument): Promise<string> {
  const parts: any[] = [
    { type: 'text', text: 'EXTRACTION FACTUELLE DEMANDÉE. Relève uniquement les informations explicitement écrites et parfaitement lisibles dans la pièce ci-dessous. Réponds uniquement par le bloc <ANAFYPRO_BTP_FACTS>.' },
    { type: 'text', text: `PIÈCE ORIGINALE (document unique) : ${doc.fileName} (${doc.kind})` },
  ];
  if (doc.dataUrl) parts.push({ type: 'image_url', image_url: { url: doc.dataUrl } });
  (doc.pageImages ?? []).forEach((url, k) => {
    const page = doc.coverage?.imagePages?.[k];
    parts.push({ type: 'text', text: `IMAGE DE LA PAGE ${page ?? k + 1} de ${doc.fileName} :` });
    parts.push({ type: 'image_url', image_url: { url } });
  });
  if (doc.text) parts.push({ type: 'text', text: `CONTENU DU FICHIER ${doc.fileName} :\n${doc.text}` });
  const resp = await anthropicCompatFetch({
    body: JSON.stringify({
      max_tokens: RESPONSE_MAX_TOKENS,
      temperature: 0,
      messages: [
        { role: 'system', content: BTP_PROJECT_FACTUAL_EXTRACTION_PROMPT },
        { role: 'user', content: parts },
      ],
    }),
  });
  if (!resp.ok) {
    const full = await resp.text();
    const t = full.slice(0, 300);
    if (isApiSizeLimitError(resp.status, full)) {
      throw new DocumentTooLargeError(`HTTP ${resp.status}: ${t}`);
    }
    if (resp.status === 401 || resp.status === 402 || resp.status === 403) {
      throw new TerminalStepError(`IA refus permanent ${resp.status}: ${t}`);
    }
    throw new Error(`IA erreur ${resp.status}: ${t}`);
  }
  const data = await resp.json();
  const choice = data?.choices?.[0];
  if (choice?.finish_reason === 'length' || choice?.finish_reason === 'max_tokens') throw new Error('Réponse IA tronquée (longueur maximale).');
  return typeof choice?.message?.content === 'string' ? choice.message.content : '';
}

async function workProjectDocs(
  db: Db,
  jobId: string,
  owner: string,
  job: Record<string, unknown>,
  payload: Record<string, unknown>,
): Promise<Response> {
  const stepResults = (job.step_results ?? {}) as Record<string, unknown>;
  const documents = (Array.isArray(payload.documents) ? payload.documents : []) as ProjectDocument[];
  const step = nextStepProjectDocs(stepResults, documents.length);
  let heartbeat: number | undefined;
  let leaseLost = false;
  try {
    if (step.startsWith('doc:')) {
      const i = Number(step.slice(4));
      heartbeat = setInterval(async () => {
        const hb = await db.rpc('heartbeat_analysis_job', { _job_id: jobId, _owner: owner });
        if (hb.data !== true) leaseLost = true;
      }, HEARTBEAT_MS) as unknown as number;
      // Refus permanent (401/402/403) : aucune relance, job en échec terminal.
      let terminal: TerminalStepError | null = null;
      const result = await processSingleDocument(documents[i], async (d) => {
        if (terminal) throw terminal;
        try { return await callFactualForOneDocument(d); }
        catch (e) { if (e instanceof TerminalStepError) terminal = e; throw e; }
      }, BTP_PROJECT_FACTUAL_EXTRACTION_PROMPT);
      clearInterval(heartbeat);
      heartbeat = undefined;
      if (terminal) throw terminal;
      if (leaseLost) throw new Error(`Lease perdu pendant le document ${i}.`);
      console.log('[projectDocs] document', JSON.stringify({ jobId, i, status: result.status, attempts: result.attempts, facts: result.contract?.facts.length ?? 0 }));
      const progress = Math.round((85 * (i + 1)) / documents.length);
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: step, _result: result, _progress: progress,
        _current_step: i + 1 < documents.length ? `doc:${i + 1}` : 'dossier', _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      triggerNext(db, jobId).catch(() => {});
      return json({ jobId, executed: step, status: 'queued', documentStatus: result.status });
    }
    if (step === 'dossier') {
      // Consolidation déterministe (aucun appel IA) des contrats indépendants.
      const results = documents.map((_, i) => stepResults[`doc:${i}`]);
      const dossier = buildProjectFactsDossier(results as any);
      console.log('[projectDocs] dossier', JSON.stringify({ jobId, complete: dossier.complete, facts: dossier.contract.counts.total, missing: dossier.missingDocuments.length }));
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: 'dossier',
        _result: { kind: 'project_facts_dossier', data: { documents: results, dossier } },
        _progress: 90, _current_step: 'global_analysis', _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      triggerNext(db, jobId).catch(() => {});
      return json({ jobId, executed: 'dossier', status: 'queued' });
    }
    if (step === 'global_analysis') {
      const dossier = (stepResults.dossier as any)?.data?.dossier as ProjectFactsDossier;
      if (!dossier?.contract) throw new TerminalStepError('Dossier factuel consolidé absent.');
      heartbeat = setInterval(async () => {
        const hb = await db.rpc('heartbeat_analysis_job', { _job_id: jobId, _owner: owner });
        if (hb.data !== true) leaseLost = true;
      }, HEARTBEAT_MS) as unknown as number;
      const analysis = await runGlobalAnalysis(dossier, callGlobalAnalysis);
      clearInterval(heartbeat);
      heartbeat = undefined;
      if (leaseLost) throw new Error("Lease perdu pendant l'analyse globale.");
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: 'global_analysis',
        _result: { kind: 'project_global_analysis', data: analysis },
        _progress: 97, _current_step: 'finalize', _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      triggerNext(db, jobId).catch(() => {});
      return json({ jobId, executed: 'global_analysis', status: 'queued' });
    }
    if (step === 'finalize') {
      // Références seulement : dossier et analyse restent dans deux clés distinctes.
      const dossier = (stepResults.dossier as any)?.data?.dossier as ProjectFactsDossier;
      const analysisStatus = (stepResults.global_analysis as any)?.data?.status ?? null;
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: 'final',
        _result: { kind: 'project_global_analysis_ready', data: { dossierStep: 'dossier', analysisStep: 'global_analysis', complete: dossier?.complete ?? false, analysisStatus } },
        _progress: 100, _current_step: 'completed', _status: 'completed',
        _final_report: analysisStatus === 'needs_chunking'
          ? 'Analyse globale non réalisée : dossier consolidé trop volumineux, traitement par portions requis'
          : dossier?.complete ? 'Analyse globale terminée (dossier complet)' : 'Analyse globale terminée (dossier incomplet)',
      });
      if (ok.error) throw new Error(ok.error.message);
      return json({ jobId, executed: 'finalize', status: 'completed' });
    }
    return json({ jobId, executed: 'none', status: 'completed' });
  } catch (e) {
    if (heartbeat !== undefined) clearInterval(heartbeat);
    const message = e instanceof Error ? e.message : 'Erreur inconnue';
    const { data: newStatus } = await db.rpc('fail_analysis_step', {
      _job_id: jobId, _owner: owner, _message: message, _terminal: e instanceof TerminalStepError,
    });
    if (newStatus === 'queued') triggerNext(db, jobId).catch(() => {});
    return json({ jobId, executed: step, status: newStatus ?? 'unchanged', error: true }, 500);
  }
}

// ---------------- worker : « Analyse complète » (project_docs_releve)
type ReleveCall = { text: string; stopReason: string | null; inputTokens: number | null; outputTokens: number | null };

const RELEVE_FINAL_LINE_RE = /^FIN\s+DU\s+RELEV[ÉE]\s*[-—–]+\s*(\d+)\s+faits?\s+relev[ée]s?,\s*dont\s+(\d+)\s+ILLISIBLES?\.?$/i;
const RELEVE_FACT_ROW_RE = /^(\s*\|?\s*)F(\d+)(\s*\|)/;

/** Miroir de analysis_next_step (SQL) pour project_docs_releve. */
export function nextStepProjectDocsReleve(stepResults: Record<string, unknown> | null, docCount: number): string {
  const sr = stepResults ?? {};
  for (let i = 0; i < docCount; i++) if (!(`doc:${i}` in sr)) return `doc:${i}`;
  if (!('global_analysis' in sr)) {
    for (let i = 0; i < docCount; i++) if ((sr[`doc:${i}`] as any)?.status === 'failed') return `doc:${i}`;
    return 'global_analysis';
  }
  if (!('quote_lines' in sr)) return 'quote_lines';
  if (!('final' in sr)) return 'finalize';
  return 'completed';
}

const docLetter = (i: number) => String.fromCharCode(65 + i);

async function callReleve(maxTokens: number, messages: unknown[], extra?: Record<string, unknown>): Promise<ReleveCall> {
  const resp = await anthropicCompatFetch({ body: JSON.stringify({ max_tokens: maxTokens, messages, ...extra }) });
  if (!resp.ok) {
    const t = (await resp.text()).slice(0, 300);
    if (resp.status === 401 || resp.status === 402 || resp.status === 403) {
      throw new TerminalStepError(`IA refus permanent ${resp.status}: ${t}`);
    }
    throw new Error(`IA erreur ${resp.status}: ${t}`);
  }
  const data = await resp.json();
  const choice = data?.choices?.[0];
  return {
    text: typeof choice?.message?.content === 'string' ? choice.message.content : '',
    stopReason: choice?.finish_reason ?? null,
    inputTokens: data?.usage?.prompt_tokens ?? null,
    outputTokens: data?.usage?.completion_tokens ?? null,
  };
}

function releveDocumentParts(doc: ProjectDocument): any[] {
  const parts: any[] = [{ type: 'text', text: `DOCUMENT : ${doc.fileName} (${doc.kind})` }];
  if (doc.dataUrl) parts.push({ type: 'image_url', image_url: { url: doc.dataUrl } });
  (doc.pageImages ?? []).forEach((url, k) => {
    const page = doc.coverage?.imagePages?.[k];
    parts.push({ type: 'text', text: `IMAGE DE LA PAGE ${page ?? k + 1} de ${doc.fileName} :` });
    parts.push({ type: 'image_url', image_url: { url } });
  });
  if (doc.text) parts.push({ type: 'text', text: `CONTENU DU FICHIER ${doc.fileName} :\n${doc.text}` });
  return parts;
}

async function markReleveInterrupted(db: Db, jobId: string): Promise<void> {
  // commit_analysis_step efface error_message : on pose le message d'interruption ensuite.
  await db.from('btp_analysis_jobs')
    .update({ error_message: RELEVE_INTERRUPTED_MESSAGE })
    .eq('id', jobId).eq('status', 'failed');
}

async function workProjectDocsReleve(
  db: Db,
  jobId: string,
  owner: string,
  job: Record<string, unknown>,
  payload: Record<string, unknown>,
): Promise<Response> {
  const stepResults = (job.step_results ?? {}) as Record<string, unknown>;
  const documents = (Array.isArray(payload.documents) ? payload.documents : []) as ProjectDocument[];
  const step = nextStepProjectDocsReleve(stepResults, documents.length);
  let heartbeat: number | undefined;
  let leaseLost = false;
  const startHeartbeat = () => {
    heartbeat = setInterval(async () => {
      const hb = await db.rpc('heartbeat_analysis_job', { _job_id: jobId, _owner: owner });
      if (hb.data !== true) leaseLost = true;
    }, HEARTBEAT_MS) as unknown as number;
  };
  const stopHeartbeat = () => { if (heartbeat !== undefined) clearInterval(heartbeat); heartbeat = undefined; };
  try {
    if (step.startsWith('doc:')) {
      const i = Number(step.slice(4));
      if (step in stepResults) throw new TerminalStepError(`Document ${i} en échec : reprise manuelle requise.`);
      const doc = documents[i];
      if (!doc) throw new TerminalStepError(`Document ${i} absent.`);
      startHeartbeat();
      const call = await callReleve(RELEVE_DOC_MAX_TOKENS, [
        { role: 'system', content: BTP_PROJECT_RELEVE_FACTUEL_PROMPT },
        { role: 'user', content: releveDocumentParts(doc) },
      ]);
      stopHeartbeat();
      if (leaseLost) throw new Error(`Lease perdu pendant le document ${i}.`);
      const usage = { input_tokens: call.inputTokens, output_tokens: call.outputTokens, stop_reason: call.stopReason };
      const text = call.text.trim();
      let failure: { code: string; error: string } | null = null;
      let n = 0; let x = 0;
      if (call.stopReason === 'max_tokens' || call.stopReason === 'length') {
        failure = { code: 'output_truncated', error: 'Réponse tronquée (longueur maximale atteinte).' };
      } else if (!text) {
        failure = { code: 'response_empty', error: 'Réponse vide.' };
      } else {
        const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
        const m = RELEVE_FINAL_LINE_RE.exec(lines[lines.length - 1] ?? '');
        if (!m) failure = { code: 'invalid_contract', error: 'Ligne finale « FIN DU RELEVÉ » absente ou invalide.' };
        else { n = Number(m[1]); x = Number(m[2]); }
      }
      console.log('[releve] document', JSON.stringify({ jobId, i, ok: !failure, failure: failure?.code ?? null, ...usage }));
      if (failure) {
        const ok = await db.rpc('commit_analysis_step', {
          _job_id: jobId, _owner: owner, _step: step,
          _result: { status: 'failed', failure_code: failure.code, error: failure.error, ...usage },
          _progress: Number(job.progress ?? 0), _current_step: step, _status: 'failed',
        });
        if (ok.error) throw new Error(ok.error.message);
        if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
        await markReleveInterrupted(db, jobId);
        return json({ jobId, executed: step, status: 'failed', failure: failure.code });
      }
      const letter = docLetter(i);
      let factRows = 0;
      const prefixed = call.text.split('\n').map((line) => {
        if (!RELEVE_FACT_ROW_RE.test(line)) return line;
        factRows++;
        return line.replace(RELEVE_FACT_ROW_RE, (_all, a, num, b) => `${a}${letter}-F${num}${b}`);
      }).join('\n');
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: step,
        _result: {
          status: 'completed', factsCount: n, illisibleCount: x, count_mismatch: factRows !== n,
          ...usage, releveText: prefixed,
        },
        _progress: Math.round((90 * (i + 1)) / documents.length),
        _current_step: i + 1 < documents.length ? `doc:${i + 1}` : 'global_analysis', _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      triggerNext(db, jobId).catch(() => {});
      return json({ jobId, executed: step, status: 'queued' });
    }
    if (step === 'global_analysis') {
      for (let i = 0; i < documents.length; i++) {
        if ((stepResults[`doc:${i}`] as any)?.status !== 'completed') {
          throw new TerminalStepError(`Document ${i} non terminé : analyse globale non lancée.`);
        }
      }
      const blocks = documents.map((d, i) => {
        const r = stepResults[`doc:${i}`] as any;
        const bar = '════════════════════════════════════════';
        return `${bar}\nRELEVÉ ${docLetter(i)} — ${d.fileName} — ${r.factsCount} faits\n${bar}\n${r.releveText}`;
      }).join('\n\n');
      startHeartbeat();
      const call = await callReleve(RELEVE_GLOBAL_MAX_TOKENS, [
        { role: 'system', content: BTP_RELEVE_GLOBAL_ANALYSIS_PROMPT },
        { role: 'user', content: blocks },
      ]);
      stopHeartbeat();
      if (leaseLost) throw new Error("Lease perdu pendant l'analyse globale.");
      const usage = { input_tokens: call.inputTokens, output_tokens: call.outputTokens, stop_reason: call.stopReason };
      const reportText = call.text.trim();
      const truncated = call.stopReason === 'max_tokens' || call.stopReason === 'length';
      if (truncated || !reportText) {
        const code = truncated ? 'output_truncated' : 'response_empty';
        const ok = await db.rpc('commit_analysis_step', {
          _job_id: jobId, _owner: owner, _step: 'global_analysis',
          _result: { status: 'failed', failure_code: code, data: { status: 'failed', failure_code: code, ...usage } },
          _progress: Number(job.progress ?? 0), _current_step: 'global_analysis', _status: 'failed',
        });
        if (ok.error) throw new Error(ok.error.message);
        if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
        await markReleveInterrupted(db, jobId);
        return json({ jobId, executed: 'global_analysis', status: 'failed', failure: code });
      }
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: 'global_analysis',
        _result: { status: 'completed', data: { status: 'completed', reportText, ...usage } },
        _progress: 95, _current_step: 'quote_lines', _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      triggerNext(db, jobId).catch(() => {});
      return json({ jobId, executed: 'global_analysis', status: 'queued' });
    }
    if (step === 'quote_lines') {
      const ga0 = stepResults.global_analysis as any;
      if (ga0?.data?.status !== 'completed') throw new TerminalStepError('Analyse globale non terminée : lignes de devis non lancées.');
      for (let i = 0; i < documents.length; i++) {
        if ((stepResults[`doc:${i}`] as any)?.status !== 'completed') {
          throw new TerminalStepError(`Document ${i} non terminé : lignes de devis non lancées.`);
        }
      }
      const blocks = documents.map((d, i) => {
        const r = stepResults[`doc:${i}`] as any;
        const bar = '════════════════════════════════════════';
        return `${bar}\nRELEVÉ ${docLetter(i)} — ${d.fileName} — ${r.factsCount} faits\n${bar}\n${r.releveText}`;
      }).join('\n\n');
      startHeartbeat();
      const call = await callReleve(RELEVE_QUOTE_LINES_MAX_TOKENS, [
        { role: 'system', content: BTP_RELEVE_QUOTE_LINES_PROMPT },
        { role: 'user', content: blocks },
      ], { thinking: { type: 'between_tools' } });
      stopHeartbeat();
      if (leaseLost) throw new Error('Lease perdu pendant les lignes de devis.');
      const tokens = { input_tokens: call.inputTokens, output_tokens: call.outputTokens, stop_reason: call.stopReason };
      const raw = call.text.trim();
      const truncated = call.stopReason === 'max_tokens' || call.stopReason === 'length';
      let failure: { code: string; errors?: string[] } | null = null;
      let parsed: ReturnType<typeof parseQuoteLinesJson> | null = null;
      if (truncated) failure = { code: 'output_truncated' };
      else if (!raw) failure = { code: 'response_empty' };
      else {
        parsed = parseQuoteLinesJson(raw);
        if (!parsed.ok) failure = { code: 'QUOTE_LINES_INVALID_JSON', errors: parsed.errors };
      }
      if (failure || !parsed?.data) {
        const f = failure ?? { code: 'QUOTE_LINES_INVALID_JSON' };
        const partial = (f.code === 'output_truncated' || f.code === 'QUOTE_LINES_INVALID_JSON')
          ? (() => {
            const lots = [...raw.matchAll(/"lot"\s*:\s*"((?:[^"\\]|\\.)*)"/g)];
            return {
              chars: raw.length,
              approx_line_count: raw.split('"designation_fr"').length - 1,
              last_lot: lots.length ? lots[lots.length - 1][1] : null,
              raw_head: raw.slice(0, 4000),
              raw_tail: raw.slice(-4000),
            };
          })()
          : undefined;
        const ok = await db.rpc('commit_analysis_step', {
          _job_id: jobId, _owner: owner, _step: 'quote_lines',
          _result: { status: 'failed', failure_code: f.code, data: { status: 'failed', failure_code: f.code, errors: f.errors ?? [], tokens, ...tokens, ...(partial ? { partial } : {}) } },
          _progress: Number(job.progress ?? 0), _current_step: 'quote_lines', _status: 'failed',
        });
        if (ok.error) throw new Error(ok.error.message);
        if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
        await markReleveInterrupted(db, jobId);
        return json({ jobId, executed: 'quote_lines', status: 'failed', failure: f.code });
      }
      const facts = documents.flatMap((_d, i) =>
        extractReleveFacts(docLetter(i), String((stepResults[`doc:${i}`] as any)?.releveText ?? '')));
      const checked = checkQuoteLines(parsed.data, facts);
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: 'quote_lines',
        _result: {
          status: 'completed',
          data: {
            status: 'completed', lines: checked.lines, ignored_facts: parsed.data.ignored_facts,
            points_to_confirm: parsed.data.points_to_confirm, diagnostics: checked.diagnostics,
            counts: checked.counts, tokens, ...tokens,
          },
        },
        _progress: 97, _current_step: 'finalize', _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      triggerNext(db, jobId).catch(() => {});
      return json({ jobId, executed: 'quote_lines', status: 'queued' });
    }
    if (step === 'finalize') {
      const ga = stepResults.global_analysis as any;
      if (ga?.data?.status !== 'completed') throw new TerminalStepError('Analyse globale non terminée.');
      if ((stepResults.quote_lines as any)?.data?.status !== 'completed') throw new TerminalStepError('Lignes de devis non terminées.');
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId, _owner: owner, _step: 'final',
        _result: { kind: 'project_releve_ready', data: { analysisStep: 'global_analysis' } },
        _progress: 100, _current_step: 'completed', _status: 'completed',
        _final_report: ga.data.reportText,
      });
      if (ok.error) throw new Error(ok.error.message);
      return json({ jobId, executed: 'finalize', status: 'completed' });
    }
    return json({ jobId, executed: 'none', status: 'completed' });
  } catch (e) {
    stopHeartbeat();
    const message = e instanceof Error ? e.message : 'Erreur inconnue';
    const { data: newStatus } = await db.rpc('fail_analysis_step', {
      _job_id: jobId, _owner: owner, _message: message, _terminal: e instanceof TerminalStepError,
    });
    if (newStatus === 'queued') triggerNext(db, jobId).catch(() => {});
    return json({ jobId, executed: step, status: newStatus ?? 'unchanged', error: true }, 500);
  }
}

// --------------------------------------------- worker : test technique Phase 3
async function workTest(
  db: Db,
  jobId: string,
  owner: string,
  job: Record<string, unknown>,
): Promise<Response> {
  const stepResults = (job.step_results ?? {}) as Record<string, unknown>;
  const step = nextStepTest(stepResults);

  let heartbeat: number | undefined;
  let leaseLost = false;

  try {
    if (step === 'prepare') {
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId,
        _owner: owner,
        _step: 'prepare',
        _result: { ok: true },
        _progress: 30,
        _current_step: 'ai_test',
        _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      return json({ jobId, executed: 'prepare', status: 'queued', progress: 30 });
    }

    if (step === 'ai_test') {
      // Le lease est déjà détenu (claim atomique) et step_results.ai_test est absent :
      // aucun autre worker ne peut être dans cette branche au même instant.
      heartbeat = setInterval(async () => {
        const hb = await db.rpc('heartbeat_analysis_job', { _job_id: jobId, _owner: owner });
        if (hb.data !== true) {
          leaseLost = true;
          console.error('ai_test:lease_lost', jobId, owner);
        }
      }, HEARTBEAT_MS) as unknown as number;

      const result = await runAiTest(jobId, owner);
      clearInterval(heartbeat);
      heartbeat = undefined;

      if (leaseLost) throw new Error('Lease perdu pendant l\'appel IA.');

      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId,
        _owner: owner,
        _step: 'ai_test',
        _result: result,
        _progress: 70,
        _current_step: 'finalize',
        _status: 'queued',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      return json({ jobId, executed: 'ai_test', status: 'queued', progress: 70 });
    }

    if (step === 'finalize') {
      const aiTest = (stepResults.ai_test ?? {}) as Record<string, unknown>;
      const ok = await db.rpc('commit_analysis_step', {
        _job_id: jobId,
        _owner: owner,
        _step: 'final',
        _result: { kind: 'test', data: { persistentJobTest: aiTest.persistentJobTest === true } },
        _progress: 100,
        _current_step: 'completed',
        _status: 'completed',
        _final_report: 'Test IA persistant terminé',
      });
      if (ok.error) throw new Error(ok.error.message);
      if (ok.data !== true) return json({ skipped: true, reason: 'lease_lost_or_duplicate' });
      return json({ jobId, executed: 'finalize', status: 'completed', progress: 100 });
    }

    // Toutes les étapes sont déjà présentes : clôture sans rien rejouer.
    const { error } = await db
      .from('btp_analysis_jobs')
      .update({
        progress: 100,
        current_step: 'completed',
        status: 'completed',
        updated_at: new Date().toISOString(),
      })
      .eq('id', jobId)
      .eq('status', 'running');
    if (error) throw new Error(error.message);
    return json({ jobId, executed: 'none', status: 'completed', progress: 100 });
  } catch (e) {
    if (heartbeat !== undefined) clearInterval(heartbeat);
    const terminal = e instanceof TerminalStepError;
    const message = e instanceof Error ? e.message : 'Erreur inconnue';
    console.error('step failed', step, terminal ? '(terminal)' : '(retryable)', message);
    const { data: newStatus } = await db.rpc('fail_analysis_step', {
      _job_id: jobId,
      _owner: owner,
      _message: message,
      _terminal: terminal,
    });
    return json({ jobId, executed: step, status: newStatus ?? 'unchanged', error: true }, 500);
  }
}

Deno.serve(async (req) => {
  if (req.method === 'OPTIONS') {
    return new Response('ok', { headers: corsHeaders });
  }
  if (req.method !== 'POST') {
    return json({ error: 'Méthode non autorisée.' }, 405);
  }

  const url = new URL(req.url);
  let mode = url.searchParams.get('mode') ?? '';

  // Le corps est lu une seule fois : on le reconstruit pour les handlers.
  const raw = await req.text();
  let parsed: Record<string, unknown> = {};
  try {
    parsed = raw ? JSON.parse(raw) : {};
  } catch {
    parsed = {};
  }
  if (!mode && typeof parsed.mode === 'string') mode = parsed.mode;

  const rebuilt = new Request(req.url, {
    method: 'POST',
    headers: req.headers,
    body: raw || '{}',
  });

  if (mode === 'create') return await handleCreate(rebuilt);
  if (mode === 'work') return await handleWork(rebuilt);
  return json({ error: 'mode invalide (create|work).' }, 400);
});
