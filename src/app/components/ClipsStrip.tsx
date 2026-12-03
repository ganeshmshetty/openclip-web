'use client';

import { useEffect, useRef, useState } from 'react';
import { motion, AnimatePresence } from 'motion/react';
import { mediaURL } from '@/lib/media';

type Clip = { name: string; label: string; src: string; glyph: React.ReactNode };

const G = {
  width: 12,
  height: 12,
  viewBox: '0 0 16 16',
  fill: 'none',
  stroke: 'currentColor',
  strokeWidth: 1.6,
  strokeLinecap: 'round' as const,
  strokeLinejoin: 'round' as const,
  'aria-hidden': true,
};

const GLYPHS = {
  ai: (
    <svg {...G}>
      <path d="M8 2.5 9.4 6.6 13.5 8 9.4 9.4 8 13.5 6.6 9.4 2.5 8 6.6 6.6Z" />
    </svg>
  ),
  math: (
    <svg {...G}>
      <path d="M3 5h4M5 3v4M9.5 5h4M3 11.5h4M9.5 10l3.5 3.5M13 10l-3.5 3.5" />
    </svg>
  ),
  spell: (
    <svg {...G}>
      <path d="M2.5 11 5 4.5 7.5 11M3.3 9h3.4M9 9.5l2 2 3.5-4.5" />
    </svg>
  ),
  qr: (
    <svg {...G}>
      <rect x="2.5" y="2.5" width="4" height="4" rx="0.8" />
      <rect x="9.5" y="2.5" width="4" height="4" rx="0.8" />
      <rect x="2.5" y="9.5" width="4" height="4" rx="0.8" />
      <path d="M9.5 9.5h1.5v1.5M13.5 9.5v4h-4" />
    </svg>
  ),
};

const CLIPS: Clip[] = [
  { name: 'ai-actions', label: 'AI actions', src: mediaURL('ai-actions.mp4'), glyph: GLYPHS.ai },
  { name: 'calculate', label: 'Inline math', src: mediaURL('calculate.mp4'), glyph: GLYPHS.math },
  { name: 'word-completion', label: 'Spell check', src: mediaURL('word-completion.mp4'), glyph: GLYPHS.spell },
  { name: 'qrcode', label: 'QR codes', src: mediaURL('extensions/com.openclip.qrcode.mp4'), glyph: GLYPHS.qr },
];

function CoverflowVideo({ src, shouldPlay }: { src: string; shouldPlay: boolean }) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video || window.matchMedia('(prefers-reduced-motion: reduce)').matches) return;
    if (shouldPlay) {
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [shouldPlay]);

  return (
    <video
      ref={ref}
      src={src}
      muted
      loop
      playsInline
      preload="metadata"
      className="block aspect-[16/10] w-full object-cover"
    />
  );
}

/**
 * Motion-powered Centered Coverflow for the 4 demo clips with soft left/right
 * edge fade (no hard clip edges), draggable center card, and sliding pill tabs.
 */
