import Image from "next/image";

/** Profile picture, or a letter badge when there is none. Image hosts are restricted in next.config (Supabase storage only). */
export function Avatar({ url, name, size = 40, className = "" }: { url?: string | null; name: string; size?: number; className?: string }) {
  const box = { width: size, height: size };
  return url ? (
    <Image src={url} alt="" width={size} height={size} style={box} className={`shrink-0 rounded-full object-cover ${className}`} />
  ) : (
    <span aria-hidden style={{ ...box, fontSize: Math.round(size * 0.42) }} className={`grid shrink-0 place-items-center rounded-full bg-lime-400/15 font-extrabold text-lime-400 ${className}`}>{(name.trim()[0] ?? "?").toUpperCase()}</span>
  );
}
