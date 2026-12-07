import crypto from 'crypto';
import fs from 'fs';
import path from 'path';
import { createAdminClient } from '@/lib/supabase-admin';
import { inferMimeTypeFromName } from '@/lib/edcsExcel';

export const SUPABASE_EDCS_BUCKET = 'edcs-documents-private';
export const GOOGLE_DRIVE_BUCKET_TAG = 'google-drive';

export type EDCSStorageProvider = 'google-drive' | 'supabase';

export interface StoredAttachmentTarget {
  storage_bucket: string;
  storage_path: string;
}

export interface UploadedEDCSFileRecord {
  id: string;
  file_name: string;
  storage_bucket: string;
  storage_path: string;
  file_size_bytes: number;
  mime_type: string;
}

let cachedEnvMap: Record<string, string> | null = null;
let cachedDriveToken: { token: string; expiresAtMs: number } | null = null;

function readEnvValue(key: string): string {
  const direct = process.env[key];
  if (direct && direct.trim()) {
    return direct.trim().replace(/^['"]|['"]$/g, '');
  }

  if (typeof window === 'undefined') {
    if (!cachedEnvMap) {
      cachedEnvMap = {};
      for (const file of ['.env.local', '.env']) {
        try {
          const full = path.join(process.cwd(), file);
          if (!fs.existsSync(full)) continue;
          const lines = fs.readFileSync(full, 'utf8').split(/\r?\n/);
          for (const line of lines) {
            if (!line.includes('=') || line.trim().startsWith('#')) continue;
            const idx = line.indexOf('=');
            const k = line.slice(0, idx).trim();
            const v = line.slice(idx + 1).trim().replace(/^['"]|['"]$/g, '');
            if (k && v && !cachedEnvMap[k]) {
              cachedEnvMap[k] = v;
            }
          }
        } catch {
          // Ignore fs read errors
        }
      }
    }
    if (cachedEnvMap[key]) {
      return cachedEnvMap[key];
    }
  }

  return '';
}

function getGoogleDriveConfig() {
  const providerPref = readEnvValue('EDCS_STORAGE_PROVIDER').toLowerCase();
  const clientId = readEnvValue('GOOGLE_DRIVE_CLIENT_ID');
  const clientSecret = readEnvValue('GOOGLE_DRIVE_CLIENT_SECRET');
  const refreshToken = readEnvValue('GOOGLE_DRIVE_REFRESH_TOKEN');
  const serviceEmail = readEnvValue('GOOGLE_SERVICE_ACCOUNT_EMAIL');
  const rawPrivateKey = readEnvValue('GOOGLE_PRIVATE_KEY');
  const privateKey = rawPrivateKey.replace(/\\n/g, '\n');
  const folderId = readEnvValue('GOOGLE_DRIVE_FOLDER_ID');

  const hasOAuth = Boolean(clientId && clientSecret && refreshToken);
  const hasServiceAccount = Boolean(serviceEmail && privateKey);

  return {
    providerPref,
    hasOAuth,
    hasServiceAccount,
    isConfigured: hasOAuth || hasServiceAccount,
    clientId,
    clientSecret,
    refreshToken,
    serviceEmail,
    privateKey,
    folderId,
  };
}

export function getActiveEDCSStorageProvider(): EDCSStorageProvider {
  const cfg = getGoogleDriveConfig();
  if (cfg.providerPref === 'google-drive') {
    if (!cfg.isConfigured) {
      throw new Error(
        'Google Drive storage is enabled (EDCS_STORAGE_PROVIDER=google-drive), but Google Drive credentials are missing in .env.local.'
      );
    }
    return 'google-drive';
  }
  if (cfg.isConfigured && cfg.providerPref !== 'supabase') {
    return 'google-drive';
  }
  return 'supabase';
}

export function isGoogleDriveConfigured(): boolean {
  return getGoogleDriveConfig().isConfigured;
}

function base64UrlEncode(input: Buffer | string): string {
  const buf = typeof input === 'string' ? Buffer.from(input, 'utf8') : input;
  return buf.toString('base64').replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
}

async function getGoogleDriveAccessToken(): Promise<string> {
  if (cachedDriveToken && Date.now() < cachedDriveToken.expiresAtMs - 60_000) {
    return cachedDriveToken.token;
  }

  const cfg = getGoogleDriveConfig();

  if (cfg.hasOAuth) {
    const body = new URLSearchParams({
      client_id: cfg.clientId,
      client_secret: cfg.clientSecret,
      refresh_token: cfg.refreshToken,
      grant_type: 'refresh_token',
    });

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!res.ok || !data.access_token) {
      throw new Error(
        `Google Drive OAuth token error: ${data.error_description || data.error || res.statusText}`
      );
    }

    cachedDriveToken = {
      token: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return data.access_token;
  }

  if (cfg.hasServiceAccount) {
    const iat = Math.floor(Date.now() / 1000);
    const exp = iat + 3600;
    const header = base64UrlEncode(JSON.stringify({ alg: 'RS256', typ: 'JWT' }));
    const payload = base64UrlEncode(
      JSON.stringify({
        iss: cfg.serviceEmail,
        scope: 'https://www.googleapis.com/auth/drive.file https://www.googleapis.com/auth/drive',
        aud: 'https://oauth2.googleapis.com/token',
        iat,
        exp,
      })
    );
    const unsigned = `${header}.${payload}`;
    const signer = crypto.createSign('RSA-SHA256');
    signer.update(unsigned);
    signer.end();
    const signature = base64UrlEncode(signer.sign(cfg.privateKey));
    const assertion = `${unsigned}.${signature}`;

    const body = new URLSearchParams({
      grant_type: 'urn:ietf:params:oauth:grant-type:jwt-bearer',
      assertion,
    });

    const res = await fetch('https://oauth2.googleapis.com/token', {
      method: 'POST',
      headers: { 'Content-Type': 'application/x-www-form-urlencoded' },
      body: body.toString(),
    });
    const data = (await res.json()) as {
      access_token?: string;
      expires_in?: number;
      error?: string;
      error_description?: string;
    };

    if (!res.ok || !data.access_token) {
      throw new Error(
        `Google Drive Service Account auth error: ${data.error_description || data.error || res.statusText}`
      );
    }

    cachedDriveToken = {
      token: data.access_token,
      expiresAtMs: Date.now() + (data.expires_in || 3600) * 1000,
    };
    return data.access_token;
  }

  throw new Error('Google Drive credentials are not configured.');
}

async function uploadSingleToGoogleDrive(
  fileName: string,
  buffer: Buffer,
  mimeType: string,
  driveDisplayPrefix?: string
): Promise<string> {
  const token = await getGoogleDriveAccessToken();
  const cfg = getGoogleDriveConfig();
  const boundary = `edcs_${crypto.randomUUID().replace(/-/g, '')}`;
  const driveName = driveDisplayPrefix ? `${driveDisplayPrefix}_${fileName}` : fileName;

  const metadata: { name: string; parents?: string[] } = { name: driveName };
  if (cfg.folderId) {
    metadata.parents = [cfg.folderId];
  }

  const part1 = Buffer.from(
    `--${boundary}\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n${JSON.stringify(
      metadata
    )}\r\n--${boundary}\r\nContent-Type: ${mimeType}\r\n\r\n`,
    'utf8'
  );
  const part3 = Buffer.from(`\r\n--${boundary}--`, 'utf8');
  const multipartBody = Buffer.concat([part1, buffer, part3]);

  const res = await fetch(
    'https://www.googleapis.com/upload/drive/v3/files?uploadType=multipart&supportsAllDrives=true&fields=id,name',
    {
      method: 'POST',
      headers: {
        Authorization: `Bearer ${token}`,
        'Content-Type': `multipart/related; boundary=${boundary}`,
        'Content-Length': String(multipartBody.byteLength),
      },
      body: multipartBody,
    }
  );

  const json = (await res.json()) as {
    id?: string;
    error?: { message?: string };
  };

  if (!res.ok || !json.id) {
    throw new Error(
      `Google Drive upload failed for "${fileName}": ${json.error?.message || res.statusText}`
    );
  }

  return json.id;
}

function buildSupabaseStoragePath(
  docId: string,
  versionId: string,
  attId: string,
  originalFileName: string
): string {
  const base = originalFileName.split(/[\\/]/).pop() || 'file';
  const safe = base.replace(/[^a-zA-Z0-9._-]/g, '_').slice(0, 120) || 'file';
  return `${docId}/${versionId}/${attId}_${safe}`;
}

export async function uploadEDCSAttachmentFiles(
  docId: string,
  versionId: string,
  files: Array<{ name: string; buffer: Buffer; mimeType: string; sizeBytes: number }>,
  rollbackTargets: StoredAttachmentTarget[],
  driveDisplayPrefix?: string
): Promise<UploadedEDCSFileRecord[]> {
  if (files.length === 0) return [];

  const provider = getActiveEDCSStorageProvider();
  const uploaded: UploadedEDCSFileRecord[] = [];

  if (provider === 'google-drive') {
    for (const f of files) {
      if (!f.name) continue;
      const attId = crypto.randomUUID();
      const mime = f.mimeType || inferMimeTypeFromName(f.name);
      const driveFileId = await uploadSingleToGoogleDrive(
        f.name,
        f.buffer,
        mime,
        driveDisplayPrefix
      );
      const target: StoredAttachmentTarget = {
        storage_bucket: GOOGLE_DRIVE_BUCKET_TAG,
        storage_path: driveFileId,
      };
      rollbackTargets.push(target);
      uploaded.push({
        id: attId,
        file_name: f.name,
        storage_bucket: GOOGLE_DRIVE_BUCKET_TAG,
        storage_path: driveFileId,
        file_size_bytes: f.sizeBytes,
        mime_type: mime,
      });
    }
    return uploaded;
  }

  const admin = createAdminClient();
  for (const f of files) {
    if (!f.name) continue;
    const attId = crypto.randomUUID();
    const mime = f.mimeType || inferMimeTypeFromName(f.name);
    const storagePath = buildSupabaseStoragePath(docId, versionId, attId, f.name);

    const { error } = await admin.storage
      .from(SUPABASE_EDCS_BUCKET)
      .upload(storagePath, f.buffer, {
        contentType: mime,
        upsert: false,
      });

    if (error) {
      throw new Error(`Storage upload failed for "${f.name}": ${error.message}`);
    }

    const target: StoredAttachmentTarget = {
      storage_bucket: SUPABASE_EDCS_BUCKET,
      storage_path: storagePath,
    };
    rollbackTargets.push(target);
    uploaded.push({
      id: attId,
      file_name: f.name,
      storage_bucket: SUPABASE_EDCS_BUCKET,
      storage_path: storagePath,
      file_size_bytes: f.sizeBytes,
      mime_type: mime,
    });
  }

  return uploaded;
}

export async function downloadEDCSAttachmentFile(
  storageBucket: string,
  storagePath: string
): Promise<Buffer> {
  if (storageBucket === GOOGLE_DRIVE_BUCKET_TAG) {
    const token = await getGoogleDriveAccessToken();
    const res = await fetch(
      `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
        storagePath
      )}?alt=media&supportsAllDrives=true`,
      {
        headers: {
          Authorization: `Bearer ${token}`,
        },
      }
    );

    if (!res.ok) {
      throw new Error(`Google Drive download failed (${res.status} ${res.statusText})`);
    }
    const arrBuf = await res.arrayBuffer();
    return Buffer.from(arrBuf);
  }

  const admin = createAdminClient();
  const bucket = storageBucket || SUPABASE_EDCS_BUCKET;
  const { data: fileBlob, error } = await admin.storage.from(bucket).download(storagePath);
  if (error || !fileBlob) {
    throw new Error(error?.message || 'Attachment file could not be downloaded from storage.');
  }
  const arrBuf = await fileBlob.arrayBuffer();
  return Buffer.from(arrBuf);
}

export async function deleteEDCSStoredFiles(targets: StoredAttachmentTarget[]): Promise<void> {
  if (targets.length === 0) return;

  const driveTargets = targets.filter((t) => t.storage_bucket === GOOGLE_DRIVE_BUCKET_TAG);
  const supabaseByBucket = new Map<string, string[]>();

  for (const t of targets) {
    if (t.storage_bucket === GOOGLE_DRIVE_BUCKET_TAG) continue;
    const bucket = t.storage_bucket || SUPABASE_EDCS_BUCKET;
    const arr = supabaseByBucket.get(bucket) || [];
    arr.push(t.storage_path);
    supabaseByBucket.set(bucket, arr);
  }

  if (driveTargets.length > 0) {
    try {
      const token = await getGoogleDriveAccessToken();
      for (const dt of driveTargets) {
        try {
          await fetch(
            `https://www.googleapis.com/drive/v3/files/${encodeURIComponent(
              dt.storage_path
            )}?supportsAllDrives=true`,
            {
              method: 'DELETE',
              headers: { Authorization: `Bearer ${token}` },
            }
          );
        } catch (err) {
          console.error('Failed to delete Google Drive file:', dt.storage_path, err);
        }
      }
    } catch (err) {
      console.error('Google Drive auth failed during cleanup:', err);
    }
  }

  if (supabaseByBucket.size > 0) {
    try {
      const admin = createAdminClient();
      for (const [bucket, paths] of supabaseByBucket.entries()) {
        for (let i = 0; i < paths.length; i += 100) {
          await admin.storage.from(bucket).remove(paths.slice(i, i + 100));
        }
      }
    } catch (err) {
      console.error('Failed to delete Supabase storage objects:', err);
    }
  }
}
