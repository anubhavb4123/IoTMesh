import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useSearchParams } from "react-router-dom";
import { Menu, X } from "lucide-react";
import { useIsMobile } from "@/hooks/use-mobile";
import {
  createHeroDollyTrigger,
  initSmoothScroll,
  ScrollTrigger,
} from "@/components/iotmesh/animations";
import { CaptureCameraOverride, HouseScene } from "@/components/iotmesh/HouseScene";
import { IntroLoader } from "@/components/iotmesh/IntroLoader";
import { LightPanel } from "@/components/iotmesh/LightPanel";
import { HOUSE_RENDERS } from "@/components/iotmesh/renderManifest";
import { ScrollSections } from "@/components/iotmesh/ScrollSections";
import { LightControlKey, RoomFocusKey } from "@/components/iotmesh/types";
import { useHouseState } from "@/components/iotmesh/useHouseState";
import Lenis from "lenis";

const INTRO_SESSION_KEY = "iotmesh_intro_seen";

const NAV_LINKS = [
  { label: "Explore", target: "explore" },
  { label: "Rooms", target: "rooms" },
  { label: "Sensors", target: "sensors" },
  { label: "Automation", target: "automation" },
  { label: "Security", target: "security" },
] as const;

const CAPTURE_PRESETS: Record<string, CaptureCameraOverride> = {
  "hero-dusk": { position: [14.2, 4.9, 17.2], target: [0, 2.4, 0], fov: 42 },
  "living-room": { position: [-1.45, 2.2, 2.85], target: [-3.85, 1.65, -0.9], fov: 46 },
  "kitchen-lobby": { position: [1.65, 2.2, 2.85], target: [3.85, 1.65, -1.0], fov: 46 },
  terrace: { position: [-6.8, 5.15, 8.2], target: [1.2, 4.15, 2.2], fov: 42 },
  "steps-entrance": { position: [3.8, 1.65, 11.8], target: [0.8, 1.65, 3.2], fov: 40 },
  "bedroom-studio": { position: [-1.45, 5.05, 2.65], target: [-3.4, 4.45, -1.2], fov: 46 },
  "facade-cantilever": { position: [-11.5, 3.5, 12.8], target: [-0.4, 3.0, 0.2], fov: 38 },
  "aerial-dusk": { position: [15.8, 7.0, 16.4], target: [0, 2.4, 0], fov: 38 },
};

