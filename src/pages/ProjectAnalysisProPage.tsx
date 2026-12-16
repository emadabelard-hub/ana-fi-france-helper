import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { useLanguage } from '@/contexts/LanguageContext';
import { toServerDoc } from '@/pages/ProjectAnalysisPage';
import { buildClientMessage, getPointsWithoutClientQuestion } from '@/lib/btpClientMessage';
import { collectTranslationItems, collectReportItems, translationHash, TRANSLATION_VERSION, REPORT_TRANSLATION_VERSION, distinctLots, lotId, lineDesignationId, lineNoteId, pointTextId, pointQuestionId, type StoredTranslationItem } from '../../supabase/functions/_shared/btpAnalysisTranslation';
import { loadProjectAnalysisSelection, saveProjectAnalysisSelection, clearProjectAnalysisSelection } from '@/lib/projectAnalysisSelectionStorage';

// Page artisan « Analyser mon projet » (kind = project_docs_releve), réservée à l'administrateur dans cette version.
// Les parties communes avec AnalyseCompleteTestPage sont recopiées ici, la page de test n'est pas modifiée.

const MAX_DOCS = 8;
const STORAGE_KEY = 'anafypro_analyser_projet_pro_job';
const SELECTION_KEY_PRO = 'project_docs_releve_pro';
const JOB_FIELDS = 'id, status, current_step, progress, step_results, error_message';
type Kind = 'pdf' | 'docx' | 'jpeg' | 'png';
type Job = { id: string; status: string; current_step: string | null; progress: number | null; step_results: Record<string, any> | null; error_message?: string | null };

function detectKind(file: File): Kind | null {
  const t = (file.type || '').toLowerCase();
  if (t === 'application/pdf') return 'pdf';
  if (t.includes('wordprocessingml')) return 'docx';
  if (t === 'image/jpeg') return 'jpeg';
  if (t === 'image/png') return 'png';
  const ext = file.name.split('.').pop()?.toLowerCase() || '';
  return ({ pdf: 'pdf', docx: 'docx', jpg: 'jpeg', jpeg: 'jpeg', png: 'png' } as Record<string, Kind>)[ext] ?? null;
}

function stepLabel(step: string | null, t: (key: string) => string): string {
  if (!step) return t('analysePro.step.prepare');
  const doc = /^doc:(\d+)$/.exec(step);
  if (doc) return t('analysePro.step.doc').replace('{n}', String(Number(doc[1]) + 1));
  if (step === 'global_analysis') return t('analysePro.step.global');
  if (step === 'quote_lines') return t('analysePro.step.quoteLines');
  if (step === 'finalize') return t('analysePro.step.finalize');
  return t('analysePro.step.other');
}

type PastJob = { id: string; created_at: string; status: string; documents: unknown };
const pastStatusKey = (status: string) => status === 'completed' ? 'analysePro.status.completed' : status === 'failed' ? 'analysePro.status.failed' : 'analysePro.status.running';
// Contenu produit par l'analyse et noms de fichiers : toujours en français, de gauche à droite.
const LTR = { dir: 'ltr', lang: 'fr' } as const;

// Traduction arabe pour lecture seule : jamais copiée, jamais mise dans le message au client.
type ArabicItems = Record<string, StoredTranslationItem> | null;
const arabicWarning = (item: StoredTranslationItem) => item.ok ? null : item.reason === 'unités différentes' ? '⚠ راجع الوحدات في النص الفرنسي' : item.reason === 'références différentes' ? '⚠ راجع المراجع في النص الفرنسي' : '⚠ راجع الأرقام في النص الفرنسي';
function ArabicReading({ item }: { item?: StoredTranslationItem }) {
  if (!item?.ar) return null;
  return (
    <p dir="rtl" lang="ar" className="text-sm text-right text-black">
      <span className="font-semibold">ترجمة للقراءة فقط: </span>{item.ar}{!item.ok && <span className="block font-semibold">{arabicWarning(item)}</span>}
    </p>
  );
}
const pastFileNames = (documents: unknown): string[] => Array.isArray(documents) ? documents.map(d => d?.fileName).filter((n): n is string => typeof n === 'string' && n.length > 0) : [];

