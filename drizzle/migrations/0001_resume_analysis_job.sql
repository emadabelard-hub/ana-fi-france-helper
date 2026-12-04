CREATE OR REPLACE FUNCTION public.resume_analysis_job(_job_id uuid)
RETURNS boolean
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  _uid uuid := auth.uid();
BEGIN
  IF _uid IS NULL THEN RAISE EXCEPTION 'AUTH_REQUIRED'; END IF;

  -- step_results n'est jamais modifié ici. Le cron existant reprend les jobs 'queued'.
  UPDATE public.btp_analysis_jobs
     SET status = 'queued',
         attempts = 0,
         updated_at = now(),
         payload = COALESCE(payload, '{}'::jsonb) - 'lease_owner' - 'lease_started_at' - 'next_retry_at'
   WHERE id = _job_id
     AND user_id = _uid
     AND status = 'failed';
  RETURN FOUND;
END;
$$;

REVOKE ALL ON FUNCTION public.resume_analysis_job(uuid) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION public.resume_analysis_job(uuid) TO authenticated, service_role;