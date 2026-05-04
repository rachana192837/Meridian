import type { FastifyInstance } from 'fastify'
import { registerSchema, loginSchema, refreshSchema } from './auth.schema'
import { registerUser, loginUser, refreshTokens, logoutUser } from './auth.service'

export async function authRoutes(app: FastifyInstance) {

  // POST /auth/register
  app.post('/register', async (req, reply) => {
    const input = registerSchema.parse(req.body)
    const result = await registerUser(app, input)
    return reply.code(201).send(result)
  })

  // POST /auth/login
  app.post('/login', async (req, reply) => {
    const input = loginSchema.parse(req.body)
    const result = await loginUser(app, input)
    return reply.send(result)
  })

  // POST /auth/refresh
  app.post('/refresh', async (req, reply) => {
    const { refreshToken } = refreshSchema.parse(req.body)
    const result = await refreshTokens(app, refreshToken)
    return reply.send(result)
  })

  // POST /auth/logout
  app.post('/logout', async (req, reply) => {
    const { refreshToken } = refreshSchema.parse(req.body)
    await logoutUser(refreshToken)
    return reply.send({ message: 'Logged out' })
  })

  // GET /auth/me  (protected)
  app.get('/me', { preHandler: [app.authenticate] }, async (req, reply) => {
    const userId = (req.user as { sub: string }).sub
    const { db } = await import('../../lib/db')
    const user = await db.user.findUnique({
      where: { id: userId },
      select: { id: true, username: true, email: true, bio: true, avatarUrl: true, createdAt: true },
    })
    if (!user) return reply.code(404).send({ message: 'User not found' })
    return reply.send(user)
  })
}