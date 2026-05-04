import type { FastifyInstance } from 'fastify'
import { getUserProfile, followUser, unfollowUser, getFollowers, getFollowing } from './users.service'

export async function userRoutes(app: FastifyInstance) {

  // GET /users/:username
  app.get('/:username', async (req, reply) => {
    const { username } = req.params as { username: string }
    const viewerId = (req as any).user?.sub
    const profile = await getUserProfile(username, viewerId)
    return reply.send(profile)
  })

  // POST /users/:userId/follow  (protected)
  app.post('/:userId/follow', { preHandler: [app.authenticate] }, async (req, reply) => {
    const followerId = (req.user as { sub: string }).sub
    const { userId: followingId } = req.params as { userId: string }
    const result = await followUser(followerId, followingId)
    return reply.code(201).send(result)
  })

  // DELETE /users/:userId/follow  (protected)
  app.delete('/:userId/follow', { preHandler: [app.authenticate] }, async (req, reply) => {
    const followerId = (req.user as { sub: string }).sub
    const { userId: followingId } = req.params as { userId: string }
    const result = await unfollowUser(followerId, followingId)
    return reply.send(result)
  })

  // GET /users/:userId/followers
  app.get('/:userId/followers', async (req, reply) => {
    const { userId } = req.params as { userId: string }
    const { cursor, limit } = req.query as { cursor?: string; limit?: string }
    const result = await getFollowers(userId, cursor, limit ? parseInt(limit) : 20)
    return reply.send(result)
  })

  // GET /users/:userId/following
  app.get('/:userId/following', async (req, reply) => {
    const { userId } = req.params as { userId: string }
    const { cursor, limit } = req.query as { cursor?: string; limit?: string }
    const result = await getFollowing(userId, cursor, limit ? parseInt(limit) : 20)
    return reply.send(result)
  })
}