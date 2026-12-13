/**
 * Placeholder shown while a portal page loads (used by the segment loading.tsx files).
 *
 * The loading.tsx files matter beyond the visual: they put each page in its own Suspense
 * boundary. Large pages (e.g. the account tables) are streamed by React in several chunks;
 * without a boundary, hydration could reach a chunk that had not arrived yet and fail with
 * React error #418. Inside a boundary, React simply waits for the chunk.
 */
export function PageSkeleton() {
  return (
    <div className="animate-pulse" aria-busy="true" aria-label="Loading">
      <div className="mb-5 h-[76px] rounded-xl bg-surface shadow-sm ring-1 ring-line" />
      <div className="card mb-4 h-12" />
      <div className="card overflow-hidden">
        <div className="h-12 bg-brand-light/60" />
        <div className="space-y-3 p-5">
          {[0, 1, 2, 3, 4].map((i) => (
            <div key={i} className="h-4 rounded bg-line" style={{ width: `${90 - i * 9}%` }} />
          ))}
        </div>
      </div>
    </div>
  );
}