export function ClipsStrip() {
  const sectionRef = useRef<HTMLElement>(null);
  const stageRef = useRef<HTMLDivElement>(null);
  const [index, setIndex] = useState(0);
  const [inView, setInView] = useState(false);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.2,
    });
    io.observe(section);
    return () => io.disconnect();
  }, []);

  useEffect(() => {
    const stage = stageRef.current;
    if (!stage) return;

    let accumX = 0;
    let gestureConsumed = false;
    let lastTriggerAt = 0;
    let prevAbsX = 0;
    let idleTimer: number | undefined;

    const onWheel = (e: WheelEvent) => {
      const absX = Math.abs(e.deltaX);
      const absY = Math.abs(e.deltaY);
      if (absX <= absY || absX < 2) return;
      e.preventDefault();

      window.clearTimeout(idleTimer);
      idleTimer = window.setTimeout(() => {
        accumX = 0;
        gestureConsumed = false;
        prevAbsX = 0;
      }, 180);

      const now = performance.now();
      if (gestureConsumed) {
        // Ignore inertial momentum tail unless a distinct new flick spikes deltaX.
        const isNewFlick = now - lastTriggerAt > 350 && absX > prevAbsX + 20 && absX >= 28;
        prevAbsX = absX;
        if (!isNewFlick) return;
        gestureConsumed = false;
        accumX = 0;
      }

      prevAbsX = absX;
      accumX += e.deltaX;

      if (Math.abs(accumX) >= 32) {
        const delta = accumX > 0 ? 1 : -1;
        accumX = 0;
        gestureConsumed = true;
        lastTriggerAt = now;
        setIndex((prev) => (prev + delta + CLIPS.length) % CLIPS.length);
      }
    };

    stage.addEventListener('wheel', onWheel, { passive: false });
    return () => {
      stage.removeEventListener('wheel', onWheel);
      window.clearTimeout(idleTimer);
    };
  }, []);

  const step = (delta: number) => {
    setIndex((prev) => (prev + delta + CLIPS.length) % CLIPS.length);
  };

  const active = CLIPS[index];

  return (
    <section ref={sectionRef} className="py-10 sm:py-16" aria-label="Featured clips">
      <div className="section-shell">
        {/* Active clip title */}
        <div className="mb-5 flex h-9 items-center justify-center overflow-hidden">
          <AnimatePresence mode="wait" initial={false}>
            <motion.div
              key={active.name}
              initial={{ opacity: 0, y: 6 }}
              animate={{ opacity: 1, y: 0 }}
              exit={{ opacity: 0, y: -6 }}
              transition={{ duration: 0.2, ease: [0.22, 1, 0.36, 1] }}
              className="inline-flex items-center gap-2.5 text-[20px] sm:text-[24px] font-semibold tracking-tight text-[var(--text-primary)]"
            >
              <span className="text-[var(--text-secondary)] [&_svg]:h-[18px] [&_svg]:w-[18px]">
                {active.glyph}
              </span>
              <span>{active.label}</span>
            </motion.div>
          </AnimatePresence>
        </div>

        {/* Coverflow stage with soft left/right mask fade (no hard edges) */}
        <div
          ref={stageRef}
          tabIndex={0}
          onKeyDown={(e) => {
            if (e.key === 'ArrowRight') step(1);
            else if (e.key === 'ArrowLeft') step(-1);
          }}
          className="relative flex w-full items-center justify-center overflow-hidden py-4 outline-none [touch-action:pan-y]"
          style={{
            WebkitMaskImage:
              'linear-gradient(to right, transparent 0%, #000 14%, #000 86%, transparent 100%)',
            maskImage:
              'linear-gradient(to right, transparent 0%, #000 14%, #000 86%, transparent 100%)',
          }}
        >
          <div className="relative w-[82vw] max-w-[540px] aspect-[16/10]">
            {CLIPS.map((clip, i) => {
              let offset = i - index;
              if (offset > CLIPS.length / 2) offset -= CLIPS.length;
              if (offset < -CLIPS.length / 2) offset += CLIPS.length;
              const abs = Math.abs(offset);
              const isCenter = offset === 0;

              return (
                <motion.figure
                  key={clip.name}
                  aria-label={clip.label}
                  onClick={() => {
                    if (!isCenter) setIndex(i);
                  }}
                  style={{ zIndex: CLIPS.length - abs }}
                  animate={{
                    x: abs > 1 ? '0%' : `${offset * 54}%`,
                    scale: isCenter ? 1 : abs > 1 ? 0.72 : 0.82,
                    opacity: abs > 1 ? 0 : isCenter ? 1 : 0.55,
                  }}
                  transition={{ type: 'spring', stiffness: 220, damping: 26 }}
                  drag={isCenter ? 'x' : false}
                  dragConstraints={{ left: 0, right: 0 }}
                  dragElastic={0.18}
                  onDragEnd={(_, info) => {
                    if (info.offset.x < -50 || info.velocity.x < -300) step(1);
                    else if (info.offset.x > 50 || info.velocity.x > 300) step(-1);
                  }}
                  className={`absolute inset-0 overflow-hidden rounded-2xl border border-[var(--border-subtle)]/70 bg-black shadow-xl ${
                    isCenter ? 'cursor-grab active:cursor-grabbing' : 'cursor-pointer'
                  }`}
                >
                  <CoverflowVideo src={clip.src} shouldPlay={isCenter && inView} />
                </motion.figure>
              );
            })}
          </div>
        </div>

        {/* Pagination dots */}
        <div className="mt-4 flex items-center justify-center gap-1.5" aria-hidden="true">
          {CLIPS.map((clip, i) => (
            <button
              key={clip.name}
              type="button"
              tabIndex={-1}
              onClick={() => setIndex(i)}
              className={`h-1.5 rounded-full transition-all duration-300 cursor-pointer ${
                index === i ? 'w-5 bg-[var(--text-primary)]' : 'w-1.5 bg-[var(--border-strong)]'
              }`}
            />
          ))}
        </div>
      </div>
    </section>
  );
}
