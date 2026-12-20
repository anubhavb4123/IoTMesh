import gsap from "gsap";
import { ScrollTrigger } from "gsap/ScrollTrigger";
import { Flip } from "gsap/Flip";
import Lenis from "lenis";

gsap.registerPlugin(ScrollTrigger, Flip);

export { gsap, ScrollTrigger, Flip };

/**
 * Initializes Lenis smooth scrolling synchronized with GSAP ScrollTrigger's ticker.
 * Returns a cleanup function and the Lenis instance so the intro loader can pause/resume scroll.
 */
export function initSmoothScroll(prefersReducedMotion: boolean): {
  lenis: Lenis | null;
  cleanup: () => void;
} {
  if (prefersReducedMotion) {
    return { lenis: null, cleanup: () => {} };
  }

  const lenis = new Lenis({
    duration: 1.15,
    easing: (t) => Math.min(1, 1.001 - Math.pow(2, -10 * t)),
    smoothWheel: true,
    touchMultiplier: 1.5,
  });

  const onScroll = () => ScrollTrigger.update();
  lenis.on("scroll", onScroll);

  const tick = (time: number) => {
    lenis.raf(time * 1000);
  };
  gsap.ticker.add(tick);
  gsap.ticker.lagSmoothing(0);

  return {
    lenis,
    cleanup: () => {
      gsap.ticker.remove(tick);
      lenis.off("scroll", onScroll);
      lenis.destroy();
    },
  };
}

/**
 * Timeline 1: Intro Exit + GSAP Flip Logo Transition + Nav Reveal
 * - Straightens and fans out the 8 tilted portrait cards.
 * - Scales the front card (~1.2s, power4.inOut) until it fills the viewport into the 3D Hero.
 * - Simultaneously Flips the centered ~280px white logo into the top-left ~28px navbar slot.
 * - Fades/slides in navbar links and the bottom-center control pill right after.
 */
export function createIntroExitTimeline(params: {
  overlayEl: HTMLElement;
  backdropEl: HTMLElement;
  cardEls: HTMLElement[];
  frontCardEl: HTMLElement;
  introLogoEl: HTMLElement;
  navLogoEl: HTMLElement;
  navItems: HTMLElement[];
  hudItems: HTMLElement[];
  bottomMetaEls: HTMLElement[];
  prefersReducedMotion: boolean;
  onComplete: () => void;
}) {
  const {
    overlayEl,
    backdropEl,
    cardEls,
    frontCardEl,
    introLogoEl,
    navLogoEl,
    navItems,
    hudItems,
    bottomMetaEls,
    prefersReducedMotion,
    onComplete,
  } = params;

  if (prefersReducedMotion) {
    gsap.set(navLogoEl, { opacity: 1 });
    gsap.set(navItems, { opacity: 1, y: 0 });
    gsap.set(hudItems, { opacity: 1, y: 0 });
    gsap.set(overlayEl, { opacity: 0, display: "none" });
    onComplete();
    return gsap.timeline();
  }

  // Capture initial bounds of the centered 280px logo before handing off to navbar target
  const logoState = Flip.getState(introLogoEl);
  gsap.set(introLogoEl, { opacity: 0, pointerEvents: "none" });
  gsap.set(navLogoEl, { opacity: 1 });

  const backCards = cardEls.filter((el) => el !== frontCardEl);

  const tl = gsap.timeline({
    onComplete: () => {
      gsap.set(overlayEl, { display: "none" });
      onComplete();
    },
  });

  // Phase A: Fade out LOADING / counter text and straighten + fan out the 8 cards
  tl.to(
    bottomMetaEls,
    {
      opacity: 0,
      y: 8,
      duration: 0.25,
      ease: "power2.out",
    },
    0
  );

  tl.to(
    cardEls,
    {
      rotation: 0,
      x: (idx) => (idx - 3.5) * 14,
      y: 0,
      duration: 0.35,
      ease: "power3.out",
    },
    0
  );

  // Phase B: Front card zooms smoothly (~1.2s, power4.inOut) to fill viewport & reveal live 3D Hero
  const cardRect = frontCardEl.getBoundingClientRect();
  const targetScale = Math.max(
    window.innerWidth / Math.max(1, cardRect.width),
    window.innerHeight / Math.max(1, cardRect.height)
  ) * 1.04;

  tl.to(
    backCards,
    {
      opacity: 0,
      scale: 0.9,
      duration: 0.45,
      ease: "power2.in",
    },
    0.25
  );

  tl.to(
    frontCardEl,
    {
      x: 0,
      y: 0,
      rotation: 0,
      scale: targetScale,
      borderRadius: 0,
      duration: 1.2,
      ease: "power4.inOut",
    },
    0.25
  );

  // Simultaneously Flip the white logo from center (280px) to top-left navbar (28px)
  tl.add(
    Flip.from(logoState, {
      targets: navLogoEl,
      duration: 1.2,
      ease: "power4.inOut",
      absolute: true,
      scale: true,
    }),
    0.25
  );

  // Dissolve black backdrop and front card seamlessly into the live WebGL canvas underneath
  tl.to(
    backdropEl,
    {
      opacity: 0,
      duration: 0.6,
      ease: "power2.inOut",
    },
    0.85
  );

  tl.to(
    frontCardEl,
    {
      opacity: 0,
      duration: 0.55,
      ease: "power2.out",
    },
    1.15
  );

  // Phase C: Navbar links + OPEN DASHBOARD button + HUD fade/slide in right after logo lands
  tl.fromTo(
    navItems,
    { opacity: 0, y: -10 },
    {
      opacity: 1,
      y: 0,
      duration: 0.5,
      stagger: 0.05,
      ease: "power3.out",
    },
    1.15
  );

  tl.fromTo(
    hudItems,
    { opacity: 0, y: 14 },
    {
      opacity: 1,
      y: 0,
      duration: 0.55,
      stagger: 0.08,
      ease: "power3.out",
    },
    1.25
  );

  return tl;
}

