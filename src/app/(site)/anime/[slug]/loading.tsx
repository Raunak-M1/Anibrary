export default function Loading() {
  return (
    <div className="mx-auto grid max-w-[1500px] gap-6 px-4 py-10 sm:px-6 md:grid-cols-[13rem_1fr]" role="status" aria-label="Loading anime">
      <div className="skeleton mx-auto aspect-[2/3] w-40 md:w-52" />
      <div className="space-y-3"><div className="skeleton h-10 w-2/3" /><div className="skeleton h-4 w-1/2" /><div className="skeleton h-24 w-full max-w-3xl" /></div>
    </div>
  );
}
