import { badRequest } from './errors.js'

/**
 * Checks parts of a request against zod schemas and puts the result on req.valid.
 * validate({ body: schema, query: schema, params: schema })
 */
export const validate = (schemas) => (req, res, next) => {
  req.valid = {}
  const details = {}
  for (const [part, schema] of Object.entries(schemas)) {
    const result = schema.safeParse(req[part] ?? {})
    if (result.success) req.valid[part] = result.data
    else for (const issue of result.error.issues) details[issue.path.join('.') || part] ??= issue.message
  }
  const first = Object.values(details)[0]
  if (first) throw badRequest(first, details)
  next()
}
