import { NextResponse } from 'next/server';
import { createAdminClient } from '@/lib/supabase-admin';
import { getCurrentEDCSAuthContext } from '@/lib/edcsAuth';
import { EDCS_PERMISSIONS, hasEDCSPermission } from '@/lib/edcsPermissions';
import { downloadEDCSAttachmentFile } from '@/lib/edcsStorage';

export async function GET(
  _request: Request,
  context: { params: Promise<{ attachmentId: string }> }
) {
  const { attachmentId } = await context.params;
  if (!attachmentId) {
    return NextResponse.json({ error: 'Missing attachmentId' }, { status: 400 });
  }

  const authContext = await getCurrentEDCSAuthContext();
  if (!authContext) {
    return NextResponse.json(
      { error: 'Authentication required. Please sign in again.' },
      { status: 401 }
    );
  }

  try {
    const admin = createAdminClient();
    const { data: att, error: attErr } = await admin
      .from('edcs_document_attachments')
      .select('id, document_id, file_name, storage_bucket, storage_path, mime_type')
      .eq('id', attachmentId)
      .maybeSingle();

    if (attErr) {
      return NextResponse.json({ error: attErr.message }, { status: 500 });
    }
    if (!att) {
      return NextResponse.json({ error: 'Attachment not found' }, { status: 404 });
    }

    const { data: doc, error: docErr } = await admin
      .from('edcs_documents')
      .select('id, deleted_at')
      .eq('id', att.document_id)
      .maybeSingle();

    if (docErr || !doc) {
      return NextResponse.json({ error: 'Parent document not found' }, { status: 404 });
    }

    const requiredPerms = doc.deleted_at
      ? [EDCS_PERMISSIONS.TRASH_VIEW]
      : [
          EDCS_PERMISSIONS.DASHBOARD,
          EDCS_PERMISSIONS.MANAGE_VIEW,
          EDCS_PERMISSIONS.ARCHIVE_VIEW,
        ];

    if (!hasEDCSPermission(authContext.permissions, authContext.roleName, requiredPerms)) {
      return NextResponse.json(
        { error: 'You do not have permission to download this attachment.' },
        { status: 403 }
      );
    }

    const fileBuffer = await downloadEDCSAttachmentFile(
      att.storage_bucket || 'edcs-documents-private',
      att.storage_path
    );

    return new NextResponse(new Uint8Array(fileBuffer), {
      status: 200,
      headers: {
        'Content-Type': att.mime_type || 'application/octet-stream',
        'Content-Disposition': `attachment; filename*=UTF-8''${encodeURIComponent(att.file_name)}`,
        'Cache-Control': 'no-store',
      },
    });
  } catch (err: unknown) {
    return NextResponse.json(
      { error: err instanceof Error ? err.message : 'Failed to download attachment.' },
      { status: 500 }
    );
  }
}
