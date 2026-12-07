-- ==============================================================================
-- ECTRON Document Control System (EDCS) v2 - Supabase Migration Script
-- STATUS: FOR REVIEW ONLY — DO NOT APPLY TO PRODUCTION SUPABASE YET
-- Timezone: Asia/Muscat (UTC+4)
-- Reuses existing ECTRON RBAC tables:
--   public.roles, public.permissions, public.role_permissions,
--   public.user_permissions, public.profiles
-- Reuses & evolves existing EDCS schema concepts:
--   public.edcs_documents, public.edcs_document_versions,
--   public.edcs_audit_trail, public.edcs_notification_logs
-- Adds:
--   public.edcs_document_attachments, public.edcs_import_batches
-- ==============================================================================

CREATE EXTENSION IF NOT EXISTS "pgcrypto";

-- ==============================================================================
-- 1. Granular EDCS Permissions (Reuse public.permissions & public.role_permissions)
-- ==============================================================================
INSERT INTO public.permissions (page_key, page_name) VALUES
  ('library_dashboard',    'EDCS - Documents Dashboard (View Only)'),
  ('library_create',       'EDCS - Add Single Document'),
  ('library_import',       'EDCS - Bulk Import (Excel & ZIP)'),
  ('library_registry',     'EDCS - Data Management (View)'),
  ('library_edit',         'EDCS - Edit Document Metadata'),
  ('library_renew',        'EDCS - Renew Document & Create Version'),
  ('library_soft_delete',  'EDCS - Move to Trash / Restore'),
  ('library_trash_view',   'EDCS - View Trash Archive'),
  ('library_hard_delete',  'EDCS - Permanent Delete (From Trash)'),
  ('library_archive_view', 'EDCS - Document Archive & Timeline'),
  ('library_admin',        'EDCS - Full Administration')
ON CONFLICT (page_key) DO UPDATE SET page_name = EXCLUDED.page_name;

-- Grant all EDCS permissions to Admin role by default
DO $$
DECLARE
  v_admin_role_id UUID;
BEGIN
  SELECT id INTO v_admin_role_id FROM public.roles WHERE name = 'Admin' LIMIT 1;
  IF v_admin_role_id IS NOT NULL THEN
    INSERT INTO public.role_permissions (role_id, permission_id)
    SELECT v_admin_role_id, p.id
    FROM public.permissions p
    WHERE p.page_key IN (
      'library_dashboard', 'library_create', 'library_import',
      'library_registry', 'library_edit', 'library_renew',
      'library_soft_delete', 'library_trash_view', 'library_hard_delete',
      'library_archive_view', 'library_admin'
    )
    ON CONFLICT DO NOTHING;
  END IF;
END $$;

-- ==============================================================================
-- 2. RBAC Permission Helper Function (Server & RLS Enforcement)
--    Matches ECTRON's exact rule:
--      1) Admin role -> TRUE
--      2) If user has rows in public.user_permissions -> check ONLY user_permissions
--      3) Else fallback to public.role_permissions for user's profile.role_id
--      4) 'library_admin' grants any 'library_%' permission
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.edcs_has_permission(p_perm_key TEXT)
RETURNS BOOLEAN
LANGUAGE plpgsql
STABLE
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_role_id UUID;
  v_role_name TEXT;
  v_has_custom BOOLEAN;
BEGIN
  IF v_uid IS NULL THEN
    RETURN FALSE;
  END IF;

  SELECT pr.role_id, r.name
  INTO v_role_id, v_role_name
  FROM public.profiles pr
  LEFT JOIN public.roles r ON r.id = pr.role_id
  WHERE pr.id = v_uid
    AND COALESCE(pr.is_active, TRUE) = TRUE;

  IF v_role_name = 'Admin' THEN
    RETURN TRUE;
  END IF;

  SELECT EXISTS (
    SELECT 1 FROM public.user_permissions up WHERE up.user_id = v_uid
  ) INTO v_has_custom;

  IF v_has_custom THEN
    RETURN EXISTS (
      SELECT 1
      FROM public.user_permissions up
      JOIN public.permissions p ON p.id = up.permission_id
      WHERE up.user_id = v_uid
        AND p.page_key <> 'no_access'
        AND (p.page_key = p_perm_key OR (p_perm_key LIKE 'library_%' AND p.page_key = 'library_admin'))
    );
  END IF;

  IF v_role_id IS NULL THEN
    RETURN FALSE;
  END IF;

  RETURN EXISTS (
    SELECT 1
    FROM public.role_permissions rp
    JOIN public.permissions p ON p.id = rp.permission_id
    WHERE rp.role_id = v_role_id
      AND p.page_key <> 'no_access'
      AND (p.page_key = p_perm_key OR (p_perm_key LIKE 'library_%' AND p.page_key = 'library_admin'))
  );
