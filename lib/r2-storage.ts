import crypto from "crypto";

function hmac(key: crypto.BinaryLike, data: string): Buffer {
  return crypto.createHmac("sha256", key).update(data, "utf8").digest();
}

function sha256Hex(data: Buffer | string): string {
  return crypto.createHash("sha256").update(data).digest("hex");
}

export function isR2Configured(): boolean {
  return Boolean(
    process.env.R2_ACCOUNT_ID &&
      process.env.R2_ACCESS_KEY_ID &&
      process.env.R2_SECRET_ACCESS_KEY &&
      process.env.R2_BUCKET_NAME &&
      process.env.R2_PUBLIC_URL
  );
}

/**
 * Uploads a Base64 data URL image to Cloudflare R2 using S3-compatible AWS SigV4.
 * Falls back to the original value if R2 env vars are not set or upload fails.
 */
export async function uploadQrToR2IfConfigured(
  dataUrlOrPath: string | undefined,
  folder: "squads" | "hosts" | "winners" | "posters",
  nameHint: string
): Promise<string> {
  if (!dataUrlOrPath || !dataUrlOrPath.startsWith("data:image/")) {
    return dataUrlOrPath || "";
  }
  if (!isR2Configured()) {
    return dataUrlOrPath;
  }

  try {
    const match = /^data:(image\/[a-zA-Z0-9.+-]+);base64,(.+)$/.exec(dataUrlOrPath);
    if (!match) return dataUrlOrPath;

    const contentType = match[1];
    const ext = contentType.includes("png")
      ? "png"
      : contentType.includes("webp")
        ? "webp"
        : "jpg";
    const bodyBuf = Buffer.from(match[2], "base64");

    const accountId = process.env.R2_ACCOUNT_ID!.trim();
    const accessKeyId = process.env.R2_ACCESS_KEY_ID!.trim();
    const secretAccessKey = process.env.R2_SECRET_ACCESS_KEY!.trim();
    const bucket = process.env.R2_BUCKET_NAME!.trim();
    const publicBase = process.env.R2_PUBLIC_URL!.trim().replace(/\/+$/, "");

    const safeSlug = nameHint.replace(/[^a-zA-Z0-9_-]/g, "").slice(0, 24) || "qr";
    const objectKey = `qr/${folder}/${safeSlug}-${Date.now()}.${ext}`;

    const host = `${accountId}.r2.cloudflarestorage.com`;
    const endpoint = `https://${host}/${bucket}/${objectKey}`;

    const now = new Date();
    const amzDate = now.toISOString().replace(/[:-]|\.\d{3}/g, "");
    const dateStamp = amzDate.slice(0, 8);
    const region = "auto";
    const service = "s3";
    const payloadHash = sha256Hex(bodyBuf);

    const canonicalHeaders =
      `content-type:${contentType}\n` +
      `host:${host}\n` +
      `x-amz-content-sha256:${payloadHash}\n` +
      `x-amz-date:${amzDate}\n`;
    const signedHeaders = "content-type;host;x-amz-content-sha256;x-amz-date";

    const canonicalRequest = [
      "PUT",
      `/${bucket}/${objectKey}`,
      "",
      canonicalHeaders,
      signedHeaders,
      payloadHash,
    ].join("\n");

    const credentialScope = `${dateStamp}/${region}/${service}/aws4_request`;
    const stringToSign = [
      "AWS4-HMAC-SHA256",
      amzDate,
      credentialScope,
      sha256Hex(canonicalRequest),
    ].join("\n");

    const kDate = hmac(`AWS4${secretAccessKey}`, dateStamp);
    const kRegion = hmac(kDate, region);
    const kService = hmac(kRegion, service);
    const kSigning = hmac(kService, "aws4_request");
    const signature = crypto
      .createHmac("sha256", kSigning)
      .update(stringToSign, "utf8")
      .digest("hex");

    const authorization = `AWS4-HMAC-SHA256 Credential=${accessKeyId}/${credentialScope}, SignedHeaders=${signedHeaders}, Signature=${signature}`;

    const res = await fetch(endpoint, {
      method: "PUT",
      headers: {
        "Content-Type": contentType,
        "x-amz-content-sha256": payloadHash,
        "x-amz-date": amzDate,
        Authorization: authorization,
      },
      body: bodyBuf,
    });

    if (!res.ok) {
      return dataUrlOrPath;
    }

    return `${publicBase}/${objectKey}`;
  } catch {
    return dataUrlOrPath;
  }
}
