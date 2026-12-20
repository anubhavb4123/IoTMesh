import { MutableRefObject, Suspense, useCallback, useEffect, useRef, useState } from "react";
import { Canvas, useFrame, useThree } from "@react-three/fiber";
import {
  AdaptiveDpr,
  Environment,
  PerformanceMonitor,
  useProgress,
} from "@react-three/drei";
import {
  Bloom,
  DepthOfField,
  EffectComposer,
  N8AO,
  Noise,
  SMAA,
  Vignette,
} from "@react-three/postprocessing";
import * as THREE from "three";
import { Link } from "react-router-dom";
import { HouseModel } from "./HouseModel";
import { QUALITY_PRESETS, QualityPreset, QualityPresetName } from "./qualityPresets";
import { HouseLightState, ROOM_CAMERA_PRESETS, RoomFocusKey } from "./types";

export interface CaptureCameraOverride {
  position: [number, number, number];
  target: [number, number, number];
  fov?: number;
}

interface HouseSceneProps {
  houseState: HouseLightState;
  effectiveFanSpeed: number;
  activeRoom: RoomFocusKey;
  flarePulse: number;
  scrollProgressRef: MutableRefObject<number>;
  isMobile: boolean;
  prefersReducedMotion: boolean;
  isAuthenticated: boolean;
  onExploreRooms: () => void;
  onSceneReady?: () => void;
  onLoadProgress?: (progress01: number) => void;
  captureOverride?: CaptureCameraOverride | null;
}

function LoaderProgressBridge({
  onLoadProgress,
  onSceneReady,
  captureMode,
}: {
  onLoadProgress?: (progress01: number) => void;
  onSceneReady?: () => void;
  captureMode?: boolean;
}) {
  const { active, progress } = useProgress();
  const readyFiredRef = useRef(false);

  useEffect(() => {
    onLoadProgress?.(Math.min(1, progress / 100));
    if (!active) {
      if (captureMode) {
        (window as unknown as { __ASSETS_LOADED?: boolean }).__ASSETS_LOADED = true;
      }
      if (progress >= 100 && !readyFiredRef.current) {
        readyFiredRef.current = true;
        onSceneReady?.();
      }
    }
  }, [active, captureMode, onLoadProgress, onSceneReady, progress]);

  return null;
}

