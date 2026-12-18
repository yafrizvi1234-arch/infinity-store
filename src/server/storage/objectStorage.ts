import crypto from 'node:crypto';
import fs from 'node:fs/promises';
import path from 'node:path';

export type StorageDriver = 'local' | 's3_compatible' | 'gcs';

const MIME_EXT: Record<string, string> = {
  'image/jpeg': '.jpg',
  'image/png': '.png',
  'image/webp': '.webp',
};

const UPLOAD_DIR = path.resolve(process.cwd(), 'uploads');

function matchesMagicBytes(mimeType: string, buffer: Buffer): boolean {
  if (buffer.length < 12) return false;
  if (mimeType === 'image/jpeg') {
    return buffer[0] === 0xff && buffer[1] === 0xd8 && buffer[2] === 0xff;
  }
  if (mimeType === 'image/png') {
    return (
      buffer[0] === 0x89 &&
      buffer[1] === 0x50 &&
      buffer[2] === 0x4e &&
      buffer[3] === 0x47 &&
      buffer[4] === 0x0d &&
      buffer[5] === 0x0a &&
      buffer[6] === 0x1a &&
      buffer[7] === 0x0a
    );
  }
  if (mimeType === 'image/webp') {
    return (
      buffer.subarray(0, 4).toString('ascii') === 'RIFF' &&
      buffer.subarray(8, 12).toString('ascii') === 'WEBP'
    );
  }
  return false;
}

function normalizeStorageProvider(raw: string | undefined): StorageDriver {
  const val = (raw ?? '').trim().toLowerCase();
  if (val === 'gcs') return 'gcs';
  if (val === 's3_compatible' || val === 's3' || val === 'r2') return 's3_compatible';
  return 'local';
}

export function getObjectStorageStatus() {
  const rawProvider = process.env['OBJECT_STORAGE_PROVIDER']?.trim() || '';
  const normalizedProvider = normalizeStorageProvider(rawProvider);
  const bucket = process.env['OBJECT_STORAGE_BUCKET']?.trim() || '';
  const publicUrl = process.env['OBJECT_STORAGE_PUBLIC_URL']?.trim() || '';
  const endpointRaw = process.env['OBJECT_STORAGE_ENDPOINT']?.trim() || '';
  const effectiveEndpoint = endpointRaw || (normalizedProvider === 'gcs' ? 'https://storage.googleapis.com' : '');
  const accessKey = process.env['OBJECT_STORAGE_ACCESS_KEY']?.trim() || '';
  const secretKey = process.env['OBJECT_STORAGE_SECRET_KEY']?.trim() || '';

  const isPersistentCloudConfigured = Boolean(
    normalizedProvider !== 'local' &&
      effectiveEndpoint &&
      bucket &&
      publicUrl &&
      accessKey &&
      secretKey,
  );

  const missingEnvVars: string[] = [];
  if (!isPersistentCloudConfigured) {
    if (normalizedProvider === 'local') missingEnvVars.push('OBJECT_STORAGE_PROVIDER');
    if (!bucket) missingEnvVars.push('OBJECT_STORAGE_BUCKET');
    if (!effectiveEndpoint) missingEnvVars.push('OBJECT_STORAGE_ENDPOINT');
    if (!publicUrl) missingEnvVars.push('OBJECT_STORAGE_PUBLIC_URL');
    if (!accessKey) missingEnvVars.push('OBJECT_STORAGE_ACCESS_KEY');
    if (!secretKey) missingEnvVars.push('OBJECT_STORAGE_SECRET_KEY');
  }

  return {
    provider: isPersistentCloudConfigured ? normalizedProvider : ('local' as StorageDriver),
    persistent: isPersistentCloudConfigured,
    ephemeralWarning: !isPersistentCloudConfigured
      ? 'Persistent object storage is not configured. Uploaded files fall back to local /uploads, which is ephemeral and NOT persistent across container restarts or deployments.'
      : null,
    missingEnvVars,
    bucketConfigured: Boolean(bucket),
    endpointConfigured: Boolean(effectiveEndpoint),
  };
}

function hmacSha256(key: Buffer | string, data: string): Buffer {
  return crypto.createHmac('sha256', key).update(data).digest();
}

