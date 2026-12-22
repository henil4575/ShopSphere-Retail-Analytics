import { log } from '../log.js'

export class HttpError extends Error {
  constructor(status, message, details) {
    super(message)
    this.status = status
    this.details = details
  }
}
export const badRequest = (message, details) => new HttpError(400, message, details)
export const unauthorized = (message = 'Sign in to continue.') => new HttpError(401, message)
export const forbidden = (message = 'Your account does not have access to this.') => new HttpError(403, message)
export const notFound = (message = 'Not found.') => new HttpError(404, message)
export const conflict = (message, details) => new HttpError(409, message, details)
/** Something we depend on did not answer. The message is written for the shopper, so it is shown. */
export const upstreamFailed = (message) => new HttpError(502, message)

export const unknownRoute = (req, res) => {
  res.status(404).json({ error: { message: `There is nothing at ${req.method} ${req.path}.` } })
}

// Express spots error handlers by their four arguments.
export const errorHandler = (err, req, res, _next) => {
  let { status = 500, message, details } = err
  if (err.name === 'CastError') [status, message] = [404, 'Not found.']
  if (err.name === 'ValidationError') [status, message] = [400, Object.values(err.errors)[0]?.message ?? err.message]
  if (err.code === 11000) [status, message] = [409, 'That already exists.']
  if (err.name === 'MulterError') [status, message] = [400, 'That file is too large. Use an image under 5 MB.']
  if (status >= 500) {
    log.error({ err, path: req.path }, 'request failed')
    details = undefined
    if (!(err instanceof HttpError)) message = 'Something went wrong on our side. Try again in a moment.'
  }
  res.status(status).json({ error: { message, ...(details && { details }) } })
}