END;
$$;

-- ==============================================================================
-- 3. Bulk Import Batches Table (Idempotent & Retry-Safe Imports)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.edcs_import_batches (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  idempotency_key TEXT NOT NULL UNIQUE,
  source_filename TEXT NOT NULL,
  zip_filename TEXT,
  total_rows INT NOT NULL DEFAULT 0,
  imported_count INT NOT NULL DEFAULT 0,
  status VARCHAR(20) NOT NULL DEFAULT 'PENDING'
    CHECK (status IN ('PENDING', 'COMPLETED', 'FAILED', 'ROLLED_BACK')),
  imported_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  imported_by_name TEXT,
  summary JSONB NOT NULL DEFAULT '{}'::jsonb,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

-- ==============================================================================
-- 4. Main Documents Table (Reusing & Evolving public.edcs_documents)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.edcs_documents (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  classification_code TEXT NOT NULL,
  company TEXT NOT NULL,
  document_type TEXT NOT NULL,
  availability VARCHAR(20) NOT NULL DEFAULT 'Unspecified'
    CHECK (availability IN ('Available', 'Unavailable', 'Unspecified')),
  reference TEXT NOT NULL DEFAULT '',
  issued_by TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  revision INT CHECK (revision IS NULL OR revision >= 0),
  issue_date DATE,
  valid_until DATE,
  source_last_updated DATE,
  remarks TEXT NOT NULL DEFAULT '',
  current_version_number INT NOT NULL DEFAULT 1,
  current_version_label VARCHAR(20) NOT NULL DEFAULT 'v1',
  current_version_id UUID,
  import_batch_id UUID REFERENCES public.edcs_import_batches(id) ON DELETE SET NULL,

  -- System audit metadata (separate from source_last_updated)
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  updated_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  updated_by_name TEXT,
  updated_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),

  -- Soft Delete (Trash Archive)
  deleted_at TIMESTAMPTZ,
  deleted_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  deleted_by_name TEXT,
  delete_reason TEXT
);

-- Case-insensitive unique classification_code across non-purged records
CREATE UNIQUE INDEX IF NOT EXISTS uq_edcs_documents_classification_code
  ON public.edcs_documents (LOWER(TRIM(classification_code)));

CREATE INDEX IF NOT EXISTS idx_edcs_documents_valid_until
  ON public.edcs_documents (valid_until) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_edcs_documents_company
  ON public.edcs_documents (company) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_edcs_documents_type
  ON public.edcs_documents (document_type) WHERE deleted_at IS NULL;
CREATE INDEX IF NOT EXISTS idx_edcs_documents_deleted_at
  ON public.edcs_documents (deleted_at) WHERE deleted_at IS NOT NULL;

-- ==============================================================================
-- 5. Document Versions Table (Reusing & Evolving public.edcs_document_versions)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.edcs_document_versions (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.edcs_documents(id) ON DELETE CASCADE,
  version_number INT NOT NULL,
  version_label VARCHAR(20) NOT NULL,
  is_current BOOLEAN NOT NULL DEFAULT FALSE,
  revision INT CHECK (revision IS NULL OR revision >= 0),
  reference TEXT NOT NULL DEFAULT '',
  issued_by TEXT NOT NULL DEFAULT '',
  subject TEXT NOT NULL DEFAULT '',
  availability VARCHAR(20) NOT NULL DEFAULT 'Unspecified'
    CHECK (availability IN ('Available', 'Unavailable', 'Unspecified')),
  issue_date DATE,
  valid_until DATE,
  source_last_updated DATE,
  remarks TEXT NOT NULL DEFAULT '',
  notes TEXT,
  source_type VARCHAR(30) NOT NULL DEFAULT 'USER_CREATE'
    CHECK (source_type IN ('USER_CREATE', 'USER_RENEW', 'EXCEL_IMPORT')),
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_by_name TEXT, -- NULL for EXCEL_IMPORT when source does not specify a user
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, version_number)
);

