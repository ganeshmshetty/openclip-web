'use client';

import { useEffect, useId, useRef, type ReactNode } from 'react';
import { animate, createScope, createTimeline, spring, type Scope } from 'animejs';

/**
 * Clip Store icon: a roof over a shop whose top edge is scalloped to match
 * the roof's lobes, leaving a clear gutter between them. Powered by Anime.js:
 * springs in on load, tracks pointer at separate parallax depths over a
 * dynamic shadow on hover, and pops on click.
 */

const ROOF_PATH =
  'M82 48 L173.5 48 Q189 48 193.5 62 L205 85 Q208 92 208 100 ' +
  'A23.75 12 0 0 1 160.5 100 L160.5 76 A4 4 0 0 0 152.5 76 L152.5 100 ' +
  'A25 12 0 0 1 102.5 100 L102.5 76 A4 4 0 0 0 94.5 76 L94.5 100 ' +
  'A23.5 12 0 0 1 47.5 100 Q47.5 92 50.5 85 L61.5 62 Q66 48 82 48Z';

const BODY_PATH =
  'M53.5 169.5 L53.5 117.6 A32.5 21 0 0 0 98.6 111.1 A34 21 0 0 0 156.4 111.2 A32.75 21 0 0 0 201.5 117.9 ' +
  'L201.5 169.5 A30 30 0 0 1 171.5 199.5 L83.5 199.5 A30 30 0 0 1 53.5 169.5Z';

const DOOR_PATH =
  'M96.5 210 L96.5 199.5 A8 8 0 0 0 104.5 191.5 L104.5 165 A20 20 0 0 1 124.5 145 L129.5 145 A20 20 0 0 1 149.5 165 ' +
  'L149.5 191.5 A8 8 0 0 0 157.5 199.5 L157.5 210Z';

const CSS = `
.asi-root { cursor: pointer; overflow: visible; }
.asi-roof { transform-box: fill-box; transform-origin: center 65%; will-change: transform, opacity; }
.asi-body { transform-box: fill-box; transform-origin: center bottom; will-change: transform, opacity; }
.asi-roof-fill { fill: #292929; }
:is(.dark, [data-theme="dark"]) .asi-roof-fill { fill: #d9dbe1; }
.asi-body-fill { fill: #2983fd; }
:is(.dark, [data-theme="dark"]) .asi-body-fill { fill: #4a94ff; }
.asi-shadow { fill: #000; opacity: 0.1; transform-box: fill-box; transform-origin: center center; }
:is(.dark, [data-theme="dark"]) .asi-shadow { opacity: 0.35; }
`;

