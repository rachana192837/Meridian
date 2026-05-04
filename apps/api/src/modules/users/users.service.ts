import { db } from '../../lib/db'

export async function getUserProfile(username: string, viewerId?: string) {
  const user = await db.user.findUnique({
    where: { username },
    select: {
      id: true,
      username: true,
      bio: true,
      avatarUrl: true,
      createdAt: true,
      _count: { select: { followers: true, following: true } },
    },
  })

  if (!user) throw { statusCode: 404, message: 'User not found' }

  // Check if viewer follows this user
  let isFollowing = false
  if (viewerId && viewerId !== user.id) {
    const follow = await db.follow.findUnique({
      where: { followerId_followingId: { followerId: viewerId, followingId: user.id } },
    })
    isFollowing = !!follow
  }

  return { ...user, isFollowing }
}

export async function followUser(followerId: string, followingId: string) {
  if (followerId === followingId) {
    throw { statusCode: 400, message: "You can't follow yourself" }
  }

  const target = await db.user.findUnique({ where: { id: followingId } })
  if (!target) throw { statusCode: 404, message: 'User not found' }

  // upsert — safe to call even if already following
  await db.follow.upsert({
    where: { followerId_followingId: { followerId, followingId } },
    create: { followerId, followingId },
    update: {},
  })

  return { message: `Following ${target.username}` }
}

export async function unfollowUser(followerId: string, followingId: string) {
  await db.follow.deleteMany({ where: { followerId, followingId } })
  return { message: 'Unfollowed' }
}

export async function getFollowers(userId: string, cursor?: string, limit = 20) {
  const followers = await db.follow.findMany({
    where: { followingId: userId },
    take: limit + 1,
    cursor: cursor ? { id: cursor } : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      follower: { select: { id: true, username: true, bio: true, avatarUrl: true } },
    },
  })

  const hasMore = followers.length > limit
  const items = hasMore ? followers.slice(0, -1) : followers
  const nextCursor = hasMore ? items[items.length - 1].id : null

  return { items: items.map(f => f.follower), nextCursor }
}

export async function getFollowing(userId: string, cursor?: string, limit = 20) {
  const following = await db.follow.findMany({
    where: { followerId: userId },
    take: limit + 1,
    cursor: cursor ? { id: cursor } : undefined,
    orderBy: { createdAt: 'desc' },
    include: {
      following: { select: { id: true, username: true, bio: true, avatarUrl: true } },
    },
  })

  const hasMore = following.length > limit
  const items = hasMore ? following.slice(0, -1) : following
  const nextCursor = hasMore ? items[items.length - 1].id : null

  return { items: items.map(f => f.following), nextCursor }
}