export default function IotMeshA() {
  const isMobile = useIsMobile();
  const [searchParams] = useSearchParams();
  const initialCaptureShot = searchParams.get("capture");
  const [liveCaptureShot, setLiveCaptureShot] = useState<string | null>(initialCaptureShot);
  const captureOverride = liveCaptureShot ? CAPTURE_PRESETS[liveCaptureShot] ?? null : null;

  useEffect(() => {
    if (!initialCaptureShot) return;
    (window as unknown as { __SET_CAPTURE_SHOT?: (s: string) => void }).__SET_CAPTURE_SHOT = (
      shot: string
    ) => {
      setLiveCaptureShot(shot);
    };
  }, [initialCaptureShot]);

  const prefersReducedMotion = useMemo(() => {
    if (typeof window === "undefined") return false;
    return window.matchMedia("(prefers-reduced-motion: reduce)").matches;
  }, []);

  const skipIntro = useMemo(() => {
    if (captureOverride) return true;
    if (typeof window === "undefined") return false;
    return sessionStorage.getItem(INTRO_SESSION_KEY) === "1";
  }, [captureOverride]);

  const [introDone, setIntroDone] = useState<boolean>(skipIntro);
  const [sceneReady, setSceneReady] = useState(false);
  const [assetProgress, setAssetProgress] = useState(0);
  const [activeRoom, setActiveRoom] = useState<RoomFocusKey>("overview");
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);

  const heroWrapperRef = useRef<HTMLDivElement>(null);
  const scrollProgressRef = useRef(0);
  const lenisRef = useRef<Lenis | null>(null);
  const navLogoRef = useRef<HTMLImageElement>(null);
  const navItemRefs = useRef<(HTMLElement | null)[]>([]);
  const hudItemRefs = useRef<(HTMLElement | null)[]>([]);

  const {
    state: houseState,
    anyLightOn,
    effectiveFanSpeed,
    isAuthenticated,
    isDemoMode,
    flarePulse,
    toggleLight,
    toggleAllLights,
    toggleDayNight,
    cycleFanSpeed,
  } = useHouseState();

  useEffect(() => {
    if (captureOverride) return;
    const { lenis, cleanup } = initSmoothScroll(prefersReducedMotion);
    lenisRef.current = lenis;

    if (!skipIntro && lenis) {
      lenis.stop();
    }

    const trigger = heroWrapperRef.current
      ? createHeroDollyTrigger(heroWrapperRef.current, (p) => {
          scrollProgressRef.current = p;
        })
      : null;

    return () => {
      trigger?.kill();
      cleanup();
    };
  }, [captureOverride, prefersReducedMotion, skipIntro]);

  useEffect(() => {
    if (captureOverride) return;
    if (!introDone) {
      document.documentElement.style.overflow = "hidden";
      document.body.style.overflow = "hidden";
      lenisRef.current?.stop();
    } else {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
      lenisRef.current?.start();
      ScrollTrigger.refresh();
    }

    return () => {
      document.documentElement.style.overflow = "";
      document.body.style.overflow = "";
    };
  }, [captureOverride, introDone]);

  const handleIntroFinish = useCallback(() => {
    sessionStorage.setItem(INTRO_SESSION_KEY, "1");
    setIntroDone(true);
  }, []);

  const scrollToSection = useCallback(
    (id: string) => {
      setMobileMenuOpen(false);
      if (id === "explore") {
        setActiveRoom("overview");
      }
      const el = document.getElementById(id);
      if (!el) return;
      if (lenisRef.current) {
        lenisRef.current.scrollTo(el, { offset: 0 });
      } else {
        el.scrollIntoView({ behavior: prefersReducedMotion ? "auto" : "smooth" });
      }
    },
    [prefersReducedMotion]
  );

  const handleToggleRoomLight = useCallback(
    (key: LightControlKey, focus: RoomFocusKey) => {
      toggleLight(key);
      setActiveRoom(focus);
    },
    [toggleLight]
  );

  const handleFocusRoomFromSection = useCallback(
    (room: RoomFocusKey) => {
      setActiveRoom(room);
      scrollToSection("explore");
    },
    [scrollToSection]
  );

  // Pure full-bleed WebGL camera view when rendering 2400px stills
  if (captureOverride) {
    return (
      <div className="h-screen w-screen overflow-hidden bg-black">
        <HouseScene
          houseState={{
            ...houseState,
            room1Light: true,
            room2Light: true,
            room3Light: true,
            lobbyLight: true,
            nightMode: true,
          }}
          effectiveFanSpeed={2}
          activeRoom="overview"
          flarePulse={0}
          scrollProgressRef={scrollProgressRef}
          isMobile={false}
          prefersReducedMotion={true}
          isAuthenticated={false}
          onExploreRooms={() => {}}
          onSceneReady={() => setSceneReady(true)}
          captureOverride={captureOverride}
        />
      </div>
    );
  }

  return (
    <div
      className="min-h-screen bg-black text-white antialiased selection:bg-[#ffb457] selection:text-black"
      style={{
        fontFamily: "'DM Sans', 'Inter', -apple-system, BlinkMacSystemFont, sans-serif",
      }}
    >
      {/* 5) FIXED TRANSPARENT NAVBAR (mix-blend-difference) */}
      <header className="fixed top-0 left-0 right-0 z-50 flex items-center justify-between px-5 sm:px-8 h-16 mix-blend-difference text-white pointer-events-none">
        <button
          type="button"
          onClick={() => scrollToSection("explore")}
          aria-label="IoTMesh Explore Home"
          className="pointer-events-auto flex items-center"
        >
          <img
            ref={navLogoRef}
            src="/logo.svg"
            alt="IoTMesh"
            data-flip-id="iotmesh-logo"
            className="h-7 w-auto"
            style={{ opacity: introDone ? 1 : 0 }}
            draggable={false}
          />
        </button>

        <nav
          aria-label="Primary navigation"
          className="pointer-events-auto hidden md:flex items-center gap-7 text-[11px] uppercase tracking-[0.2em]"
        >
          {NAV_LINKS.map((item, idx) => (
            <button
              key={item.target}
              ref={(el) => {
                navItemRefs.current[idx] = el;
              }}
              type="button"
              onClick={() => scrollToSection(item.target)}
              className="text-white/85 hover:text-white transition-colors"
              style={{ opacity: introDone ? 1 : 0 }}
            >
              {item.label}
            </button>
          ))}
          <Link
            ref={(el) => {
              navItemRefs.current[NAV_LINKS.length] = el;
            }}
            to="/auth"
            className="text-white/85 hover:text-white transition-colors"
            style={{ opacity: introDone ? 1 : 0 }}
          >
            Login
          </Link>
        </nav>

        <div className="pointer-events-auto flex items-center gap-3">
          <Link
            ref={(el) => {
              navItemRefs.current[NAV_LINKS.length + 1] = el;
            }}
            to={isAuthenticated ? "/dashboard" : "/auth"}
            className="bg-white text-black px-4 sm:px-5 py-2.5 text-[10px] sm:text-[11px] uppercase tracking-[0.18em] font-medium transition-opacity hover:opacity-85"
            style={{ opacity: introDone ? 1 : 0 }}
          >
            OPEN DASHBOARD
          </Link>

          <button
            type="button"
            onClick={() => setMobileMenuOpen((v) => !v)}
            aria-label="Toggle navigation menu"
            className="md:hidden p-1.5 text-white"
          >
            {mobileMenuOpen ? <X className="h-5 w-5" /> : <Menu className="h-5 w-5" />}
          </button>
        </div>
      </header>

      {mobileMenuOpen && (
        <div className="fixed inset-0 z-40 bg-black/95 backdrop-blur-lg flex flex-col items-center justify-center gap-6 text-lg uppercase tracking-[0.22em] md:hidden">
          {NAV_LINKS.map((item) => (
            <button
              key={item.target}
              type="button"
              onClick={() => scrollToSection(item.target)}
              className="text-white/90 hover:text-[#ffb457] transition-colors"
            >
              {item.label}
            </button>
          ))}
          <Link
            to="/auth"
            onClick={() => setMobileMenuOpen(false)}
            className="text-white/90 hover:text-[#ffb457] transition-colors"
          >
            Login
          </Link>
        </div>
      )}

      {/* 1) LOADING INTRO */}
      {!introDone && (
        <IntroLoader
          cards={HOUSE_RENDERS.introCards}
          assetReady={sceneReady}
          assetProgress={assetProgress}
          navLogoRef={navLogoRef}
          navItemRefs={navItemRefs}
          hudItemRefs={hudItemRefs}
          prefersReducedMotion={prefersReducedMotion}
          onFinish={handleIntroFinish}
        />
      )}

      {/* 2) HERO — 3D SMART HOUSE + SCROLL DOLLY */}
      <section id="explore" ref={heroWrapperRef} className="relative h-[165vh] bg-black">
        <div className="sticky top-0 h-screen w-full overflow-hidden">
          <HouseScene
            houseState={houseState}
            effectiveFanSpeed={effectiveFanSpeed}
            activeRoom={activeRoom}
            flarePulse={flarePulse}
            scrollProgressRef={scrollProgressRef}
            isMobile={isMobile}
            prefersReducedMotion={prefersReducedMotion}
            isAuthenticated={isAuthenticated}
            onExploreRooms={() => scrollToSection("rooms")}
            onSceneReady={() => setSceneReady(true)}
            onLoadProgress={setAssetProgress}
          />
        </div>
      </section>

      {/* 3) LIGHT CONTROL PILL PANEL */}
      <div
        ref={(el) => {
          hudItemRefs.current[0] = el;
        }}
        style={{ opacity: introDone ? 1 : 0 }}
      >
        <LightPanel
          houseState={houseState}
          anyLightOn={anyLightOn}
          effectiveFanSpeed={effectiveFanSpeed}
          activeRoom={activeRoom}
          isDemoMode={isDemoMode}
          onToggleAllLights={toggleAllLights}
          onToggleRoomLight={handleToggleRoomLight}
          onResetCamera={() => setActiveRoom("overview")}
          onToggleDayNight={toggleDayNight}
          onCycleFanSpeed={cycleFanSpeed}
        />
      </div>

      {/* 4) SCROLL SECTIONS */}
      <ScrollSections
        renders={HOUSE_RENDERS}
        prefersReducedMotion={prefersReducedMotion}
        onFocusRoomFromSection={handleFocusRoomFromSection}
        onScrollToSection={scrollToSection}
      />
    </div>
  );
}
