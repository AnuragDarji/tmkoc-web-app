'use client'
/** Loads the official YouTube IFrame Player API exactly once. (Playback only — not the Data API.) */
let promise: Promise<typeof YT> | null = null

export function loadYouTubeIframeApi(): Promise<typeof YT> {
  if (typeof window === 'undefined') return Promise.reject(new Error('browser only'))
  if (window.YT?.Player) return Promise.resolve(window.YT)
  if (promise) return promise
  promise = new Promise((resolve, reject) => {
    const w = window as Window & { onYouTubeIframeAPIReady?: () => void }
    const previous = w.onYouTubeIframeAPIReady
    w.onYouTubeIframeAPIReady = () => {
      previous?.()
      resolve(window.YT)
    }
    const s = document.createElement('script')
    s.src = 'https://www.youtube.com/iframe_api'
    s.async = true
    s.onerror = () => {
      promise = null
      reject(new Error('Could not load the YouTube player'))
    }
    document.head.appendChild(s)
  })
  return promise
}

/** YouTube player error codes → human messages. 101/150 = owner disallows embedding / region-blocked. */
export const YT_ERRORS: Record<number, string> = {
  2: 'Invalid video reference',
  5: 'This video cannot be played in an HTML5 player',
  100: 'This video was removed or made private',
  101: 'The owner does not allow playback on other websites, or it is unavailable in your region',
  150: 'The owner does not allow playback on other websites, or it is unavailable in your region',
}
