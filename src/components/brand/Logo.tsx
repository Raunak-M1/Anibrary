/** Original ANIBRARY mark: a bookmark-shaped "A" whose counter is a play triangle. */
export function LogoMark({ size = 32 }: { size?: number }) {
  return (
    <svg width={size} height={size} viewBox="0 0 32 32" aria-hidden="true" focusable="false">
      <rect width="32" height="32" rx="9" fill="#b6ff3b" />
      <path d="M9 25V10.5C9 8.6 10.6 7 12.5 7h7c1.9 0 3.5 1.6 3.5 3.5V25l-3.6-2.6L16 25l-3.4-2.6L9 25Z" fill="#070807" />
      <path d="M14.2 12.6v5.8c0 .5.5.8.9.5l4.3-2.9c.4-.3.4-.8 0-1.1l-4.3-2.9c-.4-.3-.9 0-.9.6Z" fill="#b6ff3b" />
    </svg>
  );
}

export function Logo({ className = "", logoUrl, name = "ANIBRARY" }: { className?: string; logoUrl?: string; name?: string }) {
  if (logoUrl) {
    // Owner-uploaded logo (https only, validated by the settings schema). Plain <img>: any host the Owner chooses, no image-optimizer allow-list needed.
    // eslint-disable-next-line @next/next/no-img-element
    return <span className={`inline-flex items-center ${className}`}><img src={logoUrl} alt={name} height={32} className="h-8 w-auto max-w-[12rem] object-contain" /></span>;
  }
  return (
    <span className={`inline-flex items-center gap-2.5 ${className}`}>
      <LogoMark />
      <span className="text-lg font-extrabold tracking-[0.18em]">ANI<span className="text-lime-400">BRARY</span></span>
    </span>
  );
}
