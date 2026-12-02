import { GridSkeleton } from '@/components/ui/skeleton'

export default function Loading() {
  return (
    <div className="page pt-36" role="status" aria-label="Loading">
      <div className="skeleton mb-5 h-3 w-32" />
      <div className="skeleton mb-14 h-14 w-2/3 max-w-2xl" />
      <GridSkeleton count={8} />
    </div>
  )
}
