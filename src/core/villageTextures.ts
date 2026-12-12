import * as THREE from 'three/webgpu';
import type { ForestTheme } from './forestTheme';

// An empty GPU texture can be opaque black on WebGL. Keep a transparent pixel
// bound for the inactive scene until its real image has been decoded.
export function createVillageTextures() {
  const blank = document.createElement('canvas');
  blank.width = blank.height = 1;

  function prepare(name: string) {
    const texture = new THREE.Texture<HTMLCanvasElement | HTMLImageElement>(blank);
    texture.colorSpace = THREE.SRGBColorSpace;
    texture.needsUpdate = true;
    const ready = loadImage(name).then((image) => {
      if (!image) return false;
      texture.image = image;
      texture.needsUpdate = true;
      return true;
    });
    return { texture, ready };
  }

  const plate = prepare('village-main.jpg');
  const mountain = prepare('alpine-mountains.png');
  const cottages = prepare('cottages-atlas.png');
  const spruce = prepare('foreground-spruce.png');
  const surround = Promise.all([mountain.ready, cottages.ready, spruce.ready])
    .then((loaded) => loaded.every(Boolean));

  return {
    plate: plate.texture,
    mountain: mountain.texture,
    cottages: cottages.texture,
    spruce: spruce.texture,
    // The painted village is complete even without its two parallax spruces.
    ready: (theme: ForestTheme) => theme === 'woodland-cabin' ? plate.ready : surround,
  };
}

export type VillageTextures = ReturnType<typeof createVillageTextures>;

async function loadImage(name: string): Promise<HTMLImageElement | null> {
  const url = `${import.meta.env.BASE_URL}scenes/${name}`;
  for (let attempt = 0; attempt < 2; attempt++) {
    const controller = new AbortController();
    const timeout = window.setTimeout(() => controller.abort(), 15000);
    try {
      const response = await fetch(url, {
        signal: controller.signal,
        cache: attempt ? 'reload' : 'default',
      });
      if (!response.ok) {
        if ([401, 403, 404].includes(response.status)) {
          console.warn('[village] Image unavailable', name, response.status);
          return null;
        }
        throw new Error(`HTTP ${response.status}`);
      }
      const src = URL.createObjectURL(await response.blob());
      try {
        const image = new Image();
        image.src = src;
        await image.decode();
        return image;
      } finally {
        URL.revokeObjectURL(src);
      }
    } catch (error) {
      console.warn('[village] Image load failed', name, attempt + 1, error);
    } finally {
      window.clearTimeout(timeout);
    }
    if (!attempt) await new Promise((resolve) => window.setTimeout(resolve, 400));
  }
  return null;
}
