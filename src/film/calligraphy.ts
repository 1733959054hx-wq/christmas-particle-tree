import { ease, clamp01 } from './score';
import { globeX } from './portal';
import { penDown, signature } from './filmScore';
import { seed } from './geometry';
import { getLetterColorOption } from '../core/letterStyle';
import type { GiftParams } from '../types';

type Stroke = { start: number; stop: number; x: number; right: number; mid: number; row: number };
type Line = {
  left: number;
  top: number;
  height: number;
  width: number;
  mask: HTMLElement;
  strokes: Stroke[];
  ink: number[];
  start: number;
  end: number;
  size: number;
};
type Point = { x: number; y: number };
const begin = penDown - 0.95,
  finish = signature + 0.87;
const spark = seed(3209);
const dust = Array.from({ length: 46 }, () => [spark(), spark() - 0.5, spark() - 0.5, spark()]);

// Keep each paragraph in one text node so the browser shapes ligatures,
// script joins and kerning before measuring the pen. Never split the DOM
// into separately laid-out glyphs.
function layout(sheet: HTMLElement) {
  const blocks: Line[] = [];
  let elapsed = 0;
  for (const [i, el] of Array.from(sheet.children as HTMLCollectionOf<HTMLElement>).entries()) {
    const node = el.firstChild as Text;
    const style = getComputedStyle(el),
      r = el.getBoundingClientRect();
    const size = parseFloat(style.fontSize),
      h = parseFloat(style.lineHeight);
    const metrics: Stroke[] = [];
    const range = new Range();
    const runs: Array<{ text: string; x: number; y: number }> = [];
    const segmenter =
      typeof Intl.Segmenter === 'function'
        ? new Intl.Segmenter(undefined, { granularity: 'grapheme' })
        : null;
    const chars = segmenter
      ? Array.from(segmenter.segment(node.data), (part) => part.segment)
      : Array.from(node.data);
    const start = elapsed;
    let off = 0;
    for (const char of chars) {
      range.setStart(node, off);
      off += char.length;
      range.setEnd(node, off);
      const b = range.getBoundingClientRect();
      const row = Math.max(0, Math.floor((b.top + b.height * 0.5 - r.top) / h));
      const mid = r.top + (row + 0.5) * h;
      if (!runs[row]) runs[row] = { text: '', x: b.left, y: mid };
      runs[row].text += char;
      const w = i === 0 ? Math.max(1.04, (3 * b.width) / size) : i === 2 ? 1 : 1.37;
      if (metrics.length && metrics.at(-1)!.row !== row) elapsed += 1.42;
      metrics.push({ start: elapsed, stop: elapsed + w, x: b.left, right: b.right, mid, row });
      elapsed += w + (/[。！？.!?]/u.test(char) ? 1.66 : /[，、,]/u.test(char) ? 0.74 : 0);
    }
    // Sample the vertical centre of the shaped ink per column. The gold
    // nib follows the strokes of the chosen font, including changes of size.
    const canvas = document.createElement('canvas');
    canvas.width = Math.max(1, Math.ceil(r.width));
    canvas.height = Math.max(1, Math.ceil(r.height));
    const ctx = canvas.getContext('2d', { willReadFrequently: true })!;
    ctx.font = [style.fontStyle, style.fontWeight, style.fontSize, style.fontFamily].join(' ');
    ctx.textBaseline = 'middle';
    for (const run of runs) if (run) ctx.fillText(run.text, run.x - r.left, run.y - r.top);
    const pixels = ctx.getImageData(0, 0, canvas.width, canvas.height).data,
      ink: number[] = [];
    for (let j = 0; j < runs.length; j++) {
      let last = h * 0.5;
      for (let x = 0; x < canvas.width; x++) {
        let sum = 0,
          total = 0;
        for (let y = Math.round(h * j); y < Math.min(canvas.height, Math.round(h * (j + 1))); y++) {
          const a = pixels[(y * canvas.width + x) * 4 + 3];
          sum += a * (y - h * j);
          total += a;
        }
        last += (total ? sum / total - last : h * 0.5 - last) * 0.34;
        ink[j * canvas.width + x] = last;
      }
    }
    blocks.push({
      start,
      end: elapsed,
      left: r.left,
      top: r.top,
      height: h,
      width: canvas.width,
      mask: el,
      strokes: metrics,
      ink,
      size,
    });
    elapsed += i === 0 ? 4.1 : 3.2;
  }
  return { blocks, length: blocks.at(-1)!.end };
}
const arc = (a: Point, b: Point, u: number, bow: number): Point => ({
  x: a.x + (b.x - a.x) * u,
  y: a.y + (b.y - a.y) * u - Math.sin(Math.PI * u) * bow,
});

