'use client'
import { useCallback, useEffect, useState } from 'react'
import { useForm } from 'react-hook-form'
import { zodResolver } from '@hookform/resolvers/zod'
import { z } from 'zod'
import { Flag, Pencil, ThumbsUp, Trash2 } from 'lucide-react'
import type { CommentDTO } from '@/types'
import { useProfile } from '@/hooks/use-local'
import { updateProfile } from '@/lib/storage/actions'
import { displayNameSchema } from '@/lib/validation/schemas'
import { Monogram } from '@/components/ui/monogram'
import { DEFAULT_AVATAR } from '@/utils/fan'

const formSchema = z.object({
  displayName: displayNameSchema,
  comment: z.string().trim().min(2, 'Too short').max(1000, 'Max 1000 characters'),
  website: z.string().max(0).optional(),
})
type FormValues = z.infer<typeof formSchema>

interface ListResponse {
  items: CommentDTO[]
  page: number
  total: number
  totalPages: number
}

function timeAgo(iso: string) {
  const s = (Date.now() - new Date(iso).getTime()) / 1000
  if (s < 60) return 'just now'
  if (s < 3600) return `${Math.floor(s / 60)}m ago`
  if (s < 86400) return `${Math.floor(s / 3600)}h ago`
  if (s < 2592000) return `${Math.floor(s / 86400)}d ago`
  return new Date(iso).toLocaleDateString('en-IN', { day: 'numeric', month: 'short', year: 'numeric' })
}

