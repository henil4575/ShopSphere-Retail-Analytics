import { createHash, randomUUID } from 'node:crypto'
import jwt from 'jsonwebtoken'
import { config } from '../config.js'
import { unauthorized } from '../middleware/errors.js'
import { User } from '../models/index.js'

const { accessSecret, refreshSecret, accessMinutes, refreshDays } = config.jwt
const DAY = 86_400_000
const OVERLAP = 30_000 // two tabs may refresh at once; allow the loser this long
const MAX_DEVICES = 10

const hash = (text) => createHash('sha256').update(text).digest('hex')

export const REFRESH_COOKIE = 'ss_refresh'
export const refreshCookieOptions = {
  httpOnly: true, sameSite: 'strict', secure: config.production, path: '/api/auth', maxAge: refreshDays * DAY,
}

const accessToken = (user) =>
  jwt.sign({ role: user.role }, accessSecret, { subject: user.id, expiresIn: `${accessMinutes}m`, algorithm: 'HS256' })

const refreshToken = (userId, sessionId) =>
  jwt.sign({ sid: sessionId }, refreshSecret, {
    subject: userId, jwtid: randomUUID(), expiresIn: `${refreshDays}d`, algorithm: 'HS256',
  })

const read = (token, secret) => {
  try {
    return jwt.verify(token, secret, { algorithms: ['HS256'] })
  } catch {
    return null
  }
}
export const readAccessToken = (token) => read(token, accessSecret)

export async function startSession(user) {
  const full = await User.findById(user.id).select('+sessions')
  full.sessions = full.sessions.filter((s) => s.expiresAt > new Date()).slice(-(MAX_DEVICES - 1))
  full.sessions.push({ tokenHash: 'pending', expiresAt: new Date(Date.now() + refreshDays * DAY) })
  const session = full.sessions.at(-1)
  const refresh = refreshToken(full.id, session.id)
  session.tokenHash = hash(refresh)
  await full.save()
  return { access: accessToken(full), refresh }
}

/**
 * Swaps a refresh token for a new pair. Each token works once. If an old one
 * turns up later, someone has a copy, so that device is signed out.
 */
export async function rotateSession(token) {
  const claims = token && read(token, refreshSecret)
  if (!claims) throw unauthorized('Your session has expired. Sign in again.')
  const user = await User.findById(claims.sub).select('+sessions')
  const session = user?.sessions.id(claims.sid)
  if (!session || session.expiresAt < new Date()) throw unauthorized('Your session has expired. Sign in again.')

  const presented = hash(token)
  if (session.tokenHash === presented) {
    const refresh = refreshToken(user.id, session.id)
    const swapped = await User.updateOne(
      { _id: user.id, sessions: { $elemMatch: { _id: session.id, tokenHash: presented } } },
      {
        $set: {
          'sessions.$.tokenHash': hash(refresh),
          'sessions.$.previousHash': presented,
          'sessions.$.rotatedAt': new Date(),
          'sessions.$.expiresAt': new Date(Date.now() + refreshDays * DAY),
        },
      },
    )
    // Lost a race with another tab: it already has the new cookie, so leave the cookie alone.
    return { user, access: accessToken(user), refresh: swapped.modifiedCount ? refresh : null }
  }
  if (session.previousHash === presented && Date.now() - session.rotatedAt < OVERLAP) {
    return { user, access: accessToken(user), refresh: null }
  }
  await User.updateOne({ _id: user.id }, { $pull: { sessions: { _id: session.id } } })
  throw unauthorized('Your session has expired. Sign in again.')
}

export async function endSession(token) {
  const claims = token && read(token, refreshSecret)
  if (claims) await User.updateOne({ _id: claims.sub }, { $pull: { sessions: { _id: claims.sid } } })
}
