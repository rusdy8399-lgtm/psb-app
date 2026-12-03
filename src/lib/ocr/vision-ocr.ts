import crypto from "crypto";
import { recordOcrCall } from "./quota-guard";

interface ServiceAccountCredentials {
  clientEmail: string;
  privateKey: string;
  projectId?: string;
}

interface CachedAccessToken {
  token: string;
  expiresAtMs: number;
}

interface CachedOcrEntry {
  text: string;
  expiresAtMs: number;
}

const OCR_CACHE_TTL_MS = 10 * 60 * 1000; // 10 minutes
const OCR_CACHE_MAX_ENTRIES = 200;

let cachedToken: CachedAccessToken | null = null;
const ocrResultCache = new Map<string, CachedOcrEntry>();

function hashImageBuffer(imageBuffer: Buffer): string {
  return crypto.createHash("sha256").update(imageBuffer).digest("hex");
}

/**
 * Returns true if the identical image buffer is already present in the valid SHA-256 cache.
 */
export function hasCachedOcrResult(imageBuffer: Buffer): boolean {
  const imageHash = hashImageBuffer(imageBuffer);
  const cached = ocrResultCache.get(imageHash);
  if (!cached) return false;
  if (cached.expiresAtMs <= Date.now()) {
    ocrResultCache.delete(imageHash);
    return false;
  }
  return true;
}

