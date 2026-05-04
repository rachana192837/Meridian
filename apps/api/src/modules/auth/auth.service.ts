import bcrypt from 'bcryptjs'
import crypto from 'crypto'
import { db } from '../../lib/db'
import { redis } from '../../lib/redis'
import type { FastifyInstance } from 'fastify'
import type { RegisterInput, LoginInput } from './auth.schema'

const REFRESH_TOKEN_EXPIRY_DAYS = 30
const ACCESS_TOKEN_EXPIRY = '15m'

export async function registerUser(app: FastifyInstance, input: RegisterInput) {
  const existing = await db.user.findFirst({
    where: { OR: [{ email: input.email }, { username: input.username }] },
  })

  if (existing) {
    const field = existing.email === input.email ? 'email' : 'username'
    throw { statusCode: 409, message: `${field} already taken` }
  }

  // bcrypt with cost factor 12 — good balance of security vs speed
  const hashedPassword = await bcrypt.hash(input.password, 12)

  const user = await db.user.create({
    data: { username: input.username, email: input.email, password: hashedPassword },
    select: { id: true, username: true, email: true, createdAt: true },
  })

  const { accessToken, refreshToken } = await generateTokens(app, user.id)

  return { user, accessToken, refreshToken }
}

export async function loginUser(app: FastifyInstance, input: LoginInput) {
  const user = await db.user.findUnique({ where: { email: input.email } })

  if (!user || !(await bcrypt.compare(input.password, user.password))) {
    throw { statusCode: 401, message: 'Invalid credentials' }
  }

  const { accessToken, refreshToken } = await generateTokens(app, user.id)

  return {
    user: { id: user.id, username: user.username, email: user.email },
    accessToken,
    refreshToken,
  }
}

export async function refreshTokens(app: FastifyInstance, token: string) {
  // Check if token is blacklisted in Redis (logged out tokens)
  const isBlacklisted = await redis.get(`blacklist:${token}`)
  if (isBlacklisted) throw { statusCode: 401, message: 'Token revoked' }

  const stored = await db.refreshToken.findUnique({
    where: { token },
    include: { user: { select: { id: true, username: true, email: true } } },
  })

  if (!stored || stored.expiresAt < new Date()) {
    throw { statusCode: 401, message: 'Invalid or expired refresh token' }
  }

  // Rotate — delete old token, issue new pair
  await db.refreshToken.delete({ where: { token } })
  const { accessToken, refreshToken } = await generateTokens(app, stored.userId)

  return { user: stored.user, accessToken, refreshToken }
}

export async function logoutUser(refreshToken: string) {
  const stored = await db.refreshToken.findUnique({ where: { token: refreshToken } })
  if (!stored) return

  // Blacklist in Redis for remaining TTL, then delete from DB
  const ttlSeconds = Math.floor((stored.expiresAt.getTime() - Date.now()) / 1000)
  if (ttlSeconds > 0) {
    await redis.setex(`blacklist:${refreshToken}`, ttlSeconds, '1')
  }

  await db.refreshToken.delete({ where: { token: refreshToken } })
}

// ── helpers ──────────────────────────────────────────────────────────────────

async function generateTokens(app: FastifyInstance, userId: string) {
  // Short-lived access token (15 min) — stateless, verified via JWT signature
  const accessToken = app.jwt.sign({ sub: userId }, { expiresIn: ACCESS_TOKEN_EXPIRY })

  // Long-lived refresh token — stored in DB so we can revoke it
  const refreshToken = crypto.randomBytes(64).toString('hex')
  const expiresAt = new Date(Date.now() + REFRESH_TOKEN_EXPIRY_DAYS * 24 * 60 * 60 * 1000)

  await db.refreshToken.create({ data: { token: refreshToken, userId, expiresAt } })

  return { accessToken, refreshToken }
}