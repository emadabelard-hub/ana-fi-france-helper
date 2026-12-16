import { useEffect, useRef, useState } from 'react';
import { useQuery } from '@tanstack/react-query';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toServerDoc } from '@/pages/ProjectAnalysisPage';
import { buildClientMessage, getPointsWithoutClientQuestion } from '@/lib/btpClientMessage';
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

function stepLabel(step: string | null): string {
  if (!step) return 'Préparation';
  const doc = /^doc:(\d+)$/.exec(step);
  if (doc) return `Lecture du document ${Number(doc[1]) + 1}`;
  if (step === 'global_analysis') return 'Analyse du dossier';
  if (step === 'quote_lines') return 'Préparation des lignes du devis';
  if (step === 'finalize') return 'Finalisation';
  return 'Analyse en cours';
}

type PastJob = { id: string; created_at: string; status: string; documents: unknown };
const pastStatusLabel = (status: string) => status === 'completed' ? 'Terminée' : status === 'failed' ? 'Échouée' : 'En cours';
const pastFileNames = (documents: unknown): string[] => Array.isArray(documents) ? documents.map(d => d?.fileName).filter((n): n is string => typeof n === 'string' && n.length > 0) : [];

const copy = (text: string) => { navigator.clipboard.writeText(text).catch(e => console.error('[AnalyseProjetPro] copie', e)); };

const btn = 'rounded-lg px-4 py-3 text-base font-medium border border-neutral-300 bg-white text-black disabled:opacity-50';
const btnMain = 'w-full rounded-lg px-4 py-3 text-base font-semibold bg-black text-white disabled:opacity-50';

export default function ProjectAnalysisProPage() {
  const { user, isLoading } = useAuth();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [files, setFiles] = useState<{ file: File; kind: Kind }[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [starting, setStarting] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);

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

  if (isLoading || admin === null) return <div className="p-6 text-base text-black">Chargement…</div>;
  if (!admin) return (
    <div className="p-6 space-y-4 text-black" lang="fr" dir="ltr">
      <p className="text-lg font-semibold">Accès réservé</p>
      <div className="flex flex-wrap gap-3">
        {!user && <a href="/login" className={btn}>Se connecter</a>}
        <a href="/" className={btn}>Retour à l'accueil</a>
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
    setNotice(refused ? `${refused} fichier(s) refusé(s) (format non géré ou maximum ${MAX_DOCS} fichiers).` : null);
  };

  const start = async () => {
    if (starting || !files.length) return;
    setStarting(true); setNotice(null);
    try {
      const documents: any[] = [];
      for (const f of files) {
        const d = await toServerDoc({ id: crypto.randomUUID(), file: f.file, kind: f.kind }).catch(err => { console.error(err); return null; });
        if (!d || d.unreadable) { setNotice(`Fichier illisible : ${f.file.name}. Retirez-le pour lancer l'analyse.`); return; }
        documents.push(d);
      }
      const { data: s } = await supabase.auth.getSession();
      const token = s.session?.access_token;
      if (!token) { setNotice('Vous devez vous reconnecter.'); return; }
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/btp-analysis-job?mode=create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'create', kind: 'project_docs_releve', language: 'fr', documents }),
      });
      const body = await resp.json().catch(() => null);
      if (!resp.ok || !body?.jobId) { console.error('[AnalyseProjetPro] create', resp.status, body); setNotice(body?.error || "Impossible de lancer l'analyse."); return; }
      localStorage.setItem(STORAGE_KEY, body.jobId);
      clearProjectAnalysisSelection(SELECTION_KEY_PRO).catch(err => console.error(err));
      setJob({ id: body.jobId, status: body.status ?? 'queued', current_step: 'doc:0', progress: 0, step_results: {} });
    } finally { setStarting(false); }
  };

  const reset = () => { localStorage.removeItem(STORAGE_KEY); setJob(null); setFiles([]); clearProjectAnalysisSelection(SELECTION_KEY_PRO).catch(err => console.error(err)); setNotice(null); refetchPast(); };

  const sr = job?.step_results || {};
  const ql = sr['quote_lines'];
  const qlData: any = ql?.data ?? null;
  const report: string | undefined = sr['global_analysis']?.data?.reportText;
  const running = job?.status === 'queued' || job?.status === 'running';
  const progress = Math.max(0, Math.min(100, Number(job?.progress ?? 0)));

  return (
    <div className="min-h-screen bg-white text-black p-4 pb-40 max-w-xl mx-auto space-y-6 text-base" lang="fr" dir="ltr">
      <h1 className="text-2xl font-bold">Analyser mon projet</h1>
      {job && !running && <button className={btn} onClick={reset}>Nouvelle analyse</button>}

      {!job && (
        <section className="space-y-3">
          <input type="file" multiple disabled={!restored || files.length >= MAX_DOCS} onChange={onPick} className="block w-full text-base bg-white text-black" aria-label="Choisir les documents" />
          <ul className="space-y-1">
            {files.map((f, i) => (
              <li key={i} className="flex items-center justify-between gap-2 border-b py-2">
                <span className="break-all">{f.file.name}</span>
                <button className={btn} onClick={() => { const next = files.filter((_, j) => j !== i); setFiles(next); persist(next); }}>Retirer</button>
              </li>
            ))}
          </ul>
          <p className="font-medium">{files.length} / {MAX_DOCS}</p>
          <button className={btnMain} disabled={starting || !files.length} onClick={start}>{starting ? 'Préparation…' : "Lancer l'analyse"}</button>
        </section>
      )}
      {notice && <p>{notice}</p>}

      {job && running && (
        <section className="space-y-2">
          <p className="font-semibold">{stepLabel(job.current_step)}</p>
          <div className="h-3 w-full rounded-full bg-neutral-200 overflow-hidden" role="progressbar" aria-valuemin={0} aria-valuemax={100} aria-valuenow={progress}>
            <div className="h-full bg-black transition-all" style={{ width: `${progress}%` }} />
          </div>
          <p>{progress} %</p>
        </section>
      )}

      {job?.status === 'completed' && (
        <>
          {qlData && <QuoteLinesBlock data={qlData} />}
          {ql?.status === 'completed' && <ClientMessageBlock data={qlData} />}
          {report && (
            <section className="space-y-2">
              <h2 className="text-xl font-semibold">Rapport d'analyse</h2>
              <button className={btn} onClick={() => copy(report)}>Copier</button>
              <div className="prose max-w-none text-black overflow-x-auto"><ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown></div>
            </section>
          )}
        </>
      )}

      {job?.status === 'failed' && (
        <section className="space-y-2">
          <p className="text-lg font-semibold">L'analyse a échoué</p>
          {job.error_message && <p>{job.error_message}</p>}
        </section>
      )}

      {job && !running && <button className={btn} onClick={reset}>Nouvelle analyse</button>}

      <section className="space-y-3">
        <h2 className="text-xl font-semibold">Mes analyses passées</h2>
        {pastLoading && <p>Chargement…</p>}
        {past && past.length === 0 && <p>Aucune analyse pour le moment</p>}
        {past && past.map(p => (
          <div key={p.id} className="rounded-lg border border-neutral-300 p-3 space-y-2">
            <p className="font-medium">{new Date(p.created_at).toLocaleString('fr-FR', { dateStyle: 'long', timeStyle: 'short' })}</p>
            {pastFileNames(p.documents).map((n, i) => <p key={i} className="break-all">{n}</p>)}
            <p className="font-semibold">{pastStatusLabel(p.status)}</p>
            <button className={btn} onClick={() => openPast(p.id)}>Ouvrir</button>
          </div>
        ))}
      </section>
    </div>
  );
}

