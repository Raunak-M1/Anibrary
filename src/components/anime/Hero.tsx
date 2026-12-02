"use client";

import Image from "next/image";
import Link from "next/link";
import { useEffect, useState } from "react";
import { ChevronLeft, ChevronRight, Info, Pause, Play, Star } from "lucide-react";
import type { HeroSlide } from "@/lib/catalog";

const INTERVAL_MS = 7000;

export function Hero({ slides }: { slides: HeroSlide[] }) {
  const [i, setI] = useState(0);
  const [paused, setPaused] = useState(false);
  const [reduced, setReduced] = useState(false);
  const n = slides.length;

  useEffect(() => {
    const mq = window.matchMedia("(prefers-reduced-motion: reduce)");
    setReduced(mq.matches);
    const on = () => setReduced(mq.matches);
    mq.addEventListener("change", on);
    return () => mq.removeEventListener("change", on);
  }, []);

  useEffect(() => {
    if (paused || reduced || n < 2) return; // never auto-advance for users who asked for less motion
    const t = setInterval(() => setI((v) => (v + 1) % n), INTERVAL_MS);
    return () => clearInterval(t);
  }, [paused, reduced, n]);

  const s = slides[i];
  if (!s) return null;
  const go = (d: number) => setI((v) => (v + d + n) % n);

  return (
    <section aria-roledescription="carousel" aria-label="Featured anime" className="relative overflow-hidden border-b border-line">
      <div className="absolute inset-0" aria-hidden
        style={{ background: "radial-gradient(900px 420px at 75% 20%, rgb(182 255 59 / 0.16), transparent 60%), linear-gradient(120deg, #0f140f, #070807 70%)" }} />
      {s.imageUrl && (
        <>
          <Image key={s.slug} src={s.imageUrl} alt="" fill sizes="100vw" priority={i === 0} className="object-cover opacity-40" />
          <div className="absolute inset-0 bg-gradient-to-r from-ink-950 via-ink-950/80 to-transparent" aria-hidden />
        </>
      )}
      <div className="relative mx-auto grid max-w-[1500px] gap-6 px-4 py-12 sm:px-6 md:py-20 lg:py-28">
        <div className="max-w-2xl" aria-live={paused ? "polite" : "off"}>
          <p className="mb-3 text-xs font-semibold uppercase tracking-[0.2em] text-lime-400">
            Featured {s.isDemo && <span className="ml-2 rounded bg-lime-400 px-1.5 py-0.5 text-[10px] font-bold text-on-accent">DEMO</span>}
          </p>
          <h1 className="text-3xl font-extrabold leading-tight sm:text-5xl">{s.title}</h1>
          {s.headline && <p className="mt-2 text-lg text-fg/90">{s.headline}</p>}
          <p className="mt-3 flex flex-wrap items-center gap-x-3 gap-y-1 text-sm text-muted">
            {s.rating != null && <span className="inline-flex items-center gap-1 text-fg"><Star size={14} className="fill-lime-400 text-lime-400" aria-hidden />{s.rating.toFixed(1)}</span>}
            {s.year && <span>{s.year}</span>}
            <span>{s.format.replace("_", " ")}</span>
            <span>{s.status === "RELEASING" ? "Airing" : s.status === "NOT_YET_RELEASED" ? "Upcoming" : "Completed"}</span>
          </p>
          {s.genres.length > 0 && <ul className="mt-3 flex flex-wrap gap-2">{s.genres.map((g) => <li key={g}><Link href={`/search?genre=${encodeURIComponent(g)}`} className="rounded-full border border-line bg-ink-950/50 px-3 py-1 text-xs hover:border-lime-400/60">{g}</Link></li>)}</ul>}
          <div className="mt-6 flex flex-wrap gap-3">
            <Link href={`/anime/${s.slug}`} className="inline-flex items-center gap-2 rounded-xl bg-lime-400 px-5 py-3 font-semibold text-on-accent transition hover:bg-lime-300">
              <Play size={18} aria-hidden className="fill-on-accent" /> Watch Now
            </Link>
            <Link href={`/anime/${s.slug}`} className="inline-flex items-center gap-2 rounded-xl border border-line bg-ink-850/70 px-5 py-3 font-semibold transition hover:border-lime-400/60">
              <Info size={18} aria-hidden /> More Details
            </Link>
          </div>
        </div>
        {n > 1 && (
          <div className="flex items-center gap-2">
            <button onClick={() => go(-1)} aria-label="Previous slide" className="grid h-10 w-10 place-items-center rounded-full border border-line hover:border-lime-400/60"><ChevronLeft size={18} /></button>
            <button onClick={() => setPaused((p) => !p)} aria-label={paused ? "Resume auto-play" : "Pause auto-play"} className="grid h-10 w-10 place-items-center rounded-full border border-line hover:border-lime-400/60">
              {paused || reduced ? <Play size={16} /> : <Pause size={16} />}
            </button>
            <button onClick={() => go(1)} aria-label="Next slide" className="grid h-10 w-10 place-items-center rounded-full border border-line hover:border-lime-400/60"><ChevronRight size={18} /></button>
            <span className="ml-2 text-sm text-muted" aria-hidden>{i + 1} / {n}</span>
          </div>
        )}
      </div>
    </section>
  );
}