export default function AnimatedStoreIcon({
  className,
  inFocus,
  children,
}: {
  className?: string;
  inFocus?: boolean;
  children?: ReactNode;
}) {
  const svgRef = useRef<SVGSVGElement>(null);
  const roofRef = useRef<SVGGElement>(null);
  const bodyRef = useRef<SVGPathElement>(null);
  const shadowRef = useRef<SVGEllipseElement>(null);
  const scopeRef = useRef<Scope | null>(null);
  const prevFocusRef = useRef<boolean | undefined>(undefined);
  const uid = useId().replace(/[^a-zA-Z0-9]/g, '');
  const id = (name: string) => `asi-${name}-${uid}`;

  useEffect(() => {
    const svg = svgRef.current;
    const roof = roofRef.current;
    const body = bodyRef.current;
    const shadow = shadowRef.current;
    if (!svg || !roof || !body) return;

    const reduced = window.matchMedia('(prefers-reduced-motion: reduce)');
    const hoverable = window.matchMedia('(hover: hover)');

    const scope = createScope({ root: svgRef }).add((self) => {
      const intro = !reduced.matches
        ? createTimeline({ defaults: { autoplay: false } })
            .add(body, {
              scale: [0.96, 1],
              opacity: [0, 1],
              ease: spring({ stiffness: 120, damping: 18 }),
            })
            .add(
              roof,
              {
                translateY: [-10, 0],
                opacity: [0, 1],
                ease: spring({ stiffness: 110, damping: 16 }),
              },
              150
            )
        : null;

      if (intro) intro.play();

      const io = new IntersectionObserver(([entry]) => {
        svg.toggleAttribute('data-offscreen', !entry.isIntersecting);
        if (!intro) return;
        if (entry.isIntersecting) {
          intro.play();
        } else {
          intro.pause();
        }
      });
      io.observe(svg);

      const onMove = (e: PointerEvent) => {
        if (reduced.matches || !hoverable.matches) return;
        const rect = svg.getBoundingClientRect();
        const nx = ((e.clientX - rect.left) / rect.width - 0.5) * 2;
        const ny = ((e.clientY - rect.top) / rect.height - 0.5) * 2;

        animate(body, { translateX: nx * 3.5, translateY: ny * 2.5, duration: 280, ease: 'outQuad' });
        animate(roof, { translateX: nx * 7, translateY: ny * 4.5 - 3, rotate: nx * 2, duration: 280, ease: 'outQuad' });
        if (shadow) {
          animate(shadow, { translateX: nx * 3, scaleX: 1.03, opacity: 0.14, duration: 280, ease: 'outQuad' });
        }
      };

      const onLeave = () => {
        if (reduced.matches || !hoverable.matches) return;
        animate(roof, { translateX: 0, translateY: 0, rotate: 0, scale: 1, ease: spring({ stiffness: 140, damping: 18 }) });
        animate(body, { translateX: 0, translateY: 0, scale: 1, ease: spring({ stiffness: 140, damping: 18 }) });
        if (shadow) {
          animate(shadow, { translateX: 0, scaleX: 1, opacity: 0.1, duration: 420, ease: 'outQuad' });
        }
      };

      svg.addEventListener('pointermove', onMove);
      svg.addEventListener('pointerleave', onLeave);

      self?.add('pop', () => {
        if (reduced.matches) return;
        animate([body, roof], { scale: [1, 0.96, 1.02, 1], duration: 600, ease: 'inOutSine' });
      });

      self?.add('focusEnter', () => {
        if (reduced.matches) return;
        createTimeline()
          .add(body, {
            scale: [0.97, 1],
            translateY: [4, 0],
            ease: spring({ stiffness: 120, damping: 18 }),
          })
          .add(
            roof,
            {
              translateY: [-9, 0],
              rotate: [-1.5, 0],
              ease: spring({ stiffness: 110, damping: 16 }),
            },
            140
          );
      });

      return () => {
        io.disconnect();
        svg.removeEventListener('pointermove', onMove);
        svg.removeEventListener('pointerleave', onLeave);
      };
    });

    scopeRef.current = scope;
    return () => {
      scope.revert();
      scopeRef.current = null;
    };
  }, []);

  useEffect(() => {
    if (inFocus && !prevFocusRef.current) {
      scopeRef.current?.methods.focusEnter?.();
    }
    prevFocusRef.current = inFocus;
  }, [inFocus]);

  return (
    <svg
      ref={svgRef}
      viewBox="28 36 200 170"
      role="img"
      aria-label="The Clip Store"
      onClick={() => scopeRef.current?.methods.pop?.()}
      className={`asi-root ${className ?? ''}`}
    >
      <style>{CSS}</style>
      <defs>
        <mask id={id('door')} maskUnits="userSpaceOnUse" x="0" y="0" width="256" height="256">
          <rect width="256" height="256" fill="#fff" />
          <path d={DOOR_PATH} fill="#000" />
        </mask>
      </defs>

      <ellipse ref={shadowRef} className="asi-shadow" cx="127.5" cy="203" rx="64" ry="7" />
      <path ref={bodyRef} className="asi-body asi-body-fill" d={BODY_PATH} mask={`url(#${id('door')})`} />
      <g ref={roofRef} className="asi-roof">
        <path className="asi-roof-fill" d={ROOF_PATH} />
      </g>
      {children}
    </svg>
  );
}
