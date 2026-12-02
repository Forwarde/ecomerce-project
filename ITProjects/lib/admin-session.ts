import { createHmac, timingSafeEqual } from "node:crypto";
import { cookies } from "next/headers";

export const ADMIN_SESSION_COOKIE = "auth-token";
export const ADMIN_SESSION_MAX_AGE = 60 * 60 * 8;

export type AdminIdentity = {
  githubId: number;
  login: string;
};

function getAuthSecret(): string {
  const secret = process.env.AUTH_SECRET;
  if (!secret || secret.length < 32) {
    throw new Error("AUTH_SECRET must be set to a random value of at least 32 characters.");
  }
  return secret;
}

function sign(payload: string): string {
  return createHmac("sha256", getAuthSecret()).update(payload).digest("base64url");
}

export function createAdminSessionToken(identity: AdminIdentity): string {
  const payload = Buffer.from(JSON.stringify({
    ...identity,
    expiresAt: Math.floor(Date.now() / 1000) + ADMIN_SESSION_MAX_AGE,
  })).toString("base64url");

  return `${payload}.${sign(payload)}`;
}

export function verifyAdminSessionToken(token: string): AdminIdentity | null {
  if (token.length > 2048) return null;

  const [payload, signature, extra] = token.split(".");
  if (!payload || !signature || extra !== undefined) return null;

  const actualSignature = Buffer.from(signature, "base64url");
  const expectedSignature = Buffer.from(sign(payload), "base64url");
  if (
    actualSignature.length !== expectedSignature.length ||
    !timingSafeEqual(actualSignature, expectedSignature)
  ) {
    return null;
  }

  let session: unknown;
  try {
    session = JSON.parse(Buffer.from(payload, "base64url").toString("utf8")) as unknown;
  } catch {
    return null;
  }

  if (
    typeof session !== "object" ||
    session === null ||
    !("githubId" in session) ||
    !("login" in session) ||
    !("expiresAt" in session) ||
    typeof session.githubId !== "number" ||
    !Number.isSafeInteger(session.githubId) ||
    typeof session.login !== "string" ||
    !/^[a-zA-Z0-9-]{1,39}$/.test(session.login) ||
    typeof session.expiresAt !== "number" ||
    !Number.isSafeInteger(session.expiresAt) ||
    session.expiresAt <= Math.floor(Date.now() / 1000)
  ) {
    return null;
  }

  return { githubId: session.githubId, login: session.login };
}

export function getAdminSession(): AdminIdentity | null {
  const token = cookies().get(ADMIN_SESSION_COOKIE)?.value;
  return token ? verifyAdminSessionToken(token) : null;
}
