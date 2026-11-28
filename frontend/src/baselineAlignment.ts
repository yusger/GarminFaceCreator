import { inspectReadability } from "./readability";
import type { Project } from "./domain";
import { generationDevice } from "./devices";
import { crossesScreen } from "./bounds";
import type { Preview } from "./previewData";
const signature = (i: { layerId: string; code: string; message: string }) =>
  [i.layerId, i.code, i.message].join(":");
export async function alignReadoutBaselines(
  p: Project,
  ids: string[],
  referenceId: string,
  preview: Preview,
  aod = false,
): Promise<Project> {
  const selected = p.layers.filter((l) => ids.includes(l.id)),
    reference = selected.find((l) => l.id === referenceId);
  if (
    new Set(ids).size !== ids.length ||
    selected.length < 2 ||
    selected.length !== ids.length ||
    !reference
  )
    throw Error("请多选至少两个文字/时间/数据图层，以主选层为基准");
  if (
    selected.some(
      (l) =>
        l.locked ||
        l.rotation ||
        l.componentStyle ||
        !["time", "date", "metric", "text"].includes(l.kind),
    )
  )
    throw Error("基线对齐只支持未锁定、未旋转且未关联组件主样式的独立文字层");
  const report = await inspectReadability(p, preview),
    mode = aod ? "aod" : "active",
    baseline = report.baselines[referenceId]?.[mode],
    scale = generationDevice(p).screenWidth / 454;
  if (
    baseline === undefined ||
    selected.some((l) => report.baselines[l.id]?.[mode] === undefined)
  )
    throw Error("所选文字在当前模式不可见，无法对齐基线");
  const next = {
    ...p,
    layers: p.layers.map((l) =>
      ids.includes(l.id) && l.id !== referenceId
        ? {
            ...l,
            y:
              Math.round(
                (l.y + baseline - report.baselines[l.id][mode]!) * scale,
              ) / scale,
          }
        : l,
    ),
  };
  if (
    next.layers
      .filter((l) => ids.includes(l.id))
      .some((l) => crossesScreen({ ...l, allowClip: false }))
  )
    throw Error("基线对齐会使文字框越出圆屏，未修改设计");
  const checked = await inspectReadability(next, preview),
    previous = new Set(report.errors.map(signature));
  if (checked.errors.some((i) => !previous.has(signature(i))))
    throw Error(
      "基线对齐会新增可读性问题：" +
        checked.errors.find((i) => !previous.has(signature(i)))!.message,
    );
  return next;
}
