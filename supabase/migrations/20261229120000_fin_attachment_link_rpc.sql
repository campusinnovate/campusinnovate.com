-- Allow a finance requester/finance role to register a receipt URL through RPC.
-- This keeps attachment metadata writes behind finance access checks.
SET search_path = finance_pilot_dev, public;

CREATE OR REPLACE FUNCTION fin_attach_realization_link(
  p_request_id int,
  p_url text,
  p_file_name text DEFAULT NULL
) RETURNS jsonb
LANGUAGE plpgsql SECURITY DEFINER SET search_path = finance_pilot_dev, public AS $$
DECLARE v_id int;
BEGIN
  IF COALESCE(trim(p_url),'') !~* '^https?://' THEN
    RAISE EXCEPTION 'Lampiran nota harus berupa tautan HTTP/HTTPS';
  END IF;
  IF NOT (
    fin_can('input')
    OR (fin_can('request') AND EXISTS (
      SELECT 1 FROM fin_requests
      WHERE id = p_request_id AND requested_by = fin_current_membership()
    ))
  ) THEN
    RAISE EXCEPTION 'Akses ditolak: hanya pemohon atau finance yang boleh melampirkan nota'
      USING ERRCODE = '42501';
  END IF;

  INSERT INTO fin_attachments(entity_type, entity_id, storage, path_or_url, file_name, uploaded_by)
  VALUES ('realization', p_request_id::text, 'link', trim(p_url), NULLIF(trim(p_file_name),''), fin_current_membership())
  ON CONFLICT (entity_type, entity_id, path_or_url)
  DO UPDATE SET file_name = COALESCE(EXCLUDED.file_name, fin_attachments.file_name)
  RETURNING id INTO v_id;

  RETURN jsonb_build_object('ok', true, 'attachment_id', v_id, 'next_steps',
    jsonb_build_array(fin_step('pemohon', 'Tautan nota tercatat pada realisasi pengajuan')));
END $$;

REVOKE ALL ON FUNCTION fin_attach_realization_link(int, text, text) FROM PUBLIC, anon;
GRANT EXECUTE ON FUNCTION fin_attach_realization_link(int, text, text) TO authenticated;
