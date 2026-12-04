CREATE OR REPLACE FUNCTION public.analysis_step_limit(_kind text, _step text)
RETURNS integer LANGUAGE sql IMMUTABLE SET search_path = public AS $$
  SELECT CASE
    WHEN _kind = 'project_docs_releve' THEN 1
    WHEN _kind = 'project_docs_facts' AND _step LIKE 'doc:%' THEN 2
    ELSE 3
  END;
$$;

CREATE OR REPLACE FUNCTION public.analysis_next_step(_payload jsonb, _results jsonb)
RETURNS text LANGUAGE plpgsql IMMUTABLE SET search_path = public AS $$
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
END; $$;

REVOKE ALL ON FUNCTION public.analysis_step_limit(text, text) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analysis_step_limit(text, text) TO service_role;
REVOKE ALL ON FUNCTION public.analysis_next_step(jsonb, jsonb) FROM PUBLIC, anon, authenticated;
GRANT EXECUTE ON FUNCTION public.analysis_next_step(jsonb, jsonb) TO service_role;