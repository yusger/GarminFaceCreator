import {fontBytes} from "./localFonts";
import {requiredFontGlyphs} from "./fontGlyphs";
import { designBudget, parseDesign, validateDesignChoices, type DesignChoices, type DesignReference } from "./aiDesign";
import { layoutTemplates, layoutTemplate } from "./layoutTemplates";
import { layer, project, metrics, type Layer, type Project } from "./domain";
import { libraryFonts, fontPatch, missingGlyphs } from "./fontLibrary";
import { generationDevice } from "./devices";
import { designSourceUnit } from "./generationRequirements";
import { fontFamily, loadCustomFonts } from "./customFonts";
import { readoutCheckText } from "./readoutLayout";
import { measuredDesignLayout } from "./designLayout";

export const LAYOUT_INTENT_VERSION = "gfc-layout-intent-v1";
export type LayoutIntent = {
  protocol: typeof LAYOUT_INTENT_VERSION;
  composition: "balanced" | "stacked";
  palette: { background: string; primary: string; secondary: string; accent: string; aod: string };
  fonts: { clock: string; data: string };
  density: "comfortable" | "compact";
  sourceOrder: string[];
  labels: "short" | "none";
  motif: "none" | "yinYang" | "asset";
  assetReferenceId?: string;
  aodSources: string[];
  templateId?: string;
};
const compositions = ["balanced", "stacked"];
const color = { type: "string", pattern: "^#[0-9a-fA-F]{6}$" };
const textFonts = libraryFonts.map(f => f.id);
export function layoutIntentSchema(c: DesignChoices, refs: DesignReference[]) {
  return {
    $schema: "https://json-schema.org/draft/2020-12/schema", $id: "urn:gfc:layout-intent:1",
    type: "object", additionalProperties: false,
    required: ["protocol", "composition", "palette", "fonts", "density", "sourceOrder", "labels", "motif", "aodSources"],
    properties: {
      protocol: { const: LAYOUT_INTENT_VERSION }, composition: { enum: compositions },
      palette: { type: "object", additionalProperties: false, required: ["background", "primary", "secondary", "accent", "aod"], properties: Object.fromEntries(["background", "primary", "secondary", "accent", "aod"].map(k => [k, color])) },
      fonts: { type: "object", additionalProperties: false, required: ["clock", "data"], properties: { clock: { enum: textFonts }, data: { enum: textFonts } } },
      density: { enum: ["comfortable", "compact"] }, labels: { enum: ["short", "none"] }, motif: { enum: ["none", "yinYang", "asset"] },
      sourceOrder: { type: "array", uniqueItems: true, minItems: c.sources.length, maxItems: c.sources.length, items: c.sources.length ? { enum: c.sources } : false },
      aodSources: { type: "array", uniqueItems: true, maxItems: c.sources.length, items: c.sources.length ? { enum: c.sources } : false },
      templateId: { enum: layoutTemplates.filter(t => t.mode === c.style && (!t.visualKit || t.visualKit.targets.includes(c.target))).map(t => t.id) },
      assetReferenceId: refs.some(r => r.usage === "asset") ? { enum: refs.filter(r => r.usage === "asset").map(r => r.id) } : false,
    },
  };
}
export function layoutIntentPayload(c: DesignChoices, refs: DesignReference[]) {
  validateDesignChoices(c, refs);
  return {
    protocol: LAYOUT_INTENT_VERSION, choices: c, device: generationDevice(c),
    examples: {good:{protocol:LAYOUT_INTENT_VERSION,composition:"balanced",palette:{background:"#0B1B2B",primary:"#E8EDF2",secondary:"#A0B0C0",accent:"#20DBD0",aod:"#778899"},fonts:{clock:"rajdhani_bold",data:c.date && c.dateLocale==="zh"?"chalkHan":"rajdhani_light"},density:"comfortable",sourceOrder:c.sources,labels:"short",motif:"none",aodSources:[],...(c.layoutTemplateId?{templateId:c.layoutTemplateId}:{})},bad:{reason:"Coordinates/layers belong to advanced mode, and selected sources cannot be omitted",value:{layers:[],sourceOrder:[]}}},
    responseSchema: layoutIntentSchema(c, refs),
    templates: layoutTemplates.filter(t => t.mode === c.style && (!t.visualKit || t.visualKit.targets.includes(c.target))).map(t => ({ id: t.id, mode: t.mode, name: t.name, description: t.description })),
    fonts: libraryFonts.map(({ id, name, usage }) => ({ id, name, usage })),
    references: refs.map(({ id, name, usage }) => ({ id, name, usage })),
    policy: "Choose design intent only. The browser rebuilds editable clock/data groups in bounded circular information regions and measures fonts. No coordinates, layers, source code or image bytes in response. Every chosen source occurs exactly once in sourceOrder; aodSources is a subset. The chosen template is composition guidance: clock/data are reflowed, supported static rings/shapes retained. If choices.layoutTemplateId exists, templateId must match. Otherwise templateId may be omitted. Digital/analog/hybrid and seconds/date are owned by user choices, not guessed by model. References still inform style; only an asset-tagged reference can be placed as motif:asset. Native custom effects and arbitrary motifs require the explicit advanced free-coordinate mode. Yin-yang is built with standard editable shapes, not a guessed polygon. Palette and fonts are explicit; no font substitution. Chinese dates need chalkHan. Sizes are selected within bounded density ranges, with a physical minimum; impossible layouts fail with suggestions rather than drop information.",
  };
}
function record(value: unknown): value is Record<string, any> { return !!value && typeof value === "object" && !Array.isArray(value); }
function exact(value: unknown, keys: string[], required = keys) {
  if (!record(value) || Object.keys(value).some(k => !keys.includes(k)) || required.some(k => value[k] === undefined)) throw Error("布局意图字段不完整或包含未知字段");
}
export function parseLayoutIntent(raw: string, c: DesignChoices, refs: DesignReference[]): LayoutIntent {
  validateDesignChoices(c, refs);
  if (raw.length > 30000) throw Error("布局意图响应过大");
  const value = JSON.parse(raw.trim().replace(/^```(?:json)?\s*\n/, "").replace(/\n```$/, ""));
  const required = ["protocol", "composition", "palette", "fonts", "density", "sourceOrder", "labels", "motif", "aodSources"];
  exact(value, [...required, "assetReferenceId", "templateId"], required);
  exact(value.palette, ["background", "primary", "secondary", "accent", "aod"]); exact(value.fonts, ["clock", "data"]);
  if (value.protocol !== LAYOUT_INTENT_VERSION || !compositions.includes(value.composition) || !["comfortable", "compact"].includes(value.density) || !["short", "none"].includes(value.labels) || !["none", "yinYang", "asset"].includes(value.motif)) throw Error("布局意图版本、分区或样式无效");
  if (Object.values(value.palette).some(v => typeof v !== "string" || !/^#[0-9a-f]{6}$/i.test(v))) throw Error("布局配色必须为#RRGGBB");
  if (Object.values(value.fonts).some(v => !textFonts.includes(v as string))) throw Error("布局字体不在批准目录内，不能自动替换");
  if (c.date && c.dateLocale === "zh" && value.fonts.data !== "chalkHan") throw Error("中文日期请选择毛笔中文字体 chalkHan");
  for (const key of ["sourceOrder", "aodSources"]) if (!Array.isArray(value[key]) || value[key].some((s: unknown) => typeof s !== "string" || !c.sources.includes(s)) || new Set(value[key]).size !== value[key].length) throw Error("布局意图的数据源必须唯一且来自已选数据");
  if (value.sourceOrder.length !== c.sources.length) throw Error("布局意图遗漏所选数据，不能自动删除");
  if (value.templateId !== undefined) {
    const t = layoutTemplate(value.templateId);
    if (!t || t.mode !== c.style || t.visualKit && !t.visualKit.targets.includes(c.target)) throw Error("布局模板与设备或时间模式不匹配");
  }
  if (c.layoutTemplateId && value.templateId !== c.layoutTemplateId) throw Error("布局意图不得更换用户选择的模板");
  if (value.motif === "asset" ? !refs.some(r => r.id === value.assetReferenceId && r.usage === "asset") : value.assetReferenceId !== undefined) throw Error("主体图片仅能引用标为实际素材的本地参考图");
  return value as LayoutIntent;
}
const shortLabels: Record<string, string> = { heartRate: "HR", steps: "STEPS", battery: "BAT", calories: "CAL", distance: "DIST", temperature: "TEMP", altitude: "ALT", oxygenSaturation: "SPO2", recoveryHours: "REC", stress: "STRESS", sunrise: "RISE", sunset: "SET" };
export type LayoutInstantiation = { project: Project; raw: string; intent: LayoutIntent; decisions: string[] };
export async function instantiateLayoutIntent(raw: string, c: DesignChoices, refs: DesignReference[], signal?: AbortSignal): Promise<LayoutInstantiation> {
  const intent = parseLayoutIntent(raw, c, refs), d = generationDevice(c), scale = d.screenWidth / 454;
  const inset = c.layoutSafeInset ?? 12, radius = 227 - inset;
  if (!Number.isFinite(inset) || inset < 8 || inset > 28) throw Error("程序排版安全边距须为8–28设计单位");
  if (c.sources.length > 7) throw Error("程序排版当前最多7个数据项；请减少数据，或选择高级自由坐标模式");
  const p = project(c.name, true); p.target = c.target; p.deviceSize = c.deviceSize;
  const layers: any[] = [], decisions: string[] = [];
  const backgroundColor=c.backgroundPreference?.mode==="solid"?c.backgroundPreference.color:intent.palette.background;
  const snap = (v: number) => Math.round(v * scale) / scale;
  const add = (kind: Layer["kind"], id: string, fields: Record<string, any>) => {
    const l: Record<string, any> = { id, kind, name: id, x: 0, y: 0, w: 1, h: 1, size: 1, color: intent.palette.primary, aod: false, ...fields };
    for (const k of ["x", "y", "w", "h"]) l[k] = snap(l[k]);
    layers.push(l); return l;
  };
  const font = (id: string) => ({ fontId: id });
  const template = layoutTemplate(intent.templateId);
  if (template) {
    for (const original of template.layers.filter(l => ["ring", "circle", "rect", "line", "polygon"].includes(l.kind) && (l.kind !== "ring" || l.ringSource === "static"))) {
      const allowed = ["polygonPoints", "strokeWidth", "fillEnabled", "strokeEnabled", "strokeColor", "cornerRadius", "ringSource", "ringStyle", "ringCap", "ringTicks", "ringStart", "ringEnd", "ringWidth", "ringDim"];
      add(original.kind, "template_" + original.id, { x: original.x, y: original.y, w: original.w, h: original.h, color: intent.palette.accent, ...Object.fromEntries(allowed.filter(k => (original as any)[k] !== undefined).map(k => [k, (original as any)[k]])) });
    }
    decisions.push("模板 " + template.name + "：保留受支持静态装饰；时间与数据按所选数量重新分区");
  }
  const hasMotif = intent.motif !== "none", analog = c.style !== "DIGITAL", hybrid = c.style === "HYBRID";
  const dial = { x: 137, y: 45, w: 180, h: 180 };
  if (hasMotif) {
    const w = analog ? 68 : 76, x = 227 - w / 2, y = analog ? 92 : 48;
    if (intent.motif === "asset") add("image", "subject_asset", { name: "主体素材", x, y, w, h: w, referenceId: intent.assetReferenceId, groupId: "subject", groupName: "主体装饰" });
    else {
      const group = { groupId: "subject", groupName: "太极主体", fillEnabled: true, strokeEnabled: false };
      add("circle", "motif_disc", { ...group, name: "太极外圆", x, y, w, h: w, color: intent.palette.primary });
      add("rect", "motif_half", { ...group, name: "太极半面", x: x + w / 2, y, w: w / 2, h: w, color: backgroundColor });
      add("circle", "motif_upper", { ...group, x: x + w / 4, y, w: w / 2, h: w / 2, color: intent.palette.primary });
      add("circle", "motif_lower", { ...group, x: x + w / 4, y: y + w / 2, w: w / 2, h: w / 2, color: backgroundColor });
      add("circle", "motif_upper_eye", { ...group, x: x + w * .4375, y: y + w * .1875, w: w / 8, h: w / 8, color: backgroundColor });
      add("circle", "motif_lower_eye", { ...group, x: x + w * .4375, y: y + w * .6875, w: w / 8, h: w / 8, color: intent.palette.primary });
    }
  }
  const minimal = intent.density === "compact", dateY = analog ? 237 : hasMotif ? 133 : 122;
  if (c.date) add("date", "calendar", { name: "日期", x: 117, y: dateY, w: 220, h: 28, size: 20, color: intent.palette.secondary, dateLocale: c.dateLocale, ...(c.dateLocale === "en" ? { dateFormat: "monthDayWeek" } : {}), textAlign: "center", ...font(intent.fonts.data), groupId: "calendar", groupName: "日期" });
  if (c.style !== "ANALOG") {
    const y = hybrid ? 274 : 173, h = hybrid ? 58 : 86;
    add("time", "clock_active", { name: "主时间", x: 67, y, w: 320, h, size: hybrid ? 48 : minimal ? 64 : 76, timePart: "full", textAlign: "center", ...font(intent.fonts.clock), groupId: "clock", groupName: "数字时间" });
    add("time", "clock_sleep", { name: "息屏时间", x: 97, y: 192, w: 260, h: 64, size: 46, timePart: "full", activeVisible: false, aod: true, aodColor: intent.palette.aod, textAlign: "center", ...font(intent.fonts.clock), groupId: "clock_sleep", groupName: "息屏时间" });
  }
  if (analog) for (const part of ["hour", "minute", ...(c.seconds ? ["second"] : [])]) add("hand", "hand_" + part, { ...dial, name: part + "针", handType: part, handPivotX: .5, handPivotY: .5, handReach: part === "hour" ? .55 : .82, handTail: .06, strokeWidth: part === "second" ? 2 : 4, color: part === "second" ? intent.palette.accent : intent.palette.primary, aod: part !== "second", ...(part !== "second" ? { aodColor: intent.palette.aod } : {}), groupId: "dial", groupName: "指针区" });
  else if (c.seconds) add("ring", "seconds_ring", { name: "秒环", x: inset, y: inset, w: 454 - 2 * inset, h: 454 - 2 * inset, color: intent.palette.accent, ringSource: "seconds", ringTicks: 60, ringStyle: "ticks", ringWidth: 3, ringDim: .2 });
  const columns = intent.composition === "stacked" ? 1 : 2;
  const rows = Math.ceil(c.sources.length / columns), start = hybrid ? 342 : 285, end = 423;
  if (hybrid && rows > 2) {
    // Bounded alternate: compact dial/time above three rows, no arbitrary geometry search.
    layers.filter(l => l.groupId === "dial").forEach(l => { l.y = 35; l.x = 151; l.w = 152; l.h = 152; });
    const time = layers.find(l => l.id === "clock_active"); time.y = 228; time.h = 54; time.size = 42;
    const date = layers.find(l => l.id === "calendar"); if (date) date.y = 194;
  }
  const firstY = hybrid && rows <= 2 ? start : 285, gap = 10;
  const rowH = rows ? Math.min(42, (end - firstY - gap * (rows - 1)) / rows) : 42;
  if (rows && rowH < 27) throw Error("信息区无法容纳全部数据；减少数据项或使用自由坐标布局");
  for (let row = 0; row < rows; row++) {
    const sources = intent.sourceOrder.slice(row * columns, row * columns + columns), y = firstY + row * (rowH + gap);
    const dy = Math.max(Math.abs(y - 227), Math.abs(y + rowH - 227)), width = Math.floor(2 * Math.sqrt(Math.max(0, radius * radius - dy * dy))) - 4;
    const cellW = (width - (sources.length - 1) * 16) / sources.length;
    sources.forEach((source, column) => {
      const x = 227 - width / 2 + column * (cellW + 16), group = { groupId: "data_" + source, groupName: metrics[source] };
      const labelH = intent.labels === "short" ? 16 : 0;
      if (labelH) add("text", "label_" + source, { ...group, name: metrics[source] + "标签", x, y, w: cellW, h: labelH, size: 14 / scale, color: intent.palette.secondary, text: shortLabels[source] || source.toUpperCase().slice(0, 12), textAlign: "center", ...font(intent.fonts.data) });
      add("metric", "metric_" + source, { ...group, name: metrics[source], x, y: y + labelH, w: cellW, h: rowH - labelH, size: minimal ? 22 : 28, source, label: "", unit: designSourceUnit(source), missingValue: "--", metricDecoration: false, precision: source === "distance" ? 2 : source === "temperature" ? 1 : 0, textAlign: "center", ...font(intent.fonts.data), aod: intent.aodSources.includes(source), ...(intent.aodSources.includes(source) ? { aodColor: intent.palette.aod } : {}) });
    });
  }
  // Measure before accepting a layout. Font choice stays explicit; bounded sizing is part of intent, not a repair.
  for (const l of layers) for (const k of ["x", "y", "w", "h"]) l[k] = snap(l[k]);
  p.layers = layers.map(l => ({ ...layer(l.kind), ...l, ...fontPatch(l.fontId || intent.fonts.data) }));
  await loadCustomFonts(p); await document.fonts.ready; signal?.throwIfAborted();
  const glyphFiles = new Map<string, { bytes?: ArrayBuffer; text: string }>();
  for (const l of p.layers.filter(l => ["time", "date", "metric", "text"].includes(l.kind))) {
    const file = l.customFont?.file || (l.garminFont === "chalkHan" ? "MaShanZheng-Regular.ttf" : "PermanentMarker-Regular.ttf");
    const entry = glyphFiles.get(file) || {text:""}; entry.text += requiredFontGlyphs(p,l); glyphFiles.set(file,entry);
  }
  for (const [file,entry] of glyphFiles) {
    const missing = missingGlyphs(await fontBytes(p,file),entry.text);
    if(missing.length)throw Error(`所选字体 ${file} 缺少字形 ${missing.slice(0,12).join("")}；请明确选择其他字体，未自动回退。`);
  }
  // chalk fonts are managed CSS faces and must also finish loading before measuring.
  for (const l of p.layers.filter(l => ["time", "date", "metric", "text"].includes(l.kind))) await document.fonts.load(`${l.size}px ${fontFamily(l)}`);
  const ctx = document.createElement("canvas").getContext("2d"); if (!ctx) throw Error("字体测量不可用，未创建项目");
  for (const l of layers.filter(l => ["time", "date", "metric", "text"].includes(l.kind))) {
    const resolved = p.layers.find(candidate => candidate.id === l.id)!;
    const samples = l.kind === "time" ? ["00:00", "23:59", "88:88"] : l.kind === "date" ? [c.dateLocale === "zh" ? "周三 12月31日" : "12.31 WED"] : l.kind === "metric" ? [readoutCheckText(resolved), "--" + l.unit, "0" + l.unit] : [l.text];
    const minSize = l.kind === "text" ? 11 / scale : 14 / scale, maxSize = Math.min(l.size, l.h / 1.15);
    let selected = 0;
    for (let pixels = Math.floor(maxSize * scale); pixels >= Math.ceil(minSize * scale - 1e-8); pixels--) {
      const size = pixels / scale;
      ctx.font = `${resolved.customFont || resolved.garminFont?.startsWith("chalk") ? 400 : l.kind === "time" ? 600 : 400} ${size}px ${fontFamily(resolved)}`;
      if (samples.every(text => ctx.measureText(text).width <= l.w - 4)) { selected = size; break; }
    }
    if (!selected) throw Error(`信息区“${l.name}”无法容纳最长读数（最小${Math.ceil(minSize * scale)}物理像素）；请改用紧凑排版、减少数据或选择其他字体。未删除或替换该控件。`);
    l.size = selected;
  }
  const response = JSON.stringify({ backgroundColor, layers });
  const result = parseDesign(response, c, refs), issues = await measuredDesignLayout(result, response, { time: "23:59", seconds: 59, heartRate: 160, steps: 99999, battery: 100, calendarDate: "2026-12-31" },{backgroundUnknown:c.backgroundPreference?.mode==="image"});
  signal?.throwIfAborted();
  if (issues.length) throw Error("程序排版检查未通过：" + issues.map(i => i.message).join("；"));
  const budget = designBudget(c); decisions.push(`454逻辑坐标；安全边距${inset}；${rows}行数据；全部${c.sources.length}个来源保留；上限${budget.maxLayers}层`);
  result.designBrief = JSON.stringify({ ...JSON.parse(result.designBrief || "{}"), layoutIntent: { version: LAYOUT_INTENT_VERSION, intent, decisions } });
  return { project: result, raw: response, intent, decisions };
}
