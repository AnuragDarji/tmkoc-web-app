/** Loads .env.local / .env for CLI scripts (Next.js does this automatically for the app). */
import fs from 'node:fs'
import path from 'node:path'

export function loadEnv(root = process.cwd()) {
  for (const file of ['.env.local', '.env']) {
    const p = path.join(root, file)
    if (!fs.existsSync(p)) continue
    for (const line of fs.readFileSync(p, 'utf8').split(/\r?\n/)) {
      const m = /^\s*([A-Z0-9_]+)\s*=\s*(.*)\s*$/.exec(line)
      if (!m || line.trim().startsWith('#')) continue
      const [, key, rawVal] = m
      if (process.env[key] !== undefined) continue
      process.env[key] = rawVal.replace(/^(['"])(.*)\1$/, '$2')
    }
  }
}

export function parseArgs(argv = process.argv.slice(2)) {
  const flags: Record<string, string | boolean> = {}
  const positional: string[] = []
  for (let i = 0; i < argv.length; i++) {
    const a = argv[i]
    if (a.startsWith('--')) {
      const [k, v] = a.slice(2).split('=')
      if (v !== undefined) flags[k] = v
      else if (argv[i + 1] && !argv[i + 1].startsWith('--')) flags[k] = argv[++i]
      else flags[k] = true
    } else positional.push(a)
  }
  return { flags, positional }
}
