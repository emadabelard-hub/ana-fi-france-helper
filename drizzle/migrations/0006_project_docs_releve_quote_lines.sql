CREATE OR REPLACE FUNCTION public.analysis_next_step(_payload jsonb, _results jsonb)
 RETURNS text
 LANGUAGE plpgsql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
DECLARE i integer; n integer;
BEGIN
  IF _payload->>'kind' = 'project_docs_facts' THEN
    n := jsonb_array_length(COALESCE(_payload->'documents', '[]'::jsonb));
    IF n > 0 THEN FOR i IN 0..n-1 LOOP
      IF NOT (_results ? ('doc:' || i)) THEN RETURN 'doc:' || i; END IF;
    END LOOP; END IF;
    IF NOT (_results ? 'dossier') THEN RETURN 'dossier'; END IF;
    IF NOT (_results ? 'global_analysis') THEN RETURN 'global_analysis'; END IF;
  ELSIF _payload->>'kind' = 'project_docs_releve' THEN
    n := jsonb_array_length(COALESCE(_payload->'documents', '[]'::jsonb));
    IF n > 0 THEN FOR i IN 0..n-1 LOOP
      IF NOT (_results ? ('doc:' || i)) THEN RETURN 'doc:' || i; END IF;
    END LOOP; END IF;
    IF NOT (_results ? 'global_analysis') THEN
      FOR i IN 0..n-1 LOOP
        IF (_results->('doc:' || i)->>'status') = 'failed' THEN
          RETURN 'doc:' || i;
        END IF;
      END LOOP;
      RETURN 'global_analysis';
    END IF;
    IF NOT (_results ? 'quote_lines') THEN RETURN 'quote_lines'; END IF;
  ELSIF _payload->>'kind' = 'docx_quote_batch' THEN
    IF NOT (_results ? 'prepare') THEN RETURN 'prepare'; END IF;
    n := COALESCE((_payload->'plan'->>'batchCount')::integer,
      ceil(jsonb_array_length(COALESCE(_payload->'sourceRows', '[]'::jsonb)) / 50.0)::integer);
    IF n > 0 THEN FOR i IN 0..n-1 LOOP
      IF NOT (_results ? ('extract:' || i)) THEN RETURN 'extract:' || i; END IF;
    END LOOP; END IF;
    IF NOT (_results ? 'merge') THEN RETURN 'merge'; END IF;
  ELSE
    IF NOT (_results ? 'prepare') THEN RETURN 'prepare'; END IF;
    IF NOT (_results ? 'ai_test') THEN RETURN 'ai_test'; END IF;
  END IF;
  IF NOT (_results ? 'final') THEN RETURN 'finalize'; END IF;
  RETURN 'completed';
END; $function$;

CREATE OR REPLACE FUNCTION public.analysis_step_limit(_kind text, _step text)
 RETURNS integer
 LANGUAGE sql
 IMMUTABLE
 SET search_path TO 'public'
AS $function$
  SELECT CASE
    WHEN _kind = 'project_docs_releve' AND _step = 'quote_lines' THEN 2
    WHEN _kind = 'project_docs_releve' THEN 1
    WHEN _kind = 'project_docs_facts' AND _step LIKE 'doc:%' THEN 2
    ELSE 3
  END;
$function$;

