/** Reads .env from the top of the repository, if there is one. Anything already set in the environment wins. */
export function readEnvFile() {
  try {
    process.loadEnvFile(new URL('../../.env', import.meta.url))
  } catch (err) {
    if (err.code !== 'ENOENT') throw err
  }
}