function cleanEnvValue(value: string | undefined): string {
  if (!value) return "";
  return value.trim().replace(/^["']|["']$/g, "");
}

function getServiceAccountCredentials(): ServiceAccountCredentials | null {
  const jsonRaw = process.env.GOOGLE_CLOUD_VISION_CREDENTIALS_JSON;
  if (jsonRaw) {
    try {
      const parsed = JSON.parse(jsonRaw) as {
        client_email?: string;
        private_key?: string;
        project_id?: string;
      };
      if (parsed.client_email && parsed.private_key) {
        return {
          clientEmail: parsed.client_email.trim(),
          privateKey: parsed.private_key.replace(/\\n/g, "\n"),
          projectId: parsed.project_id,
        };
      }
    } catch {
      // Fall back to individual env variables
    }
  }

  const clientEmail = cleanEnvValue(process.env.GOOGLE_CLOUD_VISION_CLIENT_EMAIL);
  const privateKeyRaw = cleanEnvValue(process.env.GOOGLE_CLOUD_VISION_PRIVATE_KEY);
  const projectId = cleanEnvValue(process.env.GOOGLE_CLOUD_VISION_PROJECT_ID);

  if (!clientEmail || !privateKeyRaw) {
    return null;
  }

  return {
    clientEmail,
    privateKey: privateKeyRaw.replace(/\\n/g, "\n"),
    projectId: projectId || undefined,
  };
}

export function isVisionOcrConfigured(): boolean {
  return getServiceAccountCredentials() !== null;
}

function base64UrlEncode(input: string | Buffer): string {
  return Buffer.from(input)
    .toString("base64")
    .replace(/=/g, "")
    .replace(/\+/g, "-")
    .replace(/\//g, "_");
}

async function getAccessToken(creds: ServiceAccountCredentials): Promise<string> {
  const nowMs = Date.now();
  if (cachedToken && nowMs < cachedToken.expiresAtMs - 60_000) {
    return cachedToken.token;
  }

  const iat = Math.floor(nowMs / 1000);
  const exp = iat + 3600;

  const header = base64UrlEncode(JSON.stringify({ alg: "RS256", typ: "JWT" }));
  const payload = base64UrlEncode(
    JSON.stringify({
      iss: creds.clientEmail,
      scope: "https://www.googleapis.com/auth/cloud-vision",
      aud: "https://oauth2.googleapis.com/token",
      iat,
      exp,
    })
  );

  const signingInput = `${header}.${payload}`;
  const signer = crypto.createSign("RSA-SHA256");
  signer.update(signingInput);
  signer.end();
  const signature = base64UrlEncode(signer.sign(creds.privateKey));

  const assertion = `${signingInput}.${signature}`;

  const tokenRes = await fetch("https://oauth2.googleapis.com/token", {
    method: "POST",
    headers: { "Content-Type": "application/x-www-form-urlencoded" },
    body: new URLSearchParams({
      grant_type: "urn:ietf:params:oauth:grant-type:jwt-bearer",
      assertion,
    }).toString(),
    signal: AbortSignal.timeout(10_000),
  });

  if (!tokenRes.ok) {
    const errBody = await tokenRes.text();
    throw new Error(`Google OAuth2 token error (${tokenRes.status}): ${errBody}`);
  }

  const tokenJson = (await tokenRes.json()) as { access_token?: string; expires_in?: number };
  if (!tokenJson.access_token) {
    throw new Error("Google OAuth2 response missing access_token");
  }

  cachedToken = {
    token: tokenJson.access_token,
    expiresAtMs: nowMs + (tokenJson.expires_in ?? 3600) * 1000,
  };

  return cachedToken.token;
}

interface VisionAnnotateResponse {
  responses?: Array<{
    fullTextAnnotation?: { text?: string };
    textAnnotations?: Array<{ description?: string }>;
    error?: { code?: number; message?: string };
  }>;
}

/**
 * Extracts text from a payment receipt image using Google Cloud Vision API (DOCUMENT_TEXT_DETECTION).
 * Pure OCR — does not use Generative AI.
 */
export async function detectDocumentText(imageBuffer: Buffer): Promise<string> {
  const creds = getServiceAccountCredentials();
  if (!creds) {
    throw new Error("Google Cloud Vision credentials are not configured on server");
  }

  const nowMs = Date.now();
  const imageHash = hashImageBuffer(imageBuffer);
  const cached = ocrResultCache.get(imageHash);
  if (cached && cached.expiresAtMs > nowMs) {
    return cached.text;
  }

  const accessToken = await getAccessToken(creds);
  const contentBase64 = imageBuffer.toString("base64");

  const visionRes = await fetch("https://vision.googleapis.com/v1/images:annotate", {
    method: "POST",
    headers: {
      Authorization: `Bearer ${accessToken}`,
      "Content-Type": "application/json",
    },
    body: JSON.stringify({
      requests: [
        {
          image: { content: contentBase64 },
          features: [{ type: "DOCUMENT_TEXT_DETECTION" }],
          imageContext: {
            languageHints: ["id", "en"],
          },
        },
      ],
    }),
    signal: AbortSignal.timeout(15_000),
  });

  if (!visionRes.ok) {
    const errText = await visionRes.text();
    throw new Error(`Google Cloud Vision API error (${visionRes.status}): ${errText}`);
  }

  recordOcrCall(nowMs);

  const data = (await visionRes.json()) as VisionAnnotateResponse;
  const first = data.responses?.[0];
  if (first?.error) {
    throw new Error(`Vision API response error (${first.error.code}): ${first.error.message}`);
  }

  const extracted = (
    first?.fullTextAnnotation?.text ||
    first?.textAnnotations?.[0]?.description ||
    ""
  ).trim();

  if (ocrResultCache.size >= OCR_CACHE_MAX_ENTRIES) {
    for (const [key, entry] of ocrResultCache.entries()) {
      if (entry.expiresAtMs <= nowMs) {
        ocrResultCache.delete(key);
      }
    }
    if (ocrResultCache.size >= OCR_CACHE_MAX_ENTRIES) {
      const oldestKey = ocrResultCache.keys().next().value;
      if (oldestKey) {
        ocrResultCache.delete(oldestKey);
      }
    }
  }

  ocrResultCache.set(imageHash, {
    text: extracted,
    expiresAtMs: nowMs + OCR_CACHE_TTL_MS,
  });

  return extracted;
}

