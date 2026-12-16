import { useEffect, useState } from 'react';
import { loadProjectAnalysisSelection, saveProjectAnalysisSelection, clearProjectAnalysisSelection } from '@/lib/projectAnalysisSelectionStorage';

const SELECTION_KEY_TEST = 'project_docs_releve_test';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { supabase } from '@/integrations/supabase/client';
import { useAuth } from '@/hooks/useAuth';
import { toServerDoc } from '@/pages/ProjectAnalysisPage';
import { buildClientMessage, getPointsWithoutClientQuestion } from '@/lib/btpClientMessage';

// Page de test cachée « Analyse complète » (kind = project_docs_releve), réservée à l'administrateur.

const MAX_DOCS = 8;
const STORAGE_KEY = 'anafypro_analyse_complete_test_job';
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

const num = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
const copy = (text: string) => { navigator.clipboard.writeText(text).catch(e => console.error('[AnalyseComplete] copie', e)); };

const btn = 'rounded-lg px-4 py-2 text-base font-medium border border-neutral-300 bg-white text-black disabled:opacity-50';
const btnMain = 'rounded-lg px-4 py-2 text-base font-semibold bg-black text-white disabled:opacity-50';

export default function AnalyseCompleteTestPage() {
  const { user, isLoading } = useAuth();
  const [admin, setAdmin] = useState<boolean | null>(null);
  const [files, setFiles] = useState<{ file: File; kind: Kind }[]>([]);
  const [job, setJob] = useState<Job | null>(null);
  const [starting, setStarting] = useState(false);
  const [resuming, setResuming] = useState(false);
  const [rerunning, setRerunning] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);
  const [restored, setRestored] = useState(false);
  const [jobIdInput, setJobIdInput] = useState('');
  const [reopening, setReopening] = useState(false);
  const [reopenError, setReopenError] = useState<string | null>(null);

  useEffect(() => {
    loadProjectAnalysisSelection(SELECTION_KEY_TEST)
      .then(docs => setFiles(prev => prev.length ? prev : docs.map(d => ({ file: d.file, kind: d.kind as Kind }))))
      .catch(err => console.error('[AnalyseComplete] restore', err))
      .finally(() => setRestored(true));
  }, []);

  const persist = (list: { file: File; kind: Kind }[]) => {
    saveProjectAnalysisSelection(list.map((f, i) => ({ id: `${i}-${f.file.name}-${f.file.size}-${f.file.lastModified}`, file: f.file, kind: f.kind as any })), SELECTION_KEY_TEST)
      .catch(err => console.error('[AnalyseComplete] save', err));
  };

  useEffect(() => {
    if (isLoading) return;
    if (!user || user.is_anonymous) { setAdmin(false); return; }
    supabase.rpc('is_admin', { _user_id: user.id }).then(({ data, error }) => {
      if (error) console.error('[AnalyseComplete] is_admin', error.message);
      setAdmin(data === true);
    });
  }, [user, isLoading]);

  useEffect(() => {
    if (!admin || !user) return;
    const saved = sessionStorage.getItem(STORAGE_KEY) || localStorage.getItem(STORAGE_KEY);
    if (!saved) return;
    supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', saved).eq('user_id', user.id).maybeSingle()
      .then(({ data }) => {
        if (data) {
          setJob(data as Job);
          sessionStorage.setItem(STORAGE_KEY, data.id);
          localStorage.setItem(STORAGE_KEY, data.id);
        }
      });
  }, [admin, user]);

  useEffect(() => {
    if (!job || (job.status !== 'queued' && job.status !== 'running')) return;
    const timer = setInterval(async () => {
      const { data, error } = await supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', job.id).maybeSingle();
      if (error) { console.error('[AnalyseComplete] poll', error.message); return; }
      if (data) setJob(data as Job);
    }, 3000);
    return () => clearInterval(timer);
  }, [job?.id, job?.status]);

  if (isLoading || admin === null) return <div className="p-6 text-base text-black">Chargement…</div>;
  if (!admin) return (
    <div className="p-6 space-y-4 text-black" lang="fr" dir="ltr">
      <p className="text-lg font-semibold">Accès réservé</p>
      <div className="flex flex-wrap gap-3">
        {!user && <a href="/login" className={btnMain}>Se connecter</a>}
        <a href="/admin" className={btn}>Panneau d'administration</a>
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
      if (!token) { setNotice('Session absente.'); return; }
      const resp = await fetch(`${import.meta.env.VITE_SUPABASE_URL}/functions/v1/btp-analysis-job?mode=create`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
        body: JSON.stringify({ mode: 'create', kind: 'project_docs_releve', language: 'fr', documents }),
      });
      const body = await resp.json().catch(() => null);
      if (!resp.ok || !body?.jobId) { console.error('[AnalyseComplete] create', resp.status, body); setNotice(body?.error || 'Création du job impossible.'); return; }
      sessionStorage.setItem(STORAGE_KEY, body.jobId);
      localStorage.setItem(STORAGE_KEY, body.jobId);
      clearProjectAnalysisSelection(SELECTION_KEY_TEST).catch(err => console.error(err));
      setJob({ id: body.jobId, status: body.status ?? 'queued', current_step: 'doc:0', progress: 0, step_results: {} });
    } finally { setStarting(false); }
  };

  const reopenJob = async () => {
    if (!user || reopening) return;
    const id = jobIdInput.trim();
    if (!/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(id)) {
      setReopenError('Identifiant de job invalide.');
      return;
    }
    setReopening(true); setReopenError(null);
    try {
      const { data, error } = await supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', id).eq('user_id', user.id).maybeSingle();
      if (error || !data) { setReopenError('Job introuvable ou inaccessible.'); return; }
      sessionStorage.setItem(STORAGE_KEY, data.id);
      localStorage.setItem(STORAGE_KEY, data.id);
      setJob(data as Job);
    } finally { setReopening(false); }
  };

  const reset = () => { sessionStorage.removeItem(STORAGE_KEY); localStorage.removeItem(STORAGE_KEY); setJob(null); setFiles([]); clearProjectAnalysisSelection(SELECTION_KEY_TEST).catch(err => console.error(err)); setResuming(false); setNotice(null); };

  const resume = async () => {
    if (!job || resuming) return;
    setResuming(true);
    const { error } = await supabase.rpc('resume_analysis_job' as any, { _job_id: job.id });
    if (error) { console.error('[AnalyseComplete] reprise', error.message); setNotice(error.message); return; }
    const { data } = await supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', job.id).maybeSingle();
    if (data) setJob(data as Job);
    setResuming(false);
  };

  const rerunQuoteLines = async () => {
    if (!job || rerunning) return;
    setRerunning(true); setNotice(null);
    try {
      const { data: ok, error } = await supabase.rpc('rerun_quote_lines' as any, { _job_id: job.id });
      if (error) { console.error('[AnalyseComplete] relance lignes de devis', error.message); setNotice(error.message); return; }
      if (ok !== true) { setNotice('Relance des lignes de devis refusée pour ce job.'); return; }
      const { data } = await supabase.from('btp_analysis_jobs').select(JOB_FIELDS).eq('id', job.id).maybeSingle();
      if (data) setJob(data as Job);
    } finally { setRerunning(false); }
  };

  const sr = job?.step_results || {};
  const docKeys = Object.keys(sr).filter(k => /^doc:\d+$/.test(k)).sort((a, b) => Number(a.slice(4)) - Number(b.slice(4)));
  const ga = sr['global_analysis'];
  const gaData = ga?.data ?? {};
  const ql = sr['quote_lines'];
  const qlData: any = ql?.data ?? null;
  const inTok = docKeys.reduce((t, k) => t + num(sr[k]?.input_tokens), 0) + num(gaData.input_tokens) + num(qlData?.input_tokens);
  const outTok = docKeys.reduce((t, k) => t + num(sr[k]?.output_tokens), 0) + num(gaData.output_tokens) + num(qlData?.output_tokens);
  const cost = (inTok * 2) / 1_000_000 + (outTok * 10) / 1_000_000;
  const report: string | undefined = gaData.reportText;

  return (
    <div className="min-h-screen bg-white text-black p-4 pb-40 max-w-4xl mx-auto space-y-6 text-base" lang="fr" dir="ltr">
      <h1 className="text-2xl font-bold">Analyse complète (test)</h1>

      <section className="space-y-1">
        <div className="flex flex-wrap items-center gap-2">
          <input
            type="text"
            value={jobIdInput}
            onChange={e => { setJobIdInput(e.target.value); if (reopenError) setReopenError(null); }}
            placeholder="Identifiant du job"
            aria-label="Identifiant du job"
            className="w-full sm:w-80 rounded-lg border border-neutral-300 bg-white px-3 py-2 text-base text-black"
          />
          <button className={btn} disabled={reopening} onClick={reopenJob}>{reopening ? 'Chargement…' : 'Rouvrir ce job'}</button>
        </div>
        {reopenError && <p className="text-sm text-neutral-700">{reopenError}</p>}
      </section>

      {!job && (
        <section className="space-y-3">
          <input type="file" multiple disabled={!restored} onChange={onPick} className="block" />
          <ul className="space-y-1">
            {files.map((f, i) => (
              <li key={i} className="flex justify-between gap-2 border-b py-1">
                <span className="break-all">{f.file.name}</span>
                <button className={btn} onClick={() => { const next = files.filter((_, j) => j !== i); setFiles(next); persist(next); }}>Retirer</button>
              </li>
            ))}
          </ul>
          <p className="text-neutral-700">{files.length} / {MAX_DOCS} fichiers</p>
          <button className={btnMain} disabled={starting || !files.length} onClick={start}>{starting ? 'Préparation…' : "Lancer l'analyse complète"}</button>
        </section>
      )}
      {notice && <p className="text-neutral-800">{notice}</p>}

      {job && (
        <>
          <section className="space-y-2">
            <h2 className="text-xl font-semibold">Progression</h2>
            <p>Job : {job.id} — statut : <strong>{job.status}</strong> — étape : {job.current_step ?? '—'} — {job.progress ?? 0} %</p>
            <div className="overflow-x-auto">
              <table className="w-full text-sm border-collapse">
                <thead><tr className="border-b text-left">
                  <th className="p-1">Étape</th><th className="p-1">Statut</th><th className="p-1">Faits</th><th className="p-1">ILLISIBLE</th>
                  <th className="p-1">count_mismatch</th><th className="p-1">Tokens entrée</th><th className="p-1">Tokens sortie</th>
                </tr></thead>
                <tbody>
                  {docKeys.map(k => { const r = sr[k] || {}; return (
                    <tr key={k} className="border-b">
                      <td className="p-1">{k}</td><td className="p-1">{r.status ?? '—'}{r.failure_code ? ` (${r.failure_code})` : ''}</td>
                      <td className="p-1">{r.factsCount ?? '—'}</td><td className="p-1">{r.illisibleCount ?? '—'}</td>
                      <td className="p-1">{r.count_mismatch === undefined ? '—' : r.count_mismatch ? 'oui' : 'non'}</td>
                      <td className="p-1">{r.input_tokens ?? '—'}</td><td className="p-1">{r.output_tokens ?? '—'}</td>
                    </tr>); })}
                  <tr className="border-b font-medium">
                    <td className="p-1">global_analysis</td><td className="p-1">{ga?.status ?? '—'}</td><td className="p-1">—</td><td className="p-1">—</td><td className="p-1">—</td>
                    <td className="p-1">{gaData.input_tokens ?? '—'}</td><td className="p-1">{gaData.output_tokens ?? '—'}</td>
                  </tr>
                  <tr className="border-b font-medium">
                    <td className="p-1">quote_lines</td><td className="p-1">{ql?.status ?? '—'}{ql?.failure_code ? ` (${ql.failure_code})` : ''}</td><td className="p-1">—</td><td className="p-1">—</td><td className="p-1">—</td>
                    <td className="p-1">{qlData?.input_tokens ?? '—'}</td><td className="p-1">{qlData?.output_tokens ?? '—'}</td>
                  </tr>
                </tbody>
              </table>
            </div>
            <p>Coût estimé : <strong>{cost.toFixed(4).replace('.', ',')} $</strong> (estimation — {inTok} tokens d'entrée × 2 $/M + {outTok} tokens de sortie × 10 $/M)</p>
          </section>

          <section className="space-y-2">
            <h2 className="text-xl font-semibold">Contrôle du relevé</h2>
            {docKeys.map(k => { const t: string | undefined = sr[k]?.releveText; return (
              <details key={k} className="border rounded-lg p-2">
                <summary className="cursor-pointer font-medium">{k} — {sr[k]?.status ?? '—'}</summary>
                {t ? (<>
                  <button className={`${btn} my-2`} onClick={() => copy(t)}>Copier</button>
                  <pre className="whitespace-pre-wrap text-sm font-mono">{t}</pre>
                </>) : <p className="text-neutral-700">Aucun relevé disponible.</p>}
              </details>); })}
          </section>

          {qlData && <QuoteLinesSection data={qlData} failureCode={ql?.failure_code ?? (qlData.status === 'failed' ? qlData.failure_code : null)} onCopy={copy} />}
          {ql?.status === 'completed' && <ClientMessageSection data={qlData} />}

          {report && (
            <section className="space-y-2">
              <h2 className="text-xl font-semibold">Rapport final</h2>
              <button className={btn} onClick={() => copy(report)}>Copier</button>
              <div className="prose max-w-none text-black"><ReactMarkdown remarkPlugins={[remarkGfm]}>{report}</ReactMarkdown></div>
            </section>
          )}

          {job.status === 'failed' && (
            <section className="space-y-2">
              <p className="font-medium">{job.error_message || "L'analyse a échoué."}</p>
              <button className={btnMain} disabled={resuming} onClick={resume}>Reprendre l'analyse</button>
            </section>
          )}
          {(job.status === 'failed' || job.status === 'completed') && gaData.status === 'completed' && (
            <button className={btn} disabled={rerunning} onClick={rerunQuoteLines}>Relancer les lignes de devis</button>
          )}
          {(job.status === 'failed' || job.status === 'completed') && <button className={btn} onClick={reset}>Nouvelle analyse</button>}
        </>
      )}
    </div>
  );
}

