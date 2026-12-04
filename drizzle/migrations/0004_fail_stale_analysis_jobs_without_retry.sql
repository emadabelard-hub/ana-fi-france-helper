CREATE OR REPLACE FUNCTION public.requeue_stale_analysis_jobs()
RETURNS integer
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  total integer := 0;
BEGIN
  UPDATE public.btp_analysis_jobs
     SET status = 'failed',
         error_message = 'Analyse interrompue — vous pouvez la reprendre',
         updated_at = now(),
         payload = COALESCE(payload, '{}'::jsonb) - 'lease_owner' - 'lease_started_at'
   WHERE status = 'running'
     AND updated_at < now() - interval '3 minutes';

  GET DIAGNOSTICS total = ROW_COUNT;
  RETURN total;
END;
$$;