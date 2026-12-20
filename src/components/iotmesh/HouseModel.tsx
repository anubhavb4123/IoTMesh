import { Suspense, useEffect, useMemo, useRef } from "react";
import { useFrame, useThree } from "@react-three/fiber";
import { RoundedBox, Stars, useGLTF } from "@react-three/drei";
import * as THREE from "three";
import {
  createLeafAlphaTexture,
  createVolumetricConeTexture,
  loadPbrTextureSet,
} from "./pbrTextures";
import { QualityPreset } from "./qualityPresets";
import { HouseLightState } from "./types";

interface HouseModelProps {
  houseState: HouseLightState;
  effectiveFanSpeed: number;
  preset: QualityPreset;
  modelUrl?: string;
}

interface RoomLightingNodeProps {
  lit: boolean;
  nightMode: boolean;
  castShadow: boolean;
  shadowMapSize: number;
  pointPos: [number, number, number];
  spotPos: [number, number, number];
  spotTarget: [number, number, number];
  covePos: [number, number, number];
  coveSize: [number, number, number];
  lampPos: [number, number, number];
  windowConePos: [number, number, number];
  coneTex: THREE.Texture;
}

/**
 * Room light assembly: physical 2700K point + spot lights (decay 2, castShadow),
 * emissive ceiling cove strip, glowing architectural lamp shade, and additive
 * volumetric window glow sprite. Animates 0 <-> full over 400 ms.
 */
function RoomLightingNode({
  lit,
  nightMode,
  castShadow,
  shadowMapSize,
  pointPos,
  spotPos,
  spotTarget,
  covePos,
  coveSize,
  lampPos,
  windowConePos,
  coneTex,
}: RoomLightingNodeProps) {
  const pointRef = useRef<THREE.PointLight>(null);
  const spotRef = useRef<THREE.SpotLight>(null);
  const coveMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const bulbMatRef = useRef<THREE.MeshStandardMaterial>(null);
  const spriteMatRef = useRef<THREE.SpriteMaterial>(null);
  const progressRef = useRef(lit ? 1 : 0);

  const spotTargetObj = useMemo(() => {
    const obj = new THREE.Object3D();
    obj.position.set(...spotTarget);
    return obj;
  }, [spotTarget]);

  const { scene } = useThree();
  useEffect(() => {
    scene.add(spotTargetObj);
    return () => {
      scene.remove(spotTargetObj);
    };
  }, [scene, spotTargetObj]);

  useFrame((_, delta) => {
    const targetVal = lit ? 1 : 0;
    const step = Math.min(1, delta / 0.4); // 400 ms smooth transition
    if (Math.abs(progressRef.current - targetVal) > 0.001) {
      const dir = targetVal > progressRef.current ? 1 : -1;
      progressRef.current = THREE.MathUtils.clamp(progressRef.current + dir * step, 0, 1);
    }

    const t = progressRef.current;
    const eased = t < 0.5 ? 2 * t * t : 1 - Math.pow(-2 * t + 2, 2) / 2;
    const timeWeight = nightMode ? 1 : 0.45;

    if (pointRef.current) {
      pointRef.current.intensity = eased * 24 * timeWeight;
    }
    if (spotRef.current) {
      spotRef.current.intensity = eased * 28 * timeWeight;
    }
    if (coveMatRef.current) {
      coveMatRef.current.emissiveIntensity = 0.05 + eased * 2.35;
    }
    if (bulbMatRef.current) {
      bulbMatRef.current.emissiveIntensity = 0.06 + eased * 3.1;
    }
    if (spriteMatRef.current) {
      spriteMatRef.current.opacity = eased * (nightMode ? 0.13 : 0.04);
    }
  });

  return (
    <group>
      {/* 2700K warm interior point light with physical inverse-square decay */}
      <pointLight
        ref={pointRef}
        position={pointPos}
        color="#ffb15e"
        intensity={lit ? 24 : 0}
        distance={13}
        decay={2}
        castShadow={castShadow}
        shadow-mapSize-width={shadowMapSize}
        shadow-mapSize-height={shadowMapSize}
        shadow-bias={-0.001}
        shadow-normalBias={0.03}
      />
      <spotLight
        ref={spotRef}
        position={spotPos}
        target={spotTargetObj}
        angle={0.82}
        penumbra={0.75}
        color="#ffaa52"
        intensity={lit ? 28 : 0}
        distance={14}
        decay={2}
        castShadow={false}
      />

      {/* Emissive ceiling cove light strip (bloom threshold > 0.85) */}
      <mesh position={covePos}>
        <boxGeometry args={coveSize} />
        <meshStandardMaterial
          ref={coveMatRef}
          color="#261f17"
          emissive="#ffb457"
          emissiveIntensity={lit ? 2.4 : 0.05}
          toneMapped={false}
          roughness={0.35}
        />
      </mesh>

      {/* Glowing pendant / architectural lamp diffuser */}
      <group position={lampPos}>
        <mesh position={[0, 0.24, 0]}>
          <cylinderGeometry args={[0.015, 0.015, 0.48, 8]} />
          <meshStandardMaterial color="#141619" metalness={0.85} roughness={0.3} />
        </mesh>
        <mesh>
          <cylinderGeometry args={[0.16, 0.22, 0.14, 20]} />
          <meshStandardMaterial
            ref={bulbMatRef}
            color="#35281c"
            emissive="#ffb766"
            emissiveIntensity={lit ? 3.1 : 0.06}
            toneMapped={false}
            roughness={0.35}
          />
        </mesh>
      </group>

      {/* Cheap additive volumetric glow cone near glass facade */}
      <sprite position={windowConePos} scale={[6.0, 3.1, 1]}>
        <spriteMaterial
          ref={spriteMatRef}
          map={coneTex}
          color="#ffb457"
          transparent
          opacity={lit && nightMode ? 0.13 : 0}
          blending={THREE.AdditiveBlending}
          depthWrite={false}
        />
      </sprite>
    </group>
  );
}