CREATE INDEX IF NOT EXISTS idx_edcs_doc_versions_doc
  ON public.edcs_document_versions (document_id, version_number DESC);

-- Ensure only one current version per document
CREATE UNIQUE INDEX IF NOT EXISTS uq_edcs_doc_single_current_version
  ON public.edcs_document_versions (document_id)
  WHERE is_current = TRUE;

-- ==============================================================================
-- 6. Version Attachments Table (Supports Multiple Files per Version)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.edcs_document_attachments (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.edcs_documents(id) ON DELETE CASCADE,
  version_id UUID NOT NULL REFERENCES public.edcs_document_versions(id) ON DELETE CASCADE,
  file_name TEXT NOT NULL,
  storage_bucket TEXT NOT NULL DEFAULT 'edcs-documents-private',
  storage_path TEXT NOT NULL UNIQUE,
  file_size_bytes BIGINT NOT NULL DEFAULT 0,
  mime_type TEXT NOT NULL DEFAULT 'application/octet-stream',
  uploaded_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  uploaded_by_name TEXT,
  uploaded_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_edcs_attachments_doc_ver
  ON public.edcs_document_attachments (document_id, version_id);

-- ==============================================================================
-- 7. Audit Trail / Timeline Events Table (Reusing public.edcs_audit_trail)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.edcs_audit_trail (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.edcs_documents(id) ON DELETE CASCADE,
  version_id UUID REFERENCES public.edcs_document_versions(id) ON DELETE SET NULL,
  version_label VARCHAR(20),
  action VARCHAR(40) NOT NULL
    CHECK (action IN ('CREATE', 'IMPORT', 'UPDATE', 'RENEW', 'SOFT_DELETE', 'RESTORE', 'HARD_DELETE', 'DOWNLOAD')),
  actor_type VARCHAR(20) NOT NULL DEFAULT 'USER'
    CHECK (actor_type IN ('USER', 'EXCEL_IMPORT', 'SYSTEM')),
  performed_by_id UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  performed_by_name TEXT,
  performed_by_username TEXT,
  changes JSONB NOT NULL DEFAULT '[]'::jsonb,
  snapshot JSONB,
  notes TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE INDEX IF NOT EXISTS idx_edcs_audit_doc_created
  ON public.edcs_audit_trail (document_id, created_at ASC);

-- ==============================================================================
-- 7b. EDCS Resources / Lookup Lists Table (Companies, Document Types, etc.)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.edcs_resources (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  category VARCHAR(40) NOT NULL
    CHECK (category IN ('companies', 'documentTypes', 'issuedBy', 'subjects', 'remarks')),
  value TEXT NOT NULL,
  is_active BOOLEAN NOT NULL DEFAULT TRUE,
  created_by UUID REFERENCES auth.users(id) ON DELETE SET NULL,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW()
);

CREATE UNIQUE INDEX IF NOT EXISTS uq_edcs_resources_cat_value
  ON public.edcs_resources (category, LOWER(TRIM(value)));

-- ==============================================================================
-- 8. Notification Logs Table (Reusing public.edcs_notification_logs)
-- ==============================================================================
CREATE TABLE IF NOT EXISTS public.edcs_notification_logs (
  id UUID PRIMARY KEY DEFAULT gen_random_uuid(),
  document_id UUID NOT NULL REFERENCES public.edcs_documents(id) ON DELETE CASCADE,
  version_id UUID REFERENCES public.edcs_document_versions(id) ON DELETE SET NULL,
  document_version VARCHAR(20) NOT NULL,
  recipient_email VARCHAR(255) NOT NULL,
  days_before_expiry INT NOT NULL DEFAULT 14,
  notification_date DATE NOT NULL,
  status VARCHAR(30) NOT NULL CHECK (status IN ('Sent', 'Failed', 'Retrying')),
  attempt_count INT NOT NULL DEFAULT 1,
  provider_message_id VARCHAR(255),
  error_message TEXT,
  created_at TIMESTAMPTZ NOT NULL DEFAULT NOW(),
  UNIQUE (document_id, document_version, notification_date)
);

-- ==============================================================================
-- 9. Dynamic Validity View (Asia/Muscat Timezone)
--    Ignores static Excel 'Expiry in Days'; always computes live against Muscat today
-- ==============================================================================
CREATE OR REPLACE VIEW public.edcs_documents_with_status AS
SELECT
  d.*,
  COALESCE(NULLIF(TRIM(d.subject), ''), d.document_type) AS display_title,
  CASE
    WHEN d.valid_until IS NULL THEN NULL
    ELSE (d.valid_until - (NOW() AT TIME ZONE 'Asia/Muscat')::DATE)::INT
  END AS days_until_expiry,
  CASE
    WHEN d.valid_until IS NULL THEN 'No Expiry'
    WHEN (d.valid_until - (NOW() AT TIME ZONE 'Asia/Muscat')::DATE) < 0 THEN 'Expired'
    WHEN (d.valid_until - (NOW() AT TIME ZONE 'Asia/Muscat')::DATE) <= 14 THEN 'Expiring Soon'
    ELSE 'Active'
  END AS validity_status
FROM public.edcs_documents d;

-- ==============================================================================
-- 10. Transactional & Idempotent Bulk Import RPC
--     Commits documents, v1 versions, attachments, and IMPORT events atomically.
--     On any failure, Postgres rolls back the entire transaction cleanly.
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.edcs_commit_import_batch(
  p_idempotency_key TEXT,
  p_source_filename TEXT,
  p_zip_filename TEXT,
  p_rows JSONB
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_uid UUID := auth.uid();
  v_user_name TEXT;
  v_existing_batch public.edcs_import_batches%ROWTYPE;
  v_batch_id UUID;
  v_row JSONB;
  v_att JSONB;
  v_doc_id UUID;
  v_ver_id UUID;
  v_code TEXT;
  v_imported_count INT := 0;
BEGIN
  IF NOT public.edcs_has_permission('library_import') THEN
    RAISE EXCEPTION 'Forbidden: missing library_import permission';
  END IF;

  SELECT COALESCE(full_name, username, 'User')
  INTO v_user_name
  FROM public.profiles
  WHERE id = v_uid;

  SELECT * INTO v_existing_batch
  FROM public.edcs_import_batches
  WHERE idempotency_key = p_idempotency_key;

  IF FOUND AND v_existing_batch.status = 'COMPLETED' THEN
    RETURN jsonb_build_object(
      'success', TRUE,
      'already_committed', TRUE,
      'batch_id', v_existing_batch.id,
      'imported_count', v_existing_batch.imported_count
    );
  END IF;

  INSERT INTO public.edcs_import_batches (
    idempotency_key, source_filename, zip_filename, total_rows, status, imported_by, imported_by_name
  ) VALUES (
    p_idempotency_key, p_source_filename, p_zip_filename, jsonb_array_length(p_rows), 'PENDING', v_uid, v_user_name
  )
  RETURNING id INTO v_batch_id;

  FOR v_row IN SELECT * FROM jsonb_array_elements(p_rows)
  LOOP
    v_code := TRIM(v_row->>'classification_code');
    IF EXISTS (
      SELECT 1 FROM public.edcs_documents d
      WHERE LOWER(TRIM(d.classification_code)) = LOWER(v_code)
    ) THEN
      RAISE EXCEPTION 'Conflict: Classification Code "%" already exists', v_code;
    END IF;

    v_doc_id := gen_random_uuid();
    v_ver_id := gen_random_uuid();

    INSERT INTO public.edcs_documents (
      id, classification_code, company, document_type, availability,
      reference, issued_by, subject, revision, issue_date, valid_until,
      source_last_updated, remarks, current_version_number, current_version_label,
      current_version_id, import_batch_id, created_by, created_by_name,
      updated_by, updated_by_name
    ) VALUES (
      v_doc_id,
      v_code,
      TRIM(v_row->>'company'),
      TRIM(v_row->>'document_type'),
      COALESCE(NULLIF(v_row->>'availability', ''), 'Unspecified'),
      COALESCE(v_row->>'reference', ''),
      COALESCE(v_row->>'issued_by', ''),
      COALESCE(v_row->>'subject', ''),
      CASE WHEN v_row->>'revision' IS NULL OR v_row->>'revision' = '' THEN NULL ELSE (v_row->>'revision')::INT END,
      NULLIF(v_row->>'issue_date', '')::DATE,
      NULLIF(v_row->>'valid_until', '')::DATE,
      NULLIF(v_row->>'source_last_updated', '')::DATE,
      COALESCE(v_row->>'remarks', ''),
      1,
      'v1',
      v_ver_id,
      v_batch_id,
      v_uid,
      v_user_name,
      v_uid,
      v_user_name
    );

    INSERT INTO public.edcs_document_versions (
      id, document_id, version_number, version_label, is_current,
      revision, reference, issued_by, subject, availability,
      issue_date, valid_until, source_last_updated, remarks,
      notes, source_type, created_by, created_by_name
    ) VALUES (
      v_ver_id, v_doc_id, 1, 'v1', TRUE,
      CASE WHEN v_row->>'revision' IS NULL OR v_row->>'revision' = '' THEN NULL ELSE (v_row->>'revision')::INT END,
      COALESCE(v_row->>'reference', ''),
      COALESCE(v_row->>'issued_by', ''),
      COALESCE(v_row->>'subject', ''),
      COALESCE(NULLIF(v_row->>'availability', ''), 'Unspecified'),
      NULLIF(v_row->>'issue_date', '')::DATE,
      NULLIF(v_row->>'valid_until', '')::DATE,
      NULLIF(v_row->>'source_last_updated', '')::DATE,
      COALESCE(v_row->>'remarks', ''),
      'Imported from Excel master list',
      'EXCEL_IMPORT',
      NULL,
      NULL -- Do not attribute historical source updates to an unnamed user
    );

    IF jsonb_typeof(v_row->'attachments') = 'array' THEN
      FOR v_att IN SELECT * FROM jsonb_array_elements(v_row->'attachments')
      LOOP
        INSERT INTO public.edcs_document_attachments (
          document_id, version_id, file_name, storage_path, file_size_bytes, mime_type, uploaded_by, uploaded_by_name
        ) VALUES (
          v_doc_id,
          v_ver_id,
          v_att->>'file_name',
          v_att->>'storage_path',
          COALESCE((v_att->>'file_size_bytes')::BIGINT, 0),
          COALESCE(v_att->>'mime_type', 'application/octet-stream'),
          v_uid,
          v_user_name
        );
      END LOOP;
    END IF;

    INSERT INTO public.edcs_audit_trail (
      document_id, version_id, version_label, action, actor_type,
      performed_by_id, performed_by_name, notes
    ) VALUES (
      v_doc_id, v_ver_id, 'v1', 'IMPORT', 'EXCEL_IMPORT',
      NULL, NULL,
      'Imported from ' || p_source_filename
    );

    v_imported_count := v_imported_count + 1;
  END LOOP;

  UPDATE public.edcs_import_batches
  SET status = 'COMPLETED', imported_count = v_imported_count
  WHERE id = v_batch_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'already_committed', FALSE,
    'batch_id', v_batch_id,
    'imported_count', v_imported_count
  );
END;
$$;

-- ==============================================================================
-- 11. Hard Delete RPC (Trash Only + Returns Storage Paths for Cleanup)
-- ==============================================================================
CREATE OR REPLACE FUNCTION public.edcs_hard_delete_document(
  p_document_id UUID,
  p_confirmed_name TEXT
)
RETURNS JSONB
LANGUAGE plpgsql
SECURITY DEFINER
SET search_path = public
AS $$
DECLARE
  v_doc public.edcs_documents%ROWTYPE;
  v_display_title TEXT;
  v_storage_paths TEXT[];
BEGIN
  IF NOT public.edcs_has_permission('library_hard_delete') THEN
    RAISE EXCEPTION 'Forbidden: missing library_hard_delete permission';
  END IF;

  SELECT * INTO v_doc FROM public.edcs_documents WHERE id = p_document_id;
  IF NOT FOUND THEN
    RAISE EXCEPTION 'Document not found';
  END IF;

  IF v_doc.deleted_at IS NULL THEN
    RAISE EXCEPTION 'Permanent delete is only allowed from Trash Archive';
  END IF;

  v_display_title := COALESCE(NULLIF(TRIM(v_doc.subject), ''), v_doc.document_type);
  IF TRIM(p_confirmed_name) <> TRIM(v_display_title)
     AND TRIM(p_confirmed_name) <> TRIM(v_doc.classification_code) THEN
    RAISE EXCEPTION 'Document name confirmation mismatch';
  END IF;

  SELECT COALESCE(ARRAY_AGG(storage_path), ARRAY[]::TEXT[])
  INTO v_storage_paths
  FROM public.edcs_document_attachments
  WHERE document_id = p_document_id;

  -- Cascades to edcs_document_versions, edcs_document_attachments, edcs_audit_trail, edcs_notification_logs
  DELETE FROM public.edcs_documents WHERE id = p_document_id;

  RETURN jsonb_build_object(
    'success', TRUE,
    'deleted_document_id', p_document_id,
    'storage_paths', to_jsonb(v_storage_paths)
  );
END;
$$;

-- ==============================================================================
-- 12. Strict Row Level Security (RLS) Policies
-- ==============================================================================
ALTER TABLE public.edcs_documents ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edcs_document_versions ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edcs_document_attachments ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edcs_audit_trail ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edcs_import_batches ENABLE ROW LEVEL SECURITY;
ALTER TABLE public.edcs_notification_logs ENABLE ROW LEVEL SECURITY;

-- Documents SELECT: Active records vs Trash records strictly separated
CREATE POLICY "EDCS Read Active Documents"
  ON public.edcs_documents FOR SELECT TO authenticated
  USING (
    deleted_at IS NULL AND (
      public.edcs_has_permission('library_dashboard')
      OR public.edcs_has_permission('library_registry')
      OR public.edcs_has_permission('library_archive_view')
      OR public.edcs_has_permission('library_create')
      OR public.edcs_has_permission('library_import')
    )
  );

CREATE POLICY "EDCS Read Trash Archive"
  ON public.edcs_documents FOR SELECT TO authenticated
  USING (
    deleted_at IS NOT NULL
    AND public.edcs_has_permission('library_trash_view')
  );

-- Documents INSERT
CREATE POLICY "EDCS Insert Documents"
  ON public.edcs_documents FOR INSERT TO authenticated
  WITH CHECK (
    deleted_at IS NULL AND (
      public.edcs_has_permission('library_create')
      OR public.edcs_has_permission('library_import')
    )
  );

-- Documents UPDATE (Edit, Renew, Soft Delete, Restore)
CREATE POLICY "EDCS Update Documents"
  ON public.edcs_documents FOR UPDATE TO authenticated
  USING (
    public.edcs_has_permission('library_edit')
    OR public.edcs_has_permission('library_renew')
    OR public.edcs_has_permission('library_soft_delete')
  )
  WITH CHECK (
    (deleted_at IS NULL AND (
      public.edcs_has_permission('library_edit')
      OR public.edcs_has_permission('library_renew')
      OR public.edcs_has_permission('library_soft_delete')
    ))
    OR
    (deleted_at IS NOT NULL AND public.edcs_has_permission('library_soft_delete'))
  );

-- Documents DELETE (Hard Delete ONLY from Trash Archive with library_hard_delete)
CREATE POLICY "EDCS Hard Delete From Trash Only"
  ON public.edcs_documents FOR DELETE TO authenticated
  USING (
    deleted_at IS NOT NULL
    AND public.edcs_has_permission('library_hard_delete')
  );

-- Versions Policies
CREATE POLICY "EDCS Read Versions"
  ON public.edcs_document_versions FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.edcs_documents d
      WHERE d.id = document_id
        AND (
          (d.deleted_at IS NULL AND (
            public.edcs_has_permission('library_dashboard')
            OR public.edcs_has_permission('library_registry')
            OR public.edcs_has_permission('library_archive_view')
          ))
          OR (d.deleted_at IS NOT NULL AND public.edcs_has_permission('library_trash_view'))
        )
    )
  );

