// All image processing happens in the current tab. Coordinates refer to the decoded image.
// Some models bound only the colored fragment. A ring needs the entire
// circle. Confirm a continuous run of similarly colored pixels before fitting.
export function outerArc(
  canvas: HTMLCanvasElement,
  ink: string,
  box: number[],
) {
  const n = 240,
    g = document.createElement("canvas");
  g.width = g.height = n;
  const c = g.getContext("2d")!;
  c.drawImage(canvas, 0, 0, n, n);
  const pixels = c.getImageData(0, 0, n, n).data;
  const rgb = [1, 3, 5].map((i) => parseInt(ink.slice(i, i + 2), 16));
  if (Math.max(...rgb) - Math.min(...rgb) < 70) return;
  const targetX = (box[0] + box[2] / 2) * 0.24,
    targetY = (box[1] + box[3] / 2) * 0.24;
  let cx = 120,
    cy = 120;
  function match(degree: number, r: number) {
    const a = (degree * Math.PI) / 180,
      i =
        4 *
        (Math.round(cx + r * Math.sin(a)) +
          n * Math.round(cy - r * Math.cos(a)));
    return (
      pixels[i + 3] > 200 &&
      Math.hypot(
        cx + r * Math.sin(a) - targetX,
        cy - r * Math.cos(a) - targetY,
      ) < 70 &&
      Math.hypot(
        pixels[i] - rgb[0],
        pixels[i + 1] - rgb[1],
        pixels[i + 2] - rgb[2],
      ) < 139
    );
  }
  let length = 0,
    last = 0,
    radius = 0;
  let bestX = 120,
    bestY = 120;
  for (cx = 112; cx <= 128; cx += 8)
    for (cy = 96; cy <= 144; cy += 6)
      for (let r = 56; r <= Math.min(cx, 240 - cx, cy, 240 - cy) - 2; r++) {
        let count = 0;
        for (let a = 0; a < 480; a++) {
          count = match(a, r) ? count + 1 : 0;
          if (count > length) {
            length = count;
            last = a;
            bestX = cx;
            bestY = cy;
            radius = r;
          }
        }
      }
  cx = bestX;
  cy = bestY;
  if (length < 18 || length > 125) return;
  const start = last - length + 1,
    end = last;
  const thickness = [];
  for (let a = start + 4; a < end - 4; a += 3) {
    let w = 1;
    for (let j = 1; j < 12 && match(a, radius - j); j++) w++;
    for (let j = 1; j < 12 && radius + j < 119 && match(a, radius + j); j++)
      w++;
    thickness.push(w);
  }
  const width = thickness.sort((a, b) => a - b)[
    Math.floor(thickness.length / 2)
  ];
  if (!width || width > 16) return;
  const outer = Math.min(cx, 240 - cx, cy, 240 - cy, radius + width / 2);
  const scale = (x: number) => Math.round((x * 1000) / 240);
  return {
    box: [
      scale(cx - outer),
      scale(cy - outer),
      scale(2 * outer),
      scale(2 * outer),
    ],
    start: end > 360 ? start - 360 : start,
    end: end > 360 ? end - 360 : end,
    stroke: Math.max(2, Math.round((width * 1000) / 240)),
  };
}
export type Point = { x: number; y: number };
export type Quad = [Point, Point, Point, Point];
export type Photo = { image: HTMLImageElement; quad: Quad; angle: number };
export function square(x: number, y: number, r: number): Quad {
  return [
    { x: x - r, y: y - r },
    { x: x + r, y: y - r },
    { x: x + r, y: y + r },
    { x: x - r, y: y + r },
  ];
}
export async function decode(data: string) {
  const img = new Image();
  img.src = data;
  await img.decode();
  return img;
}
function canvas(w: number, h = w) {
  const c = document.createElement("canvas");
  c.width = w;
  c.height = h;
  return c.getContext("2d", { willReadFrequently: true })!;
}
// Look for a circular change of luminance with a dark, non-uniform interior.
// Small faces in posters and tilted photos can always be picked manually.
export function locate(img: HTMLImageElement): Quad {
  const k = 180 / Math.max(img.width, img.height),
    w = Math.max(1, Math.round(img.width * k)),
    h = Math.max(1, Math.round(img.height * k));
  const ctx = canvas(w, h);
  ctx.drawImage(img, 0, 0, w, h);
  const rgb = ctx.getImageData(0, 0, w, h).data;
  const grey = Float32Array.from({ length: w * h }, (_, i) =>
    rgb[i * 4 + 3] === 0
      ? 255
      : (rgb[i * 4] + rgb[i * 4 + 1] * 2 + rgb[i * 4 + 2]) / 4,
  );
  const edges = Array.from({ length: 36 }, (_, i) => [
    Math.cos((i * Math.PI) / 18),
    Math.sin((i * Math.PI) / 18),
  ]);
  const m = Math.min(w, h) / 2;
  let best = 12,
    result = square(
      img.width / 2,
      img.height / 2,
      Math.min(img.width, img.height) / 2,
    );
  if (
    Math.abs(w - h) < 3 &&
    (!rgb[3] ||
      (grey[0] > 180 &&
        grey[w - 1] > 180 &&
        grey[w * h - 1] > 180 &&
        grey[w * (h - 1)] > 180 &&
        grey[Math.floor(w / 2) + w * 2] < 55))
  )
    return result;
  for (let r = Math.max(9, Math.floor(m * 0.22)); r <= m - 2; r += 2)
    for (let y = r; y <= h - r; y += 3)
      for (let x = r; x <= w - r; x += 3) {
        let score = 0,
          lo = 255,
          hi = 0;
        for (const [a, b] of edges) {
          const sample = (d: number) =>
            grey[
              Math.min(h - 1, Math.max(0, Math.floor(y + d * b))) * w +
                Math.min(w - 1, Math.max(0, Math.floor(x + d * a)))
            ];
          const inner = sample(r - 2),
            outside = sample(r + 2),
            centre = sample(r * 0.62);
          lo = Math.min(lo, centre);
          hi = Math.max(hi, centre);
          score +=
            Math.min(65, Math.abs(outside - inner)) - (inner + centre) * 0.105;
        }
        score =
          (score / 36 + Math.min(10, (hi - lo) * 0.12)) * Math.sqrt(r / m);
        if (score > best) {
          best = score;
          result = square(x / k, y / k, r / k);
        }
      }
  return result;
}
// Homography from unit square to the four adjustable source corners.
export function rectify({ image, quad: q, angle }: Photo) {
  const [a, b, c, d] = q;
  for (let i = 0; i < 4; i++) {
    const p = q[i],
      u = q[(i + 1) % 4],
      v = q[(i + 2) % 4];
    if ((u.x - p.x) * (v.y - p.y) - (u.y - p.y) * (v.x - p.x) < 64)
      throw Error("请按顺序调整四角，避免交叉或区域过小");
  }
  const dx = b.x - c.x,
    dy = b.y - c.y,
    ex = d.x - c.x,
    ey = d.y - c.y;
  const sx = a.x - b.x + c.x - d.x,
    sy = a.y - b.y + c.y - d.y,
    det = dx * ey - dy * ex;
  const g = (sx * ey - sy * ex) / det,
    h = (dx * sy - dy * sx) / det;
  const src = canvas(image.width, image.height);
  src.drawImage(image, 0, 0);
  const pixels = src.getImageData(0, 0, image.width, image.height).data;
  const n = 768,
    out = canvas(n),
    frame = out.createImageData(n, n);
  const co = Math.cos((angle * Math.PI) / 180),
    si = Math.sin((angle * Math.PI) / 180);
  for (let y = 0; y < n; y++)
    for (let x = 0; x < n; x++) {
      const i = 4 * (x + y * n),
        s = (x + 0.5) / n - 0.5,
        t = (y + 0.5) / n - 0.5;
      if (s * s + t * t > 0.25) continue;
      const u = 0.5 + co * s + si * t,
        v = 0.5 - si * s + co * t,
        z = 1 + g * u + h * v;
      const X = Math.min(
        image.width - 1,
        Math.max(
          0,
          (a.x * (1 - u - v) + b.x * (1 + g) * u + d.x * (1 + h) * v) / z - 0.5,
        ),
      );
      const Y = Math.min(
        image.height - 1,
        Math.max(
          0,
          (a.y * (1 - u - v) + b.y * (1 + g) * u + d.y * (1 + h) * v) / z - 0.5,
        ),
      );
      const j = 4 * (Math.floor(Y) * image.width + Math.floor(X)),
        right = X < image.width - 1 ? 4 : 0,
        down = Y < image.height - 1 ? 4 * image.width : 0,
        fx = X % 1,
        fy = Y % 1;
      for (let k = 0; k < 4; k++)
        frame.data[i + k] =
          (1 - fy) * ((1 - fx) * pixels[j + k] + fx * pixels[j + right + k]) +
          fy *
            ((1 - fx) * pixels[j + down + k] +
              fx * pixels[j + right + down + k]);
    }
  out.putImageData(frame, 0, 0);
  return out.canvas;
}
export function extract(c: HTMLCanvasElement, box: number[]) {
  const [x, y, w, h] = box.map((v) => (v * c.width) / 1000),
    dst = canvas(Math.max(1, Math.round(w)), Math.max(1, Math.round(h)));
  dst.drawImage(c, x, y, w, h, 0, 0, dst.canvas.width, dst.canvas.height);
  return dst.canvas.toDataURL();
}
export function palette(c: HTMLCanvasElement) {
  const ctx = canvas(160);
  ctx.drawImage(c, 0, 0, 160, 160);
  const data = ctx.getImageData(0, 0, 160, 160).data,
    bins = new Map<number, number[]>();
  for (let i = 0; i < data.length; i += 4) {
    if (data[i + 3] < 200) continue;
    const r = data[i],
      g = data[i + 1],
      b = data[i + 2],
      id = (r >> 5) * 64 + (g >> 5) * 8 + (b >> 5);
    const v = bins.get(id) || [0, 0, 0, 0];
    v[0]++;
    v[1] += r;
    v[2] += g;
    v[3] += b;
    bins.set(id, v);
  }
  return [...bins.values()]
    .sort((a, b) => b[0] - a[0])
    .slice(0, 12)
    .map(
      (v) =>
        "#" +
        v
          .slice(1)
          .map((n) =>
            Math.round(n / v[0])
              .toString(16)
              .padStart(2, "0"),
          )
          .join(""),
    );
}
