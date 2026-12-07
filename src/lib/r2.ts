import {
  DeleteObjectCommand,
  GetObjectCommand,
  HeadObjectCommand,
  PutObjectCommand,
  S3Client,
} from "@aws-sdk/client-s3";
import { getSignedUrl } from "@aws-sdk/s3-request-presigner";

function getR2Env() {
  const accountId = process.env.R2_ACCOUNT_ID?.trim();
  const accessKeyId = process.env.R2_ACCESS_KEY_ID?.trim();
  const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY?.trim();
  const bucketName = process.env.R2_BUCKET_NAME?.trim();

  if (!accountId || !accessKeyId || !secretAccessKey || !bucketName) {
    throw new Error(
      "Cloudflare R2 is not configured. Set R2_ACCOUNT_ID, R2_ACCESS_KEY_ID, R2_SECRET_ACCESS_KEY, and R2_BUCKET_NAME."
    );
  }

  return { accountId, accessKeyId, secretAccessKey, bucketName };
}

let cachedClient: S3Client | null = null;
let cachedAccountId: string | null = null;

export function getR2Client(): { client: S3Client; bucketName: string } {
  const { accountId, accessKeyId, secretAccessKey, bucketName } = getR2Env();
  if (!cachedClient || cachedAccountId !== accountId) {
    cachedClient = new S3Client({
      region: "auto",
      endpoint: `https://${accountId}.r2.cloudflarestorage.com`,
      credentials: {
        accessKeyId,
        secretAccessKey,
      },
    });
    cachedAccountId = accountId;
  }
  return { client: cachedClient, bucketName };
}

export async function createPresignedUploadUrl(params: {
  key: string;
  contentType: string;
}) {
  const { client, bucketName } = getR2Client();
  const command = new PutObjectCommand({
    Bucket: bucketName,
    Key: params.key,
    ContentType: params.contentType || "application/octet-stream",
  });
  return getSignedUrl(client, command, { expiresIn: 60 * 15 });
}

export async function uploadBufferToR2(params: {
  key: string;
  body: Uint8Array;
  contentType: string;
}) {
  const { client, bucketName } = getR2Client();
  await client.send(
    new PutObjectCommand({
      Bucket: bucketName,
      Key: params.key,
      Body: params.body,
      ContentType: params.contentType || "application/octet-stream",
    })
  );
}

export async function headR2Object(key: string) {
  const { client, bucketName } = getR2Client();
  return client.send(
    new HeadObjectCommand({
      Bucket: bucketName,
      Key: key,
    })
  );
}

export async function createPresignedDownloadUrl(params: {
  key: string;
  filename: string;
  inline: boolean;
}) {
  const { client, bucketName } = getR2Client();
  const dispositionType = params.inline ? "inline" : "attachment";
  const encoded = encodeURIComponent(params.filename);
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: params.key,
    ResponseContentDisposition: `${dispositionType}; filename*=UTF-8''${encoded}`,
  });
  return getSignedUrl(client, command, { expiresIn: 60 * 5 });
}

export async function getR2ObjectStream(params: {
  key: string;
  range?: string | null;
}) {
  const { client, bucketName } = getR2Client();
  const command = new GetObjectCommand({
    Bucket: bucketName,
    Key: params.key,
    Range: params.range || undefined,
  });
  return client.send(command);
}

export async function deleteR2Object(key: string) {
  const { client, bucketName } = getR2Client();
  await client.send(
    new DeleteObjectCommand({
      Bucket: bucketName,
      Key: key,
    })
  );
}

