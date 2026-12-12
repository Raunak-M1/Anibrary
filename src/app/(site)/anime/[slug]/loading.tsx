export default function Loading() {
  return (
    <div className="mx-auto grid max-w-[1200px] gap-8 px-4 pb-8 pt-10 sm:px-6 md:grid-cols-[16rem_1fr] md:pt-16" role="status" aria-label="Loading anime">
      <div className="skeleton mx-auto aspect-[2/3] w-56 md:w-64" />
      <div className="space-y-3 self-end"><div className="skeleton mx-auto h-10 w-2/3 md:mx-0" /><div className="skeleton mx-auto h-5 w-1/3 md:mx-0" /><div className="skeleton h-24 w-full max-w-3xl" /><div className="skeleton h-12 w-64" /></div>
    </div>
  );
}