const QL_STATUS_LABEL: Record<string, string> = { ecrite: 'Écrite', a_preciser: 'À préciser', a_verifier: 'À vérifier', d_apres_dessin: "D'après dessin" };
const QL_SUPPLY_LABEL: Record<string, string> = { fourniture: 'Fourniture', pose: 'Pose', fourniture_et_pose: 'Fourniture et pose', fourni_par_la_cliente: 'Fourni par la cliente' };
const QL_LOTS = ['Dépose', 'Création et cloisons', 'Agrandissement', 'Menuiseries et portes', 'Enduits, peintures et finitions', 'Sols', 'Électricité', 'Plomberie', 'Autres prestations'];

function QuoteLinesBlock({ data }: { data: any }) {
  const lines: any[] = Array.isArray(data.lines) ? data.lines : [];
  const lots = [...QL_LOTS.filter(l => lines.some(x => x.lot === l)), ...[...new Set(lines.map(x => x.lot))].filter(l => !QL_LOTS.includes(l))];
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Lignes du devis</h2>
      {lots.map(lot => (
        <div key={lot} className="space-y-2">
          <h3 className="text-lg font-semibold">{lot}</h3>
          {lines.filter(l => l.lot === lot).map((l, i) => {
            const alert = l.status === 'a_verifier';
            return (
              <div key={i} className={`rounded-lg p-3 border space-y-1 ${alert ? 'border-orange-500 bg-orange-50' : 'border-neutral-300'}`}>
                <p className="font-medium">{l.designation_fr}</p>
                <p>{l.quantity === null || l.quantity === undefined ? 'à préciser' : `${String(l.quantity).replace('.', ',')}${l.unit ? ` ${l.unit}` : ''}`}</p>
                <p><span className={`inline-block rounded-full border px-2 py-0.5 text-sm font-semibold ${alert ? 'border-orange-600 text-orange-800' : 'border-neutral-400'}`}>{QL_STATUS_LABEL[l.status] ?? l.status}</span></p>
                {l.supply && <p>{QL_SUPPLY_LABEL[l.supply] ?? l.supply}</p>}
                {l.note && <p>Note : {l.note}</p>}
              </div>
            );
          })}
        </div>
      ))}
    </section>
  );
}

function ClientMessageBlock({ data }: { data: any }) {
  const message = buildClientMessage(data);
  const pointsWithoutQuestion = getPointsWithoutClientQuestion(data);
  const [text, setText] = useState(message ?? '');
  const [copied, setCopied] = useState(false);
  useEffect(() => { setText(message ?? ''); setCopied(false); }, [message]);
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Message au client</h2>
      {message === null ? <p>Aucune question à poser au client</p> : (<>
        <textarea className="w-full min-h-[320px] rounded-lg border border-neutral-300 p-3 text-base text-black bg-white" value={text} onChange={e => { setText(e.target.value); setCopied(false); }} />
        <div className="flex items-center gap-3">
          <button className={btn} onClick={() => { copy(text); setCopied(true); }}>Copier le message</button>
          {copied && <span>Message copié</span>}
        </div>
      </>)}
      {pointsWithoutQuestion.length > 0 && (
        <div className="space-y-1">
          <h3 className="text-lg font-semibold">À vérifier par vous (non envoyé à la cliente)</h3>
          <ul className="list-disc pl-5">{pointsWithoutQuestion.map((p, i) => <li key={i}>{p.text}</li>)}</ul>
        </div>
      )}
    </section>
  );
}
