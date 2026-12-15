CREATE OR REPLACE FUNCTION public.rerun_quote_lines(_job_id uuid)
 RETURNS boolean
 LANGUAGE plpgsql
 SECURITY DEFINER
 SET search_path TO 'public'
AS $function$
DECLARE
  _uid uuid := auth.uid();
  _job public.btp_analysis_jobs%ROWTYPE;
  _results jsonb;
  _payload jsonb;
  _archive_number integer;
  _archive_step text;
BEGIN
  IF _uid IS NULL THEN
    RAISE EXCEPTION 'AUTH_REQUIRED';
  END IF;

  SELECT * INTO _job
    FROM public.btp_analysis_jobs
   WHERE id = _job_id
     AND user_id = _uid
     AND payload->>'kind' = 'project_docs_releve'
     AND status IN ('completed', 'failed')
   FOR UPDATE;

  IF NOT FOUND THEN
    RETURN false;
  END IF;

  _results := COALESCE(_job.step_results, '{}'::jsonb);
  _payload := COALESCE(_job.payload, '{}'::jsonb);

  -- Relance interdite tant que l'analyse globale n'a pas abouti.
  IF COALESCE(_results->'global_analysis'->'data'->>'status', '') <> 'completed' THEN
    RETURN false;
  END IF;

  -- Numéro d'archive suivant : au-dessus de tout suffixe quote_lines#archive<N> déjà utilisé
  -- (résultats archivés, tentatives et appels, y compris ceux de resume_analysis_job).
  SELECT COALESCE(max(substring(used.step from '^quote_lines#archive([0-9]+)$')::integer), 0) + 1
    INTO _archive_number
    FROM (
      SELECT jsonb_object_keys(_results) AS step
      UNION ALL
      SELECT step FROM public.btp_analysis_attempts WHERE job_id = _job_id
      UNION ALL
      SELECT step FROM public.btp_analysis_calls WHERE job_id = _job_id
    ) AS used
   WHERE used.step ~ '^quote_lines#archive[0-9]+$';

  _archive_step := 'quote_lines#archive' || _archive_number;

  -- Ancien résultat conservé pour comparaison, puis étape rouverte.
  IF _results ? 'quote_lines' THEN
    _results := _results || jsonb_build_object(_archive_step, _results->'quote_lines');
  END IF;
  _results := _results - 'quote_lines' - 'final';

  -- Tentatives et appels archivés : la limite de tentatives repart de zéro.
  UPDATE public.btp_analysis_attempts
     SET step = _archive_step
   WHERE job_id = _job_id
     AND step = 'quote_lines';

  UPDATE public.btp_analysis_calls
     SET step = _archive_step
   WHERE job_id = _job_id
     AND step = 'quote_lines';

  UPDATE public.btp_analysis_attempts
     SET step = 'finalize#archive' || _archive_number
   WHERE job_id = _job_id
     AND step = 'finalize';

  UPDATE public.btp_analysis_calls
     SET step = 'finalize#archive' || _archive_number
   WHERE job_id = _job_id
     AND step = 'finalize';

  IF _payload ? 'recovery_by_step' THEN
    _payload := jsonb_set(
      _payload,
      '{recovery_by_step}',
      COALESCE(_payload->'recovery_by_step', '{}'::jsonb) - 'quote_lines',
      true
    );
  END IF;

  -- manual_resumes n'est pas modifié.
  UPDATE public.btp_analysis_jobs
     SET status = 'queued',
         current_step = 'quote_lines',
         progress = 95,
         attempts = 0,
         error_message = NULL,
         step_results = _results,
         updated_at = now(),
         payload = _payload
           - 'lease_owner' - 'lease_started_at' - 'next_retry_at'
           - 'failure_code' - 'failed_step'
   WHERE id = _job_id;

  RETURN true;
END;
$function$;

REVOKE ALL ON FUNCTION public.rerun_quote_lines(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.rerun_quote_lines(uuid) TO authenticated, service_role;

-- Déblocage ponctuel de la tâche 176c3b2b-ed85-4804-85cb-a67baa561d36 uniquement.
UPDATE public.btp_analysis_attempts
   SET step = 'finalize#archive_manual1'
 WHERE job_id = '176c3b2b-ed85-4804-85cb-a67baa561d36'
   AND step = 'finalize';

UPDATE public.btp_analysis_calls
   SET step = 'finalize#archive_manual1'
 WHERE job_id = '176c3b2b-ed85-4804-85cb-a67baa561d36'
   AND step = 'finalize';