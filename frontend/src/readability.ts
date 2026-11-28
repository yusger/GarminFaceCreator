import type { Layer, Project } from "./domain";
import type { DesignIssue } from "./aiDesign";
import { bitmapFontInfo, bitmapGlyphMissing } from "./bitmapFonts";
import { bitmapTextLayout } from "./bitmapFontLayout";
import { generationDevice } from "./devices";
import { fontFamily, loadCustomFonts } from "./customFonts";
import { reading, ink, metricValues, type Preview } from "./previewData";
import { readoutSamples, readoutCheckText } from "./readoutLayout";
import { metricLimits, metricDecorations } from "./metricFormat";
import { conditionVisible } from "./visibility";
import { rotatePoint, polygonArea } from "./geometry";
import { expandWidgets } from "./compound";
import { resolveControls } from "./projectControls";
import { contextIdentity } from "./localIdentity";
import {
  chartLayout,
  previewChart,
  chartNumber,
  chartSummary,
  chartTitle,
} from "./charts";
export const READABILITY_VERSION = "readability-2-svg-baselines";
export type ReadabilityScenario =
  "current" | "zero" | "missing" | "long" | "negative" | "timeWide";
export const readabilityScenarioLabels: Record<ReadabilityScenario, string> = {
  current: "当前读数",
  zero: "零值",
  missing: "缺失",
  long: "长读数",
  negative: "负数",
  timeWide: "宽时间/日期",
};
export type ReadabilityIssue = DesignIssue & {
  scenario: ReadabilityScenario;
  aod: boolean;
};
export type ReadabilityWarning = {
  layerId: string;
  name: string;
  code: string;
  message: string;
  scenario?: ReadabilityScenario;
  aod?: boolean;
};
export type ReadabilityReport = {
  version: typeof READABILITY_VERSION;
  errors: ReadabilityIssue[];
  warnings: ReadabilityWarning[];
  coverage: string[];
  cases: { id: ReadabilityScenario; preview: Preview }[];
  baselines: Record<string, { active?: number; aod?: number }>;
};
type Point = [number, number];
type Box = { x: number; y: number; w: number; h: number };
type Measured = { box: Box; points: Point[]; baseline: number };
const textKinds = new Set(["time", "date", "metric", "text"]);
const ns = "http://www.w3.org/2000/svg";
const cache = new Map<string, { box: Box; baseline: number }>();
export function readabilityCases(
  preview: Preview,
  sources: string[],
): { id: ReadabilityScenario; preview: Preview }[] {
  const zeros = Object.fromEntries(sources.map((s) => [s, 0])),
    long = Object.fromEntries(
      sources.map((source) => {
        const sample = readoutSamples[source] || "99999",
          value =
            source === "sunrise" || source === "sunset"
              ? 23 * 3600 + 59 * 60
              : Number(sample.replace(/[,~]/g, "")),
          limit = metricLimits[source];
        return [
          source,
          limit?.max !== undefined
            ? limit.max
            : Number.isFinite(value)
              ? value
              : 99999,
        ];
      }),
    );
  return [
    { id: "current", preview },
    {
      id: "zero",
      preview: {
        ...preview,
        time: "00:00",
        date: "THU 01",
        seconds: 0,
        missing: false,
        values: { ...preview.values, ...zeros },
      },
    },
    { id: "missing", preview: { ...preview, missing: true } },
    {
      id: "long",
      preview: {
        ...preview,
        time: "23:59",
        calendarDate: "2026-09-30",
        date: "WED 30",
        seconds: 59,
        missing: false,
        values: { ...preview.values, ...long },
      },
    },
    {
      id: "negative",
      preview: {
        ...preview,
        missing: false,
        values: { ...preview.values, temperature: -23.9, altitude: -99999 },
      },
    },
    {
      id: "timeWide",
      preview: {
        ...preview,
        time: "20:08",
        calendarDate: "2026-12-31",
        date: "THU 31",
        seconds: 58,
        missing: false,
      },
    },
  ];
}
const corners = (b: Box): Point[] => [
  [b.x, b.y],
  [b.x + b.w, b.y],
  [b.x + b.w, b.y + b.h],
  [b.x, b.y + b.h],
];
const cross = (a: Point, b: Point, c: Point) =>
  (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]);
