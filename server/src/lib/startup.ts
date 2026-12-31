/** Why this server must not start, or null. */
export function startupProblem(env: NodeJS.ProcessEnv): string | null {
  if (env.NODE_ENV !== 'production') return null
  if (!env.CORS_ORIGIN) return 'CORS_ORIGIN must be set in production'
  // Anyone who knows the secret can log in as anyone
  if (!env.JWT_SECRET || env.JWT_SECRET.length < 32 || env.JWT_SECRET.startsWith('change_me')) {
    return 'JWT_SECRET must be a random value of at least 32 characters. Create one with: openssl rand -hex 32'
  }
  return null
}
