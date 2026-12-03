'use client';

import { useEffect, useRef } from 'react';
import { animate, createScope, spring, stagger, type Scope } from 'animejs';

const KEYS = [
  { label: '⌥', name: 'Option' },
  { label: '⌘', name: 'Command' },
  { label: 'C', name: 'C' },
] as const;

const CSS = `
.pv-tray {
  display: inline-flex;
  align-items: center;
  gap: 8px;
}

.pv-key3d {
  position: relative;
  border: none;
  padding: 0;
  margin: 0;
  background: transparent;
  cursor: pointer;
  outline: none;
  user-select: none;
  -webkit-tap-highlight-color: transparent;
  will-change: transform;
}

.pv-cap {
  position: relative;
  display: flex;
  align-items: center;
  justify-content: center;
  width: 42px;
  height: 40px;
  border-radius: 9px;
  font-family: inherit;
  font-size: 16px;
  font-weight: 600;
  background: linear-gradient(180deg, #f3efe6 0%, #e4ded0 100%);
  color: #2b2926;
  border: 1px solid #d5cebe;
  box-shadow:
    inset 0 1px 0 #ffffff,
    0 6px 0 #b4ab96,
    0 9px 14px rgba(0, 0, 0, 0.2);
  transform: translateY(0);
  transition: transform 0.14s cubic-bezier(0.22, 1, 0.36, 1), box-shadow 0.14s cubic-bezier(0.22, 1, 0.36, 1), background 0.14s ease;
}

.pv-key3d[data-key="C"] .pv-cap {
  background: linear-gradient(180deg, #3b82f6 0%, #2563eb 100%);
  color: #ffffff;
  border-color: #60a5fa;
  box-shadow:
    inset 0 1px 0 rgba(255, 255, 255, 0.35),
    0 6px 0 #1d4ed8,
    0 9px 16px rgba(37, 99, 235, 0.32);
}

.pv-key3d:hover .pv-cap {
  transform: translateY(-1px);
}

.pv-key3d.is-down .pv-cap,
.pv-key3d:active .pv-cap {
  transform: translateY(5px);
  box-shadow:
    inset 0 2px 4px rgba(0, 0, 0, 0.18),
    0 1px 0 #b4ab96,
    0 2px 4px rgba(0, 0, 0, 0.15);
}

.pv-key3d[data-key="C"].is-down .pv-cap,
.pv-key3d[data-key="C"]:active .pv-cap {
  box-shadow:
    inset 0 2px 4px rgba(0, 0, 0, 0.25),
    0 1px 0 #1d4ed8,
    0 2px 5px rgba(37, 99, 235, 0.25);
}
`;

/** The shortcut as individual 3D tactile Retro PBT keycaps. */
export function PaletteVisual({
  className = '',
  inFocus,
}: {
  className?: string;
  inFocus?: boolean;
}) {
  const rootRef = useRef<HTMLDivElement>(null);
  const scopeRef = useRef<Scope | null>(null);
  const prevFocusRef = useRef<boolean | undefined>(undefined);

  useEffect(() => {
    const root = rootRef.current;
    if (!root) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const keyEls = Array.from(root.querySelectorAll<HTMLButtonElement>('.pv-key3d'));
    if (!keyEls.length) return;

    const scope = createScope({ root: rootRef }).add((self) => {
      if (!reduced.matches) {
        animate(keyEls, {
          translateY: [6, 0],
          opacity: [0, 1],
          delay: stagger(110),
          ease: spring({ stiffness: 140, damping: 20 }),
        });
      }

      self?.add('focusChord', () => {
        if (reduced.matches) return;
        keyEls.forEach((btn, idx) => {
          const delay = idx * 220;
          setTimeout(() => {
            btn.classList.add('is-down');
            setTimeout(() => {
              btn.classList.remove('is-down');
              animate(btn, {
                scale: [0.985, 1],
                ease: spring({ stiffness: 180, damping: 20 }),
              });
            }, 180);
          }, delay);
        });
      });
    });

    scopeRef.current = scope;

    const releaseKey = (btn: HTMLButtonElement) => {
      btn.classList.remove('is-down');
      if (!reduced.matches) {
        animate(btn, {
          scale: [0.985, 1],
          ease: spring({ stiffness: 200, damping: 20 }),
        });
      }
    };

    const cleanups = keyEls.map((btn) => {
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
      scopeRef.current?.methods.focusChord?.();
    }
    prevFocusRef.current = inFocus;
  }, [inFocus]);

  return (
    <div ref={rootRef} className={`inline-flex items-center ${className}`}>
      <style>{CSS}</style>
      <div className="pv-tray">
        {KEYS.map((key) => (
          <button
            key={key.label}
            type="button"
            data-key={key.label}
            aria-label={`${key.name} key`}
            className="pv-key3d"
          >
            <span className="pv-cap">{key.label}</span>
          </button>
        ))}
      </div>
    </div>
  );
}
