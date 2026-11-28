import { inspectReadability } from "./readability";
import type { Layer, Project } from "./domain";
import type { DesignIssue } from "./aiDesign";
import type { Preview } from "./previewData";
const textKinds = new Set(["time", "date", "metric", "text"]);
type Bounds = { x: number; y: number; w: number; h: number };
export function designLayoutIssues(
  layers: (Layer | null)[],
  measure?: (l: Layer, aod: boolean) => Bounds,
): DesignIssue[] {
  const issues: DesignIssue[] = [],
    seen = new Set<string>();
  for (const aod of [false, true]) {
    const entries = layers.flatMap((l, index) => {
      if (
        !l ||
        l.hidden ||
        l.exportIncluded === false ||
        (aod ? !l.aod : l.activeVisible === false) ||
        l.rotation ||
        !textKinds.has(l.kind) ||
        (l.kind === "text" && !l.text?.trim())
      )
        return [];
      return [
        {
          l,
          index,
          b: measure ? measure(l, aod) : { x: l.x, y: l.y, w: l.w, h: l.h },
        },
      ];
    });
    for (let i = 0; i < entries.length; i++)
      for (let j = i + 1; j < entries.length; j++) {
        const a = entries[i],
          b = entries[j];
        if (a.l.kind === "text" && b.l.kind === "text") continue;
        const dx =
            Math.min(a.b.x + a.b.w, b.b.x + b.b.w) - Math.max(a.b.x, b.b.x),
          dy = Math.min(a.b.y + a.b.h, b.b.y + b.b.h) - Math.max(a.b.y, b.b.y);
        if (
          dx <= 2 ||
          dy <= 2 ||
          dx * dy <
            Math.min(a.b.w * a.b.h, b.b.w * b.b.h) * (measure ? 0.12 : 0.4)
        )
          continue;
        for (const [one, other] of [
          [a, b],
          [b, a],
        ]) {
          const key = one.index + ":" + other.index + ":" + aod;
          if (seen.has(key)) continue;
          seen.add(key);
          issues.push({
            index: one.index,
            layerId: one.l.id,
            field: "bounds",
            code: "TEXT_COLLISION",
            message: `${aod ? "息屏" : "亮屏"}文字“${one.l.name}”与“${other.l.name}”重叠；调整报错区域位置、字号或间距，背景/刻度/指针不参与此碰撞检查`,
          });
        }
      }
  }
  return issues;
}
// Pure preflight only rejects unmistakably shared centered clock regions. Other rectangles
// are guides; actual glyph checks run after fonts load to avoid empty-box false positives.
export function preflightLayoutIssues(layers: (Layer | null)[]): DesignIssue[] {
  const all = designLayoutIssues(layers);
  return all.filter((issue) => {
    const one = layers[issue.index];
    if (
      one?.kind !== "time" ||
      one.timePart === "seconds" ||
      one.textAlign !== "center"
    )
      return false;
    return layers.some(
      (other) =>
        other &&
        other.id !== one.id &&
        other.kind === "time" &&
        other.timePart !== "seconds" &&
        other.textAlign === "center" &&
        Math.abs(one.x + one.w / 2 - other.x - other.w / 2) < 1 &&
        Math.abs(one.y + one.h / 2 - other.y - other.h / 2) < 1,
    );
  });
}
export async function measuredDesignLayout(
  p: Project,
  raw: string,
  preview: Preview,
  options: { backgroundUnknown?: boolean } = {},
): Promise<DesignIssue[]> {
  return (await inspectReadability(p, preview, raw, options)).errors;
}