/** Optional external Draco-compressed GLB house loader if supplied */
function ExternalGlbHouse({ url }: { url: string }) {
  const gltf = useGLTF(url);
  return <primitive object={gltf.scene} />;
}

/**
 * Instanced landscaping: stone steps with risers + amber step lights, alpha-cut leaf
 * trees/shrubs, grass blades, rocks, gravel pathway, and perimeter fence line.
 */
function ExteriorLandscaping({
  nightMode,
  slateMat,
  rockMat,
  grassMat,
  metalMat,
  oakMat,
  leafTex,
  castShadows,
}: {
  nightMode: boolean;
  slateMat: THREE.MeshPhysicalMaterial;
  rockMat: THREE.MeshPhysicalMaterial;
  grassMat: THREE.MeshPhysicalMaterial;
  metalMat: THREE.MeshPhysicalMaterial;
  oakMat: THREE.MeshPhysicalMaterial;
  leafTex: THREE.Texture;
  castShadows: boolean;
}) {
  const stepTreadRef = useRef<THREE.InstancedMesh>(null);
  const stepRiserRef = useRef<THREE.InstancedMesh>(null);
  const stepLightRef = useRef<THREE.InstancedMesh>(null);
  const rockRef = useRef<THREE.InstancedMesh>(null);
  const grassBladeRef = useRef<THREE.InstancedMesh>(null);
  const foliageRef = useRef<THREE.InstancedMesh>(null);
  const fencePostRef = useRef<THREE.InstancedMesh>(null);

  const stepCount = 9;
  const rockData = useMemo<[number, number, number, number][]>(
    () => [
      [-7.8, 0.35, 5.4, 0.9],
      [-6.5, 0.25, 7.6, 0.65],
      [-9.4, 0.4, 2.2, 1.1],
      [6.9, 0.3, 6.8, 0.8],
      [8.2, 0.45, 3.8, 1.05],
      [5.4, 0.22, 9.6, 0.55],
      [-2.8, 0.24, 9.2, 0.65],
      [9.6, 0.5, -2.0, 1.2],
      [-10.2, 0.5, -3.4, 1.3],
      [0.4, 0.2, 10.1, 0.5],
    ],
    []
  );

  const foliageClusters = useMemo<[number, number, number, number][]>(() => {
    const out: [number, number, number, number][] = [];
    const centers: [number, number, number, number][] = [
      [-8.0, 1.1, 4.4, 1.35],
      [-6.8, 0.75, 6.4, 0.95],
      [-9.2, 1.45, -1.6, 1.6],
      [7.6, 1.05, 5.4, 1.25],
      [8.8, 1.4, -1.2, 1.5],
      [-4.2, 0.68, 7.9, 0.88],
      [5.4, 0.72, 8.1, 0.88],
      [-1.5, 0.62, 8.6, 0.72],
    ];
    centers.forEach(([cx, cy, cz, s], ci) => {
      for (let k = 0; k < 12; k++) {
        const angle = (k / 12) * Math.PI * 2 + ci;
        const rad = ((k % 3) + 0.4) * 0.22 * s;
        out.push([
          cx + Math.cos(angle) * rad,
          cy + ((k % 4) - 0.6) * 0.24 * s,
          cz + Math.sin(angle) * rad,
          1.15 * s,
        ]);
      }
    });
    return out;
  }, []);

  const grassCount = 240;
  const fenceCount = 14;

  useEffect(() => {
    const dummy = new THREE.Object3D();

    if (stepTreadRef.current && stepRiserRef.current && stepLightRef.current) {
      for (let i = 0; i < stepCount; i++) {
        const y = -0.02 + i * 0.105;
        const z = 9.7 - i * 0.66;
        dummy.position.set(1.3, y, z);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        stepTreadRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(1.3, y - 0.1, z + 0.3);
        dummy.updateMatrix();
        stepRiserRef.current.setMatrixAt(i, dummy.matrix);

        dummy.position.set(1.3, y - 0.055, z + 0.36);
        dummy.updateMatrix();
        stepLightRef.current.setMatrixAt(i, dummy.matrix);
      }
      stepTreadRef.current.instanceMatrix.needsUpdate = true;
      stepRiserRef.current.instanceMatrix.needsUpdate = true;
      stepLightRef.current.instanceMatrix.needsUpdate = true;
    }

    if (rockRef.current) {
      rockData.forEach(([x, y, z, s], i) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set(i * 0.7, i * 1.1, 0.2);
        dummy.scale.set(s * 1.3, s * 0.75, s);
        dummy.updateMatrix();
        rockRef.current!.setMatrixAt(i, dummy.matrix);
      });
      rockRef.current.instanceMatrix.needsUpdate = true;
    }

    if (foliageRef.current) {
      foliageClusters.forEach(([x, y, z, s], i) => {
        dummy.position.set(x, y, z);
        dummy.rotation.set((i % 5) * 0.25, i * 0.9, (i % 3) * 0.2);
        dummy.scale.set(s, s, s);
        dummy.updateMatrix();
        foliageRef.current!.setMatrixAt(i, dummy.matrix);
      });
      foliageRef.current.instanceMatrix.needsUpdate = true;
    }

    if (grassBladeRef.current) {
      for (let i = 0; i < grassCount; i++) {
        // Deterministic pseudo-random scatter outside house footprint
        const a = Math.sin(i * 12.9898) * 43758.5453;
        const b = Math.sin(i * 78.233) * 19341.123;
        const rx = ((a - Math.floor(a)) - 0.5) * 28;
        const rz = ((b - Math.floor(b)) - 0.15) * 22;
        if (Math.abs(rx) < 7.2 && rz > -4.5 && rz < 4.5) {
          dummy.position.set(rx + (rx > 0 ? 7.5 : -7.5), 0.12, rz);
        } else {
          dummy.position.set(rx, 0.12, rz);
        }
        dummy.rotation.set((i % 3) * 0.12, i * 0.8, 0);
        const h = 0.75 + (i % 5) * 0.16;
        dummy.scale.set(1, h, 1);
        dummy.updateMatrix();
        grassBladeRef.current.setMatrixAt(i, dummy.matrix);
      }
      grassBladeRef.current.instanceMatrix.needsUpdate = true;
    }

    if (fencePostRef.current) {
      for (let i = 0; i < fenceCount; i++) {
        const x = -13 + i * 2;
        dummy.position.set(x, 0.55, -7.2);
        dummy.rotation.set(0, 0, 0);
        dummy.scale.set(1, 1, 1);
        dummy.updateMatrix();
        fencePostRef.current.setMatrixAt(i, dummy.matrix);
      }
      fencePostRef.current.instanceMatrix.needsUpdate = true;
    }
  }, [foliageClusters, rockData]);

  return (
    <group>
      {/* Terrain ground plane with real grass/soil PBR */}
      <mesh position={[0, -0.02, 0]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[90, 90]} />
        <primitive object={grassMat} attach="material" />
      </mesh>

      {/* Gravel pathway leading up to stone steps */}
      <mesh position={[1.3, 0.015, 11.8]} rotation={[-Math.PI / 2, 0, 0]} receiveShadow={castShadows}>
        <planeGeometry args={[3.4, 6.2]} />
        <primitive object={rockMat} attach="material" />
      </mesh>

      {/* Stone Steps + Risers + Warm 2700K Step Lights */}
      <instancedMesh
        ref={stepTreadRef}
        args={[undefined, undefined, stepCount]}
        material={slateMat}
        castShadow={castShadows}
        receiveShadow={castShadows}
      >
        <boxGeometry args={[3.8, 0.09, 0.74]} />
      </instancedMesh>
      <instancedMesh
        ref={stepRiserRef}
        args={[undefined, undefined, stepCount]}
        material={metalMat}
        receiveShadow={castShadows}
      >
        <boxGeometry args={[3.65, 0.14, 0.16]} />
      </instancedMesh>
      <instancedMesh ref={stepLightRef} args={[undefined, undefined, stepCount]}>
        <boxGeometry args={[3.55, 0.032, 0.06]} />
        <meshStandardMaterial
          color="#2c1d10"
          emissive="#ffb457"
          emissiveIntensity={nightMode ? 2.4 : 0.2}
          toneMapped={false}
        />
      </instancedMesh>
      <pointLight
        position={[1.3, 0.85, 6.5]}
        color="#ffaa52"
        intensity={nightMode ? 9 : 0.6}
        distance={11}
        decay={2}
      />

      {/* Instanced Landscape Rocks */}
      <instancedMesh
        ref={rockRef}
        args={[undefined, undefined, rockData.length]}
        material={rockMat}
        castShadow={castShadows}
        receiveShadow={castShadows}
      >
        <dodecahedronGeometry args={[0.68, 1]} />
      </instancedMesh>

      {/* Tree trunks beside main foliage clusters */}
      {[
        [-8.0, 0.55, 4.4],
        [-9.2, 0.75, -1.6],
        [7.6, 0.52, 5.4],
        [8.8, 0.72, -1.2],
      ].map(([x, y, z], i) => (
        <mesh key={`trunk-${i}`} position={[x, y, z]} material={oakMat} castShadow={castShadows}>
          <cylinderGeometry args={[0.07, 0.12, y * 2, 8]} />
        </mesh>
      ))}

      {/* Alpha-cut botanical leaf clusters */}
      <instancedMesh
        ref={foliageRef}
        args={[undefined, undefined, foliageClusters.length]}
        castShadow={castShadows}
      >
        <planeGeometry args={[1.15, 1.15]} />
        <meshStandardMaterial
          map={leafTex}
          alphaTest={0.45}
          side={THREE.DoubleSide}
          roughness={0.85}
          color={nightMode ? "#7f9482" : "#b8cab9"}
        />
      </instancedMesh>

      {/* Instanced grass blades */}
      <instancedMesh ref={grassBladeRef} args={[undefined, undefined, grassCount]}>
        <coneGeometry args={[0.045, 0.34, 3]} />
        <meshStandardMaterial color={nightMode ? "#1f2e22" : "#3a5438"} roughness={0.9} />
      </instancedMesh>

      {/* Perimeter Fence Line */}
      <instancedMesh
        ref={fencePostRef}
        args={[undefined, undefined, fenceCount]}
        material={metalMat}
        castShadow={castShadows}
      >
        <boxGeometry args={[0.08, 1.1, 0.08]} />
      </instancedMesh>
      <mesh position={[0, 0.85, -7.2]} material={oakMat} castShadow={castShadows}>
        <boxGeometry args={[26.5, 0.07, 0.05]} />
      </mesh>
      <mesh position={[0, 0.48, -7.2]} material={oakMat} castShadow={castShadows}>
        <boxGeometry args={[26.5, 0.07, 0.05]} />
      </mesh>
    </group>
  );
}