/**
 * Timeline 2: Hero 3D Camera Scroll Dolly
 * Scrubs normalized scroll progress (0..1) across the hero wrapper so the Three.js
 * camera dollies smoothly through the front glass wall into the living room interior.
 */
export function createHeroDollyTrigger(
  triggerEl: HTMLElement,
  onProgress: (progress: number) => void
) {
  return ScrollTrigger.create({
    trigger: triggerEl,
    start: "top top",
    end: "bottom top",
    scrub: 0.65,
    onUpdate: (self) => onProgress(self.progress),
  });
}

/**
 * Timeline 3: Light Section Centered Explore Card Zoom
 * Matches the reference video: the centered portrait card on off-white (#f2f2f0)
 * expands smoothly toward full screen on scroll while the EXPLORE pill settles.
 */
export function createExploreCardZoomTimeline(params: {
  triggerEl: HTMLElement;
  cardEl: HTMLElement;
  buttonEl: HTMLElement | null;
  prefersReducedMotion: boolean;
}) {
  const { triggerEl, cardEl, buttonEl, prefersReducedMotion } = params;
  if (prefersReducedMotion) return null;

  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: triggerEl,
      start: "top 65%",
      end: "bottom 30%",
      scrub: 0.8,
    },
  });

  // Assumption: Smoothly scaling the card frame from ~36% width up to ~94% viewport width
  // reproduces the reference video's zoom-into-space feeling without jarring fixed-pin jumps.
  tl.fromTo(
    cardEl,
    {
      scale: 0.72,
      borderRadius: "4px",
    },
    {
      scale: 1,
      borderRadius: "0px",
      ease: "power2.inOut",
    }
  );

  if (buttonEl) {
    tl.to(
      buttonEl,
      {
        scale: 0.92,
        y: -8,
        ease: "power2.out",
      },
      0
    );
  }

  return tl;
}

/**
 * Timeline 4: Three-Image Row Staggered Parallax
 * Living Room, Kitchen, and Terrace cards glide at subtly staggered vertical speeds.
 */
export function createThreeRowParallax(
  triggerEl: HTMLElement,
  cardEls: HTMLElement[],
  prefersReducedMotion: boolean
) {
  if (prefersReducedMotion || cardEls.length === 0) return null;

  const offsets = [42, -24, 58];
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: triggerEl,
      start: "top bottom",
      end: "bottom top",
      scrub: 0.75,
    },
  });

  cardEls.forEach((card, i) => {
    const shift = offsets[i % offsets.length];
    tl.fromTo(
      card,
      { y: shift },
      { y: -shift, ease: "none" },
      0
    );
  });

  return tl;
}

