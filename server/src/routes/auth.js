import { Router } from 'express'
import { z } from 'zod'
import { signedIn } from '../middleware/auth.js'
import { conflict, unauthorized } from '../middleware/errors.js'
import { authLimit } from '../middleware/limits.js'
import { validate } from '../middleware/validate.js'
import { User } from '../models/index.js'
import { REFRESH_COOKIE, endSession, refreshCookieOptions, rotateSession, startSession } from '../services/tokens.js'
import { email, password, personName } from './schemas.js'

export const auth = Router()

const signIn = async (res, user, status = 200) => {
  const { access, refresh } = await startSession(user)
  res.cookie(REFRESH_COOKIE, refresh, refreshCookieOptions)
  res.status(status).json({ user: user.toPublic(), accessToken: access })
}

auth.post('/register', authLimit, validate({ body: z.object({ name: personName, email, password }) }), async (req, res) => {
  const { password: plain, ...details } = req.valid.body
  if (await User.exists({ email: details.email })) throw conflict('That email already has an account. Sign in instead.')
  const user = await User.create({ ...details, passwordHash: await User.hashPassword(plain) })
  await signIn(res, user, 201)
})

// Compared against when the email is unknown, so both answers take the same time.
const nobody = User.hashPassword('no such account')

auth.post('/login', authLimit, validate({ body: z.object({ email, password: z.string().min(1, 'Enter your password.').max(200) }) }), async (req, res) => {
  const user = await User.findOne({ email: req.valid.body.email }).select('+passwordHash')
  const matches = await (user ?? new User({ passwordHash: await nobody })).checkPassword(req.valid.body.password)
  if (!user || !matches) throw unauthorized('That email and password do not match.')
  await signIn(res, user)
})

auth.post('/refresh', async (req, res) => {
  const { user, access, refresh } = await rotateSession(req.cookies[REFRESH_COOKIE])
  if (refresh) res.cookie(REFRESH_COOKIE, refresh, refreshCookieOptions)
  res.json({ user: user.toPublic(), accessToken: access })
})

auth.post('/logout', async (req, res) => {
  await endSession(req.cookies[REFRESH_COOKIE])
  const { maxAge: _maxAge, ...options } = refreshCookieOptions
  res.clearCookie(REFRESH_COOKIE, options).status(204).end()
})

auth.get('/me', signedIn, async (req, res) => {
  const user = await User.findById(req.user.id)
  if (!user) throw unauthorized()
  res.json({ user: user.toPublic() })
})
