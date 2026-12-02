import 'server-only'

/** Server-only configuration. Never import from client components. */
export const serverConfig = {
  mongoUri: process.env.MONGODB_URI || '',
  mongoDb: process.env.MONGODB_DB || 'tmkoc',
  commentsEnabled: process.env.COMMENTS_ENABLED !== 'false',
  leaderboardEnabled: process.env.LEADERBOARD_ENABLED !== 'false',
  anonHashSecret: process.env.ANON_HASH_SECRET || '',
  reportHideThreshold: Math.max(1, Number(process.env.COMMENT_REPORT_HIDE_THRESHOLD) || 3),
}

export const hasDatabase = () => Boolean(serverConfig.mongoUri)