CREATE POLICY "EDCS Insert Versions"
  ON public.edcs_document_versions FOR INSERT TO authenticated
  WITH CHECK (
    public.edcs_has_permission('library_create')
    OR public.edcs_has_permission('library_import')
    OR public.edcs_has_permission('library_renew')
  );

-- Attachments Policies
CREATE POLICY "EDCS Read Attachments"
  ON public.edcs_document_attachments FOR SELECT TO authenticated
  USING (
    EXISTS (
      SELECT 1 FROM public.edcs_documents d
      WHERE d.id = document_id
        AND (
          (d.deleted_at IS NULL AND (
            public.edcs_has_permission('library_dashboard')
            OR public.edcs_has_permission('library_registry')
            OR public.edcs_has_permission('library_archive_view')
          ))
          OR (d.deleted_at IS NOT NULL AND public.edcs_has_permission('library_trash_view'))
        )
    )
  );

CREATE POLICY "EDCS Insert Attachments"
  ON public.edcs_document_attachments FOR INSERT TO authenticated
  WITH CHECK (
    public.edcs_has_permission('library_create')
    OR public.edcs_has_permission('library_import')
    OR public.edcs_has_permission('library_renew')
  );

CREATE POLICY "EDCS Delete Attachments"
  ON public.edcs_document_attachments FOR DELETE TO authenticated
  USING (public.edcs_has_permission('library_hard_delete'));