function SceneCameraAndAtmosphere({
  houseState,
  effectiveFanSpeed,
  activeRoom,
  flarePulse,
  scrollProgressRef,
  preset,
  prefersReducedMotion,
  captureOverride,
  onSceneReady,
}: {
  houseState: HouseLightState;
  effectiveFanSpeed: number;
  activeRoom: RoomFocusKey;
  flarePulse: number;
  scrollProgressRef: MutableRefObject<number>;
  preset: QualityPreset;
  prefersReducedMotion: boolean;
  captureOverride?: CaptureCameraOverride | null;
  onSceneReady?: () => void;
}) {
  const { camera, scene, pointer } = useThree();
  const bloomRef = useRef<{ intensity: number } | null>(null);
  const flareRef = useRef(0);
  const lastPulseRef = useRef(flarePulse);
  const lookAtVec = useRef(new THREE.Vector3(...ROOM_CAMERA_PRESETS.overview.target));
  const desiredPos = useRef(new THREE.Vector3(...ROOM_CAMERA_PRESETS.overview.position));
  const desiredTarget = useRef(new THREE.Vector3(...ROOM_CAMERA_PRESETS.overview.target));
  const skyColor = useRef(new THREE.Color("#070c17"));
  const fogRef = useRef<THREE.FogExp2>(null);
  const firstFrameRef = useRef(false);
  const captureFrameCountRef = useRef(0);

  useEffect(() => {
    if (captureOverride) {
      const w = window as unknown as { __CAPTURE_READY?: boolean };
      w.__CAPTURE_READY = false;
      captureFrameCountRef.current = 0;
    }
  }, [captureOverride]);

  useEffect(() => {
    if (flarePulse !== lastPulseRef.current) {
      lastPulseRef.current = flarePulse;
      flareRef.current = 1;
    }
  }, [flarePulse]);

  useEffect(() => {
    if (captureOverride) {
      camera.position.set(...captureOverride.position);
      if (captureOverride.fov && camera instanceof THREE.PerspectiveCamera) {
        camera.fov = captureOverride.fov;
        camera.updateProjectionMatrix();
      }
      camera.lookAt(...captureOverride.target);
      const w = window as unknown as { __CAPTURE_READY?: boolean };
      w.__CAPTURE_READY = false;
      captureFrameCountRef.current = 0;
    }
  }, [camera, captureOverride]);

  useFrame((state, delta) => {
    if (!firstFrameRef.current) {
      firstFrameRef.current = true;
      onSceneReady?.();
    }

    const night = houseState.nightMode;
    const targetSky = night ? "#060b16" : "#a9b9ca";
    skyColor.current.lerp(new THREE.Color(targetSky), Math.min(1, delta * 2.5));
    scene.background = skyColor.current;
    if (fogRef.current) {
      fogRef.current.color.copy(skyColor.current);
      fogRef.current.density = THREE.MathUtils.lerp(
        fogRef.current.density,
        night ? 0.017 : 0.008,
        Math.min(1, delta * 2.5)
      );
    }

    // Transient Bloom flare when toggling switches
    if (flareRef.current > 0.001) {
      flareRef.current = Math.max(0, flareRef.current - delta * 2.6);
    }
    if (bloomRef.current) {
      const nightFactor = night ? 1 : 0.42;
      bloomRef.current.intensity =
        preset.bloomIntensity * nightFactor + flareRef.current * 0.55;
    }

    // Static dedicated camera framing during 2400px render capture
    if (captureOverride) {
      camera.position.set(...captureOverride.position);
      camera.lookAt(...captureOverride.target);
      const w = window as unknown as {
        __ASSETS_LOADED?: boolean;
        __CAPTURE_READY?: boolean;
      };
      if (w.__ASSETS_LOADED) {
        captureFrameCountRef.current += 1;
        if (captureFrameCountRef.current >= 18) {
          w.__CAPTURE_READY = true;
        }
      }
      return;
    }

    const camPreset = ROOM_CAMERA_PRESETS[activeRoom];
    const scrollT = THREE.MathUtils.clamp(scrollProgressRef.current, 0, 1);
    const t = state.clock.elapsedTime;
    const orbitX =
      prefersReducedMotion || activeRoom !== "overview" ? 0 : Math.sin(t * 0.14) * 0.85;
    const orbitY =
      prefersReducedMotion || activeRoom !== "overview" ? 0 : Math.cos(t * 0.11) * 0.2;
    const parallaxX =
      prefersReducedMotion || preset.name === "low" ? 0 : pointer.x * 0.7;
    const parallaxY =
      prefersReducedMotion || preset.name === "low" ? 0 : pointer.y * 0.32;

    const basePosX = camPreset.position[0] + orbitX + parallaxX;
    const basePosY = camPreset.position[1] + orbitY + parallaxY;
    const basePosZ = camPreset.position[2];

    const interiorPos: [number, number, number] =
      preset.name === "low" ? [1.2, 2.5, 5.2] : [-2.3, 2.2, 1.4];
    const interiorTarget: [number, number, number] =
      preset.name === "low" ? [-1.8, 1.85, -0.4] : [-3.2, 1.85, -2.1];

    desiredPos.current.set(
      THREE.MathUtils.lerp(basePosX, interiorPos[0], scrollT),
      THREE.MathUtils.lerp(basePosY, interiorPos[1], scrollT),
      THREE.MathUtils.lerp(basePosZ, interiorPos[2], scrollT)
    );
    desiredTarget.current.set(
      THREE.MathUtils.lerp(camPreset.target[0], interiorTarget[0], scrollT),
      THREE.MathUtils.lerp(camPreset.target[1], interiorTarget[1], scrollT),
      THREE.MathUtils.lerp(camPreset.target[2], interiorTarget[2], scrollT)
    );

    const smooth = Math.min(1, delta * 3.8);
    camera.position.lerp(desiredPos.current, smooth);
    lookAtVec.current.lerp(desiredTarget.current, smooth);
    camera.lookAt(lookAtVec.current);
  });

  const night = houseState.nightMode;
  const dofEnabled = preset.dof && activeRoom === "overview" && !captureOverride;

  return (
    <>
      <fogExp2 ref={fogRef} attach="fog" args={["#060b16", 0.017]} />

      {/* CC0 2k Poly Haven dusk HDRI environment at low intensity */}
      <Environment
        files="/hdri/aarfontein_dusk_2k.hdr"
        environmentIntensity={night ? 0.38 : 0.95}
      />

      {/* Dim cool blue directional moon light (up to 4096 shadow map, tuned bias) */}
      <directionalLight
        position={[-16, 18, 12]}
        intensity={night ? 0.95 : 2.15}
        color={night ? "#6e90c8" : "#fff1dc"}
        castShadow
        shadow-mapSize-width={preset.moonShadowMapSize}
        shadow-mapSize-height={preset.moonShadowMapSize}
        shadow-bias={-0.0004}
        shadow-normalBias={0.025}
        shadow-camera-near={1}
        shadow-camera-far={65}
        shadow-camera-left={-18}
        shadow-camera-right={18}
        shadow-camera-top={18}
        shadow-camera-bottom={-18}
      />

      {/* Subtle atmospheric hemisphere bounce so interiors never crush to pure black */}
      <hemisphereLight
        args={[night ? "#3c547d" : "#dce6f2", "#171412", night ? 0.42 : 0.78]}
      />

      <HouseModel
        houseState={houseState}
        effectiveFanSpeed={effectiveFanSpeed}
        preset={preset}
      />

      {/* Post-processing: SMAA, N8AO, Bloom (emissive threshold 0.85), DoF, Noise, Vignette */}
      <EffectComposer multisampling={preset.name === "high" ? 2 : 0}>
        {preset.n8ao && (
          <N8AO
            aoRadius={0.7}
            intensity={1.75}
            distanceFalloff={0.85}
            halfRes={preset.n8aoHalfRes}
            aoSamples={preset.n8aoHalfRes ? 6 : 12}
            denoiseSamples={4}
          />
        )}
        <Bloom
          ref={bloomRef as never}
          mipmapBlur
          luminanceThreshold={0.85}
          luminanceSmoothing={0.18}
          intensity={preset.bloomIntensity}
          levels={preset.name === "low" ? 2 : 5}
        />
        {dofEnabled && (
          <DepthOfField
            focusDistance={0.018}
            focalLength={0.045}
            bokehScale={1.25}
          />
        )}
        {preset.filmGrain && <Noise opacity={0.026} />}
        <Vignette eskil={false} offset={0.22} darkness={0.5} />
        {preset.smaa && <SMAA />}
      </EffectComposer>
    </>
  );
}

