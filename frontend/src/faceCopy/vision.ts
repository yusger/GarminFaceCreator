import type { Analysis, Item } from "./rebuild";
import { timeText } from "../timeParts";
import { fontFamily, loadCustomFonts } from "../customFonts";
import { fontPatch, libraryFonts } from "../fontLibrary";
import type { Layer, Project } from "../domain";

const hex = (rgb: number[]) =>
  "#" + rgb.map((c) => Math.round(c).toString(16).padStart(2, "0")).join("");
const rgb = (hex: string) =>
  [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
function distance(data: Uint8ClampedArray, i: number, color: number[]) {
  return Math.sqrt(
    (data[i] - color[0]) ** 2 +
      (data[i + 1] - color[1]) ** 2 +
      (data[i + 2] - color[2]) ** 2,
  );
}
type Raster = { data: Uint8ClampedArray; n: number };
// Restrict colour sampling to the relevant reading. Reject low contrast areas, dense
// background fills and features far from the model's estimated centre.
function isolate({ data, n }: Raster, v: Item, background: string) {
  const [x, y, w, h] = v.box.map((t) => (t * n) / 1000);
  if (h < 6 || w < 4 || w * h > n * n * 0.35) return;
  const clock = v.kind === "time" && v.source !== "seconds";
  const margin = clock ? 0.43 : 0.09;
  const left = Math.max(0, Math.floor(x - w * margin)),
    top = Math.max(0, Math.floor(y - h * 0.22));
  const right = Math.min(n, Math.ceil(x + w * (1 + margin))),
    bottom = Math.min(n, Math.ceil(y + h * 1.22));
  const W = right - left,
    H = bottom - top;
  const near = rgb(v.color),
    bg = rgb(background);
  const groups = new Map<
    number,
    { sum: number[]; count: number; weight: number }
  >();
  for (let j = Math.ceil(y); j < Math.min(n, y + h); j++)
    for (let k = Math.ceil(x); k < Math.min(n, x + w); k++) {
      const i = 4 * (j * n + k);
      const contrast = distance(data, i, bg);
      if (data[i + 3] < 220 || contrast < 52) continue;
      const diff = distance(data, i, near);
      if (diff > 172) continue;
      const index =
        (data[i] >> 5) * 64 + (data[i + 1] >> 5) * 8 + (data[i + 2] >> 5);
      const g = groups.get(index) ?? { sum: [0, 0, 0], count: 0, weight: 0 };
      for (let c = 0; c < 3; c++) g.sum[c] += data[i + c];
      g.count++;
      g.weight += contrast / (40 + diff);
      groups.set(index, g);
    }
  const g = [...groups.values()].sort((a, b) => b.weight - a.weight)[0];
  if (!g || g.count < Math.max(6, w * h * 0.013) || g.count > w * h * 0.75)
    return;
  const ink = g.sum.map((a) => a / g.count);
  const mask = new Uint8Array(W * H);
  const rows = new Uint16Array(H),
    cols = new Uint16Array(W);
  for (let j = 0; j < H; j++)
    for (let k = 0; k < W; k++) {
      const i = 4 * ((top + j) * n + left + k);
      if (
        data[i + 3] < 220 ||
        distance(data, i, ink) >
          Math.min(clock ? 88 : 123, distance(data, i, bg) * 0.86)
      )
        continue;
      mask[j * W + k] = 1;
      rows[j]++;
      cols[k]++;
    }
  const vertical = (v: number) =>
    v >= Math.max(1, w * 0.024) && v < w * (clock ? 1.62 : 0.95);
  const horizontal = (v: number) => v >= Math.max(1, h * 0.07);
  let x1 = cols.findIndex(horizontal);
  let lastX = W - 1,
    lastY = H - 1;
  while (lastX >= 0 && !horizontal(cols[lastX])) lastX--;
  while (lastY >= 0 && !vertical(rows[lastY])) lastY--;
  let y1 = rows.findIndex(vertical);
  if (clock) {
    // Keep the dominant digit row and its nearest glyphs. Nearby rules, seconds
    // and the separate colon should not expand a two-digit time box.
    let best = 0;
    for (let j = 0; j < H;) {
      if (!vertical(rows[j])) {
        j++;
        continue;
      }
      const first = j;
      while (j < H && vertical(rows[j])) j++;
      const score =
        j - first - 0.5 * Math.abs(top + (first + j) / 2 - y - h / 2);
      if (score > best) {
        best = score;
        y1 = first;
        lastY = j - 1;
      }
    }
    cols.fill(0);
    if (best < h * 0.38) return;
    for (let j = y1; j <= lastY; j++)
      for (let k = 0; k < W; k++) cols[k] += mask[j * W + k];
    const glyphs = [];
    for (let k = 0; k < W;) {
      if (!horizontal(cols[k])) {
        k++;
        continue;
      }
      const start = k;
      while (k < W && horizontal(cols[k])) k++;
      if (k - start >= (lastY - y1) * (v.source === "full" ? 0.09 : 0.22))
        glyphs.push({ start, end: k });
    }
    let cost = Infinity;
    for (let a = 0; a < glyphs.length; a++) {
      for (let b = a; b < glyphs.length; b++) {
        const { start } = glyphs[a],
          { end } = glyphs[b];
        const digits = v.source === "full" ? 4 : 2;
        const penalty =
          Math.max(0, digits - (b - a + 1)) * 0.19 +
          Math.max(0, b - a + 1 - digits - (digits === 4 ? 1 : 0)) * 0.25;
        const score =
          penalty +
          Math.abs((end - start) / w - 1) +
          Math.abs(left + (start + end) / 2 - x - w / 2) / w;
        if (score < cost) {
          cost = score;
          x1 = start;
          lastX = end - 1;
        }
      }
    }
    if (cost > 0.65) return;
    // A neighboring glyph can extend above the selected group. Refit vertically
    // from the selected columns so that an adjacent icon cannot stretch a digit.
    const inRow = (j: number) => {
      let count = 0;
      for (let k = x1; k <= lastX; k++) count += mask[j * W + k];
      return count >= Math.max(1, (lastX - x1) * 0.025);
    };
    while (y1 < lastY && !inRow(y1)) y1++;
    while (lastY > y1 && !inRow(lastY)) lastY--;
  }
  if (x1 < 0 || y1 < 0) return;
  const width = lastX - x1 + 1,
    height = lastY - y1 + 1;
  if (
    width < w * 0.55 ||
    height < h * (clock ? 0.4 : 0.48) ||
    width > w * 1.18 ||
    height > h * 1.32 ||
    Math.abs(left + x1 + width / 2 - x - w / 2) > w * (clock ? 0.34 : 0.17) ||
    Math.abs(top + y1 + height / 2 - y - h / 2) > h * 0.22
  )
    return;
  const box = [left + x1, top + y1, width, height].map(
    (z) => Math.round((z * 10000) / n) / 10,
  );
  return {
    color: hex(ink),
    box,
    aspect: width / height,
    mask: normalize(width, height, (a, b) => mask[(y1 + b) * W + x1 + a]),
  };
}

// Compare silhouettes at a common resolution, retaining aspect as a separate feature.
function normalize(
  w: number,
  h: number,
  pixel: (x: number, y: number) => number,
) {
  const a = new Float32Array(96 * 32);
  for (let y = 0; y < 64; y++)
    for (let x = 0; x < 192; x++)
      a[(y >> 1) * 96 + (x >> 1)] +=
        pixel(
          Math.floor(((x + 0.5) * w) / 192),
          Math.floor(((y + 0.5) * h) / 64),
        ) / 4;
  return a;
}
type Face = {
  font: string;
  weight: Item["weight"];
  label: string;
  family: string;
};
async function candidates() {
  const list: Face[] = [
    { font: "", weight: 400, label: "系统常规", family: "Arial" },
    { font: "", weight: 700, label: "系统粗体", family: "Arial" },
  ];
  const custom = await Promise.all(
    libraryFonts
      .filter((f) => f.id !== "chalkHan")
      .map(async (f) => {
        const layer = fontPatch(f.id) as Layer;
        const family = fontFamily(layer);
        try {
          if (layer.customFont)
            await loadCustomFonts({ layers: [layer] } as Project);
          else if (
            !(await document.fonts.load("80px " + family, "09:41")).length
          )
            return;
          return { font: f.id, weight: 400 as const, label: f.name, family };
        } catch {
          return;
        }
      }),
  );
  for (const item of custom) if (item) list.push(item);
  return list;
}
function rank(
  g: CanvasRenderingContext2D,
  ink: NonNullable<ReturnType<typeof isolate>>,
  value: string,
  faces: Face[],
) {
  const options = faces.map((f) => {
    g.clearRect(0, 0, g.canvas.width, g.canvas.height);
    g.font = f.weight + " 96px " + f.family;
    g.letterSpacing = f.font ? "0px" : "-6px";
    const m = g.measureText(value);
    const w = Math.max(
        1,
        Math.ceil(m.actualBoundingBoxRight + m.actualBoundingBoxLeft),
      ),
      h = Math.max(
        1,
        Math.ceil(m.actualBoundingBoxAscent + m.actualBoundingBoxDescent),
      );
    g.fillText(value, m.actualBoundingBoxLeft, m.actualBoundingBoxAscent);
    const pixels = g.getImageData(0, 0, w, h).data;
    const mask = normalize(w, h, (x, y) => pixels[(y * w + x) * 4 + 3] / 255);
    let intersection = 0,
      total = 0;
    for (let i = 0; i < mask.length; i++) {
      intersection += mask[i] * ink.mask[i];
      total += mask[i] ** 2 + ink.mask[i] ** 2;
    }
    const score =
      ((2 * intersection) / (total || 1)) *
      Math.exp(-0.32 * Math.abs(Math.log(w / h / ink.aspect)));
    return { ...f, score, size: Math.round((ink.box[3] * 96) / h) };
  });
  return options.sort((a, b) => b.score - a.score);
}

export async function calibrate(
  base: Analysis,
  c: HTMLCanvasElement,
  settings: { colors: boolean; positions: boolean; fonts: boolean },
) {
  const next = structuredClone(base),
    n = c.width;
  const raster = { data: c.getContext("2d")!.getImageData(0, 0, n, n).data, n };
  const faces = settings.fonts ? await candidates() : [];
  const canvas = document.createElement("canvas");
  canvas.width = 620;
  canvas.height = 160;
  const ctx = canvas.getContext("2d", { willReadFrequently: true })!;
  const matches: Record<number, string[]> = {};
  let colors = 0,
    positions = 0,
    fonts = 0;
  for (const [index, v] of next.items.entries()) {
    if (v.skip || !["time", "metric", "date", "text", "icon"].includes(v.kind))
      continue;
    const ink = isolate(raster, v, next.background);
    if (!ink) continue;

    if (settings.fonts && v.kind === "time" && v.source !== "seconds") {
      const value = timeText(
        next.time,
        v.source as Layer["timePart"],
        next.seconds,
      );
      if (value === "--") continue;
      const choices = rank(ctx, ink, value, faces);
      const best = choices[0];
      matches[index] = choices
        .slice(0, 3)
        .map((o) => o.label + " " + Math.round(o.score * 100) + "%");
      if (best.score < 0.45) continue;
      if (best.score >= 0.67) {
        v.font = best.font;
        v.weight = best.weight;
        if (settings.positions) v.size = Math.min(440, best.size);
        fonts++;
      }
    }
    if (settings.colors && v.color.toLowerCase() !== ink.color) {
      v.color = ink.color;
      colors++;
    }
    if (
      settings.positions &&
      v.kind !== "icon" &&
      v.box.some((e, i) => Math.abs(e - ink.box[i]) > 1)
    ) {
      v.box = ink.box;
      positions++;
    }
  }
  if (settings.positions) {
    // A standalone separator is often too narrow for colour segmentation.
    // Anchor it to the measured digits, never to unrelated labels or punctuation.
    const hours = next.items.filter(
      (v) => !v.skip && v.kind === "time" && v.source === "hours",
    );
    const minutes = next.items.filter(
      (v) => !v.skip && v.kind === "time" && v.source === "minutes",
    );
    if (hours.length === 1 && minutes.length === 1) {
      const [x, y, w, h] = hours[0].box;
      const [right, top, , height] = minutes[0].box;
      const gap = right - x - w,
        center = x + w + gap / 2,
        mid = (y + top + (h + height) / 2) / 2;
      if (gap >= 8 && gap <= Math.min(w, 180) && Math.abs(y - top) < h * 0.3) {
        const separator = next.items.find(
          (v) =>
            !v.skip &&
            v.kind === "text" &&
            [":", "："].includes(v.text.trim()) &&
            Math.abs(v.box[0] + v.box[2] / 2 - center) < w * 0.45 &&
            Math.abs(v.box[1] + v.box[3] / 2 - mid) < h * 0.4,
        );
        if (separator) {
          const width = Math.min(gap - 4, separator.box[2]),
            size = Math.min(h, height, separator.box[3]);
          separator.box = [center - width / 2, mid - size / 2, width, size];
        }
      }
    }
  }
  return { next, colors, positions, fonts, matches };
}
