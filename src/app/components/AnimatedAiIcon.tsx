'use client';

import { useEffect, useRef } from 'react';
import { animate, createScope, spring, type Scope } from 'animejs';

const CSS = `
.aai-bar {
  display: inline-flex;
  align-items: flex-start;
  user-select: none;
  will-change: transform, opacity;
}

.aai-faded {
  display: inline-flex;
  align-items: flex-start;
  padding: 0 0 18px;
  margin: 0 0 -18px;
  -webkit-mask-image: linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.45) 42%, #000 95%);
  mask-image: linear-gradient(to right, transparent 0%, rgba(0, 0, 0, 0.45) 42%, #000 95%);
}

.aai-key {
  position: relative;
  display: inline-flex;
  align-items: flex-start;
  border: none;
  padding: 0;
  margin: 0;
  background: transparent;
  cursor: pointer;
  outline: none;
  -webkit-tap-highlight-color: transparent;
  will-change: transform;
}

.aai-cap {
  position: relative;
  box-sizing: border-box;
  display: flex;
  align-items: center;
  justify-content: center;
  height: 40px;
  border-radius: 3px;
  font-family: inherit;
  font-size: 12.5px;
  font-weight: 600;
  line-height: 1;
  color: #2b2926;
  background: linear-gradient(180deg, #f3efe6 0%, #e4ded0 100%);
  border: 1px solid #d5cebe;
  box-shadow:
    inset 0 1px 0 #ffffff,
    0 6px 0 #b4ab96,
    0 9px 14px rgba(0, 0, 0, 0.2);
  transform: translateY(0);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.14s cubic-bezier(0.22, 1, 0.36, 1), filter 0.14s ease;
}

.aai-cap-cut {
  padding-inline: 14px 13px;
  border-top-left-radius: 10px;
  border-bottom-left-radius: 10px;
}

.aai-cap-paste {
  padding-inline: 14px;
}

.aai-cap-ai {
  width: 46px;
  color: #ffffff;
  background: linear-gradient(180deg, #3b82f6 0%, #2563eb 100%);
  border: 1px solid #3b82f6;
  border-top-color: #60a5fa;
  border-bottom-color: #2563eb;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.35),
    0 6px 0 #1d4ed8,
    0 9px 14px rgba(0, 0, 0, 0.2);
}

.aai-cap-cmd {
  width: 44px;
  font-size: 15px;
  border-top-right-radius: 10px;
  border-bottom-right-radius: 10px;
}

.aai-key:hover .aai-cap {
  filter: brightness(1.03);
}

.aai-key.is-down .aai-cap,
.aai-key:active .aai-cap {
  transform: translateY(5px);
  box-shadow:
    inset 0 2px 4px rgba(0, 0, 0, 0.18),
    0 1px 0 #b4ab96,
    0 2px 4px rgba(0, 0, 0, 0.15);
}

.aai-key-ai.is-down .aai-cap-ai,
.aai-key-ai:active .aai-cap-ai {
  box-shadow:
    inset 0 2px 4px rgba(0, 0, 0, 0.25),
    0 1px 0 #1d4ed8,
    0 2px 5px rgba(37, 99, 235, 0.25);
}

.aai-star {
  display: block;
  transform-origin: center center;
  will-change: transform;
}
`;

/**
 * Faded OpenClip toolbar excerpt (`Cut | Paste | ✦ | ⌘`) built as connected
 * 3D Retro PBT keycaps: Cut and Paste fade gently to the left while every
 * keycap remains individually pressable and straight along the bar.
 */
