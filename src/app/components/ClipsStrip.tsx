'use client';

import { useEffect, useRef, useState } from 'react';
import { motion } from 'motion/react';
import { mediaURL } from '@/lib/media';

type Clip = { name: string; label: string; src: string; glyph: React.ReactNode };

const G = {
  width: 13,
  height: 13,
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

const KNOB_SPRING = { type: 'spring', stiffness: 420, damping: 34 } as const;

function StageVideo({
  src,
  active,
  inView,
  preload,
  onProgress,
  onEnded,
}: {
  src: string;
  active: boolean;
  inView: boolean;
  preload: 'auto' | 'metadata';
  onProgress: (ratio: number) => void;
  onEnded: () => void;
}) {
  const ref = useRef<HTMLVideoElement>(null);

  useEffect(() => {
    const video = ref.current;
    if (!video) return;

    const reducedMotion = window.matchMedia('(prefers-reduced-motion: reduce)').matches;
    if (active && inView && !reducedMotion) {
      video.currentTime = 0;
      void video.play().catch(() => {});
    } else {
      video.pause();
    }
  }, [active, inView]);

  return (
    <video
      ref={ref}
      src={`${src}#t=0.001`}
      muted
      playsInline
      preload={preload}
      onTimeUpdate={(e) => {
        if (!active) return;
        const v = e.currentTarget;
        if (v.duration > 0) {
          onProgress(Math.min(1, v.currentTime / v.duration));
        }
      }}
      onEnded={() => {
        if (active) onEnded();
      }}
      className={`absolute inset-0 block h-full w-full bg-[var(--bg-tertiary)] object-cover transition-opacity duration-300 ${
        active ? 'opacity-100' : 'pointer-events-none opacity-0'
      }`}
    />
  );
}

/**
 * Segmented pill tabs paired with a single centered 16:10 video stage.
 * Auto-advances on clip end while in view and uses #t=0.001 + neutral surface
 * backgrounds so Safari never flashes black frames.
 */
export function ClipsStrip() {
  const sectionRef = useRef<HTMLElement>(null);
  const [index, setIndex] = useState(0);
  const [inView, setInView] = useState(false);
  const [progress, setProgress] = useState(0);

  useEffect(() => {
    const section = sectionRef.current;
    if (!section) return;
    const io = new IntersectionObserver(([entry]) => setInView(entry.isIntersecting), {
      threshold: 0.25,
    });
    io.observe(section);
    return () => io.disconnect();
  }, []);

  const selectClip = (nextIndex: number) => {
    setIndex((nextIndex + CLIPS.length) % CLIPS.length);
    setProgress(0);
  };

  return (
    <section ref={sectionRef} className="py-10 sm:py-16" aria-label="Featured clips">
      <div className="section-shell">
        {/* Segmented pill tabs — matches navbar and Clip Store controls */}
        <div className="mb-6 flex justify-center">
          <div
            role="tablist"
            aria-label="Featured clips"
            onKeyDown={(e) => {
              if (e.key === 'ArrowRight') {
                e.preventDefault();
                selectClip(index + 1);
              } else if (e.key === 'ArrowLeft') {
                e.preventDefault();
                selectClip(index - 1);
              }
            }}
            className="home-tabs nav-shell store-control inline-flex h-[42px] max-w-full items-stretch overflow-x-auto px-1"
          >
            {CLIPS.map((clip, i) => {
              const active = i === index;
              return (
                <button
                  key={clip.name}
                  type="button"
                  role="tab"
                  aria-selected={active}
                  onClick={() => selectClip(i)}
                  className={`nav-chip relative my-[3px] shrink-0 gap-1.5 self-stretch whitespace-nowrap px-3.5 sm:px-4 ${
                    active ? 'nav-chip-active' : ''
                  }`}
                >
                  {active && (
                    <motion.span
                      layoutId="clips-knob"
                      className="nav-knob overflow-hidden"
                      transition={KNOB_SPRING}
                      initial={false}
                    >
                      <span
                        className="absolute inset-x-3 bottom-0 h-[2px] origin-left rounded-full bg-[var(--accent)] opacity-75 transition-transform duration-150 ease-linear"
                        style={{ transform: `scaleX(${progress})` }}
                      />
                    </motion.span>
                  )}
                  <span className="relative z-10 flex items-center gap-1.5">
                    {clip.glyph}
                    <span>{clip.label}</span>
                  </span>
                </button>
              );
            })}
          </div>
        </div>

        {/* Single centered 16:10 video stage */}
        <div className="mx-auto w-full max-w-[720px]">
          <figure
            aria-label={CLIPS[index].label}
            className="relative aspect-[16/10] w-full overflow-hidden rounded-2xl border border-[var(--border-subtle)] bg-[var(--bg-tertiary)] shadow-xl"
          >
            {CLIPS.map((clip, i) => (
              <StageVideo
                key={clip.name}
                src={clip.src}
                active={i === index}
                inView={inView}
                preload={i === 0 ? 'auto' : 'metadata'}
                onProgress={setProgress}
                onEnded={() => selectClip(index + 1)}
              />
            ))}
          </figure>
        </div>
      </div>
    </section>
  );
}
