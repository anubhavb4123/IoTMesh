import { useEffect, useMemo, useRef, useState } from "react";
import { createIntroExitTimeline, gsap } from "./animations";
import { RenderAsset } from "./types";

interface IntroLoaderProps {
  cards: RenderAsset[];
  assetReady: boolean;
  assetProgress: number; // 0..1 driven by drei useProgress()
  navLogoRef: React.RefObject<HTMLImageElement>;
  navItemRefs: React.MutableRefObject<(HTMLElement | null)[]>;
  hudItemRefs: React.MutableRefObject<(HTMLElement | null)[]>;
  prefersReducedMotion: boolean;
  onFinish: () => void;
}

const MIN_LOADING_MS = 2200;

// Deterministic messy pile offsets/rotations (-10deg..+10deg) matching reference screenshot
const CARD_TRANSFORMS = [
  { rot: -9.5, x: -18, y: 12 },
  { rot: 8.2, x: 16, y: -14 },
  { rot: -6.4, x: 14, y: 10 },
  { rot: 5.8, x: -14, y: -8 },
  { rot: -4.2, x: 9, y: 6 },
  { rot: 7.4, x: -10, y: 11 },
  { rot: -2.8, x: 6, y: -6 },
  { rot: 1.4, x: 0, y: 0 }, // Front card (matches hero elevation)
];

export function IntroLoader({
  cards,
  assetReady,
  assetProgress,
  navLogoRef,
  navItemRefs,
  hudItemRefs,
  prefersReducedMotion,
  onFinish,
}: IntroLoaderProps) {
  const [percent, setPercent] = useState(0);
  const overlayRef = useRef<HTMLDivElement>(null);
  const backdropRef = useRef<HTMLDivElement>(null);
  const introLogoRef = useRef<HTMLImageElement>(null);
  const cardRefs = useRef<(HTMLDivElement | null)[]>([]);
  const bottomMetaRefs = useRef<(HTMLSpanElement | null)[]>([]);
  const exitStartedRef = useRef(false);
  const startTimeRef = useRef(performance.now());

  const safeCards = useMemo(() => cards.slice(0, 8), [cards]);

  useEffect(() => {
    if (prefersReducedMotion) return;
    const els = cardRefs.current.filter(Boolean) as HTMLElement[];
    if (els.length === 0) return;

    const ctx = gsap.context(() => {
      els.forEach((el, i) => {
        const base = CARD_TRANSFORMS[i] ?? { rot: 0, x: 0, y: 0 };
        gsap.set(el, {
          rotation: base.rot,
          x: base.x,
          y: base.y,
        });
        gsap.to(el, {
          rotation: base.rot + (i % 2 === 0 ? 2.6 : -2.6),
          x: base.x + (i % 2 === 0 ? 5 : -5),
          y: base.y + (i % 3 === 0 ? -4 : 4),
          duration: 1.1 + i * 0.08,
          repeat: -1,
          yoyo: true,
          ease: "sine.inOut",
        });
      });
    }, overlayRef);

    return () => ctx.revert();
  }, [prefersReducedMotion]);

  // Drive counter 0% -> 100% from real Three.js/drei useProgress & 2.2s minimum floor
  useEffect(() => {
    let rafId = 0;

    const tick = () => {
      const elapsed = performance.now() - startTimeRef.current;
      const timeProgress = Math.min(1, elapsed / MIN_LOADING_MS);
      const combined = assetReady
        ? timeProgress
        : Math.min(0.96, Math.min(timeProgress, 0.15 + assetProgress * 0.85));
      const nextPct = Math.round(combined * 100);
      setPercent(nextPct);

      if (combined >= 1 && assetReady && !exitStartedRef.current) {
        exitStartedRef.current = true;
        setPercent(100);

        requestAnimationFrame(() => {
          const validCards = cardRefs.current.filter(Boolean) as HTMLElement[];
          const frontCard = validCards[validCards.length - 1];
          const overlay = overlayRef.current;
          const backdrop = backdropRef.current;
          const introLogo = introLogoRef.current;
          const navLogo = navLogoRef.current;

          if (!overlay || !backdrop || !frontCard || !introLogo || !navLogo) {
            onFinish();
            return;
          }

          gsap.killTweensOf(validCards);

          createIntroExitTimeline({
            overlayEl: overlay,
            backdropEl: backdrop,
            cardEls: validCards,
            frontCardEl: frontCard,
            introLogoEl: introLogo,
            navLogoEl: navLogo,
            navItems: navItemRefs.current.filter(Boolean) as HTMLElement[],
            hudItems: hudItemRefs.current.filter(Boolean) as HTMLElement[],
            bottomMetaEls: bottomMetaRefs.current.filter(Boolean) as HTMLElement[],
            prefersReducedMotion,
            onComplete: onFinish,
          });
        });
        return;
      }

      rafId = requestAnimationFrame(tick);
    };

    rafId = requestAnimationFrame(tick);
    return () => cancelAnimationFrame(rafId);
  }, [assetProgress, assetReady, hudItemRefs, navItemRefs, navLogoRef, onFinish, prefersReducedMotion]);

  return (
    <div
      ref={overlayRef}
      className="fixed inset-0 z-40 flex items-center justify-center select-none overflow-hidden"
      aria-label="Loading IoTMesh 3D Experience"
    >
      <div ref={backdropRef} className="absolute inset-0 bg-black" />

      <div className="relative flex items-center justify-center">
        <div className="relative w-[220px] h-[285px] sm:w-[270px] sm:h-[350px] md:w-[300px] md:h-[390px]">
          {safeCards.map((asset, idx) => (
            <div
              key={asset.slug + idx}
              ref={(el) => {
                cardRefs.current[idx] = el;
              }}
              className="absolute inset-0 overflow-hidden bg-[#0a0d14] shadow-[0_24px_60px_rgba(0,0,0,0.85)] border border-white/10 will-change-transform"
              style={{ zIndex: idx + 1 }}
            >
              <img
                src={asset.src}
                srcSet={asset.srcSet}
                sizes="(max-width: 640px) 220px, 300px"
                alt={asset.alt}
                loading="eager"
                decoding="async"
                className="h-full w-full object-cover"
                draggable={false}
              />
              <div className="absolute inset-0 bg-black/15" />
            </div>
          ))}
        </div>

        <img
          ref={introLogoRef}
          src="/logo.svg"
          alt="IoTMesh Logo"
          data-flip-id="iotmesh-logo"
          className="pointer-events-none absolute z-30 w-[220px] sm:w-[280px] h-auto drop-shadow-[0_12px_36px_rgba(0,0,0,0.7)]"
          draggable={false}
        />
      </div>

      <span
        ref={(el) => {
          bottomMetaRefs.current[0] = el;
        }}
        className="absolute bottom-6 left-6 sm:bottom-8 sm:left-10 z-30 text-[11px] uppercase tracking-[0.22em] text-white/60 font-normal"
      >
        LOADING
      </span>
      <span
        ref={(el) => {
          bottomMetaRefs.current[1] = el;
        }}
        className="absolute bottom-6 right-6 sm:bottom-8 sm:right-10 z-30 text-[11px] uppercase tracking-[0.22em] text-white/60 font-normal tabular-nums"
      >
        {percent}%
      </span>
    </div>
  );
}
