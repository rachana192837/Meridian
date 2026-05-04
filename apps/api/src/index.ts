import Fastify from 'fastify'
import fjwt from '@fastify/jwt'
import fcors from '@fastify/cors'
import { authRoutes } from './modules/auth/auth.routes'
import { userRoutes } from './modules/users/users.routes'
import { redis } from './lib/redis'
import { db } from './lib/db'

const app = Fastify({ logger: true })

// ── plugins ───────────────────────────────────────────────────────────────────

app.register(fcors, {
  origin: process.env.CORS_ORIGIN || '*',
  credentials: true,
})

app.register(fjwt, {
  secret: process.env.JWT_SECRET || 'super-secret-change-in-production',
})

// Decorate app with authenticate hook — used as preHandler on protected routes
app.decorate('authenticate', async function (req: any, reply: any) {
  try {
    await req.jwtVerify()
  } catch {
    reply.code(401).send({ message: 'Unauthorized' })
  }
})

// ── routes ────────────────────────────────────────────────────────────────────

app.register(authRoutes, { prefix: '/auth' })
app.register(userRoutes, { prefix: '/users' })

// Health check
app.get('/health', async () => ({ status: 'ok', timestamp: new Date().toISOString() }))

// ── global error handler ──────────────────────────────────────────────────────

app.setErrorHandler((error: any, req, reply) => {
  const statusCode = error.statusCode || 500
  const message = error.message || 'Internal server error'

  if (statusCode === 500) app.log.error(error)

  reply.code(statusCode).send({ message })
})

// ── start ─────────────────────────────────────────────────────────────────────

const start = async () => {
  try {
    await redis.connect()
    await db.$connect()

    await app.listen({
      port: Number(process.env.PORT) || 3000,
      host: '0.0.0.0',
    })

    console.log('🌍 Meridian API running on port 3000')
  } catch (err) {
    app.log.error(err)
    process.exit(1)
  }
}

start()