/**
 * Timeline 5: Pinned Process Stepper ("01 / Sense" -> "05 / Protect")
 * Crossfades steps on pure black while sweeping a tilted, rotating architectural
 * card across behind the active step text (matching frame 00:03 of the reference video).
 */
export function createProcessStepperTimeline(params: {
  sectionEl: HTMLElement;
  floatingCardEl: HTMLElement;
  floatingImages: HTMLElement[];
  stepRows: HTMLElement[];
  stepDescs: HTMLElement[];
  prefersReducedMotion: boolean;
}) {
  const {
    sectionEl,
    floatingCardEl,
    floatingImages,
    stepRows,
    stepDescs,
    prefersReducedMotion,
  } = params;

  if (prefersReducedMotion || stepRows.length === 0) {
    gsap.set(stepRows, { opacity: 1 });
    gsap.set(stepDescs, { opacity: 1, height: "auto" });
    return null;
  }

  const totalSteps = stepRows.length;

  // Initial state: Step 0 active, others dimmed
  stepRows.forEach((row, idx) => {
    gsap.set(row, { opacity: idx === 0 ? 1 : 0.14 });
  });
  stepDescs.forEach((desc, idx) => {
    gsap.set(desc, { opacity: idx === 0 ? 1 : 0, y: idx === 0 ? 0 : 12 });
  });
  floatingImages.forEach((img, idx) => {
    gsap.set(img, { opacity: idx === 0 ? 1 : 0 });
  });

  // Assumption: Because frame 00:03 shows a single tilted card sweeping continuously behind
  // the stacked steps, we scrub x/y/rotation smoothly across the entire pinned scroll span
  // while crossfading the active step and image at evenly spaced thresholds.
  const tl = gsap.timeline({
    scrollTrigger: {
      trigger: sectionEl,
      start: "top top",
      end: `+=${totalSteps * 520}`,
      pin: true,
      scrub: 0.7,
      anticipatePin: 1,
    },
  });

  // Continuous tilted card sweep across behind the typography
  tl.fromTo(
    floatingCardEl,
    { xPercent: -35, yPercent: 18, rotation: -12 },
    { xPercent: 35, yPercent: -16, rotation: 11, duration: totalSteps - 1, ease: "none" },
    0
  );

  for (let i = 0; i < totalSteps - 1; i++) {
    const pos = i + 0.15;
    tl.to(stepRows[i], { opacity: 0.14, duration: 0.45, ease: "power2.out" }, pos)
      .to(stepDescs[i], { opacity: 0, y: -10, duration: 0.35, ease: "power2.out" }, pos)
      .to(floatingImages[i], { opacity: 0, duration: 0.45, ease: "power2.out" }, pos)
      .to(stepRows[i + 1], { opacity: 1, duration: 0.45, ease: "power2.out" }, pos + 0.15)
      .to(stepDescs[i + 1], { opacity: 1, y: 0, duration: 0.45, ease: "power2.out" }, pos + 0.2)
      .to(floatingImages[i + 1], { opacity: 1, duration: 0.45, ease: "power2.out" }, pos + 0.15);
  }

  return tl;
}

/**
 * Timeline 6: "The Hardware" Blur-In / Blur-Out List Rows
 * Matches frame 00:04 of the reference video: each row enters softly blurred and
 * sharpens into crisp focus in the center band, then gently blurs out on exit.
 */
export function createHardwareBlurTimeline(
  rowEls: HTMLElement[],
  prefersReducedMotion: boolean
) {
  if (prefersReducedMotion || rowEls.length === 0) {
    gsap.set(rowEls, { opacity: 1, filter: "blur(0px)" });
    return [];
  }

  return rowEls.map((row) => {
    const tl = gsap.timeline({
      scrollTrigger: {
        trigger: row,
        start: "top 92%",
        end: "bottom 12%",
        scrub: 0.55,
      },
    });

    tl.fromTo(
      row,
      { opacity: 0.28, filter: "blur(7px)", y: 20 },
      { opacity: 1, filter: "blur(0px)", y: 0, duration: 0.35, ease: "power2.out" }
    )
      .to(row, { opacity: 1, filter: "blur(0px)", y: 0, duration: 0.35 })
      .to(row, { opacity: 0.32, filter: "blur(6px)", y: -12, duration: 0.3, ease: "power2.in" });

    return tl;
  });
}
