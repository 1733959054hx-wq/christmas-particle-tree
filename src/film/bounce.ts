import * as T from 'three/webgpu';
import {
  diffuseColor,
  floor,
  fract,
  mix,
  normalWorldGeometry,
  positionWorld,
  step,
  texture,
  vec2,
  vec3,
} from 'three/tsl';

// Each voxel contains six diffuse hemispheres. Bake and runtime share the
// +X -X +Y -Y +Z -Z order. A small normal offset avoids sampling inside walls.
export function roomBounce(atlas: T.Texture, fire: T.Node<'float'>, tree: T.Node<'float'>) {
  atlas.colorSpace = T.NoColorSpace;
  atlas.generateMipmaps = false;
  atlas.minFilter = T.LinearFilter;
  const n = normalWorldGeometry.normalize();
  const p = positionWorld
    .sub(vec3(-5, -4.05, -8.6))
    .mul(2)
    .add(n.mul(0.48))
    .clamp(vec3(0.005), vec3(46.995, 22.995, 30.995));
  const uv = p.xy.add(0.5);
  function sphere(axis: T.Node<'float'>, face: number) {
    const offset = step(0, axis).oneMinus().add(face).mul(96);
    function layer(z: T.Node<'float'>) {
      const tile = vec2(z.mod(8).mul(48), floor(z.div(8)).mul(24).add(offset));
      return texture(atlas, tile.add(uv).div(vec2(384, 576))).rgb;
    }
    const lo = floor(p.z);
    const value = mix(layer(lo), layer(lo.add(1)), fract(p.z));
    return value.mul(value).mul(axis.mul(axis));
  }
  const irradiance = sphere(n.x, 0).add(sphere(n.y, 2)).add(sphere(n.z, 4));
  const indirect = vec3(0.28, 0.5, 1)
    .mul(irradiance.x.mul(1.43))
    .add(vec3(1, 0.271, 0.069).mul(irradiance.y).mul(fire).mul(2.37))
    .add(vec3(1, 0.564, 0.231).mul(irradiance.z).mul(tree).mul(1.91));
  const cache = new Map<T.MeshStandardMaterial, T.MeshStandardNodeMaterial>();
  return (group: T.Group) =>
    group.traverse((mesh) => {
      if (!(mesh instanceof T.Mesh)) return;
      const m = mesh.material;
      if (!(m instanceof T.MeshStandardMaterial) || m.transparent || m.metalness > 0.46) return;
      if (!cache.has(m)) {
        const mat = new T.MeshStandardNodeMaterial({
          color: m.color,
          map: m.map,
          roughness: m.roughness,
          metalness: m.metalness,
          bumpMap: m.bumpMap,
          bumpScale: m.bumpScale,
          side: m.side,
          vertexColors: m.vertexColors,
        });
        mat.emissiveNode = indirect.mul(diffuseColor.rgb);
        cache.set(m, mat);
      }
      mesh.material = cache.get(m)!;
    });
}
