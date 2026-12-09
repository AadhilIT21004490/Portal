import "server-only";
import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";
import { env } from "@/server/env";

/**
 * Private object storage over the S3 API (NFR-1.5): Cloudflare R2 in production,
 * or Supabase Storage's S3 endpoint. The bucket is private; browsers only ever
 * get short-lived signed URLs.
 */

export const UPLOAD_URL_TTL = 10 * 60;
export const DOWNLOAD_URL_TTL = 5 * 60;

let client: S3Client | null = null;

function storage(): { s3: S3Client; bucket: string } {
  const e = env();
  if (!e.S3_ENDPOINT || !e.S3_BUCKET || !e.S3_ACCESS_KEY_ID || !e.S3_SECRET_ACCESS_KEY) {
    throw new StorageNotConfigured();
  }
  client ??= new S3Client({
    endpoint: e.S3_ENDPOINT,
    region: e.S3_REGION,
    forcePathStyle: e.S3_FORCE_PATH_STYLE,
    credentials: { accessKeyId: e.S3_ACCESS_KEY_ID, secretAccessKey: e.S3_SECRET_ACCESS_KEY },
  });
  return { s3: client, bucket: e.S3_BUCKET };
}

export class StorageNotConfigured extends Error {
  constructor() {
    super("File storage is not configured (S3_* variables)");
  }
}

export function storageConfigured(): boolean {
  try {
    storage();
    return true;
  } catch {
    return false;
  }
}

export async function presignPut(key: string, contentType: string, size: number): Promise<string> {
  const { s3, bucket } = storage();
  return getSignedUrl(
    s3,
    new PutObjectCommand({
      Bucket: bucket,
      Key: key,
      ContentType: contentType,
      ContentLength: size,
    }),
    { expiresIn: UPLOAD_URL_TTL },
  );
}

export async function presignGet(
  key: string,
  downloadName: string,
  inline: boolean,
): Promise<string> {
  const { s3, bucket } = storage();
  const disposition = `${inline ? "inline" : "attachment"}; filename*=UTF-8''${encodeURIComponent(downloadName)}`;
  return getSignedUrl(
    s3,
    new GetObjectCommand({ Bucket: bucket, Key: key, ResponseContentDisposition: disposition }),
    { expiresIn: DOWNLOAD_URL_TTL },
  );
}

/** Size of a stored object, or null if it is not there. */
export async function objectSize(key: string): Promise<number | null> {
  const { s3, bucket } = storage();
  try {
    const head = await s3.send(new HeadObjectCommand({ Bucket: bucket, Key: key }));
    return head.ContentLength ?? null;
  } catch {
    return null;
  }
}

/**
 * Remove a stored object. Only for erasing personal data on request (NFR-1.7);
 * everywhere else files are archived and kept (NFR-5.3).
 */
export async function deleteObject(key: string): Promise<void> {
  const { s3, bucket } = storage();
  await s3.send(new DeleteObjectCommand({ Bucket: bucket, Key: key }));
}