export function Comments({ episodeId }: { episodeId: number }) {
  const profile = useProfile()
  const [sort, setSort] = useState<'newest' | 'top'>('newest')
  const [page, setPage] = useState(1)
  const [data, setData] = useState<ListResponse | null>(null)
  const [status, setStatus] = useState<'loading' | 'ready' | 'disabled' | 'error'>('loading')
  const [formError, setFormError] = useState<string | null>(null)
  const [notice, setNotice] = useState<string | null>(null)

  const headers = useCallback(
    (): HeadersInit => ({
      'Content-Type': 'application/json',
      ...(profile ? { 'x-owner-token': profile.ownerToken, 'x-visitor-id': profile.visitorId } : {}),
    }),
    [profile],
  )

  const load = useCallback(async () => {
    if (!profile) return
    try {
      const r = await fetch(`/api/comments?episodeId=${episodeId}&sort=${sort}&page=${page}`, { headers: headers(), cache: 'no-store' })
      if (r.status === 503) {
        const body = await r.json().catch(() => ({}))
        setStatus(body.disabled ? 'disabled' : 'error')
        return
      }
      if (!r.ok) throw new Error()
      setData(await r.json())
      setStatus('ready')
    } catch {
      setStatus('error')
    }
  }, [episodeId, sort, page, headers, profile])

  useEffect(() => {
    // eslint-disable-next-line react-hooks/set-state-in-effect -- fetch on dependency change
    load()
  }, [load])

  const form = useForm<FormValues>({ resolver: zodResolver(formSchema), defaultValues: { displayName: '', comment: '', website: '' } })
  useEffect(() => {
    if (profile?.displayName && !form.getValues('displayName')) form.setValue('displayName', profile.displayName)
  }, [profile, form])

  async function onSubmit(values: FormValues) {
    setFormError(null)
    const r = await fetch('/api/comments', {
      method: 'POST',
      headers: headers(),
      body: JSON.stringify({ episodeId, displayName: values.displayName, avatar: profile?.avatar ?? DEFAULT_AVATAR, comment: values.comment, website: values.website ?? '' }),
    })
    if (!r.ok) {
      setFormError((await r.json().catch(() => ({}))).error ?? 'Could not post comment')
      return
    }
    if (profile && !profile.displayName) updateProfile({ displayName: values.displayName })
    form.reset({ displayName: values.displayName, comment: '', website: '' })
    setSort('newest')
    setPage(1)
    await load()
  }

  async function act(url: string, init: RequestInit, msg?: string) {
    const r = await fetch(url, { ...init, headers: headers() })
    if (!r.ok) {
      setNotice((await r.json().catch(() => ({}))).error ?? 'Action failed')
      return false
    }
    if (msg) setNotice(msg)
    await load()
    return true
  }

  if (status === 'disabled') return null

  return (
    <section aria-labelledby="comments-title" className="border-t border-line pt-14">
      <div className="mb-10 flex flex-wrap items-end justify-between gap-6">
        <div>
          <p className="eyebrow mb-3">The Society Notice Board</p>
          <h2 id="comments-title" className="font-display text-[2rem] text-ivory">
            Comments {data ? <span className="text-muted">· {data.total}</span> : null}
          </h2>
        </div>
        <div className="flex border border-line" role="tablist" aria-label="Sort comments">
          {(['newest', 'top'] as const).map((s) => (
            <button
              key={s}
              role="tab"
              aria-selected={sort === s}
              onClick={() => {
                setSort(s)
                setPage(1)
              }}
              className={`min-h-10 px-5 text-[0.65rem] uppercase tracking-(--tracking-tight-label) ${sort === s ? 'bg-gold text-noir' : 'text-stone hover:text-ivory'}`}
            >
              {s === 'newest' ? 'Newest First' : 'Top Comments'}
            </button>
          ))}
        </div>
      </div>

      <form onSubmit={form.handleSubmit(onSubmit)} className="mb-12 grid gap-4 border border-line p-5 sm:p-6" noValidate>
        <div className="flex items-center gap-4">
          <Monogram id={profile?.avatar} size={40} />
          <div className="flex-1">
            <label className="sr-only" htmlFor="c-name">Display name</label>
            <input id="c-name" {...form.register('displayName')} placeholder="Your display name" className="field" maxLength={32} />
            {form.formState.errors.displayName && <p className="mt-1 text-xs text-danger">{form.formState.errors.displayName.message}</p>}
          </div>
        </div>
        <div>
          <label className="sr-only" htmlFor="c-body">Comment</label>
          <textarea id="c-body" {...form.register('comment')} rows={3} placeholder="Share a thought about this episode…" className="field min-h-24 py-3" maxLength={1000} />
          {form.formState.errors.comment && <p className="mt-1 text-xs text-danger">{form.formState.errors.comment.message}</p>}
        </div>
        {/* Honeypot (hidden from humans) */}
        <input {...form.register('website')} tabIndex={-1} autoComplete="off" className="hidden" aria-hidden />
        <div className="flex flex-wrap items-center justify-between gap-3">
          <p className="text-xs text-muted">No account needed. Only this browser can edit or delete your comments.</p>
          <button type="submit" className="btn btn-gold" disabled={form.formState.isSubmitting || !profile}>
            {form.formState.isSubmitting ? 'Posting…' : 'Post Comment'}
          </button>
        </div>
        {formError && <p className="text-sm text-danger" role="alert">{formError}</p>}
      </form>

      {notice && (
        <p className="mb-6 text-sm text-gold" role="status" onClick={() => setNotice(null)}>
          {notice}
        </p>
      )}
      {status === 'loading' && <p className="meta">Loading comments…</p>}
      {status === 'error' && <p className="text-sm text-stone">Comments are temporarily unavailable.</p>}
      {status === 'ready' && data && data.items.length === 0 && <p className="text-sm text-stone">No comments yet — be the first to start the conversation.</p>}

      {data && data.items.length > 0 && (
        <ul className="divide-y divide-line border-y border-line">
          {data.items.map((c) => (
            <CommentItem
              key={c.id}
              c={c}
              onLike={() => act(`/api/comments/${c.id}/like`, { method: 'POST' })}
              onReport={() => act(`/api/comments/${c.id}/report`, { method: 'POST' }, 'Thanks — the comment was reported for review.')}
              onDelete={() => act(`/api/comments/${c.id}`, { method: 'DELETE' })}
              onEdit={(text) => act(`/api/comments/${c.id}`, { method: 'PATCH', body: JSON.stringify({ comment: text }) })}
            />
          ))}
        </ul>
      )}

      {data && data.totalPages > 1 && (
        <nav className="mt-8 flex items-center justify-center gap-3" aria-label="Comment pages">
          <button className="btn btn-outline" disabled={page <= 1} onClick={() => setPage((p) => p - 1)}>
            Previous
          </button>
          <span className="meta">
            Page {data.page} of {data.totalPages}
          </span>
          <button className="btn btn-outline" disabled={page >= data.totalPages} onClick={() => setPage((p) => p + 1)}>
            Next
          </button>
        </nav>
      )}
    </section>
  )
}

