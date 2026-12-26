import crypto from "crypto";
import type { Request, Response, NextFunction } from "express";
import fs from "fs";
import path from "path";

const DEFAULT_PROJECT_ID = "quiz-portal-uet";
const GOOGLE_CERTS_URL =
  "https://www.googleapis.com/robot/v1/metadata/x509/securetoken@system.gserviceaccount.com";

export const SUPER_ADMIN_EMAILS = new Set([
  "7syedmudassarali@gmail.com",
  "syed.mudassaralishah13@gmail.com"
]);

export interface VerifiedFirebaseUser {
  uid: string;
  email: string;
  emailVerified: boolean;
  name?: string;
}

export interface AuthenticatedRequest extends Request {
  authUser?: VerifiedFirebaseUser;
  portalUser?: {
    uid: string;
    email: string;
    role: "admin" | "professor" | "student";
    assignedSections: string[];
    sections: string[];
    isSuperAdmin: boolean;
    isBlocked: boolean;
  };
}

let cachedProjectId: string | null = null;
function getFirebaseProjectId(): string {
  if (cachedProjectId) return cachedProjectId;
  const envId = process.env.FIREBASE_PROJECT_ID?.trim();
  if (envId) {
    cachedProjectId = envId;
    return envId;
  }
  try {
    const configPath = path.join(process.cwd(), "firebase-applet-config.json");
    if (fs.existsSync(configPath)) {
      const parsed = JSON.parse(fs.readFileSync(configPath, "utf8"));
      if (parsed?.projectId) {
        cachedProjectId = String(parsed.projectId).trim();
        return cachedProjectId;
      }
    }
  } catch {
    // Fallback below
  }
  cachedProjectId = DEFAULT_PROJECT_ID;
  return cachedProjectId;
}

let cachedCerts: { certs: Record<string, string>; expiresAt: number } | null = null;

async function fetchGooglePublicCerts(forceRefresh = false): Promise<Record<string, string>> {
  const now = Date.now();
  if (!forceRefresh && cachedCerts && cachedCerts.expiresAt > now + 30_000) {
    return cachedCerts.certs;
  }

  const res = await fetch(GOOGLE_CERTS_URL);
  if (!res.ok) {
    throw new Error(`Failed to fetch Firebase public certificates (${res.status}).`);
  }

  const certs = (await res.json()) as Record<string, string>;
  let maxAgeMs = 3600_000;
  const cacheControl = res.headers.get("cache-control") || "";
  const match = cacheControl.match(/max-age=(\d+)/i);
  if (match) {
    maxAgeMs = Math.max(60_000, Number(match[1]) * 1000);
  }

  cachedCerts = {
    certs,
    expiresAt: now + maxAgeMs
  };
  return certs;
}

function base64UrlDecode(input: string): Buffer {
  const normalized = input.replace(/-/g, "+").replace(/_/g, "/");
  const padding = normalized.length % 4 === 0 ? "" : "=".repeat(4 - (normalized.length % 4));
  return Buffer.from(normalized + padding, "base64");
}

/**
 * Cryptographically verifies a Firebase Authentication ID token (RS256)
 * against Google's official public x509 certificates without requiring any
 * Firebase Admin private key in the environment.
 */