/**
 * Procedural photorealistic architectural two-storey concrete & glass house,
 * furnished across Living Room, Kitchen/Lobby, and upper bedrooms.
 */
function ProceduralArchitecturalHouse({
  houseState,
  effectiveFanSpeed,
  preset,
}: Omit<HouseModelProps, "modelUrl">) {
  const { gl } = useThree();
  const fanRef = useRef<THREE.Group>(null);
  const night = houseState.nightMode;
  const castShadows = preset.name !== "low";
  const roomShadowCount = preset.maxRoomShadowLights;

  const materials = useMemo(() => {
    const aniso = Math.min(preset.anisotropy, gl.capabilities.getMaxAnisotropy());
    const concreteTex = loadPbrTextureSet("concrete", [3, 2], aniso, false, gl);
    const oakTex = loadPbrTextureSet("oak", [4, 4], aniso, false, gl);
    const slateTex = loadPbrTextureSet("slate", [4, 3], aniso, false, gl);
    const rockTex = loadPbrTextureSet("rock", [4, 4], aniso, false, gl);
    const grassTex = loadPbrTextureSet("grass", [14, 14], aniso, false, gl);
    const metalTex = loadPbrTextureSet("metal", [2, 2], aniso, true, gl);

    const concreteMat = new THREE.MeshPhysicalMaterial({
      ...concreteTex,
      color: "#9aa0a8",
      roughness: 0.9,
      metalness: 0.04,
      aoMapIntensity: 0.85,
      clearcoat: 0.05,
    });

    const concreteDarkMat = new THREE.MeshPhysicalMaterial({
      ...concreteTex,
      color: "#525760",
      roughness: 0.92,
      metalness: 0.06,
      aoMapIntensity: 0.95,
    });

    const oakMat = new THREE.MeshPhysicalMaterial({
      ...oakTex,
      color: "#c9a581",
      roughness: 0.58,
      metalness: 0.02,
      clearcoat: 0.18,
      clearcoatRoughness: 0.42,
      aoMapIntensity: 0.85,
    });

    const slateMat = new THREE.MeshPhysicalMaterial({
      ...slateTex,
      color: "#6b7078",
      roughness: 0.82,
      metalness: 0.06,
      aoMapIntensity: 0.9,
    });

    const rockMat = new THREE.MeshPhysicalMaterial({
      ...rockTex,
      color: "#787d84",
      roughness: 0.95,
      metalness: 0.02,
      aoMapIntensity: 0.9,
    });

    const grassMat = new THREE.MeshPhysicalMaterial({
      ...grassTex,
      color: "#74826f",
      roughness: 0.96,
      metalness: 0.0,
      aoMapIntensity: 0.85,
    });

    const metalMat = new THREE.MeshPhysicalMaterial({
      ...metalTex,
      color: "#23262c",
      roughness: 0.34,
      metalness: 0.88,
      clearcoat: 0.25,
      clearcoatRoughness: 0.22,
    });

    const glassMat = new THREE.MeshPhysicalMaterial({
      color: "#d9e8f5",
      transmission: 0.9,
      opacity: 1,
      transparent: true,
      roughness: 0.05,
      ior: 1.45,
      thickness: 0.16,
      reflectivity: 0.65,
      envMapIntensity: 1.35,
      attenuationColor: new THREE.Color("#b8d0e8"),
      attenuationDistance: 4.5,
    });

    const fabricSofaMat = new THREE.MeshPhysicalMaterial({
      color: "#2b2f36",
      roughness: 0.92,
      sheen: 0.6,
      sheenRoughness: 0.75,
      sheenColor: new THREE.Color("#525864"),
    });

    const rugMat = new THREE.MeshPhysicalMaterial({
      color: "#524c44",
      roughness: 0.96,
      sheen: 0.45,
    });

    const beddingMat = new THREE.MeshPhysicalMaterial({
      color: "#d8d4cd",
      roughness: 0.88,
      sheen: 0.35,
    });

    const leafTex = createLeafAlphaTexture();
    const coneTex = createVolumetricConeTexture();

    return {
      concreteMat,
      concreteDarkMat,
      oakMat,
      slateMat,
      rockMat,
      grassMat,
      metalMat,
      glassMat,
      fabricSofaMat,
      rugMat,
      beddingMat,
      leafTex,
      coneTex,
    };
  }, [gl, preset.anisotropy]);

  // Animate Room 1 ceiling fan angular velocity from room1FanSpeed (0..3)
  useFrame((_, delta) => {
    if (fanRef.current && effectiveFanSpeed > 0) {
      const speed = effectiveFanSpeed === 1 ? 2.4 : effectiveFanSpeed === 2 ? 5.8 : 11.0;
      fanRef.current.rotation.y += delta * speed;
    }
  });

  return (
    <group>
      {/* Distant sky stars + subtle crescent/moon sphere in dusk atmosphere */}
      {night && (
        <>
          <Stars radius={55} depth={30} count={900} factor={2.1} saturation={0.1} fade speed={0.4} />
          <mesh position={[-22, 24, -36]}>
            <sphereGeometry args={[1.25, 24, 24]} />
            <meshBasicMaterial color="#dce8ff" />
          </mesh>
        </>
      )}

      <ExteriorLandscaping
        nightMode={night}
        slateMat={materials.slateMat}
        rockMat={materials.rockMat}
        grassMat={materials.grassMat}
        metalMat={materials.metalMat}
        oakMat={materials.oakMat}
        leafTex={materials.leafTex}
        castShadows={castShadows}
      />

      {/* ═══════════════════════════════════════════════════════════════════════
          BASE PLINTH & HILLSIDE DECK (Bevelled RoundedBox)
      ═══════════════════════════════════════════════════════════════════════ */}
      <RoundedBox args={[24, 0.72, 15.5]} radius={0.05} smoothness={3} position={[0, 0.32, -1.5]} material={materials.slateMat} receiveShadow={castShadows} />
      <RoundedBox args={[14.2, 0.32, 9.2]} radius={0.04} smoothness={3} position={[0, 0.74, 0.4]} material={materials.concreteDarkMat} castShadow={castShadows} receiveShadow={castShadows} />

      {/* Interior Oak Plank Floor (Ground Floor) */}
      <mesh position={[0, 0.91, -0.1]} receiveShadow={castShadows}>
        <boxGeometry args={[12.5, 0.04, 6.7]} />
        <primitive object={materials.oakMat} attach="material" />
      </mesh>

      {/* ═══════════════════════════════════════════════════════════════════════
          GROUND FLOOR STRUCTURAL SHELL (No blocking central front pillar)
      ═══════════════════════════════════════════════════════════════════════ */}
      {/* Back Concrete Shear Wall */}
      <RoundedBox args={[13.2, 2.75, 0.42]} radius={0.04} smoothness={3} position={[0, 2.25, -3.55]} material={materials.concreteDarkMat} castShadow={castShadows} receiveShadow={castShadows} />
      {/* Left & Right Thick Concrete End Walls */}
      <RoundedBox args={[0.42, 2.75, 7.2]} radius={0.04} smoothness={3} position={[-6.4, 2.25, -0.1]} material={materials.concreteMat} castShadow={castShadows} receiveShadow={castShadows} />
      <RoundedBox args={[0.42, 2.75, 7.2]} radius={0.04} smoothness={3} position={[6.4, 2.25, -0.1]} material={materials.concreteMat} castShadow={castShadows} receiveShadow={castShadows} />
      {/* Subtle Recessed Interior Oak Partition (placed far back z=-2.1 so front views stay open) */}
      <RoundedBox args={[0.24, 2.6, 2.7]} radius={0.03} smoothness={2} position={[0, 2.2, -2.05]} material={materials.oakMat} castShadow={castShadows} receiveShadow={castShadows} />

      {/* Ground-Floor Transmission Glass Walls + Brushed Black Metal Mullions */}
      <mesh position={[-3.25, 2.25, 3.38]} material={materials.glassMat}>
        <boxGeometry args={[5.95, 2.58, 0.05]} />
      </mesh>
      <mesh position={[3.8, 2.25, 3.38]} material={materials.glassMat}>
        <boxGeometry args={[4.85, 2.58, 0.05]} />
      </mesh>
      {/* Top & bottom brushed metal window frames */}
      <mesh position={[0, 3.52, 3.38]} material={materials.metalMat}>
        <boxGeometry args={[12.8, 0.09, 0.14]} />
      </mesh>
      <mesh position={[0, 0.94, 3.38]} material={materials.metalMat}>
        <boxGeometry args={[12.8, 0.07, 0.14]} />
      </mesh>
      {/* Sleek thin vertical mullions (positioned cleanly outside center camera sightlines) */}
      {[-6.18, -4.45, -1.05, 0.05, 1.4, 4.95, 6.18].map((mx) => (
        <mesh key={`gm-${mx}`} position={[mx, 2.25, 3.38]} material={materials.metalMat} castShadow={castShadows}>
          <boxGeometry args={[0.06, 2.64, 0.12]} />
        </mesh>
      ))}

      {/* Recessed Front Entrance Door + Handle + Smart Lock Bar (x = 0.72) */}
      <group position={[0.72, 2.08, 3.18]}>
        {/* Concrete recess reveal frame */}
        <mesh position={[0, 0.05, 0.12]} material={materials.metalMat}>
          <boxGeometry args={[1.3, 2.42, 0.24]} />
        </mesh>
        {/* Solid Oak Door Slab */}
        <RoundedBox args={[1.14, 2.3, 0.09]} radius={0.02} smoothness={2} position={[0, 0.02, 0]} material={materials.oakMat} castShadow={castShadows} />
        {/* Brushed Black Metal Pull Handle */}
        <mesh position={[0.42, 0, 0.08]} material={materials.metalMat}>
          <cylinderGeometry args={[0.018, 0.018, 0.56, 12]} />
        </mesh>
        {/* Smart Lock Status Indicator */}
        <mesh position={[0.42, 0.42, 0.06]}>
          <boxGeometry args={[0.045, 0.16, 0.03]} />
          <meshStandardMaterial
            color={houseState.lock ? "#ffb457" : "#34d399"}
            emissive={houseState.lock ? "#ffb457" : "#34d399"}
            emissiveIntensity={2.2}
            toneMapped={false}
          />
        </mesh>
      </group>

      {/* ═══════════════════════════════════════════════════════════════════════
          FURNISHED ROOM 1 (LIVING ROOM: x = -6.0 .. -0.3)
      ═══════════════════════════════════════════════════════════════════════ */}
      {/* Area Rug */}
      <mesh position={[-3.3, 0.945, -0.35]} material={materials.rugMat} receiveShadow={castShadows}>
        <boxGeometry args={[3.7, 0.03, 2.8]} />
      </mesh>
      {/* L-Shaped Charcoal Sofa + Accent Cushions */}
      <RoundedBox args={[2.8, 0.36, 0.95]} radius={0.06} smoothness={3} position={[-3.3, 1.15, -1.65]} material={materials.fabricSofaMat} castShadow={castShadows} receiveShadow={castShadows} />
      <RoundedBox args={[2.8, 0.52, 0.22]} radius={0.05} smoothness={3} position={[-3.3, 1.48, -2.02]} material={materials.fabricSofaMat} castShadow={castShadows} />
      <RoundedBox args={[0.92, 0.36, 1.45]} radius={0.06} smoothness={3} position={[-4.24, 1.15, -0.75]} material={materials.fabricSofaMat} castShadow={castShadows} />
      <RoundedBox args={[0.42, 0.32, 0.16]} radius={0.04} smoothness={2} position={[-2.35, 1.46, -1.82]} material={materials.beddingMat} />
      <RoundedBox args={[0.42, 0.32, 0.16]} radius={0.04} smoothness={2} position={[-3.85, 1.46, -1.82]} material={materials.beddingMat} />
      {/* Framed Architectural Wall Art + Acoustic Oak Slats behind Sofa */}
      {[-4.2, -3.9, -3.6, -2.6, -2.3, -2.0].map((sx) => (
        <mesh key={`slat-${sx}`} position={[sx, 2.25, -3.3]} material={materials.oakMat}>
          <boxGeometry args={[0.08, 2.3, 0.06]} />
        </mesh>
      ))}
      <mesh position={[-3.15, 2.25, -3.31]} material={materials.metalMat}>
        <boxGeometry args={[1.15, 0.85, 0.04]} />
      </mesh>
      {/* Oak Coffee Table */}
      <RoundedBox args={[1.35, 0.07, 0.78]} radius={0.02} smoothness={2} position={[-3.05, 1.24, -0.3]} material={materials.oakMat} castShadow={castShadows} />
      <mesh position={[-3.05, 1.07, -0.3]} material={materials.metalMat}>
        <boxGeometry args={[1.1, 0.3, 0.55]} />
      </mesh>
      {/* Credenza & TV Unit along Left Wall */}
      <RoundedBox args={[0.48, 0.52, 2.3]} radius={0.03} smoothness={2} position={[-5.85, 1.18, -0.3]} material={materials.oakMat} castShadow={castShadows} />
      <mesh position={[-6.05, 1.95, -0.3]} material={materials.metalMat}>
        <boxGeometry args={[0.05, 0.95, 1.68]} />
      </mesh>
      {/* Potted Indoor Plant */}
      <mesh position={[-5.4, 1.14, 1.75]} material={materials.slateMat} castShadow={castShadows}>
        <cylinderGeometry args={[0.24, 0.18, 0.44, 16]} />
      </mesh>
      <mesh position={[-5.4, 1.65, 1.75]}>
        <dodecahedronGeometry args={[0.38, 1]} />
        <meshStandardMaterial map={materials.leafTex} alphaTest={0.4} side={THREE.DoubleSide} color="#4d6e54" roughness={0.8} />
      </mesh>
      {/* Animated Ceiling Fan (Room 1 Speed 0..3) */}
      <group ref={fanRef} position={[-3.15, 3.32, -0.3]}>
        <mesh position={[0, 0.14, 0]} material={materials.metalMat}>
          <cylinderGeometry args={[0.05, 0.05, 0.28, 12]} />
        </mesh>
        <mesh material={materials.metalMat}>
          <cylinderGeometry args={[0.14, 0.14, 0.08, 16]} />
        </mesh>
        <mesh material={materials.oakMat} castShadow={castShadows}>
          <boxGeometry args={[1.85, 0.025, 0.14]} />
        </mesh>
        <mesh material={materials.oakMat} castShadow={castShadows}>
          <boxGeometry args={[0.14, 0.025, 1.85]} />
        </mesh>
      </group>

      {/* ═══════════════════════════════════════════════════════════════════════
          FURNISHED LOBBY & KITCHEN WING (x = +1.4 .. +6.0)
      ═══════════════════════════════════════════════════════════════════════ */}
      {/* Slate Waterfall Kitchen Island + Stools */}
      <RoundedBox args={[2.65, 0.92, 1.05]} radius={0.03} smoothness={3} position={[3.7, 1.38, -1.15]} material={materials.slateMat} castShadow={castShadows} receiveShadow={castShadows} />
      {[2.9, 3.7, 4.5].map((sx) => (
        <group key={`stool-${sx}`} position={[sx, 1.24, -0.35]}>
          <mesh material={materials.oakMat} castShadow={castShadows}>
            <cylinderGeometry args={[0.18, 0.18, 0.06, 16]} />
          </mesh>
          <mesh position={[0, -0.18, 0]} material={materials.metalMat}>
            <cylinderGeometry args={[0.025, 0.025, 0.36, 8]} />
          </mesh>
        </group>
      ))}
      {/* Back Kitchen Cabinetry, Warm Under-Cabinet Strip & Smart Fridge */}
      <RoundedBox args={[3.9, 2.25, 0.68]} radius={0.03} smoothness={2} position={[3.95, 2.04, -3.0]} material={materials.concreteDarkMat} castShadow={castShadows} />
      <mesh position={[3.7, 2.02, -2.64]}>
        <boxGeometry args={[2.9, 0.035, 0.03]} />
        <meshStandardMaterial color="#332618" emissive="#ffb457" emissiveIntensity={houseState.lobbyLight ? 2.0 : 0.05} toneMapped={false} />
      </mesh>
      <RoundedBox args={[0.92, 2.15, 0.74]} radius={0.03} smoothness={2} position={[5.62, 1.98, -2.92]} material={materials.metalMat} castShadow={castShadows} />
      {/* Oak Dining Table + Metal Legs + Chairs with Backrests */}
      <RoundedBox args={[1.95, 0.07, 0.98]} radius={0.02} smoothness={2} position={[3.35, 1.64, 1.25]} material={materials.oakMat} castShadow={castShadows} />
      {[2.55, 4.15].map((lx) =>
        [0.88, 1.62].map((lz) => (
          <mesh key={`tleg-${lx}-${lz}`} position={[lx, 1.28, lz]} material={materials.metalMat} castShadow={castShadows}>
            <cylinderGeometry args={[0.025, 0.025, 0.7, 8]} />
          </mesh>
        ))
      )}
      {[2.8, 3.9].map((cx) =>
        [0.62, 1.88].map((cz) => (
          <group key={`chair-${cx}-${cz}`} position={[cx, 1.18, cz]}>
            <RoundedBox
              args={[0.42, 0.44, 0.42]}
              radius={0.03}
              smoothness={2}
              material={materials.fabricSofaMat}
              castShadow={castShadows}
            />
            <RoundedBox
              args={[0.4, 0.42, 0.07]}
              radius={0.02}
              smoothness={2}
              position={[0, 0.36, cz < 1.2 ? -0.18 : 0.18]}
              material={materials.fabricSofaMat}
              castShadow={castShadows}
            />
          </group>
        ))
      )}

      {/* ═══════════════════════════════════════════════════════════════════════
          UPPER STOREY, ROOF FASCIA & CANTILEVERED BALCONY (y = 3.55 .. 6.6)
      ═══════════════════════════════════════════════════════════════════════ */}
      {/* First-Floor / Balcony Cantilevered Slab */}
      <RoundedBox args={[14.0, 0.34, 8.8]} radius={0.04} smoothness={3} position={[0, 3.68, 0.5]} material={materials.concreteMat} castShadow={castShadows} receiveShadow={castShadows} />
      {/* Upper Oak Interior Floor */}
      <mesh position={[0, 3.86, -0.2]} receiveShadow={castShadows}>
        <boxGeometry args={[12.2, 0.04, 6.2]} />
        <primitive object={materials.oakMat} attach="material" />
      </mesh>
      {/* Flat Concrete Roof Slab + Deep Fascia Overhang */}
      <RoundedBox args={[14.4, 0.36, 9.2]} radius={0.04} smoothness={3} position={[0.1, 6.55, 0.45]} material={materials.concreteMat} castShadow={castShadows} receiveShadow={castShadows} />
      <mesh position={[0.1, 6.39, 0.45]} material={materials.metalMat}>
        <boxGeometry args={[14.46, 0.08, 9.26]} />
      </mesh>

      {/* Upper Storey Concrete Walls */}
      <RoundedBox args={[12.8, 2.65, 0.4]} radius={0.04} smoothness={3} position={[-0.1, 5.15, -3.35]} material={materials.concreteDarkMat} castShadow={castShadows} receiveShadow={castShadows} />
      <RoundedBox args={[0.4, 2.65, 6.7]} radius={0.04} smoothness={3} position={[-6.3, 5.15, -0.15]} material={materials.concreteMat} castShadow={castShadows} receiveShadow={castShadows} />
      <RoundedBox args={[0.4, 2.65, 6.7]} radius={0.04} smoothness={3} position={[6.1, 5.15, -0.15]} material={materials.concreteMat} castShadow={castShadows} receiveShadow={castShadows} />
      <RoundedBox args={[0.24, 2.65, 4.4]} radius={0.03} smoothness={2} position={[-0.1, 5.15, -1.1]} material={materials.oakMat} castShadow={castShadows} />

      {/* Upper Glass Walls + Mullions */}
      <mesh position={[-3.2, 5.12, 3.05]} material={materials.glassMat}>
        <boxGeometry args={[5.8, 2.48, 0.05]} />
      </mesh>
      <mesh position={[3.0, 5.12, 3.05]} material={materials.glassMat}>
        <boxGeometry args={[5.8, 2.48, 0.05]} />
      </mesh>
      {[-6.05, -4.1, -0.25, 0.05, 3.9, 5.85].map((mx) => (
        <mesh key={`um-${mx}`} position={[mx, 5.12, 3.05]} material={materials.metalMat} castShadow={castShadows}>
          <boxGeometry args={[0.06, 2.52, 0.12]} />
        </mesh>
      ))}

      {/* Balcony Glass Balustrade Railing + Brushed Metal Stanchions */}
      <mesh position={[0, 4.3, 4.72]} material={materials.glassMat}>
        <boxGeometry args={[13.5, 0.92, 0.04]} />
      </mesh>
      <mesh position={[0, 4.77, 4.72]} material={materials.metalMat}>
        <boxGeometry args={[13.6, 0.045, 0.07]} />
      </mesh>
      {[-6.6, -4.4, -2.2, 0, 2.2, 4.4, 6.6].map((bx) => (
        <mesh key={`bal-${bx}`} position={[bx, 4.3, 4.72]} material={materials.metalMat}>
          <boxGeometry args={[0.05, 0.94, 0.08]} />
        </mesh>
      ))}
      {/* Terrace Lounge Chairs */}
      <RoundedBox args={[0.85, 0.42, 0.85]} radius={0.05} smoothness={2} position={[2.2, 4.05, 3.85]} material={materials.fabricSofaMat} castShadow={castShadows} />
      <RoundedBox args={[0.85, 0.42, 0.85]} radius={0.05} smoothness={2} position={[3.4, 4.05, 3.85]} material={materials.fabricSofaMat} castShadow={castShadows} />

      {/* Furnished Room 2 (Master Bedroom: x = -6.0 .. -0.3) */}
      <RoundedBox args={[2.2, 0.28, 2.35]} radius={0.04} smoothness={2} position={[-3.2, 4.02, -1.7]} material={materials.oakMat} castShadow={castShadows} />
      <RoundedBox args={[1.95, 0.24, 2.1]} radius={0.05} smoothness={3} position={[-3.2, 4.24, -1.65]} material={materials.beddingMat} castShadow={castShadows} />
      <RoundedBox args={[0.6, 0.14, 0.4]} radius={0.04} smoothness={2} position={[-3.65, 4.4, -2.42]} material={materials.beddingMat} />
      <RoundedBox args={[0.6, 0.14, 0.4]} radius={0.04} smoothness={2} position={[-2.75, 4.4, -2.42]} material={materials.beddingMat} />
      <mesh position={[-3.2, 3.89, -0.45]} material={materials.rugMat}>
        <boxGeometry args={[3.2, 0.03, 2.4]} />
      </mesh>

      {/* Furnished Room 3 (Upper Studio / Bedroom 2: x = +0.3 .. +5.8) */}
      <RoundedBox args={[1.85, 0.34, 2.15]} radius={0.04} smoothness={2} position={[4.1, 4.04, -1.75]} material={materials.beddingMat} castShadow={castShadows} />
      <RoundedBox args={[1.6, 0.06, 0.78]} radius={0.02} smoothness={2} position={[1.75, 4.6, -0.3]} material={materials.oakMat} castShadow={castShadows} />
      <RoundedBox args={[0.52, 0.48, 0.52]} radius={0.03} smoothness={2} position={[1.75, 4.15, 0.4]} material={materials.fabricSofaMat} castShadow={castShadows} />

      {/* ═══════════════════════════════════════════════════════════════════════
          CONTROLLABLE 2700K ROOM LIGHT RIGS (400 ms transitions + volumetric cones)
      ═══════════════════════════════════════════════════════════════════════ */}
      <RoomLightingNode
        lit={houseState.room1Light}
        nightMode={night}
        castShadow={roomShadowCount >= 1}
        shadowMapSize={preset.roomShadowMapSize}
        pointPos={[-3.15, 2.68, -0.2]}
        spotPos={[-3.15, 3.15, 1.3]}
        spotTarget={[-3.15, 0.9, -0.4]}
        covePos={[-3.15, 3.45, -1.2]}
        coveSize={[4.2, 0.05, 0.14]}
        lampPos={[-4.95, 2.85, -1.7]}
        windowConePos={[-3.15, 2.15, 3.65]}
        coneTex={materials.coneTex}
      />
      <RoomLightingNode
        lit={houseState.lobbyLight}
        nightMode={night}
        castShadow={roomShadowCount >= 2}
        shadowMapSize={preset.roomShadowMapSize}
        pointPos={[3.45, 2.68, -0.2]}
        spotPos={[3.5, 3.15, 1.2]}
        spotTarget={[3.5, 0.9, -0.4]}
        covePos={[3.65, 3.45, -1.2]}
        coveSize={[4.0, 0.05, 0.14]}
        lampPos={[3.7, 2.75, -1.15]}
        windowConePos={[3.7, 2.15, 3.65]}
        coneTex={materials.coneTex}
      />
      <RoomLightingNode
        lit={houseState.room2Light}
        nightMode={night}
        castShadow={roomShadowCount >= 3}
        shadowMapSize={preset.roomShadowMapSize}
        pointPos={[-3.2, 5.55, -0.4]}
        spotPos={[-3.2, 6.05, 1.0]}
        spotTarget={[-3.2, 3.9, -0.7]}
        covePos={[-3.2, 6.32, -1.6]}
        coveSize={[3.8, 0.05, 0.14]}
        lampPos={[-4.45, 5.75, -2.0]}
        windowConePos={[-3.2, 5.0, 3.45]}
        coneTex={materials.coneTex}
      />
      <RoomLightingNode
        lit={houseState.room3Light}
        nightMode={night}
        castShadow={roomShadowCount >= 4}
        shadowMapSize={preset.roomShadowMapSize}
        pointPos={[2.95, 5.55, -0.4]}
        spotPos={[2.95, 6.05, 1.0]}
        spotTarget={[2.95, 3.9, -0.6]}
        covePos={[2.95, 6.32, -1.6]}
        coveSize={[3.8, 0.05, 0.14]}
        lampPos={[1.75, 5.75, -0.3]}
        windowConePos={[2.95, 5.0, 3.45]}
        coneTex={materials.coneTex}
      />
    </group>
  );
}

export function HouseModel({ houseState, effectiveFanSpeed, preset, modelUrl }: HouseModelProps) {
  if (modelUrl) {
    return (
      <Suspense
        fallback={
          <ProceduralArchitecturalHouse
            houseState={houseState}
            effectiveFanSpeed={effectiveFanSpeed}
            preset={preset}
          />
        }
      >
        <ExternalGlbHouse url={modelUrl} />
      </Suspense>
    );
  }

  return (
    <ProceduralArchitecturalHouse
      houseState={houseState}
      effectiveFanSpeed={effectiveFanSpeed}
      preset={preset}
    />
  );
}
