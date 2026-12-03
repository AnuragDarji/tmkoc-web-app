'use client'
import { getAvatar } from '@/utils/fan'
import { formatWatchTime } from '@/utils/format'
import { siteConfig } from '@/config/site'

export interface CertificateData {
  displayName: string
  avatar: string
  episodesWatched: number
  completed: number
  totalWatchSeconds: number
  streak: number
  levelTitle: string
}

const W = 1080
const H = 1920
const NOIR = '#0E0D0B'
const GOLD = '#CBB68B'
const IVORY = '#EFE9DD'
const STONE = '#A69D8D'
const MUTED = '#716B60'

function fontVar(name: string, fallback: string) {
  const v = getComputedStyle(document.documentElement).getPropertyValue(name).trim()
  return v || fallback
}

function spaced(ctx: CanvasRenderingContext2D, px: number) {
  if ('letterSpacing' in ctx) (ctx as CanvasRenderingContext2D & { letterSpacing: string }).letterSpacing = `${px}px`
}

function fitText(ctx: CanvasRenderingContext2D, text: string, font: (size: number) => string, max: number, start: number) {
  let size = start
  ctx.font = font(size)
  while (ctx.measureText(text).width > max && size > 28) {
    size -= 4
    ctx.font = font(size)
  }
  return size
}

/** Loads (and caches) an avatar image so the canvas can draw it. Resolves null if it fails. */
const imageCache = new Map<string, Promise<HTMLImageElement | null>>()
function loadImage(src: string): Promise<HTMLImageElement | null> {
  let p = imageCache.get(src)
  if (!p) {
    p = new Promise((resolve) => {
      const img = new Image()
      img.onload = () => resolve(img)
      img.onerror = () => resolve(null)
      img.src = src
    })
    imageCache.set(src, p)
  }
  return p
}