const copy = (text: string) => { navigator.clipboard.writeText(text).catch(e => console.error('[AnalyseProjetPro] copie', e)); };

const btn = 'rounded-lg px-4 py-3 text-base font-medium border border-neutral-300 bg-white text-black disabled:opacity-50';
const btnMain = 'w-full rounded-lg px-4 py-3 text-base font-semibold bg-black text-white disabled:opacity-50';

export default function ProjectAnalysisProPage() {
  const { user, isLoading } = useAuth();
  const { language, t, isRTL } = useLanguage();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [files, setFiles] = useState<{ file: File; kind: Kind }[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [arabic, setArabic] = useState<ArabicItems>(null);
  const [arabicReport, setArabicReport] = useState<StoredTranslationItem[] | null>(null);
  const [translating, setTranslating] = useState(false);
  const translatingRef = useRef(false);
  const [translateError, setTranslateError] = useState(false);

  // Traduction déjà enregistrée : affichée seulement si son empreinte correspond aux textes français actuels.
  useEffect(() => {
    setArabic(null); setTranslateError(false);
    const data = job?.step_results?.['quote_lines']?.data;
    const stored = job?.step_results?.['translation_ar'];
    if (job?.status !== 'completed' || !data || stored?.version !== TRANSLATION_VERSION || !stored?.hash || !stored.items) return;
    let cancelled = false;
    translationHash(collectTranslationItems(data))
      .then(hash => { if (!cancelled && hash === stored.hash) setArabic(stored.items); })
      .catch(err => console.error('[AnalyseProjetPro] empreinte', err));
    return () => { cancelled = true; };
  }, [job?.id, job?.status]);

  // Rapport traduit déjà enregistré : affiché seulement si son empreinte correspond au rapport français actuel.
  useEffect(() => {
    setArabicReport(null);
    const text = job?.step_results?.['global_analysis']?.data?.reportText;
    const stored = job?.step_results?.['translation_ar']?.report;
    if (job?.status !== 'completed' || !text || stored?.version !== REPORT_TRANSLATION_VERSION || !stored?.hash || !Array.isArray(stored.lines)) return;
    let cancelled = false;
    translationHash(collectReportItems(text))
      .then(hash => { if (!cancelled && hash === stored.hash) setArabicReport(stored.lines); })
      .catch(err => console.error('[AnalyseProjetPro] empreinte du rapport', err));
    return () => { cancelled = true; };
  }, [job?.id, job?.status]);

  useEffect(() => {
    loadProjectAnalysisSelection(SELECTION_KEY_PRO)
      .then(docs => setFiles(prev => prev.length ? prev : docs.map(d => ({ file: d.file, kind: d.kind as Kind }))))
      .catch(err => console.error('[AnalyseProjetPro] restore', err))
      .finally(() => setRestored(true));
  }, []);

  const persist = (list: { file: File; kind: Kind }[]) => {
    saveProjectAnalysisSelection(list.map((f, i) => ({ id: `${i}-${f.file.name}-${f.file.size}-${f.file.lastModified}`, file: f.file, kind: f.kind as any })), SELECTION_KEY_PRO)
      .catch(err => console.error('[AnalyseProjetPro] save', err));
  };

  useEffect(() => {
    if (isLoading) return;
    if (!user || user.is_anonymous) { setAdmin(false); return; }
    supabase.rpc('is_admin', { _user_id: user.id }).then(({ data, error }) => {
      if (error) console.error('[AnalyseProjetPro] is_admin', error.message);
      setAdmin(data === true);
    });
  }, [user, isLoading]);

  useEffect(() => {
    if (!admin || !user) return;
    const saved = localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', saved).eq('user_id', user.id).maybeSingle()
      .then(({ data }) => { if (data && (data.status === 'queued' || data.status === 'running')) setJob(data as Job); });
  }, [admin, user]);

  useEffect(() => {
    if (!job || (job.status !== 'queued' && job.status !== 'running')) return;
    const timer = setInterval(async () => {
      const { data, error } = await supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', job.id).maybeSingle();
      if (error) { console.error('[AnalyseProjetPro] poll', error.message); return; }
      if (data) setJob(data as Job);
    }, 3000);
    return () => clearInterval(timer);
  }, [job?.id, job?.status]);

  const pastEnabled = admin === true && !!user;
  const { data: past, isLoading: pastLoading, refetch: refetchPast } = useQuery({
    queryKey: ['analyser-projet-pro-jobs', user?.id],
    enabled: pastEnabled,
    refetchOnWindowFocus: false,
    retry: 1,
    queryFn: async () => {
      // Le filtre payload->>'kind' appliqué à toute la liste dépasse le délai de la base (payload volumineux) :
      // colonnes légères d'abord, puis lecture du seul « kind » par paquets de 10, jusqu'à 20 analyses trouvées.
      const { data, error } = await supabase.from('btp_analysis_jobs').select('id, created_at, status, documents')
        .eq('user_id', user!.id)
        .order('created_at', { ascending: false }).order('id', { ascending: false }).limit(200);
      if (error) throw error;
      const rows = (data ?? []) as PastJob[];
      const found: PastJob[] = [];
      for (let i = 0; i < rows.length && found.length < 20; i += 10) {
        const chunk = rows.slice(i, i + 10);
        const { data: kinds, error: kindError } = await (supabase.from('btp_analysis_jobs') as any).select('id, kind:payload->>kind')
          .eq('user_id', user!.id).in('id', chunk.map(r => r.id));
        if (kindError) throw kindError;
        const releve = new Set(((kinds ?? []) as any[]).filter(k => k.kind === 'project_docs_releve').map(k => k.id));
        found.push(...chunk.filter(r => releve.has(r.id)));
      }
      return found.slice(0, 20);
    },
  });

  const wasRunning = useRef(false);
  useEffect(() => {
    const isRunning = job?.status === 'queued' || job?.status === 'running';
    if (wasRunning.current && !isRunning && job && pastEnabled) refetchPast();
    wasRunning.current = isRunning;
  }, [job?.status]);

  const openPast = async (id: string) => {
    if (!user) return;
    const { data, error } = await supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', id).eq('user_id', user.id).maybeSingle();
    if (error) { console.error('[AnalyseProjetPro] ouvrir', error.message); return; }
    if (!data) return;
    localStorage.setItem(STORAGE_KEY, id);
    setNotice(null);
    setJob(data as Job);
    window.scrollTo(0, 0);
  };

  if (isLoading || admin === null) return <div className="p-6 text-base text-black" lang={language} dir={isRTL ? 'rtl' : 'ltr'}>{t('analysePro.loading')}</div>;
  if (!admin) return (
    <div className="p-6 space-y-4 text-black" lang={language} dir={isRTL ? 'rtl' : 'ltr'}>
      <p className="text-lg font-semibold">{t('analysePro.restricted')}</p>
      <div className="flex flex-wrap gap-3">
        {!user && <a href="/login" className={btn}>{t('analysePro.login')}</a>}
        <a href="/" className={btn}>{t('analysePro.home')}</a>
      </div>
    </div>
  );

  const onPick = (e: React.ChangeEvent<HTMLInputElement>) => {
    const next = [...files];
    let refused = 0;
    for (const file of Array.from(e.target.files || [])) {
      const kind = detectKind(file);
      if (!kind || next.length >= MAX_DOCS) { refused++; continue; }
      next.push({ file, kind });
    }
    e.target.value = '';
    setFiles(next);
    persist(next);
    setNotice(refused ? t('analysePro.refused').replace('{n}', String(refused)).replace('{max}', String(MAX_DOCS)) : null);
  };

  const start = async () => {
    if (starting || !files.length) return;
    setStarting(true); setNotice(null);
    try {
      const documents: any[] = [];
      for (const f of files) {
        const d = await toServerDoc({ id: crypto.randomUUID(), file: f.file, kind: f.kind }).catch(err => { console.error(err); return null; });
        if (!d || d.unreadable) { setNotice(t('analysePro.unreadable').replace('{name}', f.file.name)); return; }
        documents.push(d);
      }
      const { data: s } = await supabase.auth.getSession();
      const token = s.session?.access_token;
      if (!token) { setNotice(t('analysePro.reconnect')); return; }
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/btp-analysis-job?mode=create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'create', kind: 'project_docs_releve', language: 'fr', documents }),
      });
      const body = await resp.json().catch(() => null);
      if (!resp.ok || !body?.jobId) { console.error('[AnalyseProjetPro] create', resp.status, body); setNotice(body?.error || t('analysePro.startError')); return; }
      localStorage.setItem(STORAGE_KEY, body.jobId);
      clearProjectAnalysisSelection(SELECTION_KEY_PRO).catch(err => console.error(err));
      setJob({ id: body.jobId, status: body.status ?? 'queued', current_step: 'doc:0', progress: 0, step_results: {} });
    } finally { setStarting(false); }
  };

  const translate = async () => {
    if (translatingRef.current || !job) return;
    translatingRef.current = true;
    setTranslating(true); setTranslateError(false);
    try {
      const { data: s } = await supabase.auth.getSession();
      const token = s.session?.access_token;
      const resp = token ? await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/btp-translate-analysis`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ jobId: job.id }),
      }) : null;
      const body = resp ? await resp.json().catch(() => null) : null;
      if (!resp?.ok || !body?.translation) { console.error('[AnalyseProjetPro] traduction', resp?.status, body); setTranslateError(true); return; }
      if (body.items_ok && body.translation.items) setArabic(body.translation.items);
      if (body.report_ok && Array.isArray(body.translation.report?.lines)) setArabicReport(body.translation.report.lines);
      if (!body.items_ok || !body.report_ok) { console.error('[AnalyseProjetPro] traduction partielle', body.items_error, body.report_error); setTranslateError(true); }
    } catch (err) {
      console.error('[AnalyseProjetPro] traduction', err); setTranslateError(true);
    } finally { translatingRef.current = false; setTranslating(false); }
  };

  const reset = () => { localStorage.removeItem(STORAGE_KEY); setJob(null); setFiles([]); clearProjectAnalysisSelection(SELECTION_KEY_PRO).catch(err => console.error(err)); setNotice(null); refetchPast(); };

  const sr = job?.step_results || {};
  const ql = sr['quote_lines'];
  const qlData: any = ql?.data ?? null;
  const report: string | undefined = sr['global_analysis']?.data?.reportText;
  const running = job?.status === 'queued' || job?.status === 'running';
  const progress = Math.max(0, Math.min(100, Number(job?.progress ?? 0)));

  return (
    <div className="min-h-screen bg-white text-black p-4 pb-40 max-w-xl mx-auto space-y-6 text-base" lang={language} dir={isRTL ? 'rtl' : 'ltr'}>
      <h1 className="text-2xl font-bold">{t('analysePro.title')}</h1>
      {job && !running && <button className={btn} onClick={reset}>{t('analysePro.new')}</button>}

      {!job && (
        <section className="space-y-3">
          <input type="file" multiple disabled={!restored || files.length >= MAX_DOCS} onChange={onPick} className="block w-full text-base bg-white text-black" aria-label={t('analysePro.pickFiles')} />
          <ul className="space-y-1">
            {files.map((f, i) => (
              <li key={i} className="flex items-center justify-between gap-2 border-b py-2">
                <span {...LTR} className="break-all text-left">{f.file.name}</span>
                <button className={btn} onClick={() => { const next = files.filter((_, j) => j !== i); setFiles(next); persist(next); }}>{t('analysePro.remove')}</button>
              </li>
            ))}
          </ul>
          <p className="font-medium"><span dir="ltr">{files.length} / {MAX_DOCS}</span></p>
          <button className={btnMain} disabled={starting || !files.length} onClick={start}>{starting ? t('analysePro.preparing') : t('analysePro.start')}</button>
        </section>
      )}
      {notice && <p>{notice}</p>}

      {job && running && (
        <section className="space-y-2">
          <p className="font-semibold">{stepLabel(job.current_step, t)}</p>
          <div className="h-3 w-full rounded-full bg-neutral-200 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <div className="h-full bg-black transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p><span dir="ltr">{progress} %</span></p>
        </section>
      )}

      {job?.status === 'completed' && (
        <>
          {ql?.status === 'completed' && qlData && (
            <div className="space-y-2" dir="rtl" lang="ar">
              <button className={btn} disabled={translating} onClick={translate}>{translating ? 'جارٍ الترجمة…' : 'اقرأ بالعربية'}</button>
              {translateError && <p>تعذّرت الترجمة. حاول مرة أخرى.</p>}
            </div>
          )}
          {qlData && <QuoteLinesBlock data={qlData} arabic={arabic} />}
          {ql?.status === 'completed' && <ClientMessageBlock data={qlData} arabic={arabic} />}
          {report && (
            <section className="space-y-2">
              <h2 className="text-xl font-semibold">{t('analysePro.report')}</h2>
              <button className={btn} onClick={() => copy(report)}>{t('analysePro.copy')}</button>
              <div {...LTR} className="prose max-w-none text-black overflow-x-auto text-left"><ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown></div>
              {arabicReport && (
                <div dir="rtl" lang="ar" className="space-y-2 text-right text-black">
                  <p className="font-semibold">تقرير التحليل بالعربية — ترجمة للقراءة فقط</p>
                  {arabicReport.map((line, i) => line.ar && (
                    <div key={i} className="prose max-w-none text-black">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{line.ar}</ReactMarkdown>
                      {!line.ok && <p className="font-semibold">{arabicWarning(line)}</p>}
                    </div>
                  ))}
                </div>
              )}
            </section>
          )}
        </>
      )}

      {job?.status === 'failed' && (
        <section className="space-y-2">
          <p className="text-lg font-semibold">{t('analysePro.failed')}</p>
          {job.error_message && <p {...LTR} className="text-left">{job.error_message}</p>}
        </section>
      )}

      {job && !running && <button className={btn} onClick={reset}>{t('analysePro.new')}</button>}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">{t('analysePro.past')}</h2>
        {pastLoading && <p>{t('analysePro.loading')}</p>}
        {past && past.length === 0 && <p>{t('analysePro.pastEmpty')}</p>}
        {past && past.map(p => (
          <div key={p.id} className="rounded-lg border border-neutral-300 p-3 space-y-2">
            <p className="font-medium">{new Date(p.created_at).toLocaleString(language === 'ar' ? 'ar-EG-u-nu-latn' : 'fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</p>
            {pastFileNames(p.documents).map((n, i) => <p key={i} {...LTR} className="break-all text-left">{n}</p>)}
            <p className="font-semibold">{t(pastStatusKey(p.status))}</p>
            <button className={btn} onClick={() => openPast(p.id)}>{t('analysePro.open')}</button>
          </div>
        ))}
      </section>
    </div>
  );
}

const QL_STATUS_KEYS = ['ecrite', 'a_preciser', 'a_verifier', 'd_apres_dessin'];
const QL_SUPPLY_KEYS = ['fourniture', 'pose', 'fourniture_et_pose', 'fourni_par_la_cliente'];
const QL_LOTS = ['Dépose', 'Création et cloisons', 'Agrandissement', 'Menuiseries et portes', 'Enduits, peintures et finitions', 'Sols', 'Électricité', 'Plomberie', 'Autres prestations'];

function QuoteLinesBlock({ data, arabic }: { data: any; arabic: ArabicItems }) {
  const { t, isRTL } = useLanguage();
  const lines: any[] = Array.isArray(data.lines) ? data.lines : [];
  const lotOrder = distinctLots(lines);
  const lots = [...QL_LOTS.filter(l => lines.some(x => x.lot === l)), ...[...new Set(lines.map(x => x.lot))].filter(l => !QL_LOTS.includes(l))];
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{t('analysePro.quoteLines')}</h2>
      {lots.map(lot => (
        <div key={lot} className="space-y-2">
          <h3 {...LTR} className="text-lg font-semibold text-left">{lot}</h3>
          {arabic && typeof lot === 'string' && <ArabicReading item={arabic[lotId(lotOrder.indexOf(lot.trim()))]} />}
          {lines.filter(l => l.lot === lot).map((l, i) => {
            const alert = l.status === 'a_verifier';
            return (
              <div key={i} className={`rounded-lg p-3 border space-y-1 ${alert ? 'border-orange-500 bg-orange-50' : 'border-neutral-300'}`}>
                <p {...LTR} className="font-medium text-left">{l.designation_fr}</p>
                {arabic && <ArabicReading item={arabic[lineDesignationId(lines.indexOf(l))]} />}
                {l.quantity === null || l.quantity === undefined ? <p>{t('analysePro.qtyUnknown')}</p> : <p {...LTR} className="text-left">{`${String(l.quantity).replace('.', ',')}${l.unit ? ` ${l.unit}` : ''}`}</p>}
                <p><span className={`inline-block rounded-full border px-2 py-0.5 text-sm font-semibold ${alert ? 'border-orange-600 text-orange-800' : 'border-neutral-400'}`}>{QL_STATUS_KEYS.includes(l.status) ? t(`analysePro.line.${l.status}`) : l.status}</span></p>
                {l.supply && <p>{QL_SUPPLY_KEYS.includes(l.supply) ? t(`analysePro.supply.${l.supply}`) : l.supply}</p>}
                {l.note && <p>{t('analysePro.note')} <span {...LTR} className={isRTL ? 'block text-left' : undefined}>{l.note}</span></p>}
                {l.note && arabic && <ArabicReading item={arabic[lineNoteId(lines.indexOf(l))]} />}
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

function ClientMessageBlock({ data, arabic }: { data: any; arabic: ArabicItems }) {
  const { t } = useLanguage();
  const message = buildClientMessage(data);
  const pointsWithoutQuestion = getPointsWithoutClientQuestion(data);
  const [text, setText] = useState(message ?? '');
  const [copied, setCopied] = useState(false);
  const points: any[] = Array.isArray(data?.points_to_confirm) ? data.points_to_confirm : [];
  // Questions dans l'ordre et avec la numérotation du message au client (doublons retirés de la même façon).
  const questions = points
    .map((p, i) => ({ fr: typeof p?.client_question === 'string' ? p.client_question.trim() : '', i }))
    .filter((q, k, all) => q.fr && all.findIndex(o => o.fr === q.fr) === k);
  useEffect(() => { setText(message ?? ''); setCopied(false); }, [message]);
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">{t('analysePro.clientMessage')}</h2>
      {message === null ? <p>{t('analysePro.noQuestion')}</p> : (<>
        <textarea {...LTR} className="w-full min-h-[320px] rounded-lg border border-neutral-300 p-3 text-base text-black bg-white text-left" value={text} onChange={e => { setText(e.target.value); setCopied(false); }} />
        <div className="flex items-center gap-3">
          <button className={btn} onClick={() => { copy(text); setCopied(true); }}>{t('analysePro.copyMessage')}</button>
          {copied && <span>{t('analysePro.messageCopied')}</span>}
        </div>
        {arabic && (
          <div dir="rtl" lang="ar" className="space-y-2 text-right text-black">
            <p className="font-semibold">رسالة للعميل بالعربية — ترجمة للقراءة فقط (الرسالة تُرسل بالفرنسية)</p>
            <p>مرحباً،</p>
            <p>لإنهاء عرض السعر الخاص بكم، هل يمكنكم الإجابة عن الأسئلة التالية:</p>
            <ol className="space-y-2">
              {questions.map((q, n) => {
                const item = arabic[pointQuestionId(q.i)];
                return (
                  <li key={q.i}>
                    <span dir="ltr">{n + 1}.</span> {item?.ar ?? '—'}
                    {item?.ar && !item.ok && <span className="block font-semibold">{arabicWarning(item)}</span>}
                  </li>
                );
              })}
            </ol>
            <p>شكراً مقدماً على ردكم.</p>
            <p>مع أطيب التحيات</p>
          </div>
        )}
      </>)}
      {pointsWithoutQuestion.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-lg font-semibold">{t('analysePro.toCheck')}</h3>
          <ul {...LTR} className="list-disc pl-5 text-left">{pointsWithoutQuestion.map((p, i) => <li key={i}>{p.text}{arabic && <ArabicReading item={arabic[pointTextId(points.indexOf(p))]} />}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
