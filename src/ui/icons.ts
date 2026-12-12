const SVG_NS = 'http://www.w3.org/2000/svg';

export type IconName =
  | 'tree'
  | 'nebula'
  | 'heart'
  | 'rhythm'
  | 'play'
  | 'pause'
  | 'music'
  | 'camera'
  | 'gift'
  | 'close'
  | 'star'
  | 'fist'
  | 'palm'
  | 'handsHeart'
  | 'layers';

interface SvgShapeDef {
  tag: 'path' | 'circle' | 'line' | 'rect' | 'polygon';
  attrs: Record<string, string>;
}

const ICONS: Record<IconName, readonly SvgShapeDef[]> = {
  // Layered geometric evergreen pine + delicate apex star dot
  tree: [
    { tag: 'path', attrs: { d: 'M12 3.2L7.5 10.2h2.2L6.2 15.6h2.6L5.5 20h13l-3.3-4.4h2.6l-3.5-5.4h2.2L12 3.2z' } },
    { tag: 'line', attrs: { x1: '12', y1: '20', x2: '12', y2: '22' } },
  ],
  // Celestial constellation / four-point sparkle & orbit stars
  nebula: [
    { tag: 'path', attrs: { d: 'M12 3.5l1.6 4.9 4.9 1.6-4.9 1.6-1.6 4.9-1.6-4.9-4.9-1.6 4.9-1.6L12 3.5z' } },
    { tag: 'circle', attrs: { cx: '18.5', cy: '17.5', r: '1.2' } },
    { tag: 'circle', attrs: { cx: '5.5', cy: '17.5', r: '0.9' } },
    { tag: 'circle', attrs: { cx: '18', cy: '5.5', r: '0.9' } },
  ],
  // Minimal fine-line heart
  heart: [
    {
      tag: 'path',
      attrs: {
        d: 'M12 20.2s-7-4.4-8.8-8.6C1.9 8.6 3.8 5.2 7.2 5.2c2 0 3.7 1.1 4.8 2.7 1.1-1.6 2.8-2.7 4.8-2.7 3.4 0 5.3 3.4 4 6.4-1.8 4.2-8.8 8.6-8.8 8.6z',
      },
    },
  ],
  // Auto-rhythm musical pulse wave
  rhythm: [
    { tag: 'path', attrs: { d: 'M3 12h3l2.2-5.5 3.3 11 2.7-7.5 2 2H21' } },
  ],
  // Play triangle
  play: [
    { tag: 'polygon', attrs: { points: '8.2,5.6 18.8,12 8.2,18.4' } },
  ],
  // Pause dual vertical hairlines
  pause: [
    { tag: 'line', attrs: { x1: '9', y1: '6', x2: '9', y2: '18' } },
    { tag: 'line', attrs: { x1: '15', y1: '6', x2: '15', y2: '18' } },
  ],
  // Custom audio / music note
  music: [
    { tag: 'path', attrs: { d: 'M9 17.5V7l10-2v10.5' } },
    { tag: 'circle', attrs: { cx: '6.8', cy: '17.5', r: '2.2' } },
    { tag: 'circle', attrs: { cx: '16.8', cy: '15.5', r: '2.2' } },
  ],
  // Camera lens / gesture toggle
  camera: [
    {
      tag: 'path',
      attrs: {
        d: 'M4.5 8.5h2.6l1.4-2.2h7l1.4 2.2h2.6a1.8 1.8 0 0 1 1.8 1.8v7.4a1.8 1.8 0 0 1-1.8 1.8h-15a1.8 1.8 0 0 1-1.8-1.8v-7.4a1.8 1.8 0 0 1 1.8-1.8z',
      },
    },
    { tag: 'circle', attrs: { cx: '12', cy: '13.8', r: '3.1' } },
  ],
  // Gift ribbon box
  gift: [
    { tag: 'rect', attrs: { x: '4', y: '9.5', width: '16', height: '3.5', rx: '1' } },
    { tag: 'path', attrs: { d: 'M5.5 13v6.5a1 1 0 0 0 1 1h11a1 1 0 0 0 1-1V13' } },
    { tag: 'line', attrs: { x1: '12', y1: '9.5', x2: '12', y2: '20.5' } },
    { tag: 'path', attrs: { d: 'M12 9.5H8.8a2 2 0 1 1 0-4c2.1 0 3.2 4 3.2 4z' } },
    { tag: 'path', attrs: { d: 'M12 9.5h3.2a2 2 0 1 0 0-4c-2.1 0-3.2 4-3.2 4z' } },
  ],
  // Thin close cross
  close: [
    { tag: 'line', attrs: { x1: '6.5', y1: '6.5', x2: '17.5', y2: '17.5' } },
    { tag: 'line', attrs: { x1: '17.5', y1: '6.5', x2: '6.5', y2: '17.5' } },
  ],
  // Eight-point refined star emblem
  star: [
    { tag: 'path', attrs: { d: 'M12 2.5l1.9 6.6 6.6 1.9-6.6 1.9-1.9 6.6-1.9-6.6-6.6-1.9 6.6-1.9L12 2.5z' } },
  ],
  // Stacked 2D / 3D scene layers toggle
  layers: [
    { tag: 'polygon', attrs: { points: '12,3.5 20.5,8.2 12,12.9 3.5,8.2' } },
    { tag: 'path', attrs: { d: 'M3.5 12.6L12 17.3l8.5-4.7' } },
    { tag: 'path', attrs: { d: 'M3.5 16.4L12 21.1l8.5-4.7' } },
  ],
  // Closed fist glyph for gesture legend
  fist: [
    { tag: 'rect', attrs: { x: '6.5', y: '8', width: '11', height: '10.5', rx: '4' } },
    { tag: 'line', attrs: { x1: '9.5', y1: '8', x2: '9.5', y2: '12.2' } },
    { tag: 'line', attrs: { x1: '12', y1: '8', x2: '12', y2: '12.5' } },
    { tag: 'line', attrs: { x1: '14.5', y1: '8', x2: '14.5', y2: '12.2' } },
  ],
  // Open hand rays for gesture legend
  palm: [
    { tag: 'path', attrs: { d: 'M7.5 13V7.5M10.5 12V5.5M13.5 12V6M16.5 13V8' } },
    { tag: 'path', attrs: { d: 'M7.5 13v3a4.5 4.5 0 0 0 9 0v-3' } },
  ],
  // Two-hand heart glyph for gesture legend
  handsHeart: [
    {
      tag: 'path',
      attrs: {
        d: 'M12 19.2s-6.2-3.9-7.8-7.6C3.1 9 4.8 6 7.8 6c1.8 0 3.3 1 4.2 2.4C12.9 7 14.4 6 16.2 6c3 0 4.7 3 3.6 5.6-1.6 3.7-7.8 7.6-7.8 7.6z',
      },
    },
  ],
};

/**
 * Creates a crisp 1.5px stroke SVG icon element without innerHTML.
 */
export function createSvgIcon(name: IconName, size = 18): SVGSVGElement {
  const svg = document.createElementNS(SVG_NS, 'svg');
  svg.setAttribute('viewBox', '0 0 24 24');
  svg.setAttribute('width', String(size));
  svg.setAttribute('height', String(size));
  svg.setAttribute('fill', 'none');
  svg.setAttribute('stroke', 'currentColor');
  svg.setAttribute('stroke-width', '1.5');
  svg.setAttribute('stroke-linecap', 'round');
  svg.setAttribute('stroke-linejoin', 'round');
  svg.setAttribute('aria-hidden', 'true');
  svg.classList.add('ui-svg-icon');

  for (const shape of ICONS[name]) {
    const node = document.createElementNS(SVG_NS, shape.tag);
    for (const [k, v] of Object.entries(shape.attrs)) {
      node.setAttribute(k, v);
    }
    svg.appendChild(node);
  }

  return svg;
}