/** Renders the 1080×1920 fan certificate to a canvas (story format, shareable). */
export async function renderCertificate(canvas: HTMLCanvasElement, d: CertificateData) {
  const display = fontVar('--font-bodoni', 'Georgia, serif')
  const sans = fontVar('--font-inter', 'system-ui, sans-serif')
  const avatar = getAvatar(d.avatar)
  const [, , , avatarImg] = await Promise.all([
    document.fonts.load(`400 80px ${display}`).catch(() => {}),
    document.fonts.load(`italic 400 80px ${display}`).catch(() => {}),
    document.fonts.load(`500 24px ${sans}`).catch(() => {}),
    loadImage(avatar.src),
  ])

  canvas.width = W
  canvas.height = H
  const ctx = canvas.getContext('2d')!
  ctx.fillStyle = NOIR
  ctx.fillRect(0, 0, W, H)

  // Soft vignette + film grain (monochrome only)
  const v = ctx.createRadialGradient(W / 2, H * 0.42, 200, W / 2, H * 0.42, H * 0.75)
  v.addColorStop(0, '#1d1a15')
  v.addColorStop(1, NOIR)
  ctx.fillStyle = v
  ctx.fillRect(0, 0, W, H)
  let seed = 7
  const rnd = () => ((seed = (seed * 16807) % 2147483647) / 2147483647)
  for (let i = 0; i < 14000; i++) {
    ctx.fillStyle = `rgba(239,233,221,${rnd() * 0.035})`
    ctx.fillRect(rnd() * W, rnd() * H, 1.4, 1.4)
  }

  // Double hairline frame
  ctx.strokeStyle = 'rgba(203,182,139,0.55)'
  ctx.lineWidth = 2
  ctx.strokeRect(56, 56, W - 112, H - 112)
  ctx.strokeStyle = 'rgba(203,182,139,0.22)'
  ctx.lineWidth = 1.5
  ctx.strokeRect(78, 78, W - 156, H - 156)

  ctx.textAlign = 'center'
  ctx.textBaseline = 'alphabetic'

  // Wordmark
  spaced(ctx, 18)
  ctx.fillStyle = IVORY
  ctx.font = `400 58px ${display}`
  ctx.fillText('GOKULDHAM', W / 2 + 9, 210)
  spaced(ctx, 6)
  ctx.fillStyle = GOLD
  ctx.font = `italic 400 34px ${display}`
  ctx.fillText('noir', W / 2, 262)
  ctx.fillRect(W / 2 - 120, 250, 60, 1.5)
  ctx.fillRect(W / 2 + 60, 250, 60, 1.5)

  // Title
  spaced(ctx, 9)
  ctx.font = `500 24px ${sans}`
  ctx.fillStyle = GOLD
  ctx.fillText('THIS CERTIFIES THAT', W / 2 + 4, 420)

  // Avatar disc
  const cy = 600
  const outerR = 130
  const innerR = 116
  ctx.beginPath()
  ctx.arc(W / 2, cy, outerR, 0, Math.PI * 2)
  ctx.fillStyle = '#171512'
  ctx.fill()

  if (avatarImg) {
    // Cover-fit the image into the inner circle
    ctx.save()
    ctx.beginPath()
    ctx.arc(W / 2, cy, innerR, 0, Math.PI * 2)
    ctx.clip()
    const scale = Math.max((innerR * 2) / avatarImg.width, (innerR * 2) / avatarImg.height)
    const dw = avatarImg.width * scale
    const dh = avatarImg.height * scale
    ctx.drawImage(avatarImg, W / 2 - dw / 2, cy - dh / 2, dw, dh)
    ctx.restore()
  } else {
    // Fallback: first letter of the avatar label
    spaced(ctx, 0)
    ctx.fillStyle = GOLD
    ctx.font = `italic 400 132px ${display}`
    ctx.textBaseline = 'middle'
    ctx.fillText(avatar.label.charAt(0).toUpperCase(), W / 2, cy + 6)
    ctx.textBaseline = 'alphabetic'
  }

  // Gold rings
  ctx.beginPath()
  ctx.arc(W / 2, cy, outerR, 0, Math.PI * 2)
  ctx.strokeStyle = GOLD
  ctx.lineWidth = 2.5
  ctx.stroke()
  ctx.beginPath()
  ctx.arc(W / 2, cy, innerR, 0, Math.PI * 2)
  ctx.strokeStyle = 'rgba(203,182,139,0.3)'
  ctx.lineWidth = 1.5
  ctx.stroke()

  // Name
  const name = d.displayName || 'Anonymous Fan'
  spaced(ctx, 0)
  ctx.fillStyle = IVORY
  fitText(ctx, name, (s) => `400 ${s}px ${display}`, W - 260, 112)
  ctx.fillText(name, W / 2, 880)

  ctx.fillStyle = STONE
  ctx.font = `italic 400 40px ${display}`
  ctx.fillText('is a certified devotee of Gokuldham Society', W / 2, 950)

  // Level
  spaced(ctx, 7)
  ctx.font = `500 22px ${sans}`
  ctx.fillStyle = MUTED
  ctx.fillText('FAN LEVEL', W / 2 + 3, 1060)
  spaced(ctx, 0)
  ctx.fillStyle = GOLD
  fitText(ctx, d.levelTitle, (s) => `italic 400 ${s}px ${display}`, W - 260, 64)
  ctx.fillText(d.levelTitle, W / 2, 1130)

  ctx.fillStyle = 'rgba(203,182,139,0.35)'
  ctx.fillRect(160, 1200, W - 320, 1.5)

  // Stats (2×2)
  const stats: [string, string][] = [
    [d.episodesWatched.toLocaleString('en-IN'), 'EPISODES WATCHED'],
    [formatWatchTime(d.totalWatchSeconds), 'TOTAL WATCH TIME'],
    [d.completed.toLocaleString('en-IN'), 'COMPLETED'],
    [`${d.streak} day${d.streak === 1 ? '' : 's'}`, 'WATCHING STREAK'],
  ]
  stats.forEach(([value, label], i) => {
    const x = i % 2 === 0 ? W * 0.3 : W * 0.7
    const y = i < 2 ? 1340 : 1530
    spaced(ctx, 0)
    ctx.fillStyle = IVORY
    fitText(ctx, value, (s) => `400 ${s}px ${display}`, W * 0.36, 92)
    ctx.fillText(value, x, y)
    spaced(ctx, 6)
    ctx.fillStyle = STONE
    ctx.font = `500 20px ${sans}`
    ctx.fillText(label, x + 3, y + 52)
  })
  ctx.fillStyle = 'rgba(203,182,139,0.22)'
  ctx.fillRect(W / 2, 1270, 1.5, 340)

  // Footer
  ctx.fillStyle = 'rgba(203,182,139,0.35)'
  ctx.fillRect(160, 1680, W - 320, 1.5)
  spaced(ctx, 6)
  ctx.font = `500 20px ${sans}`
  ctx.fillStyle = MUTED
  const issued = new Date().toLocaleDateString('en-IN', { day: 'numeric', month: 'long', year: 'numeric' }).toUpperCase()
  ctx.fillText(`ISSUED ${issued}`, W / 2 + 3, 1740)
  ctx.fillStyle = GOLD
  ctx.fillText(siteConfig.url.replace(/^https?:\/\//, '').toUpperCase(), W / 2 + 3, 1782)
  spaced(ctx, 0)
  ctx.font = `italic 400 24px ${display}`
  ctx.fillStyle = MUTED
  ctx.fillText('An unofficial fan certificate · Taarak Mehta Ka Ooltah Chashmah', W / 2, 1826)
}

export async function downloadCertificate(d: CertificateData) {
  const canvas = document.createElement('canvas')
  await renderCertificate(canvas, d)
  const blob = await new Promise<Blob | null>((r) => canvas.toBlob(r, 'image/png'))
  if (!blob) throw new Error('Could not create image')
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = `gokuldham-noir-fan-certificate-${(d.displayName || 'fan').toLowerCase().replace(/[^a-z0-9]+/g, '-')}.png`
  document.body.appendChild(a)
  a.click()
  a.remove()
  setTimeout(() => URL.revokeObjectURL(url), 2000)
}