function intersection(subject: Point[], clip: Point[]): Point[] {
  let output = subject;
  for (let i = 0; i < clip.length && output.length; i++) {
    const a = clip[i],
      b = clip[(i + 1) % clip.length],
      input = output;
    output = [];
    for (let j = 0; j < input.length; j++) {
      const p = input[j],
        q = input[(j + 1) % input.length],
        cp = cross(a, b, p),
        cq = cross(a, b, q),
        inside = cp >= -1e-8,
        nextInside = cq >= -1e-8;
      if (inside) output.push(p);
      if (inside !== nextInside) {
        const t = cp / (cp - cq);
        output.push([p[0] + t * (q[0] - p[0]), p[1] + t * (q[1] - p[1])]);
      }
    }
  }
  return output;
}
function overlaps(a: Point[], b: Point[], ratio = 0.12) {
  const area = Math.abs(polygonArea(intersection(a, b)));
  return (
    area >
    Math.max(
      2,
      Math.min(Math.abs(polygonArea(a)), Math.abs(polygonArea(b))) * ratio,
    )
  );
}
function inPolygon(p: Point, polygon: Point[]) {
  let inside = false;
  for (let i = 0, j = polygon.length - 1; i < polygon.length; j = i++) {
    const a = polygon[i],
      b = polygon[j];
    if (
      a[1] > p[1] !== b[1] > p[1] &&
      p[0] < ((b[0] - a[0]) * (p[1] - a[1])) / (b[1] - a[1]) + a[0]
    )
      inside = !inside;
  }
  return inside;
}
function containsShape(l: Layer, points: Point[]) {
  if (
    (l.kind !== "rect" && l.kind !== "circle" && l.kind !== "polygon") ||
    l.fillEnabled === false
  )
    return false;
  // Corner containment only proves a full cover for convex contours. Concave
  // panels remain an explicit partial/unknown warning instead of a false block.
  if (l.kind === "polygon") {
    const v = l.polygonPoints || [];
    const turns = v
      .map((p, i) => cross(p, v[(i + 1) % v.length], v[(i + 2) % v.length]))
      .filter((x) => Math.abs(x) > 1e-8);
    if (
      !turns.length ||
      turns.some((x) => Math.sign(x) !== Math.sign(turns[0]))
    )
      return false;
  }
  return points.every((p) => {
    const [x, y] = rotatePoint(
      p[0],
      p[1],
      l.x + l.w / 2,
      l.y + l.h / 2,
      -l.rotation,
    );
    if (l.kind === "circle")
      return (
        ((x - l.x - l.w / 2) / (l.w / 2)) ** 2 +
          ((y - l.y - l.h / 2) / (l.h / 2)) ** 2 <
        0.999
      );
    if (l.kind === "polygon")
      return inPolygon(
        [x, y],
        l.polygonPoints!.map(([px, py]) => [l.x + px * l.w, l.y + py * l.h]),
      );
    if (!(x > l.x && x < l.x + l.w && y > l.y && y < l.y + l.h)) return false;
    const r = Math.min(l.cornerRadius || 0, l.w / 2, l.h / 2);
    if (!r) return true;
    const cx = Math.max(l.x + r, Math.min(x, l.x + l.w - r)),
      cy = Math.max(l.y + r, Math.min(y, l.y + l.h - r));
    return (x - cx) ** 2 + (y - cy) ** 2 < r * r;
  });
}
function rgb(hex: string) {
  return [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16));
}
function contrast(foreground: string, background: string, opacity = 1) {
  const bg = rgb(background),
    fg = rgb(foreground).map((v, i) => v * opacity + bg[i] * (1 - opacity)),
    lum = (values: number[]) =>
      values
        .map((v) => {
          const x = v / 255;
          return x <= 0.04045 ? x / 12.92 : ((x + 0.055) / 1.055) ** 2.4;
        })
        .reduce((sum, v, i) => sum + v * [0.2126, 0.7152, 0.0722][i], 0),
    a = lum(fg),
    b = lum(bg);
  return (Math.max(a, b) + 0.05) / (Math.min(a, b) + 0.05);
}
export async function inspectReadability(
  input: Project,
  preview: Preview,
  raw?: string,
  options: {
    scenarios?: ReadabilityScenario[];
    backgroundUnknown?: boolean;
  } = {},
): Promise<ReadabilityReport> {
  const originalIds = raw
    ? JSON.parse(
        raw
          .trim()
          .replace(/^```(?:json)?\s*\n/, "")
          .replace(/\n```$/, ""),
      ).layers.map((l: any) => l.id)
    : input.layers.map((l) => l.id);
  const owner = new Map<string, string>();
  for (const l of input.layers)
    if (l.kind === "widget")
      for (const child of l.compound!.layers) owner.set(child.id, l.id);
  let p = resolveControls(expandWidgets(input));
  if (p.layers.filter((l) => l.exportIncluded !== false).length > 320)
    throw Error(
      "可读性检查当前最多处理320个展开图层；请按分区检查，不会跳过内容后宣布通过",
    );
  const sourceLayers = raw
    ? input.layers.filter((l) => !l.assetId?.startsWith("background-"))
    : input.layers;
  const directIds = new Map(
    sourceLayers.map((l, index) => [l.id, originalIds[index] || l.id]),
  );
  const layers = p.layers.map((l) => ({
    ...l,
    id: directIds.get(l.id) || l.id,
  }));
  p = { ...p, layers };
  await loadCustomFonts({
    ...p,
    layers: p.layers.filter((l) => l.exportIncluded !== false),
  });
  await document.fonts.ready;
  const device = generationDevice(p),
    scale = device.screenWidth / 454,
    errors: ReadabilityIssue[] = [],
    warnings: ReadabilityWarning[] = [],
    seenErrors = new Set<string>(),
    seenWarnings = new Set<string>();
  const baselines: ReadabilityReport["baselines"] = {};
  const addError = (
    l: Layer,
    index: number,
    code: string,
    message: string,
    scenario: ReadabilityScenario,
    aod: boolean,
    field = "bounds",
  ) => {
    const id = owner.get(l.id) || l.id;
    index = raw ? originalIds.indexOf(id) : index;
    const key = [id, index, code, message, scenario, aod].join(":");
    if (!seenErrors.has(key)) {
      seenErrors.add(key);
      errors.push({
        index,
        layerId: id,
        field,
        code,
        message: `${aod ? "息屏" : "亮屏"}/${readabilityScenarioLabels[scenario]} ${message}`,
        scenario,
        aod,
      });
    }
  };
  const warn = (
    l: Layer,
    code: string,
    message: string,
    scenario?: ReadabilityScenario,
    aod?: boolean,
  ) => {
    const id = owner.get(l.id) || l.id,
      key = [id, code, scenario, aod].join(":");
    if (!seenWarnings.has(key)) {
      seenWarnings.add(key);
      warnings.push({
        layerId: id,
        name: l.name,
        code,
        message,
        scenario,
        aod,
      });
    }
  };
  for (const l of layers)
    if (l.hidden && l.exportIncluded !== false)
      warn(
        l,
        "EDITOR_HIDDEN_EXPORTED",
        `“${l.name}”在编辑器隐藏但仍包含在导出中；检查按输出显隐进行，可打开眼睛查看。`,
      );
  const svg = document.createElementNS(ns, "svg");
  svg.setAttribute("width", String(device.screenWidth));
  svg.setAttribute("height", String(device.screenHeight));
  svg.setAttribute("viewBox", "0 0 454 454");
  Object.assign(svg.style, {
    position: "fixed",
    left: "-10000px",
    top: "0",
    visibility: "hidden",
    pointerEvents: "none",
  });
  document.body.append(svg);
  try {
    const ctx = document.createElement("canvas").getContext("2d");
    if (!ctx) throw Error("浏览器无法测量实际字形，未通过可读性检查");
    const localFingerprints = new Map(
      (p.localFonts || []).map((f) => [f.id, contextIdentity(f.data)]),
    );
    const measureText = (
      l: Layer,
      text: string,
      aod: boolean,
      alphabetic = false,
    ): Measured => {
      if (!text.trim()) {
        const box = { x: l.x, y: l.y, w: 0, h: 0 };
        return { box, points: corners(box), baseline: l.y + l.h / 2 };
      }
      if (l.bitmapFontId) {
        const font = p.bitmapFonts?.find((f) => f.id === l.bitmapFontId);
        if (!font) throw Error("无法测量位图字体，请检查资源");
        const info = bitmapFontInfo(font);
        if (bitmapGlyphMissing(info, text).length)
          throw Error("位图字体缺少当前检查字形，不能作为通过");
        const layout = bitmapTextLayout(
            info,
            text,
            Math.trunc(l.x * scale),
            Math.trunc(l.y * scale),
            Math.trunc(l.w * scale),
            Math.trunc(l.h * scale),
            l.textAlign,
            l,
          ),
          b = layout.inkBounds,
          box = b
            ? {
                x: b.x / scale,
                y: b.y / scale,
                w: (b.right - b.x) / scale,
                h: (b.bottom - b.y) / scale,
              }
            : { x: l.x, y: l.y, w: 0, h: 0 };
        return {
          box,
          points: corners(box).map(([x, y]) =>
            rotatePoint(x, y, l.x + l.w / 2, l.y + l.h / 2, l.rotation),
          ),
          baseline: layout.baseline / scale,
        };
      }
      const size = aod ? l.aodSize || l.size : l.size,
        family = fontFamily(l),
        weight =
          l.customFont || l.garminFont?.startsWith("chalk")
            ? 400
            : l.fontWeight || (l.kind === "time" ? 600 : 400),
        spacing =
          !l.customFont &&
          !l.garminFont?.startsWith("chalk") &&
          l.kind === "time"
            ? -4
            : 0;
      const key = JSON.stringify([
        family,
        l.customFont?.file,
        localFingerprints.get(l.customFont?.id || ""),
        size,
        weight,
        spacing,
        l.w,
        l.h,
        l.textAlign,
        alphabetic,
        text,
        scale,
      ]);
      let cached = cache.get(key);
      if (!cached) {
        const node = document.createElementNS(ns, "text");
        node.setAttribute(
          "x",
          String(
            l.textAlign === "left"
              ? 0
              : l.textAlign === "right"
                ? l.w
                : l.w / 2,
          ),
        );
        node.setAttribute("y", String(alphabetic ? l.h : l.h / 2));
        node.setAttribute(
          "dominant-baseline",
          alphabetic ? "alphabetic" : "central",
        );
        node.setAttribute(
          "text-anchor",
          l.textAlign === "left"
            ? "start"
            : l.textAlign === "right"
              ? "end"
              : "middle",
        );
        node.setAttribute("font-family", family);
        node.setAttribute("font-size", String(size));
        node.setAttribute("font-weight", String(weight));
        node.setAttribute("letter-spacing", String(spacing));
        node.textContent = text;
        svg.append(node);
        const start = node.getStartPositionOfChar(0);
        // SVG reports the requested dominant baseline in getStartPositionOfChar,
        // not necessarily the alphabetic baseline expected by Canvas ink metrics.
        // Measure its translation with the same node/font/text, avoiding guessed
        // font ascents (chalk and device fonts have very different central shifts).
        let baseline = start.y;
        if (!alphabetic) {
          const centralTop = node.getBBox().y;
          node.setAttribute("dominant-baseline", "alphabetic");
          baseline += centralTop - node.getBBox().y;
        }
        ctx.font = `${weight} ${size}px ${family}`;
        ctx.textAlign = "left";
        ctx.textBaseline = "alphabetic";
        let bounds: Box;
        if (typeof (ctx as any).letterSpacing === "string") {
          ctx.letterSpacing = spacing + "px";
          const m = ctx.measureText(text);
          bounds = {
            x: start.x - m.actualBoundingBoxLeft,
            y: baseline - m.actualBoundingBoxAscent,
            w: m.actualBoundingBoxLeft + m.actualBoundingBoxRight,
            h: m.actualBoundingBoxAscent + m.actualBoundingBoxDescent,
          };
        } else {
          let offset = 0;
          const boxes = Array.from(text).map((char) => {
            const at = node.getStartPositionOfChar(offset),
              m = ctx.measureText(char);
            offset += char.length;
            return {
              x: at.x - m.actualBoundingBoxLeft,
              y: at.y - m.actualBoundingBoxAscent,
              right: at.x + m.actualBoundingBoxRight,
              bottom: at.y + m.actualBoundingBoxDescent,
            };
          });
          const x = Math.min(...boxes.map((b) => b.x)),
            y = Math.min(...boxes.map((b) => b.y));
          bounds = {
            x,
            y,
            w: Math.max(...boxes.map((b) => b.right)) - x,
            h: Math.max(...boxes.map((b) => b.bottom)) - y,
          };
        }
        if (!Object.values(bounds).every(Number.isFinite))
          throw Error("字体墨迹测量失败，未通过检查");
        cached = { box: bounds, baseline };
        node.remove();
        if (cache.size >= 1600) cache.clear();
        cache.set(key, cached);
      }
      const box = {
        ...cached.box,
        x: l.x + cached.box.x,
        y: l.y + cached.box.y,
      };
      return {
        box,
        points: corners(box).map(([x, y]) =>
          rotatePoint(x, y, l.x + l.w / 2, l.y + l.h / 2, l.rotation),
        ),
        baseline: l.y + cached.baseline,
      };
    };
    for (const l of layers.filter((l) =>
      ["wordTime", "calendar", "celestial", "moon"].includes(l.kind),
    ))
      warn(
        l,
        "SPECIAL_WIDGET_SCOPE",
        `“${l.name}”使用专用绘制布局，本检查不对其内部字形、天文或日历内容作完整碰撞声明。`,
      );
    for (const l of layers.filter(
      (l) =>
        l.exportIncluded !== false &&
        (textKinds.has(l.kind) || l.kind === "chart" || l.kind === "arcText"),
    )) {
      if (!l.bitmapFontId)
        for (const aod of [false, true])
          await document.fonts.load(
            `${aod ? l.aodSize || l.size : l.size}px ${fontFamily(l)}`,
          );
      if (l.kind === "arcText")
        warn(
          l,
          "ARC_TEXT_SCOPE",
          "弧形文字仍需逐字核对圆周和遮挡；本检查不对其逐字碰撞作通过声明。",
        );
      if (l.kind === "chart")
        warn(
          l,
          "CHART_SCOPE",
          "图表内部按当前演示点检查标题/坐标/标签；与外部控件的逐字遮挡、真实历史及全部极值仍须核对。",
        );
    }
    const scenarios = readabilityCases(
      preview,
      layers.filter((l) => l.kind === "metric").map((l) => l.source),
    ).filter((c) => !options.scenarios || options.scenarios.includes(c.id));
    for (const scenario of scenarios)
      for (const aod of [false, true]) {
        const visible = layers.flatMap((l, index) =>
          l.exportIncluded !== false &&
          (aod ? l.aod : l.activeVisible !== false) &&
          conditionVisible(l.visibility, metricValues(scenario.preview), aod)
            ? [{ l, index }]
            : [],
        );
        const entries = visible
          .filter(({ l }) => textKinds.has(l.kind))
          .map(({ l, index }) => {
            const text =
                scenario.id === "long" && l.kind === "metric" && l.readoutSample
                  ? readoutCheckText(l)
                  : (l.kind === "metric" && l.metricDecoration !== false
                      ? metricDecorations[l.source] || ""
                      : "") +
                    reading(
                      l,
                      aod
                        ? { ...scenario.preview, seconds: 0 }
                        : scenario.preview,
                    ),
              m = measureText(l, text, aod);
            if (!text.trim()) return { l, index, text, ...m };
            if (scenario.id === "current" && !owner.has(l.id) && !l.rotation) {
              baselines[l.id] ??= {};
              baselines[l.id][aod ? "aod" : "active"] = m.baseline;
            }
            if (m.box.w > l.w + 2)
              addError(
                l,
                index,
                "TEXT_OVERFLOW",
                `文字“${l.name}”预览宽度约${Math.ceil(m.box.w)}，超过图层宽度${l.w}（含单位/后缀）；请增宽区域或减小字号`,
                scenario.id,
                aod,
              );
            if (m.box.h > l.h + 2)
              addError(
                l,
                index,
                "TEXT_HEIGHT_OVERFLOW",
                `文字“${l.name}”实际字形高度超过文字框；请增加高度或减小字号`,
                scenario.id,
                aod,
              );
            if (m.points.some(([x, y]) => Math.hypot(x - 227, y - 227) > 227.5))
              addError(
                l,
                index,
                "TEXT_CIRCLE_OVERFLOW",
                `文字“${l.name}”字形越出圆屏，请调整完整信息区`,
                scenario.id,
                aod,
              );
            const pixels = (aod ? l.aodSize || l.size : l.size) * scale;
            if (pixels < (l.kind === "text" ? 11 : 14))
              warn(
                l,
                "SMALL_TEXT",
                `“${l.name}”约${pixels.toFixed(1)}物理像素，请在目标实际像素核对清晰度。`,
                scenario.id,
                aod,
              );
            if (l.opacity === 0 && l.kind !== "text")
              addError(
                l,
                index,
                "INVISIBLE_REQUIRED",
                `关键读数“${l.name}”完全透明，不能视为已显示`,
                scenario.id,
                aod,
                "opacity",
              );
            let background = aod ? "#000000" : p.backgroundColor || "#000000",
              unknown = !aod && !!options.backgroundUnknown;
            for (const earlier of visible.filter((e) => e.index < index)) {
              if (
                earlier.l.kind === "image" &&
                overlaps(
                  m.points,
                  corners({
                    x: earlier.l.x,
                    y: earlier.l.y,
                    w: earlier.l.w,
                    h: earlier.l.h,
                  }),
                  0.01,
                )
              )
                unknown = true;
              else if (
                (earlier.l.opacity ?? 1) >= 0.99 &&
                containsShape(earlier.l, m.points)
              ) {
                background = aod
                  ? earlier.l.aodColor || "#777777"
                  : earlier.l.color;
                unknown = false;
              } else if (
                ["rect", "circle", "polygon"].includes(earlier.l.kind) &&
                earlier.l.fillEnabled !== false &&
                (earlier.l.opacity ?? 1) > 0 &&
                overlaps(
                  m.points,
                  corners({
                    x: earlier.l.x,
                    y: earlier.l.y,
                    w: earlier.l.w,
                    h: earlier.l.h,
                  }),
                  0.01,
                )
              )
                unknown = true;
            }
            const color = aod
                ? l.aodColor || "#777777"
                : ink(l, scenario.preview),
              ratio = contrast(color, background, l.opacity ?? 1);
            if (unknown)
              warn(
                l,
                "IMAGE_CONTRAST_SCOPE",
                "文字下方存在图片、纹理或部分覆盖图形，纯色对比度不足以证明可读性。",
                scenario.id,
                aod,
              );
            else if (ratio < 1.02 && l.kind !== "text")
              addError(
                l,
                index,
                "INVISIBLE_REQUIRED",
                `关键读数“${l.name}”与已知底色几乎相同，不能视为可读`,
                scenario.id,
                aod,
                "color",
              );
            else if (ratio < 3)
              warn(
                l,
                "LOW_CONTRAST",
                `“${l.name}”对已知底色的估算对比度约${ratio.toFixed(2)}，请检查颜色与实际屏幕。`,
                scenario.id,
                aod,
              );
            for (const later of visible.filter((e) => e.index > index)) {
              if (
                (later.l.opacity ?? 1) >= 0.99 &&
                containsShape(later.l, m.points)
              )
                addError(
                  l,
                  index,
                  "CONTENT_OCCLUDED",
                  `文字“${l.name}”被后绘制的实心“${later.l.name}”完整遮挡`,
                  scenario.id,
                  aod,
                );
              else if (
                later.l.kind === "image" &&
                overlaps(
                  m.points,
                  corners({
                    x: later.l.x,
                    y: later.l.y,
                    w: later.l.w,
                    h: later.l.h,
                  }),
                  0.25,
                )
              )
                warn(
                  l,
                  "IMAGE_OCCLUSION",
                  "后绘制图片与文字范围相交；透明像素与真实遮挡需人工核对。",
                  scenario.id,
                  aod,
                );
              else if (
                ["rect", "circle", "polygon"].includes(later.l.kind) &&
                later.l.fillEnabled !== false &&
                (later.l.opacity ?? 1) > 0 &&
                overlaps(
                  m.points,
                  corners({
                    x: later.l.x,
                    y: later.l.y,
                    w: later.l.w,
                    h: later.l.h,
                  }),
                  0.15,
                )
              )
                warn(
                  l,
                  "PARTIAL_SHAPE_OCCLUSION",
                  `后绘制图形“${later.l.name}”与文字部分相交，请确认是否遮挡读数。`,
                  scenario.id,
                  aod,
                );
            }
            return { l, index, text, ...m };
          })
          .filter((e) => e.text.trim() && e.box.w > 0 && e.box.h > 0);
        for (let i = 0; i < entries.length; i++)
          for (let j = i + 1; j < entries.length; j++) {
            const a = entries[i],
              b = entries[j];
            if (!overlaps(a.points, b.points)) continue;
            if (a.l.kind === "text" && b.l.kind === "text") {
              warn(
                a.l,
                "STATIC_TEXT_COLLISION",
                `静态文字“${a.l.name}”与“${b.l.name}”相交，请确认是否为有意的装饰叠放。`,
                scenario.id,
                aod,
              );
              continue;
            }
            for (const [one, other] of [
              [a, b],
              [b, a],
            ])
              addError(
                one.l,
                one.index,
                "TEXT_COLLISION",
                `文字“${one.l.name}”与“${other.l.name}”重叠；按同一读数状态调整位置或间距`,
                scenario.id,
                aod,
              );
          }
        if (!aod) {
          const clocks = entries.filter(
              (e) => e.l.kind === "time" && e.l.timePart !== "seconds",
            ),
            data = entries.filter((e) => e.l.kind === "metric");
          if (
            clocks.length &&
            data.length &&
            Math.max(...clocks.map((e) => e.l.size)) <
              Math.max(...data.map((e) => e.l.size))
          )
            warn(
              clocks[0].l,
              "TIME_HIERARCHY",
              "主要时间小于部分数据字号，请检查时间的视觉优先级。",
              scenario.id,
              aod,
            );
        }
        for (const { l, index } of visible.filter(
          (e) => e.l.kind === "chart",
        )) {
          const points = previewChart(
              l,
              scenario.preview.calendarDate || "2026-11-23",
              scenario.preview.missing ? "missing" : scenario.preview.chartCase,
              scenario.preview.time,
              scenario.preview.utcOffsetMinutes ?? 0,
            ),
            q = chartLayout(l, points, aod),
            c = q.c,
            lineY = q.top + q.h;
          const labels: {
            text: string;
            x: number;
            y: number;
            align: "left" | "center" | "right";
          }[] = [];
          if (c.showTitle)
            labels.push({
              text: c.title || chartTitle[l.source],
              x: c.showIcon ? 24 : 4,
              y: q.size + 1,
              align: "left",
            });
          if (c.showAxes) {
            labels.push(
              {
                text: chartNumber(q.max, l.source, c),
                x: q.left - 3,
                y: q.top + q.size,
                align: "right",
              },
              {
                text: chartNumber(q.min, l.source, c),
                x: q.left - 3,
                y: lineY,
                align: "right",
              },
            );
          }
          points.forEach((point, i) => {
            const x = q.left + (i + 0.5) * q.cell;
            if (c.showLabels)
              labels.push({
                text: point.label,
                x,
                y: lineY + q.size + 5,
                align: "center",
              });
            if (c.showValues && !aod)
              labels.push({
                text: chartNumber(point.value, l.source, c),
                x,
                y: Math.max(
                  q.header + q.size,
                  lineY -
                    (point.value === null ? 0 : q.ratio(point.value) * q.h) -
                    3,
                ),
                align: "center",
              });
          });
          if (c.summary !== "none" || c.showCoverage) {
            const covered = points.filter((p) => p.value !== null).length;
            labels.push({
              text:
                (c.summary !== "none"
                  ? chartNumber(chartSummary(points, c.summary), l.source, c)
                  : "") +
                (c.summary !== "none" && c.showCoverage ? "  |  " : "") +
                (c.showCoverage
                  ? `${covered}/${points.length}` +
                    (c.unit === "hour"
                      ? ` S:${points.reduce((sum, p) => sum + (p.samples || 0), 0)}`
                      : "")
                  : ""),
              x: l.w / 2,
              y: l.h - 3,
              align: "center",
            });
          }
          const measured = labels
            .filter((t) => t.text)
            .map((t) => {
              const temp = {
                ...l,
                x: l.x + t.x,
                y: l.y + t.y,
                w: 0,
                h: 0,
                size: q.size,
                aodSize: q.size,
                textAlign: t.align,
                fontWeight: 400 as const,
                rotation: 0,
                bitmapFontId: undefined,
              };
              const m = measureText(temp, t.text, aod, true);
              return { text: t.text, ...m };
            });
          if (
            measured.some(
              (m) =>
                m.box.x < l.x - 1 ||
                m.box.y < l.y - 1 ||
                m.box.x + m.box.w > l.x + l.w + 1 ||
                m.box.y + m.box.h > l.y + l.h + 1,
            )
          )
            addError(
              l,
              index,
              "CHART_TEXT_OVERFLOW",
              `图表“${l.name}”标题、轴或标签超出裁切范围`,
              scenario.id,
              aod,
              "chart",
            );
          if (
            measured.some((m, i) =>
              measured
                .slice(i + 1)
                .some((other) => overlaps(m.points, other.points, 0.2)),
            )
          )
            addError(
              l,
              index,
              "CHART_TEXT_COLLISION",
              `图表“${l.name}”内部文字相交，请调整标签、字号或尺寸`,
              scenario.id,
              aod,
              "chart",
            );
        }
      }
    return {
      version: READABILITY_VERSION,
      errors,
      warnings,
      cases: scenarios,
      baselines,
      coverage: [
        "当前/零/缺失/长值/负值/宽数字样例，亮屏与AOD分别检查；编辑器眼睛隐藏不代表不导出",
        "普通及旋转文字使用同字体墨迹边界与SVG定位；位图使用真实图集布局",
        "条件显隐按同一读数状态计算，绘制顺序用于凸轮廓的完整实心遮挡检查；凹轮廓只提示风险",
        "图表检查演示标题/轴/标签；弧形文字及图片透明度不作完整碰撞保证",
        "长值是有界压力样例，不证明所有实际取值、Garmin原生字体或真机户外可读性",
      ],
    };
  } finally {
    svg.remove();
  }
}