export async function verifyFirebaseIdToken(idToken: string): Promise<VerifiedFirebaseUser> {
  if (!idToken || typeof idToken !== "string") {
    throw new Error("Missing Firebase ID token.");
  }

  const parts = idToken.split(".");
  if (parts.length !== 3) {
    throw new Error("Malformed authentication token.");
  }

  const [headerB64, payloadB64, signatureB64] = parts;
  let header: { alg?: string; kid?: string };
  let payload: Record<string, any>;

  try {
    header = JSON.parse(base64UrlDecode(headerB64).toString("utf8"));
    payload = JSON.parse(base64UrlDecode(payloadB64).toString("utf8"));
  } catch {
    throw new Error("Unable to decode authentication token.");
  }

  if (header.alg !== "RS256" || !header.kid) {
    throw new Error("Unsupported authentication token algorithm.");
  }

  let certs = await fetchGooglePublicCerts(false);
  let certPem = certs[header.kid];
  if (!certPem) {
    certs = await fetchGooglePublicCerts(true);
    certPem = certs[header.kid];
  }
  if (!certPem) {
    throw new Error("Unknown authentication token signing key.");
  }

  const verifier = crypto.createVerify("RSA-SHA256");
  verifier.update(`${headerB64}.${payloadB64}`);
  verifier.end();
  const signature = base64UrlDecode(signatureB64);

  if (!verifier.verify(certPem, signature)) {
    throw new Error("Invalid authentication token signature.");
  }

  const projectId = getFirebaseProjectId();
  const nowSec = Math.floor(Date.now() / 1000);
  const expectedIssuer = `https://securetoken.google.com/${projectId}`;

  if (payload.aud !== projectId) {
    throw new Error("Authentication token audience mismatch.");
  }
  if (payload.iss !== expectedIssuer) {
    throw new Error("Authentication token issuer mismatch.");
  }
  if (typeof payload.exp !== "number" || payload.exp <= nowSec - 30) {
    throw new Error("Authentication token has expired.");
  }
  if (typeof payload.iat !== "number" || payload.iat > nowSec + 300) {
    throw new Error("Authentication token issued-at time is invalid.");
  }
  if (typeof payload.sub !== "string" || !payload.sub.trim() || payload.sub.length > 128) {
    throw new Error("Authentication token subject is invalid.");
  }

  return {
    uid: payload.sub.trim(),
    email: typeof payload.email === "string" ? payload.email.trim().toLowerCase() : "",
    emailVerified: Boolean(payload.email_verified),
    name: typeof payload.name === "string" ? payload.name : undefined
  };
}

function parseJsonStringArray(val: unknown): string[] {
  if (Array.isArray(val)) return val.map((v) => String(v).trim()).filter(Boolean);
  if (typeof val === "string" && val.trim()) {
    try {
      const parsed = JSON.parse(val);
      if (Array.isArray(parsed)) return parsed.map((v) => String(v).trim()).filter(Boolean);
    } catch {
      return [val.trim()];
    }
  }
  return [];
}

export function createFirebaseAuthMiddleware(
  queryD1Fn: (sql: string, params?: any[]) => Promise<{ results?: any[] }>
) {
  return async (req: AuthenticatedRequest, res: Response, next: NextFunction) => {
    try {
      const authHeader = req.headers.authorization || "";
      if (!authHeader.startsWith("Bearer ")) {
        return res.status(401).json({ success: false, error: "Authentication required." });
      }
      const idToken = authHeader.slice("Bearer ".length).trim();
      const verified = await verifyFirebaseIdToken(idToken);
      req.authUser = verified;

      // Resolve authoritative portal role, sections, and block status from D1
      const [userRes, blockedRes] = await Promise.all([
        queryD1Fn(
          "SELECT uid, email, role, sections, assignedSections FROM users WHERE uid = ? LIMIT 1",
          [verified.uid]
        ).catch(() => ({ results: [] })),
        queryD1Fn("SELECT value FROM app_settings WHERE key = 'blocked_users' LIMIT 1").catch(() => ({
          results: []
        }))
      ]);

      const dbUser = userRes?.results?.[0];
      const email = (dbUser?.email || verified.email || "").trim().toLowerCase();
      const isSuperAdmin = SUPER_ADMIN_EMAILS.has(email);

      let isBlocked = false;
      const blockedVal = blockedRes?.results?.[0]?.value;
      if (!isSuperAdmin && blockedVal) {
        try {
          const blockedMap = JSON.parse(blockedVal);
          if (blockedMap && typeof blockedMap === "object") {
            const emailBlocked = Boolean(email && blockedMap[email]);
            const uidBlocked = Object.values(blockedMap).some(
              (entry: any) => entry && entry.uid === verified.uid
            );
            isBlocked = emailBlocked || uidBlocked;
          }
        } catch {
          // ignore malformed blocked_users JSON
        }
      }

      if (isBlocked) {
        return res.status(403).json({
          success: false,
          error: "Your account has been blocked by the Super Administrator."
        });
      }

      let role: "admin" | "professor" | "student" = "student";
      if (isSuperAdmin || dbUser?.role === "admin") {
        role = "admin";
      } else if (dbUser?.role === "professor") {
        role = "professor";
      }

      req.portalUser = {
        uid: verified.uid,
        email,
        role,
        assignedSections: parseJsonStringArray(dbUser?.assignedSections),
        sections: parseJsonStringArray(dbUser?.sections),
        isSuperAdmin,
        isBlocked
      };

      next();
    } catch (err: any) {
      return res.status(401).json({
        success: false,
        error: err?.message || "Invalid or expired authentication token."
      });
    }
  };
}
