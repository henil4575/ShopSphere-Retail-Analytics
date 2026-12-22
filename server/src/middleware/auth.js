import { User } from '../models/index.js'
import { readAccessToken } from '../services/tokens.js'
import { forbidden, unauthorized } from './errors.js'

const bearer = (req) => req.get('authorization')?.match(/^Bearer (.+)$/)?.[1]

/** Anyone with a valid access token. Puts { id, role } on req.user. */
export const signedIn = (req, res, next) => {
  const token = bearer(req)
  if (!token) throw unauthorized()
  const claims = readAccessToken(token)
  if (!claims) throw unauthorized('Your session has expired. Sign in again.')
  req.user = { id: claims.sub, role: claims.role }
  next()
}

/**
 * Signed in, with this role right now. The role is read from the database
 * rather than the token, so taking admin away works immediately.
 */
export const role = (name) => [signedIn, async (req, res, next) => {
  const user = await User.findById(req.user.id).select('role')
  if (!user) throw unauthorized()
  if (user.role !== name) throw forbidden()
  next()
}]