-- Audit Trail Policies
CREATE POLICY "EDCS Read Audit Trail"
  ON public.edcs_audit_trail FOR SELECT TO authenticated
  USING (
    public.edcs_has_permission('library_archive_view')
    OR public.edcs_has_permission('library_trash_view')
  );

CREATE POLICY "EDCS Insert Audit Trail"
  ON public.edcs_audit_trail FOR INSERT TO authenticated
  WITH CHECK (
    public.edcs_has_permission('library_create')
    OR public.edcs_has_permission('library_import')
    OR public.edcs_has_permission('library_edit')
    OR public.edcs_has_permission('library_renew')
    OR public.edcs_has_permission('library_soft_delete')
  );

-- Import Batches Policies
CREATE POLICY "EDCS Manage Import Batches"
  ON public.edcs_import_batches FOR ALL TO authenticated
  USING (public.edcs_has_permission('library_import'))
  WITH CHECK (public.edcs_has_permission('library_import'));

-- Resources Policies
ALTER TABLE public.edcs_resources ENABLE ROW LEVEL SECURITY;

CREATE POLICY "EDCS Read Resources"
  ON public.edcs_resources FOR SELECT TO authenticated
  USING (
    public.edcs_has_permission('library_create')
    OR public.edcs_has_permission('library_import')
    OR public.edcs_has_permission('library_edit')
    OR public.edcs_has_permission('library_registry')
    OR public.edcs_has_permission('library_dashboard')
  );