export function calligraphy(sheet: HTMLElement, gift: GiftParams) {
  const origin = gift.world === 'lake' ? 0.31 : 0.43;
  const pen = document.createElement('canvas');
  pen.id = 'comet';
  document.body.append(pen);
  // Keep the pen off the scene's GPU queue. In Edge the accelerated 2D
  // canvas stalled both of the first additive strokes on the WebGPU path.
  const ctx = pen.getContext('2d', { willReadFrequently: true })!;
  const color = getLetterColorOption(gift.letterColor).sparkHex;
  const reduced = matchMedia('(prefers-reduced-motion: reduce)');
  let width = 0,
    height = 0,
    tileWidth = 0,
    tileHeight = 0,
    data: ReturnType<typeof layout>;
  const resize = () => {
    const d = Math.min(devicePixelRatio, 2);
    width = innerWidth;
    height = innerHeight;
    // The pen is a CPU canvas. A transparent fullscreen backing still has
    // to reach the compositor even for a single moving spark. Move a small
    // layer instead, expanding its view only for long returns between lines.
    tileWidth = Math.max(160, Math.ceil(width * 0.265));
    tileHeight = Math.max(128, Math.ceil(height * 0.22));
    pen.style.width = tileWidth + 'px';
    pen.style.height = tileHeight + 'px';
    pen.width = Math.ceil(tileWidth * d);
    pen.height = Math.ceil(tileHeight * d);
    data = layout(sheet);
  };
  function at(t: number, paint = false): Point {
    const u = clamp01((t - penDown) / (signature - penDown)) * data.length;
    const { blocks } = data;
    let point: Point = { x: 0.25 * width, y: 0.45 * height };
    for (const line of blocks) {
      const { mask, strokes, left, top, height: h, size } = line;
      const last = strokes.at(-1)!;
      if (u >= line.end) {
        if (paint) mask.style.clipPath = 'none';
        point = { x: last.right, y: last.mid };
        continue;
      }
      if (u < line.start) {
        if (paint) mask.style.clipPath = 'inset(0 100% 0 0)';
        const idx = blocks.indexOf(line),
          prev = blocks[idx - 1];
        if (prev && u >= prev.end)
          point = arc(
            point,
            { x: strokes[0].x, y: strokes[0].mid },
            ease(prev.end, line.start, u),
            size * 0.91
          );
        continue;
      }
      const idx = strokes.findIndex((s) => s.stop >= u);
      const stroke = strokes[idx < 0 ? strokes.length - 1 : idx];
      const previous = strokes[idx - 1];
      const f = clamp01((u - stroke.start) / (stroke.stop - stroke.start));
      const x = stroke.x + (stroke.right - stroke.x) * f;
      const y0 = stroke.row * h;
      const rowStart = stroke.row * line.width;
      const y = top + y0 + (line.ink[rowStart + Math.floor(x - left)] ?? h * 0.5);
      point = { x, y };
      if (previous && u < stroke.start)
        point = arc(
          { x: previous.right, y: previous.mid },
          point,
          ease(previous.stop, stroke.start, u),
          size * (previous.row === stroke.row ? 0.12 : 0.55)
        );
      if (paint) {
        const w = x - left;
        // The title is a single shaped line. A rectangular scissor avoids
        // creating a polygon mask at the first visible stroke.
        if (line === blocks[0]) {
          mask.style.clipPath = `inset(0 calc(100% - ${w}px) 0 -10%)`;
          continue;
        }
        mask.style.clipPath =
          'polygon(-10% -10%,110% -10%,110% ' +
          y0 +
          'px,' +
          w +
          'px ' +
          y0 +
          'px,' +
          w +
          'px ' +
          (y0 + h) +
          'px,-10% ' +
          (y0 + h) +
          'px)';
      }
    }
    if (t < penDown) {
      const start =
        gift.world === 'lake'
          ? 0.5 - 0.249 * ease(penDown - 1.36, penDown, t)
          : gift.world === 'hearth'
            ? globeX(width / height)
            : 0.251;
      return arc({ x: width * start, y: height * origin }, point, ease(begin, penDown, t), height * 0.21);
    }
    if (t > signature)
      return arc(
        point,
        { x: width * (gift.world === 'hearth' ? globeX(width / height) : 0.251), y: height * 0.5 },
        ease(signature, finish, t),
        -height * 0.108
      );
    return point;
  }
  let dirty = false;
  function draw(t: number) {
    const show = t >= penDown;
    sheet.style.opacity = show ? '1' : '0';
    if (sheet.getAttribute('aria-hidden') !== String(!show)) sheet.setAttribute('aria-hidden', String(!show));
    if (dirty) ctx.clearRect(0, 0, pen.width, pen.height);
    dirty = false;
    if (t < begin) return;
    if (reduced.matches || t > finish + 0.64) {
      for (const line of data.blocks) line.mask.style.clipPath = 'none';
      return;
    }
    const p = at(t, true);
    const scale = Math.max(0.58, Math.min(2, height / 950));
    const power = ease(begin, begin + 0.088, t) * (1 - ease(finish, finish + 0.38, t));
    ctx.save();
    ctx.globalCompositeOperation = 'lighter';
    ctx.strokeStyle = color;
    ctx.lineCap = 'round';
    const tail = Array.from({ length: 24 }, (_, i) => at(t - i * 0.008));
    // Cover the whole arc during a line break, plus the glow and drifting dust.
    const xs = tail.map((v) => v.x),
      ys = tail.map((v) => v.y);
    const margin = Math.ceil(50 * scale);
    const left = Math.floor(Math.min(...xs)) - margin,
      top = Math.floor(Math.min(...ys)) - margin;
    const w = Math.max(tileWidth, Math.ceil(Math.max(...xs)) + margin - left);
    const h = Math.max(tileHeight, Math.ceil(Math.max(...ys)) + margin - top);
    pen.style.transform = `translate3d(${left}px,${top}px,0) scale(${w / tileWidth},${h / tileHeight})`;
    ctx.scale(pen.width / w, pen.height / h);
    ctx.translate(-left, -top);
    dirty = true;
    for (let j = 1; j < tail.length; j++) {
      ctx.globalAlpha = power * (1 - j / 24) * 0.61;
      ctx.lineWidth = (1 - j / 24) * scale * 2.21;
      ctx.beginPath();
      ctx.moveTo(tail[j - 1].x, tail[j - 1].y);
      ctx.lineTo(tail[j].x, tail[j].y);
      ctx.stroke();
    }
    ctx.fillStyle = color;
    for (const [u, x, y, r] of dust) {
      const age = (t * 2 + u) % 1;
      const source = tail[Math.floor(age * 23)];
      ctx.globalAlpha = (1 - age) * power;
      ctx.beginPath();
      ctx.arc(
        source.x + x * scale * 43 * age,
        source.y + (y * 43 + 23 * age) * scale * age,
        scale * (0.43 + r * 1.29),
        0,
        Math.PI * 2
      );
      ctx.fill();
    }
    ctx.translate(p.x, p.y);
    ctx.globalAlpha = power;
    ctx.scale(scale, scale);
    const grad = ctx.createRadialGradient(0, 0, 0, 0, 0, 39);
    grad.addColorStop(0, '#fffadb');
    grad.addColorStop(0.18, color + '90');
    grad.addColorStop(1, color + '00');
    ctx.fillStyle = grad;
    ctx.fillRect(-40, -40, 80, 80);
    ctx.fillStyle = '#fffbe7';
    for (let i = 0; i < 4; i++) {
      ctx.beginPath();
      ctx.moveTo(-2, 0);
      ctx.lineTo(0, 18 + 4 * Math.sin(t * 9));
      ctx.lineTo(2, 0);
      ctx.fill();
      ctx.rotate(Math.PI / 2);
    }
    ctx.restore();
  }
  resize();
  // Painting and clearing in the same JS task doesn't exercise the
  // compositor. Submit the two stroke sizes and the shaped text layers
  // behind the loading cover, while the GPU completes scene warmup.
  async function prepare(cover: HTMLElement) {
    if (document.hidden || reduced.matches) return;
    cover.style.opacity = '0.996';
    try {
      await new Promise<void>((resolve) => {
        const samples = [begin + 0.32, penDown + 0.65, penDown + 4.2, signature + 0.22];
        let frame = 0;
        function finish() {
          cancelAnimationFrame(frame);
          clearTimeout(timer);
          resolve();
        }
        function step() {
          const sample = samples.shift();
          if (sample === undefined || document.hidden) return finish();
          draw(sample);
          sheet.setAttribute('aria-hidden', 'true');
          frame = requestAnimationFrame(step);
        }
        const timer = setTimeout(finish, 220);
        step();
      });
    } finally {
      draw(0);
      cover.style.removeProperty('opacity');
    }
  }
  return { draw, prepare, resize, dispose: () => pen.remove() };
}
