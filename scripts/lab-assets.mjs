import { spawnSync } from 'node:child_process';
import { existsSync, mkdirSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';

const cache = resolve('.lab-cache/bake');
const out = resolve('public/scenes');
const programs = {
  blender: 'Blender4.5/blender',
  gltfpack: 'meshoptimizer/gltfpack',
  toktx: 'KTX-Software/bin/toktx',
  ktx: 'KTX-Software/bin/ktx',
};
function run(id, ...args) {
  const win = resolve('D:/DevTools', programs[id] + '.exe');
  const exe = process.env[id.toUpperCase() + '_BIN'] || (existsSync(win) ? win : id);
  const result = spawnSync(exe, args, { stdio: 'inherit', windowsHide: true });
  if (result.error) throw result.error;
  if (result.status !== 0) throw Error(id + ' exited with ' + result.status);
}
switch (process.argv[2]) {
  case 'setup':
    run('blender', '--version');
    run('toktx', '--version');
    run('ktx', '--version');
    run('gltfpack', '-v');
    break;
  case 'hearth':
    mkdirSync(out, { recursive: true });
    run(
      'blender',
      '--background',
      '--factory-startup',
      '--python-exit-code',
      '1',
      '--python',
      resolve('scripts/bake-hearth.py'),
      '--',
      out
    );
    break;
  case 'bake':
    mkdirSync(cache, { recursive: true });
    run(
      'blender',
      '--background',
      '--factory-startup',
      '--python-exit-code',
      '1',
      '--python',
      resolve('scripts/bake-crown.py'),
      '--',
      cache
    );
    break;
  case 'optimize': {
    mkdirSync(out, { recursive: true });
    const glb = resolve(out, 'crown.glb');
    run('gltfpack', '-i', resolve(cache, 'crown.glb'), '-o', glb, '-cc', '-kv', '-noq');
    const file = readFileSync(glb);
    const json = JSON.parse(file.subarray(20, 20 + file.readUInt32LE(12)));
    if (
      !json.extensionsRequired?.includes('EXT_meshopt_compression') ||
      json.meshes[0].primitives[0].attributes.TEXCOORD_0 === undefined
    )
      throw Error('Missing compression or UV');
    for (const light of ['window', 'fire', 'tree']) {
      const dest = resolve(out, light + '.ktx2');
      run(
        'toktx',
        '--t2',
        '--genmipmap',
        '--assign_oetf',
        'linear',
        '--encode',
        'uastc',
        '--uastc_quality',
        '3',
        '--zcmp',
        '18',
        dest,
        resolve(cache, light + '.png')
      );
      run('ktx', 'validate', dest);
    }
    break;
  }
  default:
    throw Error('Expected setup, bake, hearth or optimize');
}
