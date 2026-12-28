import {
  layer,
  metrics,
  project,
  validateProject,
  type Layer,
} from "../domain";
import { approvedDesignIcons } from "../aiDesign";
import { fontFamily } from "../customFonts";
import { libraryFonts, fontPatch } from "../fontLibrary";
import { meterSources, meterDefaultGoal } from "../meters";
import { chartSources } from "../charts";
import { validMetricValue, metricDisplayUnits } from "../metricFormat";
import { sourceAdapters } from "../sourceAdapters";
import { reading, type Preview } from "../previewData";
import { generationDevice, devices } from "../devices";
import { crossesScreen } from "../bounds";
import { designLayoutIssues } from "../designLayout";
import { extract, outerArc } from "./photo";
export type Device = (typeof devices)[number];
export const modes = {
  exact: "精准还原",
  controls: "全控件",
  mixed: "混合还原",
  style: "风格借鉴",
};
export type Mode = keyof typeof modes;
export const types = {
  time: "时间",
  hand: "指针",
  date: "日期",
  metric: "数据",
  ring: "圆环",
  meter: "进度条",
  chart: "图表",
  moon: "月相",
  text: "文字",
  icon: "图标",
  rect: "矩形",
  circle: "圆形",
  line: "线段",
  art: "装饰切片",
};
type Kind = keyof typeof types;
const rings = ["static", "battery", "steps", "seconds", "heartRate"];
export function bindings(kind: Kind) {
  switch (kind) {
    case "metric":
      return Object.keys(metrics);
    case "ring":
      return rings;
    case "meter":
      return meterSources;
    case "chart":
      return chartSources;
    case "time":
      return ["full", "hours", "minutes", "seconds"];
    case "hand":
      return ["hour", "minute", "second"];
    case "icon":
      return approvedDesignIcons.map((i) => i.name);
    default:
      return [];
  }
}
export const bindingNames: Record<string, string> = {
  ...metrics,
  static: "固定圆弧",
  full: "时分",
  hours: "小时",
  minutes: "分钟",
  hour: "时针",
  minute: "分针",
  second: "秒针",
};
export type Item = {
  kind: Kind;
  name: string;
  box: number[];
  color: string;
  source: string;
  text: string;
  unit: string;
  size: number;
  sample?: number;
  confidence: number;
  goal: number;
  start: number;
  end: number;
  stroke: number;
  count: number;
  radius: number;
  weight: 400 | 600 | 700;
  font: string;
  style: string;
  skip: boolean;
  cut?: number[];
};
export type Analysis = {
  background: string;
  time: string;
  seconds: number;
  date: string;
  items: Item[];
  notes: string;
};
export function copyContext(
  d: Device,
  mode: Mode,
  colors: string[],
  instruction: string,
  current?: Analysis,
) {
  return {
    protocol: "gfc-facecopy-1",
    device: generationDevice({ target: d.id, deviceSize: d.size }),
    instruction,
    colors,
    policy: {
      exact:
        "Preserve exact geometry, lettering hierarchy and palette. Approximate decoration using shapes.",
      controls:
        "Rebuild using only editable primitives. Simplify complex artwork.",
      mixed:
        "Keep precise layout. Use art only for small standalone static motifs without readings.",
      style:
        "Use inspired colors and layout, arrange a new design with the same dynamic information.",
    }[mode],
    ...(current
      ? {
          task: "Compare image 1 to the last image (current render). Only return visual adjustments by zero-based index. Never change bindings, add or drop items. Return JSON {changes:[{index,box?,size?,color?,stroke?}]} or {changes:[]}.",
          current: current.items.map(({ cut, skip, ...item }, index) => ({
            ...item,
            index,
            skip,
          })),
        }
      : {
          task: "Image 1 is the target face, other images show related states for disambiguation only. Return one JSON object with top-level keys background,time,seconds,date,notes,items (NO result wrapper). Use the actual digits for time in 24-hour format, never a format placeholder. Include a numeric sample on each metric for preview. distance/steps/calories are TODAY totals only, battery is WATCH charge, temperature is air temperature only. Keep body battery, weekly distance, last run, average pace, VO2max and feels-like as unknown. Use ring for arcs and ticks, never art for a large area. For two-color time use two separate time items hours and minutes and a text colon, otherwise use just full. Never duplicate the same clock. Use only specified font IDs or omit. Omit any decoration touching a data reading if you cannot represent it with shapes. Order back to front. Never include casing, promotional words or arrows. Identify every visible reading, maintain spacing. Only repeat a source when visibly repeated. Never bind an elapsed time or duration to the seconds of the clock. Use time full or hours + minutes (colon as text) or both hour and minute hands. Do not turn dynamic readings into static text. Any uncertain or unsupported source: use unknown, meaningful Chinese name and low confidence. Use exact source keys. Notes in Chinese about omitted details and possible variations.",
          exampleOnly: {
            background: "#000000",
            time: "09:41",
            seconds: 0,
            date: "visible date",
            notes: "",
            items: [
              {
                kind: "time",
                name: "时间",
                source: "full",
                box: [240, 390, 520, 200],
                color: "#FFFFFF",
                confidence: 0.99,
              },
            ],
          },
          geometry:
            "Normalized 1000x1000 square. box=[left,top,width,height] covering visible ink, not corners. 0..1000. Never overlap text. Optional size (font em), stroke and radius also in 1000-grid units. Hand box is full rotation square centered on pivot. Use the full bounding square of the entire circle for every ring, even a partial arc. Ring start/end in clockwise degrees from 12; e.g. -120,120. count for segmented ring or meter. goal for progress.",
          kinds: Object.entries(types)
            .filter(([k]) => k !== "art" || mode === "mixed")
            .map(([kind, label]) => ({
              kind,
              label,
              sources: bindings(kind as Kind),
            })),
          properties:
            "1 to 80 items. kind,name,box,color (#RRGGBB),confidence (0..1) required, source required for kinds with sources. icon must use the exact Chinese source string in the list. Use a small art crop instead for unique static icons if art is allowed. Include sample numeric value for data, unit (only if printed, empty string if not printed; use HH:mm sample for sunrise and sunset), text (static text only), weight (400/600/700), font from list, style (line/bar for chart, outline for shapes, zh/weekdayDay/monthDayWeek for date). art <= 12% square per crop, no overlapping dynamic text. No image bytes, links, code or markup.",
          fonts: libraryFonts.map((f) => f.id),
        }),
  };
}
function bounded(x: unknown, min: number, max: number, fallback: number) {
  return typeof x === "number" && Number.isFinite(x)
    ? Math.max(min, Math.min(max, x))
    : fallback;
}
function str(x: unknown, n = 60) {
  return typeof x === "string" ? x.trim().slice(0, n) : "";
}
function color(x: unknown) {
  return typeof x === "string" && /^#[a-f0-9]{6}$/i.test(x) ? x : "#ffffff";
}
function box(x: unknown) {
  if (
    !Array.isArray(x) ||
    x.length !== 4 ||
    !x.every(Number.isFinite) ||
    x[0] < 0 ||
    x[1] < 0 ||
    x[2] <= 0 ||
    x[3] <= 0 ||
    x[0] + x[2] > 1001 ||
    x[1] + x[3] > 1001
  )
    throw Error("坐标须为 0–1000 范围内的左、上、宽、高");
  return x.map((v) => Math.min(1000, v));
}
function json(raw: string) {
  if (raw.length > 150000) throw Error("识别内容过长");
  try {
    return JSON.parse(
      raw
        .trim()
        .replace(/^\x60{3}(?:json)?\s*/i, "")
        .replace(/\x60{3}$/, ""),
    );
  } catch {
    throw Error("模型没有返回完整的 FaceCopy JSON，请检查模型和输出长度");
  }
}
export function parseCopy(
  raw: string,
  mode: Mode,
  photo?: HTMLCanvasElement,
): Analysis {
  const decoded = json(raw);
  const data = decoded?.items
    ? decoded
    : (decoded?.result ?? decoded?.exampleOnly ?? decoded);
  if (
    !Array.isArray(data?.items) ||
    !data.items.length ||
    data.items.length > 80
  )
    throw Error("请返回 1–80 个独立控件");
  let area = 0;
  const notices: string[] = [];
  const items: Item[] = [];
  for (const [i, v] of data.items.entries()) {
    try {
      const k = v?.kind as Kind;
      if (typeof k !== "string" || !Object.hasOwn(types, k))
        throw Error("无法识别第 " + (i + 1) + " 个控件类型");
      const b = box(v.box);
      if (
        k === "art" &&
        (mode !== "mixed" ||
          b[2] * b[3] > 120000 ||
          area + b[2] * b[3] > 350000)
      )
        throw Error("仅混合还原允许局部装饰，不能把整张表盘当作素材");
      let source = str(v.source) || (k === "time" ? "full" : "");
      if (
        (["distance", "calories", "steps"].includes(source) &&
          /上次|本周|本月|上周|上月|昨日|昨天|最近一次|weekly|last run|this week|yesterday/i.test(
            str(v.name),
          )) ||
        (source === "battery" && /身体|体能|body/i.test(str(v.name))) ||
        (source === "temperature" && /体感|feels/i.test(str(v.name)))
      )
        source = "unknown";
      if (k === "art") area += b[2] * b[3];
      if (k === "metric" && source === "unknown") {
        const exact: Record<string, string> = {
          恢复时间: "recoveryHours",
          日出时间: "sunrise",
          日落时间: "sunset",
          血氧饱和度: "oxygenSaturation",
          降雨概率: "precipitationChance",
        };
        if (Object.hasOwn(exact, str(v.name))) source = exact[str(v.name)];
      }
      let sample =
        typeof v.sample === "number" && Number.isFinite(v.sample)
          ? v.sample
          : undefined;
      if (
        source === "temperature" &&
        sample !== undefined &&
        /F/i.test(str(v.unit))
      )
        sample = Math.round(((sample - 32) * 5) / 9);
      if (["sunrise", "sunset"].includes(source)) {
        const stamp = String(v.sample ?? "").match(
          /^([01]?\d|2[0-3]):?([0-5]\d)$/,
        );
        if (stamp) sample = Number(stamp[1]) * 3600 + Number(stamp[2]) * 60;
      }
      items.push({
        kind: k,
        name: str(v.name) || types[k],
        box: b,
        color: color(v.color),
        source,
        text: str(v.text, 80),
        unit: str(v.unit, 10),
        size: bounded(v.size, 0, 440, 0),
        sample,
        confidence: bounded(v.confidence, 0, 1, 0),
        goal: bounded(v.goal, 0, 1000000, 0),
        start: bounded(v.start, -360, 360, 0),
        end: bounded(v.end, -360, 360, 360),
        stroke: bounded(v.stroke, 1, 70, 5),
        count:
          k === "ring" && Number(v.count) < 4
            ? 0
            : Math.round(bounded(v.count, 0, 180, 0)),
        radius: bounded(v.radius, 0, 500, 0),
        weight:
          v.weight === 700 || v.weight === 600 || v.weight === 400
            ? v.weight
            : k === "time"
              ? 600
              : 400,
        font: str(v.font),
        style: str(v.style),
        skip: false,
        ...(k === "art" ? { cut: b } : {}),
      });
    } catch (e) {
      notices.push("跳过第 " + (i + 1) + " 层：" + (e as Error).message);
    }
  }
  if (!items.length) throw Error(notices[0] || "未能识别控件");
  if (photo && mode !== "style") {
    const fragments = items.filter(
      (i) =>
        i.kind === "ring" &&
        i.source === "static" &&
        !i.count &&
        i.box[2] < 470 &&
        i.box[3] < 470 &&
        /外圈|outer/i.test(i.name),
    );
    if (fragments.length >= 2 && fragments.length <= 8) {
      for (const v of fragments) {
        const arc = outerArc(photo, v.color, v.box);
        if (arc) {
          Object.assign(v, arc);
          notices.push("按原图校准：" + v.name);
        }
      }
    }
  }
  for (const v of items) {
    if (
      v.kind === "metric" &&
      v.unit &&
      items.some(
        (t) =>
          t.kind === "text" &&
          t.text.toLowerCase() === v.unit.toLowerCase() &&
          Math.abs(t.box[0] + t.box[2] / 2 - v.box[0] - v.box[2] / 2) <
            v.box[2] &&
          Math.abs(t.box[1] + t.box[3] / 2 - v.box[1] - v.box[3] / 2) <
            v.box[3] * 1.7,
      )
    )
      v.unit = "";
  }
  const clock = items.find((v) => v.kind === "time" && v.source === "full");
  if (clock) {
    const parts = items.filter(
      (v) =>
        v.kind === "time" &&
        ["hours", "minutes"].includes(v.source) &&
        Math.abs(v.box[1] + v.box[3] / 2 - clock.box[1] - clock.box[3] / 2) <
          clock.box[3] / 2 &&
        v.box[0] + v.box[2] / 2 >= clock.box[0] &&
        v.box[0] + v.box[2] / 2 <= clock.box[0] + clock.box[2],
    );
    if (new Set(parts.map((v) => v.source)).size === 2) {
      for (const part of parts) part.skip = true;
      notices.push("时分与完整时间重复，已取消勾选重复时分。");
    }
  }
  return {
    items,
    background: color(data.background || "#000000"),
    time:
      [str(data.time), clock?.text].find(
        (t) => t && /^([01]\d|2[0-3]):[0-5]\d$/.test(t),
      ) || "09:41",
    seconds: Math.round(bounded(data.seconds, 0, 59, 0)),
    date: str(data.date, 22),
    notes: [...notices, str(data.notes, 550)].filter(Boolean).join(" "),
  };
}
export function correctCopy(raw: string, base: Analysis): Analysis {
  const decoded = json(raw);
  const changes = decoded?.changes ?? decoded?.result?.changes;
  if (!Array.isArray(changes) || changes.length > base.items.length)
    throw Error("校正结果不符合格式");
  const next = structuredClone(base),
    used = new Set<number>();
  for (const p of changes) {
    if (
      !p ||
      !Number.isInteger(p.index) ||
      !next.items[p.index] ||
      used.has(p.index) ||
      Object.keys(p).some(
        (k) => !["index", "box", "color", "stroke", "size"].includes(k),
      )
    )
      throw Error("校正只能修改已有控件的位置、大小及颜色");
    used.add(p.index);
    const v = next.items[p.index];
    if (p.box !== undefined) v.box = box(p.box);
    if (p.color !== undefined && color(p.color) === p.color) v.color = p.color;
    v.size = bounded(p.size, 0, 440, v.size);
    v.stroke = bounded(p.stroke, 1, 70, v.stroke);
  }
  return next;
}
// Search on the same 1000-unit dial used by the vision response. Keep drawing order intact.
export function fitReadouts(base: Analysis) {
  const next = structuredClone(base);
  const priority = ["time", "metric", "date", "text"];
  const active = next.items.filter((v) => !v.skip);
  const taken = active
    .filter((v) => v.kind === "icon" || v.kind === "art")
    .map((v) => v.box);
  const readings = active
    .filter((v) => priority.includes(v.kind))
    .sort((a, b) => priority.indexOf(a.kind) - priority.indexOf(b.kind));
  let moved = 0,
    unresolved = 0;
  for (const item of readings) {
    const [x, y, w, h] = item.box;
    let best: number[] | undefined;
    let cost = Infinity;
    for (const scale of [1, 0.92, 0.84]) {
      const width = w * scale,
        height = h * scale;
      const penalty = (1 - scale) * 130;
      for (
        let radius = 0;
        radius <= 80 && radius + penalty < cost;
        radius += 4
      ) {
        for (let i = 0; i < (radius ? 16 : 1); i++) {
          const angle = (i * Math.PI) / 8;
          const left = x + (w - width) / 2 + radius * Math.cos(angle);
          const top = y + (h - height) / 2 + radius * Math.sin(angle);
          if (
            Math.hypot(
              Math.abs(left + width / 2 - 500) + width / 2,
              Math.abs(top + height / 2 - 500) + height / 2,
            ) > 492
          )
            continue;
          if (
            taken.some(
              ([a, b, c, d]) =>
                left < a + c + 3 &&
                left + width + 3 > a &&
                top < b + d + 3 &&
                top + height + 3 > b,
            )
          )
            continue;
          best = [left, top, width, height];
          cost = radius + penalty;
          break;
        }
      }
    }
    if (!best) unresolved++;
    else if (cost > 0) {
      item.box = best;
      moved++;
    }
    taken.push(item.box);
  }
  return { next, moved, unresolved };
}
export function buildCopy(
  a: Analysis,
  d: Device,
  name: string,
  c: HTMLCanvasElement,
) {
  const p = project(name.trim() || "FaceCopy", true);
  p.target = d.id;
  p.deviceSize = d.size;
  p.backgroundColor = a.background;
  const values: Record<string, number> = {};
  for (const v of a.items)
    if (
      !v.skip &&
      v.sample !== undefined &&
      ["metric", "meter", "ring"].includes(v.kind) &&
      Object.hasOwn(metrics, v.source) &&
      validMetricValue(v.source, v.sample)
    )
      values[v.source] = v.sample;
  if (values.seconds !== undefined) values.seconds = Math.floor(values.seconds);
  const preview: Preview = {
    time: a.time,
    seconds: values.seconds ?? a.seconds,
    date: a.date || "MON 23",
    battery: values.battery ?? 78,
    heartRate: values.heartRate ?? 72,
    steps: values.steps ?? 8642,
    values,
  };
  const errors: string[] = [],
    warnings: string[] = [];
  const ctx = document.createElement("canvas").getContext("2d")!;
  const layers: Layer[] = [];
  for (const v of a.items) {
    if (v.skip) continue;
    const k = v.kind,
      s = v.source,
      options = bindings(k);
    if (options.length && !options.includes(s)) {
      errors.push(v.name + " 需要选择绑定或跳过");
      continue;
    }
    if (k === "text" && !v.text) {
      errors.push(v.name + " 缺少文字");
      continue;
    }
    const l = layer(k === "art" || k === "icon" ? "image" : k);
    const [x, y, w, h] = v.box.map((n) => n * 0.454);
    Object.assign(l, {
      name: v.name,
      x,
      y,
      w,
      h,
      color: v.color,
      threshold: false,
      metricDecoration: false,
      strokeWidth: Math.max(1, v.stroke * 0.454),
      exportIncluded: true,
    });
    if (k === "time") {
      l.timePart = s as Layer["timePart"];
      l.aod = s !== "seconds";
    }
    if (k === "hand") {
      l.handType = s as Layer["handType"];
      l.handReach = 0.94;
      l.aod = s !== "second";
    }
    if (k === "date") {
      l.dateLocale = v.style === "zh" ? "zh" : "en";
      if (v.style === "weekdayDay" || v.style === "monthDayWeek")
        l.dateFormat = v.style;
    }
    if (k === "text") l.text = v.text;
    if (k === "metric") {
      l.source = s;
      l.unit = v.unit
        ? metricDisplayUnits[s] ||
          (["sunrise", "sunset", "moonIllumination"].includes(s)
            ? ""
            : sourceAdapters[s]?.unit) ||
          ""
        : "";
      if (s === "distance")
        l.precision =
          v.sample !== undefined && Number.isInteger(v.sample * 10) ? 1 : 2;
      if (v.unit && v.unit !== "auto" && v.unit !== l.unit)
        warnings.push(v.name + " 使用系统单位 " + (l.unit || "无"));
      if (
        ["uvIndex", "temperature"].includes(s) &&
        v.sample !== undefined &&
        !Number.isInteger(v.sample)
      )
        l.precision = 1;
      if (s !== "seconds") l.groupThousands = false;
    }
    if (k === "meter") {
      l.source = s;
      l.meterGoal = v.goal >= 1 ? v.goal : meterDefaultGoal(s);
      l.meterContinuous = !v.count;
      l.meterCount = v.count ? bounded(v.count, 4, 32, 16) : 1;
    }
    if (k === "chart") {
      l.source = s;
      l.chart = {
        ...l.chart!,
        style: v.style === "line" ? "line" : "bar",
        unit: s === "heartRate" ? "hour" : "day",
        showTitle: false,
        showIcon: false,
        showLabels: false,
        showCoverage: false,
        summary: "none",
      };
    }
    if (k === "ring") {
      l.ringSource = s as Layer["ringSource"];
      l.ringStyle = v.count ? "ticks" : "continuous";
      l.ringTicks = Math.max(4, v.count || 60);
      l.ringWidth = l.strokeWidth;
      l.ringCap = "round";
      l.ringStart = v.start;
      l.ringEnd = bounded(v.end, v.start - 360, v.start + 360, 360);
      if (v.goal > 0) l.ringGoal = v.goal;
    }
    if (k === "icon") {
      l.libraryIcon = {
        id: approvedDesignIcons.find((i) => i.name === s)!.id,
        recolor: true,
        strokeWidth: 2,
      };
      l.imageFullColor = false;
    }
    if (k === "art") {
      const [x, y, w, h] = v.cut!;
      const covers = a.items.some(
        (o) =>
          !o.skip &&
          ["metric", "time", "date", "chart", "meter"].includes(o.kind) &&
          o.box[0] < x + w &&
          o.box[0] + o.box[2] > x &&
          o.box[1] < y + h &&
          o.box[1] + o.box[3] > y,
      );
      if (covers) {
        errors.push(v.name + " 切片可能包含动态数据，请跳过该切片");
        continue;
      }
      l.image = extract(c, v.cut!);
      l.imageFullColor = true;
      l.assetId = "copy_" + l.id.replaceAll("-", "");
    }
    if (k === "rect" || k === "circle") {
      l.cornerRadius = v.radius * 0.454;
      l.fillEnabled = v.style !== "outline";
      l.strokeEnabled = !l.fillEnabled;
    }
    if (["time", "metric", "text", "date"].includes(k)) {
      l.fontWeight = v.weight;
      l.textAlign = "center";
      const text = reading(l, preview);
      if (/[\u4e00-\u9fff]/.test(text)) Object.assign(l, fontPatch("chalkHan"));
      else if (/°/.test(text)) Object.assign(l, fontPatch("sonar_label_font"));
      else if (libraryFonts.some((f) => f.id === v.font))
        Object.assign(l, fontPatch(v.font));

      const custom = l.customFont || l.garminFont?.startsWith("chalk");
      ctx.font = (custom ? 400 : v.weight) + " 100px " + fontFamily(l);
      // Fit the actual preview string, including units, even when a model overestimates font size.
      const tracking =
        k === "time" && !custom ? 4 * Math.max(0, text.length - 1) : 0;
      const measure = ctx.measureText(text);
      const fitWidth = ((w + tracking) * 100) / Math.max(1, measure.width);
      const fitHeight = custom
        ? Math.min(
            h * 1.65,
            (h * 100) /
              Math.max(
                1,
                measure.actualBoundingBoxAscent +
                  measure.actualBoundingBoxDescent,
              ),
          )
        : h * 1.26;
      l.size = Math.max(
        1,
        Math.floor(
          Math.min(200, fitHeight, fitWidth, v.size ? v.size * 0.454 : 200),
        ),
      );
    }
    if (["art", "rect", "line", "circle", "ring"].includes(k))
      l.allowClip = true;
    if (crossesScreen(l)) warnings.push(l.name + " 可能超出圆屏");
    if (k === "chart" && !["venu445mm", "venu441mm"].includes(d.id))
      errors.push(v.name + " 图表目前仅支持 Venu 4，请跳过或更换设备");
    layers.push(l);
  }
  p.layers = layers;
  const digital = (s: string) =>
    layers.some((l) => l.kind === "time" && l.timePart === s);
  const analog = (s: string) =>
    layers.some((l) => l.kind === "hand" && l.handType === s);
  if (
    !digital("full") &&
    !(digital("hours") && digital("minutes")) &&
    !(analog("hour") && analog("minute"))
  )
    errors.push("需要完整的时分或一对时针、分针");
  warnings.push(
    ...designLayoutIssues(layers)
      .filter((i) => i.message.startsWith("亮屏"))
      .map((i) => i.message),
  );
  const result = validateProject(p);
  return { result, preview, errors, warnings };
}