function CommentItem({ c, onLike, onReport, onDelete, onEdit }: { c: CommentDTO; onLike: () => void; onReport: () => void; onDelete: () => void; onEdit: (t: string) => Promise<boolean> }) {
  const [editing, setEditing] = useState(false)
  const [text, setText] = useState(c.comment)
  const [confirmDelete, setConfirmDelete] = useState(false)
  return (
    <li className="flex gap-4 py-6">
      <Monogram id={c.avatar} size={38} />
      <div className="min-w-0 flex-1">
        <p className="flex flex-wrap items-center gap-x-3 gap-y-1">
          <span className="text-sm font-medium text-ivory">{c.displayName}</span>
          {c.isMine && <span className="meta text-gold">You</span>}
          <span className="meta text-muted">
            {timeAgo(c.createdAt)}
            {c.edited ? ' · edited' : ''}
          </span>
        </p>
        {editing ? (
          <div className="mt-3 grid gap-3">
            <textarea value={text} onChange={(e) => setText(e.target.value)} className="field min-h-20 py-3" maxLength={1000} aria-label="Edit comment" />
            <div className="flex gap-2">
              <button className="btn btn-gold" onClick={async () => (await onEdit(text)) && setEditing(false)} disabled={text.trim().length < 2}>
                Save
              </button>
              <button className="btn btn-ghost" onClick={() => setEditing(false)}>
                Cancel
              </button>
            </div>
          </div>
        ) : (
          <p className="mt-2 whitespace-pre-line break-words text-[0.92rem] leading-relaxed text-stone">{c.comment}</p>
        )}
        <div className="mt-3 flex flex-wrap items-center gap-5">
          <button onClick={onLike} aria-pressed={c.likedByMe} className={`inline-flex min-h-8 items-center gap-1.5 text-xs ${c.likedByMe ? 'text-gold' : 'text-muted hover:text-ivory'}`}>
            <ThumbsUp className="size-3.5" strokeWidth={1.4} fill={c.likedByMe ? 'currentColor' : 'none'} /> {c.likes}
          </button>
          {c.isMine ? (
            <>
              <button onClick={() => setEditing(true)} className="inline-flex min-h-8 items-center gap-1.5 text-xs text-muted hover:text-ivory">
                <Pencil className="size-3.5" strokeWidth={1.4} /> Edit
              </button>
              {confirmDelete ? (
                <span className="inline-flex items-center gap-3 text-xs">
                  <span className="text-stone">Delete?</span>
                  <button onClick={onDelete} className="text-danger hover:underline">Yes, delete</button>
                  <button onClick={() => setConfirmDelete(false)} className="text-muted hover:text-ivory">Cancel</button>
                </span>
              ) : (
                <button onClick={() => setConfirmDelete(true)} className="inline-flex min-h-8 items-center gap-1.5 text-xs text-muted hover:text-danger">
                  <Trash2 className="size-3.5" strokeWidth={1.4} /> Delete
                </button>
              )}
            </>
          ) : (
            <button onClick={onReport} className="inline-flex min-h-8 items-center gap-1.5 text-xs text-muted hover:text-ivory">
              <Flag className="size-3.5" strokeWidth={1.4} /> Report
            </button>
          )}
        </div>
      </div>
    </li>
  )
}