export default function AnimatedAiIcon({
  className = '',
  inFocus,
}: {
  className?: string;
  inFocus?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const barRef = useRef<HTMLDivElement>(null);
  const aiBtnRef = useRef<HTMLButtonElement>(null);
  const starRef = useRef<SVGSVGElement>(null);
  const scopeRef = useRef<Scope | null>(null);
  const prevFocusRef = useRef<boolean | undefined>(undefined);

  useEffect(() => {
    const root = rootRef.current;
    const bar = barRef.current;
    const aiBtn = aiBtnRef.current;
    const star = starRef.current;
    if (!root || !bar || !aiBtn || !star) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const keyBtns = Array.from(root.querySelectorAll<HTMLButtonElement>('.aai-key'));

    const releaseKey = (btn: HTMLButtonElement) => {
      btn.classList.remove('is-down');
      if (reduced.matches) return;
      animate(btn, {
        scale: [0.985, 1],
        ease: spring({ stiffness: 200, damping: 20 }),
      });
      if (btn === aiBtn) {
        animate(star, {
          scale: [0.9, 1.14, 1],
          duration: 460,
          ease: 'outCubic',
        });
      }
    };

    const scope = createScope({ root: rootRef }).add((self) => {
      if (!reduced.matches) {
        animate(bar, {
          translateY: [6, 0],
          opacity: [0, 1],
          ease: spring({ stiffness: 140, damping: 20 }),
        });
      }

      self?.add('focusPress', () => {
        if (reduced.matches) return;
        setTimeout(() => {
          aiBtn.classList.add('is-down');
          setTimeout(() => releaseKey(aiBtn), 180);
        }, 120);
      });
    });

    scopeRef.current = scope;

    const cleanups = keyBtns.map((btn) => {
      const onDown = () => btn.classList.add('is-down');
      const onUp = () => {
        if (btn.classList.contains('is-down')) releaseKey(btn);
      };
      btn.addEventListener('pointerdown', onDown);
      btn.addEventListener('pointerup', onUp);
      btn.addEventListener('pointerleave', onUp);
      btn.addEventListener('pointercancel', onUp);
      return () => {
        btn.removeEventListener('pointerdown', onDown);
        btn.removeEventListener('pointerup', onUp);
        btn.removeEventListener('pointerleave', onUp);
        btn.removeEventListener('pointercancel', onUp);
      };
    });

    return () => {
      cleanups.forEach((off) => off());
      scope.revert();
      scopeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (inFocus && !prevFocusRef.current) {
      scopeRef.current?.methods.focusPress?.();
    }
    prevFocusRef.current = inFocus;
  }, [inFocus]);

  return (
    <div ref={rootRef} className={`inline-flex items-center ${className}`}>
      <style>{CSS}</style>
      <div ref={barRef} className="aai-bar">
        <div className="aai-faded">
          <button type="button" aria-label="Cut action key" className="aai-key">
            <span className="aai-cap aai-cap-cut">Cut</span>
          </button>
          <button type="button" aria-label="Paste action key" className="aai-key">
            <span className="aai-cap aai-cap-paste">Paste</span>
          </button>
        </div>

        <button
          ref={aiBtnRef}
          type="button"
          aria-label="OpenClip AI action key"
          className="aai-key aai-key-ai"
        >
          <span className="aai-cap aai-cap-ai">
            <svg
              ref={starRef}
              viewBox="0 0 24 24"
              className="aai-star h-5 w-5"
              fill="currentColor"
              aria-hidden="true"
            >
              <path d="M11.3 3.6 C11.6 2.3 12.4 2.3 12.7 3.6 C13.4 8.4 15.6 10.6 20.4 11.3 C21.7 11.6 21.7 12.4 20.4 12.7 C15.6 13.4 13.4 15.6 12.7 20.4 C12.4 21.7 11.6 21.7 11.3 20.4 C10.6 15.6 8.4 13.4 3.6 12.7 C2.3 12.4 2.3 11.6 3.6 11.3 C8.4 10.6 10.6 8.4 11.3 3.6 Z" />
            </svg>
          </span>
        </button>

        <button
          type="button"
          aria-label="OpenClip Command key"
          className="aai-key"
        >
          <span className="aai-cap aai-cap-cmd">⌘</span>
        </button>
      </div>
    </div>
  );
}