CREATE OR REPLACE FUNCTION public.resume_analysis_job(_job_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _job public.btp_analysis_jobs%ROWTYPE;
  _step text;
  _archive_step text;
  _reopened_documents text[] := ARRAY[]::text[];
  _results jsonb;
  _payload jsonb;
  _resume_number integer;
  _global_attempts integer;
  _global_limit integer;
  _global_completed boolean;
  _quote_reopen boolean := false;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  SELECT * INTO _job
    FROM public.btp_analysis_jobs
   WHERE id = _job_id
     AND user_id = _uid
     AND status = 'failed'
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  _resume_number := COALESCE((_job.payload->>'manual_resumes')::integer, 0);
  IF _resume_number >= 2 THEN
    RAISE EXCEPTION 'MANUAL_RESUME_LIMIT_REACHED: Limite de deux reprises manuelles atteinte pour ce job.';
  END IF;
  _resume_number := _resume_number + 1;

  _results := COALESCE(_job.step_results, '{}'::jsonb);
  _payload := COALESCE(_job.payload, '{}'::jsonb);

  FOR _step IN
    SELECT entry.key
      FROM jsonb_each(_results) AS entry(key, value)
     WHERE entry.key ~ '^doc:[0-9]+$'
       AND entry.value->>'status' = 'failed'
     ORDER BY entry.key
  LOOP
    _results := _results - _step;
    _reopened_documents := array_append(_reopened_documents, _step);
  END LOOP;

  IF cardinality(_reopened_documents) > 0 THEN
    _results := _results - 'dossier';
  END IF;

  _global_completed := COALESCE(_results->'global_analysis'->'data'->>'status', '') = 'completed';
  IF _results ? 'global_analysis' AND NOT _global_completed THEN
    _results := _results - 'global_analysis';
  END IF;

  -- project_docs_releve : quote_lines rouverte si échouée, supprimée si un document est rouvert.
  IF _payload->>'kind' = 'project_docs_releve' THEN
    IF cardinality(_reopened_documents) > 0
       OR (_results ? 'quote_lines'
           AND COALESCE(_results->'quote_lines'->'data'->>'status', '') <> 'completed') THEN
      _quote_reopen := true;
      _results := _results - 'quote_lines';
    END IF;
  END IF;

  FOREACH _step IN ARRAY _reopened_documents LOOP
    _archive_step := _step || '#archive' || _resume_number;

    UPDATE public.btp_analysis_attempts
       SET step = _archive_step
     WHERE job_id = _job_id
       AND step = _step;

    UPDATE public.btp_analysis_calls
       SET step = _archive_step
     WHERE job_id = _job_id
       AND step = _step;

    _payload := jsonb_set(
      _payload,
      '{recovery_by_step}',
      COALESCE(_payload->'recovery_by_step', '{}'::jsonb) - _step,
      true
    );
  END LOOP;

  _global_limit := public.analysis_step_limit(_job.payload->>'kind', 'global_analysis');
  SELECT GREATEST(
           COALESCE(max(attempt_number), 0),
           COALESCE((_payload->'recovery_by_step'->>'global_analysis')::integer, 0)
         )
    INTO _global_attempts
    FROM public.btp_analysis_attempts
   WHERE job_id = _job_id
     AND step = 'global_analysis';

  IF NOT _global_completed AND _global_attempts >= _global_limit THEN
    _archive_step := 'global_analysis#archive' || _resume_number;

    UPDATE public.btp_analysis_attempts
       SET step = _archive_step
     WHERE job_id = _job_id
       AND step = 'global_analysis';

    UPDATE public.btp_analysis_calls
       SET step = _archive_step
     WHERE job_id = _job_id
       AND step = 'global_analysis';

    _payload := jsonb_set(
      _payload,
      '{recovery_by_step}',
      COALESCE(_payload->'recovery_by_step', '{}'::jsonb) - 'global_analysis',
      true
    );
  END IF;

  IF _quote_reopen THEN
    _archive_step := 'quote_lines#archive' || _resume_number;

    UPDATE public.btp_analysis_attempts
       SET step = _archive_step
     WHERE job_id = _job_id
       AND step = 'quote_lines';

    UPDATE public.btp_analysis_calls
       SET step = _archive_step
     WHERE job_id = _job_id
       AND step = 'quote_lines';

    _payload := jsonb_set(
      _payload,
      '{recovery_by_step}',
      COALESCE(_payload->'recovery_by_step', '{}'::jsonb) - 'quote_lines',
      true
    );
  END IF;

  UPDATE public.btp_analysis_jobs
     SET status = 'queued',
         attempts = 0,
         step_results = _results,
         updated_at = now(),
         payload = (jsonb_set(_payload, '{manual_resumes}', to_jsonb(_resume_number), true))
           - 'lease_owner' - 'lease_started_at' - 'next_retry_at'
   WHERE id = _job_id;

  RETURN true;
END;
$function$;