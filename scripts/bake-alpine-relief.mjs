/**
 * Optional offline asset preparation. Neither Vite nor the gift page fetches tiles.
 * Source: Mapzen Terrain Tiles, USGS 3DEP (see README). Supply a local folder
 * of z12 Terrarium files named {x}-{y}.dem to reproduce from a cache.
 */
import { join } from 'node:path';
import { inflateSync } from 'node:zlib';
import { readFileSync, writeFileSync } from 'node:fs';

// Terrarium encodes elevation in metres as 256*R + G + B/256 - 32768.
// Only 256-square, non-interlaced RGB tiles are needed here.
function elevations(png) {
  if (png.readUInt32BE(16) !== 256 || png.readUInt32BE(20) !== 256 ||
      png[24] !== 8 || png[25] !== 2 || png[28]) throw new Error('Expected 256x256 RGB terrain data');
  const chunks = [];
  for (let p = 8; p < png.length; ) {
    const size = png.readUInt32BE(p);
    if (png.toString('ascii', p + 4, p + 8) === 'IDAT') chunks.push(png.subarray(p + 8, p + 8 + size));
    p += 12 + size;
  }
  const bytes = inflateSync(Buffer.concat(chunks), { maxOutputLength: 256 * 769 });
  if (bytes.length !== 256 * 769) throw new Error('Incomplete terrain grid');
  const heights = new Int16Array(256 * 256);
  for (let y = 0; y < 256; y++) {
    const row = y * 769;
    if (bytes[row] > 4) throw new Error('Unknown row filter');
    for (let x = 0; x < 768; x++) {
      const i = row + 1 + x;
      const a = x < 3 ? 0 : bytes[i - 3];
      const b = y ? bytes[i - 769] : 0;
      const c = y && x >= 3 ? bytes[i - 772] : 0;
      const pa = Math.abs(b - c), pb = Math.abs(a - c), pc = Math.abs(a + b - 2 * c);
      const paeth = pa <= pb && pa <= pc ? a : pb <= pc ? b : c;
      bytes[i] += [0, a, b, (a + b) >> 1, paeth][bytes[row]];
      if (x % 3 === 1) heights[y * 256 + (x - 1) / 3] = bytes[i - 1] * 256 + bytes[i] - 32768;
    }
  }
  return heights;
}

const tiles = [
  // x, y, centre column/row, vertical relief in metres for the scene
  [787, 1493, 80, 120, 1300], // Grand Teton
  [664, 1409, 103, 150, 790], // Shuksan
  [672, 1432, 102, 181, 1080], // Stuart
  [691, 1584, 191, 109, 840], // Ritter
  [664, 1427, 175, 168, 1090], // Index
  [846, 1580, 171, 108, 815], // Crestone
];
const cache = process.argv[2];
const output = Buffer.alloc(tiles.length * 129 * 129);
let p = 0;
for (const [x, y, col, row, relief] of tiles) {
  let bytes;
  if (cache) {
    bytes = readFileSync(join(cache, x + '-' + y + '.dem'));
  } else {
    const response = await fetch('https://s3.amazonaws.com/elevation-tiles-prod/terrarium/12/' + x + '/' + y + '.png');
    if (!response.ok) throw new Error('Terrain download failed for ' + x + '/' + y + ' (' + response.status + ')');
    bytes = Buffer.from(await response.arrayBuffer());
  }
  const dem = elevations(bytes);
  let top = -Infinity;
  for (let j = row - 12; j <= row + 12; j++) {
    for (let i = col - 12; i <= col + 12; i++) top = Math.max(top, dem[j * 256 + i]);
  }
  for (let j = row - 64; j <= row + 64; j++) {
    for (let i = col - 64; i <= col + 64; i++) {
      const drop = (top - dem[j * 256 + i]) / relief;
      output[p++] = Math.max(0, Math.min(255, Math.round(255 - 221 * drop)));
    }
  }
}
writeFileSync(new URL('../src/assets/forest/ridges.bin', import.meta.url), output);
