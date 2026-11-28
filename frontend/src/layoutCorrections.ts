import { analyzeDesignDraft } from "./designDrafts";
import { measuredDesignLayout } from "./designLayout";
import { layer, type Layer } from "./domain";
import { generationDevice } from "./devices";
import { crossesScreen } from "./bounds";
import { groupBox, layerBox } from "./selection";
import { validPolygon } from "./geometry";
import { contextIdentity } from "./localIdentity";
import type { DesignChoices, DesignReference, DesignIssue } from "./aiDesign";
import type { Preview } from "./previewData";
export type LayoutCorrection = {
  baseFingerprint: string;
  raw: string;
  changes: {
    id: string;
    name: string;
    before: { x: number; y: number };
    after: { x: number; y: number };
  }[];
  remaining: number;
  description: string;
};
const positionCodes = new Set(["CIRCLE_OVERFLOW", "TEXT_COLLISION"]);
const key = (i: DesignIssue) =>
  [
    i.layerId,
    i.field,
    i.code,
    i.code === "TEXT_COLLISION" ? i.message : "",
  ].join(":");
const read = (raw: string) =>
  JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?\s*\n/, "")
      .replace(/\n```$/, ""),
  );
async function issuesFor(
  raw: string,
  c: DesignChoices,
  refs: DesignReference[],
  preview: Preview,
) {
  const a = analyzeDesignDraft(raw, c, refs);
  if (a.kind === "fatal")
    throw Error("该设计的结构尚无法安全定位，请先修复身份或JSON结构");
  const data = read(raw),
    p = a.kind === "valid" ? a.project : a.preview;
  const source =
    a.kind === "draft"
      ? a.entries.filter((e) => e.valid).map((e) => data.layers[e.index])
      : data.layers;
  const measured = await measuredDesignLayout(
    p,
    JSON.stringify({ backgroundColor: data.backgroundColor, layers: source }),
    preview,
  );
  return {
    analysis: a,
    issues: [...(a.kind === "draft" ? a.issues : []), ...measured],
  };
}
export async function proposeLayoutCorrections(
  raw: string,
  index: number,
  c: DesignChoices,
  refs: DesignReference[],
  preview: Preview,
): Promise<LayoutCorrection[]> {
  if (raw.length > 300000) throw Error("设计响应过大");
  const initial = await issuesFor(raw, c, refs, preview),
    data = read(raw),
    target = data.layers[index];
  if (!target || typeof target.id !== "string")
    throw Error("没有可定位的目标图层");
  const ids = new Set(
    (typeof target.groupId === "string" && target.groupId
      ? data.layers.filter((l: any) => l.groupId === target.groupId)
      : [target]
    ).map((l: any) => l.id),
  );
  if (
    !initial.issues.some((i) => ids.has(i.layerId) && positionCodes.has(i.code))
  )
    throw Error(
      "当前组没有可由移动修复的越界/文字碰撞；字号、字体或轮廓问题请明确修改相应字段",
    );
  const members = data.layers.filter((l: any) => ids.has(l.id));
  if (
    members.some(
      (l: any) =>
        l.locked ||
        l.compound ||
        l.componentStyle ||
        l.kind === "widget" ||
        !["x", "y", "w", "h"].every((k) => Number.isFinite(l[k])) || l.w<1 || l.h<1 || !Number.isFinite(l.rotation??0) ||
        (l.kind === "polygon" && !validPolygon(l.polygonPoints)),
    )
  )
    throw Error(
      "该组包含锁定、私有结构或无效轮廓；先修复结构，程序不会猜测移动内部部件",
    );
  const model = members.map((l: any) => ({
      ...layer(l.kind),
      ...l,
    })) as Layer[],
    box = groupBox(model),
    radius = 227 - (c.layoutSafeInset ?? 12),
    scale = generationDevice(c).screenWidth / 454;
  const proposals: { dx: number; dy: number }[] = [],
    seen = new Set<string>();
  // Four anchors on at most ten bounded row candidates; no unbounded geometry search.
  for (const y of [box.y, 40, 80, 120, 160, 200, 240, 280, 320, 360]) {
    const dy = Math.max(Math.abs(y - 227), Math.abs(y + box.h - 227));
    if (dy >= radius) continue;
    const half = Math.sqrt(radius * radius - dy * dy) - 2,
      left = 227 - half,
      right = 227 + half;
    if (box.w > right - left) continue;
    for (const x of [
      Math.max(left, Math.min(box.x, right - box.w)),
      227 - box.w / 2,
      left,
      right - box.w,
    ]) {
      const dx = Math.round((x - box.x) * scale) / scale,
        shiftY = Math.round((y - box.y) * scale) / scale,
        k = dx + ":" + shiftY;
      if (seen.has(k) || Math.hypot(dx, shiftY) < 0.1) continue;
      seen.add(k);
      proposals.push({ dx, dy: shiftY });
    }
  }
  proposals.sort((a, b) => Math.hypot(a.dx, a.dy) - Math.hypot(b.dx, b.dy));
  const oldKeys = new Set(initial.issues.map(key)),
    results: LayoutCorrection[] = [];
  for (const shift of proposals.slice(0, 40)) {
    const moved = model.map((l) => ({
      ...l,
      x: l.x + shift.dx,
      y: l.y + shift.dy,
    }));
    if (moved.some((l) => crossesScreen(l))) continue;
    const next = structuredClone(data),
      changes: LayoutCorrection["changes"] = [];
    for (const l of next.layers)
      if (ids.has(l.id)) {
        const before = { x: l.x, y: l.y };
        l.x += shift.dx;
        l.y += shift.dy;
        changes.push({
          id: l.id,
          name: l.name,
          before,
          after: { x: l.x, y: l.y },
        });
      }
    const readable = (l: any) =>
      ["time", "date", "metric", "text"].includes(l.kind) &&
      ["x", "y", "w", "h"].every((k) => Number.isFinite(l[k]));
    const activeTogether = (a: any, b: any) =>
      (a.activeVisible !== false && b.activeVisible !== false) ||
      (a.aod && b.aod);
    const gapSafe = moved
      .filter((l) => readable(l) || l.kind === "image")
      .every((a) =>
        next.layers
          .filter(
            (b: any) =>
              !ids.has(b.id) &&
              (readable(b) || (b.kind === "image" && b.w <= 64 && b.h <= 64)) &&
              activeTogether(a, b),
          )
          .every((b: any) => {
            const first = layerBox(a),
              second = layerBox({ ...layer(b.kind), ...b }),
              dx = Math.max(
                first.x - second.x - second.w,
                second.x - first.x - first.w,
                0,
              ),
              dy = Math.max(
                first.y - second.y - second.h,
                second.y - first.y - first.h,
                0,
              );
            return Math.hypot(dx, dy) >= 6;
          }),
      );
    if (!gapSafe) continue;
    const candidateRaw = JSON.stringify(next),
      checked = await issuesFor(candidateRaw, c, refs, preview);
    if (
      checked.issues.some(
        (i) => ids.has(i.layerId) && positionCodes.has(i.code),
      ) ||
      checked.issues.some((i) => !oldKeys.has(key(i)))
    )
      continue;
    results.push({
      baseFingerprint: contextIdentity(raw),
      raw: candidateRaw,
      changes,
      remaining: checked.issues.length,
      description: `移动完整${members.length > 1 ? "分组" : "图层"}：横向${shift.dx.toFixed(1)}，纵向${shift.dy.toFixed(1)}；当前检查未新增问题，仍有${checked.issues.length}项待处理`,
    });
    if (results.length >= 3) break;
  }
  return results;
}
export function applyLayoutCorrection(
  current: string,
  proposal: LayoutCorrection,
) {
  if (contextIdentity(current) !== proposal.baseFingerprint)
    throw Error("设计已改变，该位置建议已过期，请重新检查");
  const before = read(current),
    after = read(proposal.raw),
    allowed = new Set(proposal.changes.map((c) => c.id));
  if (
    before.layers.length !== after.layers.length ||
    before.backgroundColor !== after.backgroundColor
  )
    throw Error("位置建议改变了设计结构");
  for (let i = 0; i < before.layers.length; i++) {
    const old = before.layers[i],
      next = after.layers[i];
    if (old.id !== next.id) throw Error("位置建议改变了图层身份");
    const check = { ...next };
    if (allowed.has(old.id)) {
      check.x = old.x;
      check.y = old.y;
    }
    if (JSON.stringify(check) !== JSON.stringify(old))
      throw Error("位置建议包含非几何修改");
  }
  return proposal.raw;
}