CREATE POLICY "EDCS Manage Resources"
  ON public.edcs_resources FOR ALL TO authenticated
  USING (
    public.edcs_has_permission('library_create')
    OR public.edcs_has_permission('library_import')
    OR public.edcs_has_permission('library_edit')
  )
  WITH CHECK (
    public.edcs_has_permission('library_create')
    OR public.edcs_has_permission('library_import')
    OR public.edcs_has_permission('library_edit')
  );

-- ==============================================================================
-- 13. Private Storage Bucket & Storage RLS Policies (Review Reference)
-- ==============================================================================
/*
INSERT INTO storage.buckets (id, name, public, file_size_limit)
VALUES ('edcs-documents-private', 'edcs-documents-private', FALSE, 26214400)
ON CONFLICT (id) DO NOTHING;

CREATE POLICY "EDCS Storage Read"
  ON storage.objects FOR SELECT TO authenticated
  USING (
    bucket_id = 'edcs-documents-private'
    AND (
      public.edcs_has_permission('library_dashboard')
      OR public.edcs_has_permission('library_registry')
      OR public.edcs_has_permission('library_archive_view')
      OR public.edcs_has_permission('library_trash_view')
    )
  );

CREATE POLICY "EDCS Storage Upload"
  ON storage.objects FOR INSERT TO authenticated
  WITH CHECK (
    bucket_id = 'edcs-documents-private'
    AND (
      public.edcs_has_permission('library_create')
      OR public.edcs_has_permission('library_import')
      OR public.edcs_has_permission('library_renew')
    )
  );

CREATE POLICY "EDCS Storage Hard Delete"
  ON storage.objects FOR DELETE TO authenticated
  USING (
    bucket_id = 'edcs-documents-private'
    AND public.edcs_has_permission('library_hard_delete')
  );
*/
