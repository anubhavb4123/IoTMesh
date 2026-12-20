import * as THREE from "three";
import { useGLTF } from "@react-three/drei";
import { KTX2Loader } from "three/examples/jsm/loaders/KTX2Loader.js";

// Configure Draco decoder path for optional GLB house models
useGLTF.setDecoderPath("/draco/");

export interface PbrTextureSet {
  map: THREE.Texture;
  normalMap: THREE.Texture;
  roughnessMap: THREE.Texture;
  aoMap: THREE.Texture;
  metalnessMap?: THREE.Texture;
}

const ktx2Cache = new WeakMap<THREE.WebGLRenderer, KTX2Loader>();

export function getKtx2Loader(gl: THREE.WebGLRenderer): KTX2Loader {
  let loader = ktx2Cache.get(gl);
  if (!loader) {
    loader = new KTX2Loader()
      .setTranscoderPath("/basis/")
      .detectSupport(gl);
    ktx2Cache.set(gl, loader);
  }
  return loader;
}

function configureTexture(
  tex: THREE.Texture,
  repeat: [number, number],
  anisotropy: number,
  isColor: boolean
) {
  tex.wrapS = THREE.RepeatWrapping;
  tex.wrapT = THREE.RepeatWrapping;
  tex.repeat.set(repeat[0], repeat[1]);
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.magFilter = THREE.LinearFilter;
  tex.anisotropy = anisotropy;
  tex.colorSpace = isColor ? THREE.SRGBColorSpace : THREE.NoColorSpace;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Loads a CC0 Poly Haven PBR texture set (albedo, normal, roughness, AO, optional metalness)
 * with mipmaps and configurable anisotropy (default up to 8).
 */
export function loadPbrTextureSet(
  folder: "concrete" | "oak" | "slate" | "rock" | "grass" | "metal",
  repeat: [number, number],
  anisotropy: number,
  hasMetalMap = false,
  gl?: THREE.WebGLRenderer
): PbrTextureSet {
  // Warm KTX2 transcoder support ifBasis/KTX2 assets are added later
  if (gl) {
    getKtx2Loader(gl);
  }

  const loader = new THREE.TextureLoader();
  const base = `/textures/${folder}`;

  const map = configureTexture(loader.load(`${base}/diffuse.jpg`), repeat, anisotropy, true);
  const normalMap = configureTexture(loader.load(`${base}/nor_gl.jpg`), repeat, anisotropy, false);
  const roughnessMap = configureTexture(loader.load(`${base}/rough.jpg`), repeat, anisotropy, false);
  const aoMap = configureTexture(loader.load(`${base}/ao.jpg`), repeat, anisotropy, false);
  // Ensure aoMap reads primary UV channel on BoxGeometry/RoundedBox
  aoMap.channel = 0;

  const set: PbrTextureSet = { map, normalMap, roughnessMap, aoMap };
  if (hasMetalMap) {
    set.metalnessMap = configureTexture(loader.load(`${base}/metal.jpg`), repeat, anisotropy, false);
  }
  return set;
}

/**
 * Generates an alpha-cut botanical leaf texture for instanced shrubs and trees.
 */
export function createLeafAlphaTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;
  ctx.clearRect(0, 0, size, size);

  // Draw overlapping botanical leaves in an organic cluster
  const leaves = [
    { cx: 128, cy: 128, rx: 32, ry: 68, rot: -0.35, color: "#1d2d22" },
    { cx: 92, cy: 112, rx: 28, ry: 56, rot: -0.95, color: "#233628" },
    { cx: 164, cy: 112, rx: 28, ry: 56, rot: 0.72, color: "#19281e" },
    { cx: 108, cy: 168, rx: 24, ry: 48, rot: -1.45, color: "#263a2b" },
    { cx: 152, cy: 168, rx: 24, ry: 48, rot: 1.25, color: "#1f3024" },
    { cx: 128, cy: 84, rx: 24, ry: 52, rot: 0.08, color: "#283e2d" },
  ];

  leaves.forEach((l) => {
    ctx.save();
    ctx.translate(l.cx, l.cy);
    ctx.rotate(l.rot);
    const grad = ctx.createRadialGradient(0, -10, 4, 0, 0, l.ry);
    grad.addColorStop(0, "#35503b");
    grad.addColorStop(0.7, l.color);
    grad.addColorStop(1, "#121c15");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.ellipse(0, 0, l.rx, l.ry, 0, 0, Math.PI * 2);
    ctx.fill();
    ctx.restore();
  });

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.generateMipmaps = true;
  tex.minFilter = THREE.LinearMipmapLinearFilter;
  tex.needsUpdate = true;
  return tex;
}

/**
 * Creates a soft radial additive sprite texture for cheap volumetric window light cones.
 */
export function createVolumetricConeTexture(): THREE.CanvasTexture {
  const size = 256;
  const canvas = document.createElement("canvas");
  canvas.width = size;
  canvas.height = size;
  const ctx = canvas.getContext("2d")!;

  const grad = ctx.createRadialGradient(size / 2, size * 0.25, 6, size / 2, size * 0.55, size * 0.48);
  grad.addColorStop(0, "rgba(255, 190, 110, 0.55)");
  grad.addColorStop(0.35, "rgba(255, 172, 85, 0.22)");
  grad.addColorStop(0.75, "rgba(255, 160, 72, 0.05)");
  grad.addColorStop(1, "rgba(255, 160, 72, 0)");

  ctx.fillStyle = grad;
  ctx.fillRect(0, 0, size, size);

  const tex = new THREE.CanvasTexture(canvas);
  tex.colorSpace = THREE.SRGBColorSpace;
  tex.needsUpdate = true;
  return tex;
}
