export default function Loading() {
  return (
    <div className="mx-auto max-w-[1500px] px-4 py-8 sm:px-6" role="status" aria-label="Loading results">
      <div className="skeleton h-8 w-40" />
      <div className="skeleton mt-4 h-28 w-full rounded-2xl" />
      <div className="mt-6 grid grid-cols-[repeat(auto-fill,minmax(9rem,1fr))] gap-x-3 gap-y-6 sm:grid-cols-[repeat(auto-fill,minmax(11rem,1fr))]">
        {Array.from({ length: 12 }, (_, i) => <div key={i} className="skeleton aspect-[2/3] w-full" />)}
      </div>
    </div>
  );
}
