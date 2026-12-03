'use client';

import Link from 'next/link';
import { useEffect, useRef, useState } from 'react';
import { ArrowRight } from 'lucide-react';
import { PaletteVisual } from './FeatureVisuals';
import AnimatedStoreIcon from './AnimatedStoreIcon';
import AnimatedAiIcon from './AnimatedAiIcon';

function useScrollFocus(ref: React.RefObject<HTMLElement | null>) {
  const [inFocus, setInFocus] = useState(false);

  useEffect(() => {
    if (window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    let frame = 0;
    const measure = () => {
      frame = 0;
      const el = ref.current;
      if (!el) return;
      const rect = el.getBoundingClientRect();
      const middle = window.innerHeight * 0.5;
      const distance = Math.abs(rect.top + rect.height / 2 - middle);
      setInFocus(distance < window.innerHeight * 0.45);
    };
    const onScroll = () => {
      if (!frame) frame = requestAnimationFrame(measure);
    };
    measure();
    window.addEventListener('scroll', onScroll, { passive: true });
    window.addEventListener('resize', onScroll);
    return () => {
      cancelAnimationFrame(frame);
      window.removeEventListener('scroll', onScroll);
      window.removeEventListener('resize', onScroll);
    };
  }, [ref]);

  return inFocus;
}

/**
 * Two tactile keycap-led pillars above the clips scroller: AI actions and global shortcut.
 */
export default function FeatureRows() {
  const rowRef = useRef<HTMLDivElement>(null);
  const inFocus = useScrollFocus(rowRef);

  return (
    <section className="section-shell py-8 sm:py-14 md:py-16">
      <div
        ref={rowRef}
        className={`feature-row overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 grid grid-cols-1 divide-y divide-[var(--border-subtle)] md:grid-cols-2 md:divide-y-0 md:divide-x ${
          inFocus ? 'is-focus' : ''
        }`}
      >
        {/* 1. AI */}
        <article className="relative p-6 sm:p-8 md:p-10">
          <div className="relative z-10 flex items-center justify-between gap-5 md:flex-col md:items-start md:gap-0">
            <div className="min-w-0 flex-1 order-1 md:order-2">
              <h2 className="section-title">AI, right at your cursor.</h2>
              <p className="section-sub mt-2.5">
                Fix grammar, summarize, or translate the text you just selected. The result replaces it in place, with your own AI key or a local model.
              </p>
            </div>
            <div className="shrink-0 order-2 md:order-1 md:mb-6 md:flex md:h-14 md:items-end">
              <AnimatedAiIcon inFocus={inFocus} />
            </div>
          </div>
        </article>

        {/* 2. Shortcut */}
        <article className="relative p-6 sm:p-8 md:p-10">
          <div className="relative z-10 flex items-center justify-between gap-5 md:flex-col md:items-start md:gap-0">
            <div className="min-w-0 flex-1 order-1 md:order-2">
              <h2 className="section-title">One shortcut, every action.</h2>
              <p className="section-sub mt-2.5">
                Press it, type a few letters, and run any action or extension, or solve quick math like 12% of 340.
              </p>
            </div>
            <div className="shrink-0 order-2 md:order-1 md:mb-6 md:flex md:h-14 md:items-end">
              <PaletteVisual inFocus={inFocus} />
            </div>
          </div>
        </article>
      </div>
    </section>
  );
}

/**
 * Clip Store highlight placed right after the horizontal clips scroller.
 */
export function ExtensionsHighlight() {
  const rowRef = useRef<HTMLDivElement>(null);
  const inFocus = useScrollFocus(rowRef);

  return (
    <section className="section-shell py-8 sm:py-12">
      <div
        ref={rowRef}
        className="flex items-center justify-between gap-5 rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-surface)]/60 p-6 sm:p-8 md:gap-12 md:p-10"
      >
        <div className="min-w-0 flex-1 max-w-xl">
          <h2 className="section-title">100+ extensions, and room for yours.</h2>
          <p className="section-sub mt-2.5">
            Search, convert, look up, make QR codes, and more in the Clip Store. Missing one? Write it in JS, AppleScript, or Shell in a few lines.
          </p>
          <Link
            href="/extensions"
            className="mt-4 inline-flex items-center gap-1 text-[13px] font-medium text-[var(--accent)] hover:text-[var(--accent-hover)]"
          >
            Have a look at the Clip Store
            <ArrowRight className="h-3.5 w-3.5" />
          </Link>
        </div>

        <div className="shrink-0 md:pr-4">
          <AnimatedStoreIcon
            className="aspect-[200/170] w-24 sm:w-28 md:w-32"
            inFocus={inFocus}
          />
        </div>
      </div>
    </section>
  );
}
