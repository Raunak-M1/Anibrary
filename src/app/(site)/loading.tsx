import { CardSkeletonRow } from "@/components/anime/AnimeCard";

export default function Loading() {
  return (
    <div className="mx-auto max-w-[1500px] space-y-8 px-4 py-8 sm:px-6" role="status" aria-label="Loading">
      <div className="skeleton h-64 w-full rounded-2xl" />
      <CardSkeletonRow />
      <CardSkeletonRow />
    </div>
  );
}