async function uploadToS3Compatible(params: {
  objectKey: string;
  buffer: Buffer;
  mimeType: string;
}): Promise<string> {
  const provider = normalizeStorageProvider(process.env['OBJECT_STORAGE_PROVIDER']);
  const endpointRaw =
    process.env['OBJECT_STORAGE_ENDPOINT']?.trim().replace(/\/+$/, '') ||
    (provider === 'gcs' ? 'https://storage.googleapis.com' : '');
  const bucket = process.env['OBJECT_STORAGE_BUCKET']?.trim() || '';
  const region = process.env['OBJECT_STORAGE_REGION']?.trim() || 'auto';
  const accessKey = process.env['OBJECT_STORAGE_ACCESS_KEY']?.trim() || '';
  const secretKey = process.env['OBJECT_STORAGE_SECRET_KEY']?.trim() || '';
  const publicBase = process.env['OBJECT_STORAGE_PUBLIC_URL']?.trim().replace(/\/+$/, '') || '';

  if (!endpointRaw || !bucket || !accessKey || !secretKey || !publicBase) {
    throw new Error('OBJECT_STORAGE_UNCONFIGURED');
  }

  const parsedEndpoint = new URL(endpointRaw);
  const now = new Date();
  const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, '');
  const dateStamp = amzDate.slice(0, 8);
  const payloadHash = crypto.createHash('sha256').update(params.buffer).digest('hex');

  const basePath = parsedEndpoint.pathname.replace(/\/+$/, '');
  const canonicalUri = `${basePath}/${bucket}/${params.objectKey}`;
  const targetUrl = `${parsedEndpoint.origin}${canonicalUri}`;
  const canonicalHeaders =
    `content-type:${params.mimeType}\n` +
    `host:${parsedEndpoint.host}\n` +
    `x-amz-content-sha256:${payloadHash}\n` +
    `x-amz-date:${amzDate}\n`;
  const signedHeaders = 'content-type;host;x-amz-content-sha256;x-amz-date';

  const canonicalRequest = [
    'PUT',
    canonicalUri,
    '',
    canonicalHeaders,
    signedHeaders,
    payloadHash,
  ].join('\n');

  const credentialScope = `${dateStamp}/${region}/s3/aws4_request`;
  const stringToSign = [
    'AWS4-HMAC-SHA256',
    amzDate,
    credentialScope,
    crypto.createHash('sha256').update(canonicalRequest).digest('hex'),
  ].join('\n');

  const kDate = hmacSha256(`AWS4${secretKey}`, dateStamp);
  const kRegion = hmacSha256(kDate, region);
  const kService = hmacSha256(kRegion, 's3');
  const kSigning = hmacSha256(kService, 'aws4_request');
  const signature = hmacSha256(kSigning, stringToSign).toString('hex');

  const authorization =
    `AWS4-HMAC-SHA256 Credential=${accessKey}/${credentialScope}, ` +
    `SignedHeaders=${signedHeaders}, Signature=${signature}`;

  const res = await fetch(targetUrl, {
    method: 'PUT',
    headers: {
      'Content-Type': params.mimeType,
      'x-amz-content-sha256': payloadHash,
      'x-amz-date': amzDate,
      Authorization: authorization,
    },
    body: new Uint8Array(params.buffer),
  });

  if (!res.ok) {
    throw new Error(`OBJECT_STORAGE_UPLOAD_FAILED:${res.status}`);
  }

  return `${publicBase}/${params.objectKey}`;
}

export async function saveUploadedImage(options: {
  mimeType: string;
  dataBase64: string;
  maxBytes: number;
  folder: 'products' | 'avatars';
  prefix?: string;
}): Promise<{ url: string; driver: StorageDriver; persistent: boolean }> {
  const ext = MIME_EXT[options.mimeType];
  if (!ext || !options.dataBase64) {
    throw new Error('UNSUPPORTED_IMAGE_TYPE');
  }

  const cleanBase64 = options.dataBase64.replace(/^data:[^;]+;base64,/, '');
  const buffer = Buffer.from(cleanBase64, 'base64');
  if (buffer.length === 0 || buffer.length > options.maxBytes) {
    throw new Error('IMAGE_TOO_LARGE');
  }
  if (!matchesMagicBytes(options.mimeType, buffer)) {
    throw new Error('INVALID_IMAGE_BYTES');
  }

  const fileName = `${options.prefix ? `${options.prefix}-` : ''}${crypto.randomUUID()}${ext}`;
  const status = getObjectStorageStatus();

  if (status.persistent && (status.provider === 's3_compatible' || status.provider === 'gcs')) {
    const objectKey = `${options.folder}/${fileName}`;
    const url = await uploadToS3Compatible({
      objectKey,
      buffer,
      mimeType: options.mimeType,
    });
    return { url, driver: status.provider, persistent: true };
  }

  await fs.mkdir(UPLOAD_DIR, { recursive: true });
  const resolvedPath = path.resolve(UPLOAD_DIR, fileName);
  if (!resolvedPath.startsWith(UPLOAD_DIR + path.sep)) {
    throw new Error('INVALID_UPLOAD_DESTINATION');
  }

  await fs.writeFile(resolvedPath, buffer);
  return { url: `/uploads/${fileName}`, driver: 'local', persistent: false };
}
