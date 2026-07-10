import { createHash, randomBytes, randomUUID } from "node:crypto";
import argon2 from "argon2";
import { and, eq, isNull } from "drizzle-orm";
import { SignJWT, jwtVerify } from "jose";
import { schema, type Db } from "./db";

const ACCESS_TTL = "15m";
const REFRESH_TTL_MS = 30 * 24 * 60 * 60 * 1000;

const secret = new TextEncoder().encode(process.env.JWT_SECRET ?? "dev-secret-change-me");

export const hashPassword = (password: string) =>
  argon2.hash(password, { type: argon2.argon2id });
export const verifyPassword = (hash: string, password: string) =>
  argon2.verify(hash, password).catch(() => false);

export async function signAccessToken(userId: string): Promise<string> {
  return new SignJWT({})
    .setProtectedHeader({ alg: "HS256" })
    .setSubject(userId)
    .setIssuedAt()
    .setExpirationTime(ACCESS_TTL)
    .sign(secret);
}

export async function verifyAccessToken(token: string): Promise<string | null> {
  try {
    const { payload } = await jwtVerify(token, secret);
    return payload.sub ?? null;
  } catch {
    return null;
  }
}

const hashToken = (t: string) => createHash("sha256").update(t).digest("hex");

export async function issueRefreshToken(db: Db, userId: string, now: Date): Promise<string> {
  const token = randomBytes(48).toString("base64url");
  await db.insert(schema.refreshTokens).values({
    id: randomUUID(),
    userId,
    tokenHash: hashToken(token),
    expiresAt: new Date(now.getTime() + REFRESH_TTL_MS).toISOString(),
  });
  return token;
}

/** Rotate: revoke the presented token and return the userId, or null if invalid. */
export async function rotateRefreshToken(db: Db, token: string, now: Date): Promise<string | null> {
  const [row] = await db
    .select()
    .from(schema.refreshTokens)
    .where(and(eq(schema.refreshTokens.tokenHash, hashToken(token)), isNull(schema.refreshTokens.revokedAt)));
  if (!row || Date.parse(row.expiresAt) < now.getTime()) return null;
  await db
    .update(schema.refreshTokens)
    .set({ revokedAt: now.toISOString() })
    .where(eq(schema.refreshTokens.id, row.id));
  return row.userId;
}

export async function revokeRefreshToken(db: Db, token: string, now: Date): Promise<void> {
  await db
    .update(schema.refreshTokens)
    .set({ revokedAt: now.toISOString() })
    .where(eq(schema.refreshTokens.tokenHash, hashToken(token)));
}
