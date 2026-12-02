/**
 * YouTube Data API v3 quota accounting.
 * Quota resets at midnight Pacific Time; default project allowance is 10,000 units/day.
 * Costs: https://developers.google.com/youtube/v3/determine_quota_cost
 */
export const OPERATION_COST: Record<string, number> = {
  'channels.list': 1,
  'playlistItems.list': 1,
  'videos.list': 1,
  // Deliberately listed so it's visible how expensive it is — this project never calls it.
  'search.list': 100,
}

export interface QuotaLedger {
  /** Pacific-time date (YYYY-MM-DD) this ledger applies to. */
  date: string
  used: number
  requests: number
  byOperation: Record<string, { requests: number; units: number }>
  /** Pacific date on which quota was exhausted; no calls until the date changes. */
  exhaustedOn?: string | null
}

export function pacificDate(now = new Date()): string {
  return new Intl.DateTimeFormat('en-CA', {
    timeZone: 'America/Los_Angeles',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).format(now)
}

export class QuotaExceededError extends Error {
  constructor(message: string, readonly reason: 'budget' | 'api') {
    super(message)
    this.name = 'QuotaExceededError'
  }
}

export class QuotaTracker {
  ledger: QuotaLedger

  constructor(
    existing: QuotaLedger | undefined,
    readonly budget: number,
    private readonly now: () => Date = () => new Date(),
  ) {
    const today = pacificDate(this.now())
    this.ledger =
      existing && existing.date === today
        ? existing
        : { date: today, used: 0, requests: 0, byOperation: {}, exhaustedOn: null }
  }

  get remaining() {
    return Math.max(0, this.budget - this.ledger.used)
  }

  get isExhausted() {
    return this.ledger.exhaustedOn === pacificDate(this.now())
  }

  /** Throws before a request that would exceed the configured budget. */
  assertCanSpend(operation: string) {
    const cost = OPERATION_COST[operation] ?? 1
    if (this.isExhausted) {
      throw new QuotaExceededError('YouTube quota already exhausted today (Pacific time). Retry after the daily reset.', 'api')
    }
    if (this.ledger.used + cost > this.budget) {
      throw new QuotaExceededError(
        `Local daily budget of ${this.budget} units reached (${this.ledger.used} used). Raise YOUTUBE_DAILY_QUOTA_BUDGET or wait for reset.`,
        'budget',
      )
    }
  }

  record(operation: string) {
    const cost = OPERATION_COST[operation] ?? 1
    this.ledger.used += cost
    this.ledger.requests += 1
    const op = (this.ledger.byOperation[operation] ??= { requests: 0, units: 0 })
    op.requests += 1
    op.units += cost
  }

  markExhausted() {
    this.ledger.exhaustedOn = pacificDate(this.now())
  }
}