const QL_STATUS_LABEL: Record<string, string> = { ecrite: 'Écrite', a_preciser: 'À préciser', a_verifier: 'À vérifier', d_apres_dessin: "D'après dessin" };
const QL_SUPPLY_LABEL: Record<string, string> = { fourniture: 'Fourniture', pose: 'Pose', fourniture_et_pose: 'Fourniture et pose', fourni_par_la_cliente: 'Fourni par la cliente' };
const QL_LOTS = ['Dépose', 'Création et cloisons', 'Agrandissement', 'Menuiseries et portes', 'Enduits, peintures et finitions', 'Sols', 'Électricité', 'Plomberie', 'Autres prestations'];

function QuoteLinesSection({ data, failureCode, onCopy }: { data: any; failureCode: string | null; onCopy: (t: string) => void }) {
  const lines: any[] = Array.isArray(data.lines) ? data.lines : [];
  const counts = data.counts ?? null;
  const diags: any[] = Array.isArray(data.diagnostics) ? data.diagnostics : [];
  const ignored: any[] = Array.isArray(data.ignored_facts) ? data.ignored_facts : [];
  const points: any[] = Array.isArray(data.points_to_confirm) ? data.points_to_confirm : [];
  const errors: string[] = Array.isArray(data.errors) ? data.errors : [];
  const lots = [...QL_LOTS.filter(l => lines.some(x => x.lot === l)), ...[...new Set(lines.map(x => x.lot))].filter(l => !QL_LOTS.includes(l))];
  const diagText = (d: any): string => {
    if (d.code === 'uncovered_facts') return `Faits non traités : ${(d.facts ?? []).join(', ')}`;
    if (d.code === 'unknown_fact_ids') return `Identifiants inconnus : ${(d.facts ?? []).join(', ')}`;
    if (d.code === 'quantity_not_in_facts') return `Quantité absente des faits (ligne ${Number(d.lineIndex) + 1}) : ${d.quantity}${d.unit ? ` ${d.unit}` : ''} — faits cités : ${(d.facts ?? []).join(', ')}`;
    return String(d.code ?? '');
  };
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Lignes de devis (test)</h2>
      {failureCode && (
        <div className="border border-red-600 rounded-lg p-2">
          <p className="font-medium">Échec de l'étape : {failureCode}</p>
          {failureCode === 'QUOTE_LINES_INVALID_JSON' && errors.length > 0 && (
            <ul className="list-disc pl-5">{errors.map((e, i) => <li key={i}>{e}</li>)}</ul>
          )}
        </div>
      )}
      {counts && (
        <div>
          <p>Total : <strong>{counts.total}</strong> lignes — sans quantité : <strong>{counts.withoutQuantity}</strong></p>
          <p>{Object.keys(QL_STATUS_LABEL).map(k => `${QL_STATUS_LABEL[k]} : ${counts.byStatus?.[k] ?? 0}`).join(' — ')}</p>
        </div>
      )}
      <button className="px-3 py-2 rounded-lg border border-black text-black bg-white" onClick={() => onCopy(JSON.stringify(data, null, 2))}>Copier le JSON</button>
      {lots.map(lot => (
        <div key={lot} className="space-y-2">
          <h3 className="text-lg font-semibold">{lot}</h3>
          {lines.filter(l => l.lot === lot).map((l, i) => {
            const alert = l.status === 'a_verifier';
            return (
              <div key={i} className={`rounded-lg p-3 border ${alert ? 'border-orange-500 bg-orange-50' : 'border-neutral-300'}`}>
                <p className="font-medium">{l.designation_fr}</p>
                <p>Quantité : {l.quantity === null || l.quantity === undefined ? 'à préciser' : `${String(l.quantity).replace('.', ',')}${l.unit ? ` ${l.unit}` : ''}`}</p>
                <p>Statut : <strong className={alert ? 'text-orange-800' : ''}>{QL_STATUS_LABEL[l.status] ?? l.status}</strong></p>
                {l.supply && <p>Fourniture / pose : {QL_SUPPLY_LABEL[l.supply] ?? l.supply}</p>}
                <p className="break-all">Faits sources : {(l.source_facts ?? []).join(', ')}</p>
                {l.note && <p>Note : {l.note}</p>}
              </div>
            );
          })}
        </div>
      ))}
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">Contrôles du code</h3>
        {diags.length === 0 ? <p>Aucune alerte</p> : <ul className="list-disc pl-5">{diags.map((d, i) => <li key={i} className="break-all">{diagText(d)}</li>)}</ul>}
      </div>
      <details className="border rounded-lg p-2">
        <summary className="cursor-pointer font-medium">Faits écartés ({ignored.length})</summary>
        <ul className="list-disc pl-5 mt-2">{ignored.map((g, i) => <li key={i} className="break-all">{g.reason} : {(g.facts ?? []).join(', ')}</li>)}</ul>
      </details>
      <div className="space-y-1">
        <h3 className="text-lg font-semibold">Points à confirmer</h3>
        {points.length === 0 ? <p>Aucun point</p> : <ul className="list-disc pl-5">{points.map((p, i) => <li key={i} className="break-all">{p.text}{(p.facts ?? []).length ? ` — faits : ${p.facts.join(', ')}` : ''}</li>)}</ul>}
      </div>
    </section>
  );
}

function ClientMessageSection({ data }: { data: any }) {
  const message = buildClientMessage(data);
  const pointsWithoutQuestion = getPointsWithoutClientQuestion(data);
  const [text, setText] = useState(message ?? '');
  const [copied, setCopied] = useState(false);
  useEffect(() => { setText(message ?? ''); setCopied(false); }, [message]);
  return (
    <section className="space-y-3">
      <h2 className="text-xl font-semibold">Message au client (test)</h2>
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
