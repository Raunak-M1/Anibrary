/** Shared skeleton blocks so every route can show a calm loading state without layout shift. */
export function PageSkeleton({
  title = true,
  rows = 6,
}: {
  title?: boolean;
  rows?: number;
}) {
  return (
    <div className="mx-auto max-w-2xl px-4 py-8 sm:px-6" aria-hidden>
      {title && <div className="skeleton h-7 w-40" />}
      <div className="mt-6 grid gap-3">
        {Array.from({ length: rows }).map((_, i) => (
          <div key={i} className="skeleton h-16 w-full" />
        ))}
      </div>
    </div>
  );
}

export function GridSkeleton({ cards = 8 }: { cards?: number }) {
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6" aria-hidden>
      <div className="skeleton h-7 w-40" />
      <div className="mt-6 grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
        {Array.from({ length: cards }).map((_, i) => (
          <div key={i} className="grid gap-2">
            <div className="skeleton aspect-[2/3] w-full" />
            <div className="skeleton h-4 w-3/4" />
          </div>
        ))}
      </div>
    </div>
  );
}
