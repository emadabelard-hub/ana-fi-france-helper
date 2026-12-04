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