export function HouseScene({
  houseState,
  effectiveFanSpeed,
  activeRoom,
  flarePulse,
  scrollProgressRef,
  isMobile,
  prefersReducedMotion,
  isAuthenticated,
  onExploreRooms,
  onSceneReady,
  onLoadProgress,
  captureOverride,
}: HouseSceneProps) {
  const [presetName, setPresetName] = useState<QualityPresetName>(
    isMobile ? "low" : "high"
  );

  useEffect(() => {
    setPresetName(isMobile ? "low" : "high");
  }, [isMobile]);

  const preset = QUALITY_PRESETS[captureOverride ? "high" : presetName];

  const handleDecline = useCallback(() => {
    if (captureOverride || isMobile) return;
    setPresetName((curr) => (curr === "high" ? "medium" : "low"));
  }, [captureOverride, isMobile]);

  const handleIncline = useCallback(() => {
    if (captureOverride || isMobile) return;
    setPresetName((curr) => (curr === "low" ? "medium" : "high"));
  }, [captureOverride, isMobile]);

  return (
    <div className="relative h-full w-full overflow-hidden bg-black">
      <Canvas
        dpr={[1, preset.dpr]}
        shadows="soft"
        camera={{
          fov: captureOverride?.fov ?? 40,
          near: 0.1,
          far: 140,
          position: captureOverride?.position ?? ROOM_CAMERA_PRESETS.overview.position,
        }}
        gl={{
          antialias: true,
          powerPreference: "high-performance",
          preserveDrawingBuffer: Boolean(captureOverride),
        }}
        onCreated={({ gl }) => {
          gl.toneMapping = THREE.ACESFilmicToneMapping;
          gl.toneMappingExposure = 0.9;
          gl.outputColorSpace = THREE.SRGBColorSpace;
          gl.shadowMap.enabled = true;
          gl.shadowMap.type = THREE.PCFSoftShadowMap;
        }}
      >
        <AdaptiveDpr pixelated />
        <PerformanceMonitor onDecline={handleDecline} onIncline={handleIncline} />
        <LoaderProgressBridge
          onLoadProgress={onLoadProgress}
          onSceneReady={onSceneReady}
          captureMode={Boolean(captureOverride)}
        />

        <Suspense fallback={null}>
          <SceneCameraAndAtmosphere
            houseState={houseState}
            effectiveFanSpeed={effectiveFanSpeed}
            activeRoom={activeRoom}
            flarePulse={flarePulse}
            scrollProgressRef={scrollProgressRef}
            preset={preset}
            prefersReducedMotion={prefersReducedMotion}
            captureOverride={captureOverride}
            onSceneReady={onSceneReady}
          />
        </Suspense>
      </Canvas>

      {!captureOverride && (
        <>
          <div
            className="pointer-events-none absolute inset-x-0 bottom-0 h-64"
            style={{
              background:
                "linear-gradient(to top, rgba(0,0,0,0.78) 0%, rgba(0,0,0,0.28) 55%, rgba(0,0,0,0) 100%)",
            }}
          />

          <div className="pointer-events-none absolute left-6 bottom-28 hidden md:flex items-center gap-4 text-[11px] uppercase tracking-[0.18em] text-white/70">
            <span className="inline-flex items-center gap-2">
              <span
                className="h-1.5 w-1.5 rounded-full"
                style={{
                  backgroundColor: houseState.lock ? "#ffb457" : "#34d399",
                  boxShadow: houseState.lock
                    ? "0 0 8px #ffb457"
                    : "0 0 8px #34d399",
                }}
              />
              {houseState.lock ? "Door Locked" : "Door Unlocked"}
            </span>
            <span className="text-white/25">/</span>
            <span>Fan Speed {effectiveFanSpeed}/3</span>
          </div>

          <div className="absolute right-6 bottom-24 md:right-12 md:bottom-12 z-20 max-w-md text-right">
            <h1 className="font-light tracking-[-0.03em] text-white text-3xl sm:text-4xl md:text-[2.75rem] leading-[1.06]">
              Smart homes,
              <br />
              built to think.
            </h1>
            <div className="mt-5 flex items-center justify-end gap-6 text-[11px] uppercase tracking-[0.2em]">
              <button
                type="button"
                onClick={onExploreRooms}
                className="border-b border-white/40 pb-1 text-white/90 transition-colors hover:border-[#ffb457] hover:text-[#ffb457]"
              >
                EXPLORE ROOMS
              </button>
              <Link
                to={isAuthenticated ? "/dashboard" : "/auth"}
                className="border-b border-white/40 pb-1 text-white/90 transition-colors hover:border-[#ffb457] hover:text-[#ffb457]"
              >
                LIVE DASHBOARD
              </Link>
            </div>
          </div>
        </>
      )}
    </div>
  );
}
