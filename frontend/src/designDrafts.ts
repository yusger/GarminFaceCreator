import {
  DesignValidationError,
  parseDesign,
  validateDesignChoices,
  designFields,
  type DesignChoices,
  type DesignReference,
  type DesignIssue,
  type DesignNormalization,
} from "./aiDesign";
import { uid, type Project } from "./domain";
import type { BackgroundChoice } from "./background";
import type { DesignRepairChange } from "./designRepair";
export type DraftAnalysis =
  | { kind: "valid"; project: Project }
  | {
      kind: "draft";
      preview: Project;
      issues: DesignIssue[];
      entries: {
        index: number;
        id: string;
        name: string;
        valid: boolean;
        safeLayerId?: string;
        issues: DesignIssue[];
      }[];
    }
  | { kind: "fatal"; message: string };
export type DesignDraft = {
  task?: import("./designTask").DesignTask;
  version: "gfc-design-draft-v1";
  issues?: DesignIssue[];
  validationVersion?: string;
  mapping?: { index: number; id: string; safeLayerId?: string }[];
  id: string;
  updatedAt: number;
  choices: DesignChoices;
  references: DesignReference[];
  background: BackgroundChoice;
  originalRaw: string;
  currentRaw: string;
  history: { raw: string; lossCount: number }[];
  normalizations: DesignNormalization[];
  repair: {
    rounds: number;
    changes: DesignRepairChange[];
    responses: string[];
  };
  losses: {
    id: string;
    index: number;
    original: unknown;
    reason: "user-confirmed-optional-decoration";
  }[];
};
function decode(raw: string) {
  if (raw.length > 300000) throw Error("设计响应过大");
  return JSON.parse(
    raw
      .trim()
      .replace(/^```(?:json)?\s*\n/, "")
      .replace(/\n```$/, ""),
  );
}
export function analyzeDesignDraft(
  raw: string,
  c: DesignChoices,
  refs: DesignReference[],
  extraIssues: DesignIssue[] = [],
): DraftAnalysis {
  try {
    const project = parseDesign(raw, c, refs);
    if (!extraIssues.length) return { kind: "valid", project };
    return draft(
      project,
      extraIssues,
      project.layers.map((_, index) => index),
    );
  } catch (e) {
    if (
      !(e instanceof DesignValidationError) ||
      !e.safePreview ||
      e.issues.some((i) => i.code === "DUPLICATE_ID")
    )
      return { kind: "fatal", message: (e as Error).message };
    return draft(
      e.safePreview,
      [...e.issues, ...extraIssues],
      e.previewIndices,
    );
  }
  function draft(
    preview: Project,
    issues: DesignIssue[],
    indices: number[],
  ): DraftAnalysis {
    issues = issues.filter(
      (v, index) =>
        issues.findIndex(
          (i) =>
            i.index === v.index &&
            i.layerId === v.layerId &&
            i.field === v.field &&
            i.code === v.code &&
            i.scenario === v.scenario &&
            i.aod === v.aod,
        ) === index,
    );
    const data = decode(raw);
    return {
      kind: "draft",
      preview,
      issues,
      entries: data.layers.map((l: any, index: number) => ({
        index,
        id: typeof l?.id === "string" ? l.id : "#" + index,
        name: typeof l?.name === "string" ? l.name.slice(0, 80) : "未命名图层",
        valid: indices.includes(index),
        safeLayerId: preview.layers[indices.indexOf(index)]?.id,
        issues: issues.filter((i) => i.index === index || i.layerId === l?.id),
      })),
    };
  }
}
export function patchDraft(raw: string, index: number, patch: unknown): string {
  const data = decode(raw),
    item = data.layers?.[index];
  if (
    !item ||
    typeof item !== "object" ||
    !patch ||
    typeof patch !== "object" ||
    Array.isArray(patch)
  )
    throw Error("草稿修改必须为已有图层的JSON字段对象");
  const allowed = designFields.filter(
    (k) => !["id", "kind", "name"].includes(k),
  );
  if (
    !Object.hasOwn(patch, "set") &&
    !Object.hasOwn(patch, "unset") &&
    Object.keys(patch).some((k) => !(allowed as string[]).includes(k))
  )
    throw Error("只能修改公开图层字段，不能修改身份、类型或执行代码");
  const envelope = Object.hasOwn(patch, "set") || Object.hasOwn(patch, "unset");
  const set = envelope ? (patch as any).set || {} : patch,
    unset = envelope ? (patch as any).unset || [] : [];
  if (
    (envelope &&
      Object.keys(patch).some((k) => !["set", "unset"].includes(k))) ||
    !set ||
    typeof set !== "object" ||
    Array.isArray(set) ||
    !Array.isArray(unset) ||
    unset.some(
      (k) =>
        typeof k !== "string" ||
        ["id", "kind", "name"].includes(k) ||
        !Object.hasOwn(item, k),
    ) ||
    new Set(unset).size !== unset.length
  )
    throw Error("草稿set/unset格式无效");
  if (
    Object.keys(set).some((k) => !(allowed as string[]).includes(k)) ||
    unset.some((k) => Object.hasOwn(set, k))
  )
    throw Error("修改包含未允许或冲突字段");
  const next = { ...item, ...set };
  for (const field of unset) delete next[field];
  if (next.allowClip === true && ["time", "date", "metric"].includes(next.kind))
    throw Error("必需时间及数据不能绕过边界校验");
  data.layers[index] = next;
  return JSON.stringify(data);
}
export function removeOptionalDraftLayer(raw: string, index: number) {
  const data = decode(raw),
    l = data.layers?.[index];
  if (
    !l ||
    ![
      "circle",
      "rect",
      "line",
      "polygon",
      "arcText",
      "text",
      "image",
      "ring",
    ].includes(l.kind) ||
    (l.kind === "ring" && l.ringSource !== "static")
  )
    throw Error("必需时间、数据及动态来源不可作为可选装饰删除");
  data.layers.splice(index, 1);
  return {
    raw: JSON.stringify(data),
    loss: {
      id: String(l.id),
      index,
      original: l,
      reason: "user-confirmed-optional-decoration" as const,
    },
  };
}
const open = () =>
  new Promise<IDBDatabase>((resolve, reject) => {
    const r = indexedDB.open("gfc-design-drafts", 1);
    r.onupgradeneeded = () =>
      r.result.createObjectStore("drafts", { keyPath: "id" });
    r.onerror = () => reject(r.error);
    r.onblocked = () => reject(Error("草稿数据库正在升级，请关闭旧页面后重试"));
    r.onsuccess = () => resolve(r.result);
  });
export async function listDesignDrafts(): Promise<DesignDraft[]> {
  const db = await open();
  try {
    return await new Promise((resolve, reject) => {
      const t = db.transaction("drafts", "readonly"),
        r = t.objectStore("drafts").getAll();
      t.oncomplete = () =>
        resolve(
          (r.result as DesignDraft[]).sort((a, b) => b.updatedAt - a.updatedAt),
        );
      t.onerror = () => reject(t.error);
    });
  } finally {
    db.close();
  }
}
export async function saveDesignDraft(
  draft: Omit<DesignDraft, "version" | "id" | "updatedAt"> & { id?: string },
): Promise<DesignDraft> {
  validateDesignChoices(draft.choices, draft.references);
  if (
    draft.history.length > 20 ||
    draft.repair.rounds < 0 ||
    draft.repair.rounds > 2 ||
    draft.originalRaw.length > 300000 ||
    draft.currentRaw.length > 300000
  )
    throw Error("草稿历史或修复轮数超出上限；请下载备份");
  const value: DesignDraft = {
    ...draft,
    version: "gfc-design-draft-v1",
    id: draft.id || uid(),
    updatedAt: Date.now(),
  };
  validateDesignDraft(value);
  if (new TextEncoder().encode(JSON.stringify(value)).length > 24 * 1024 * 1024)
    throw Error("草稿超过24MB，请下载备份；未删除已保存内容");
  const db = await open();
  try {
    await new Promise<void>((resolve, reject) => {
      const t = db.transaction("drafts", "readwrite"),
        s = t.objectStore("drafts"),
        r = s.count();
      r.onsuccess = () => {
        if (r.result >= 5) {
          const existing = s.get(value.id);
          existing.onsuccess = () => {
            if (existing.result) s.put(value);
            else t.abort();
          };
        } else s.put(value);
      };
      t.oncomplete = () => resolve();
      t.onerror = () => reject(t.error);
      t.onabort = () =>
        reject(t.error || Error("已保存5份草稿，请下载备份或复用已保存的草稿"));
    });
    return value;
  } finally {
    db.close();
  }
}
export function validateDesignDraft(d: DesignDraft) {
  if(d.task && (typeof d.task.id!=="string"||!Number.isFinite(d.task.at)||d.task.initial!==1||!Number.isInteger(d.task.repairs)||d.task.repairs<0||d.task.repairs>2))throw Error("草稿任务预算无效");
  if (
    d?.version !== "gfc-design-draft-v1" ||
    typeof d.id !== "string" ||
    typeof d.originalRaw !== "string" ||
    typeof d.currentRaw !== "string" ||
    !Array.isArray(d.history) ||
    d.history.length > 20 ||
    d.history.some(
      (s) =>
        !s ||
        typeof s.raw !== "string" ||
        s.raw.length > 300000 ||
        !Number.isInteger(s.lossCount) ||
        s.lossCount < 0,
    ) ||
    !d.repair ||
    !Number.isInteger(d.repair.rounds) ||
    d.repair.rounds < 0 ||
    d.repair.rounds > 2
  )
    throw Error("草稿记录无效，不载入渲染器");
  if (
    d.originalRaw.length > 300000 ||
    d.currentRaw.length > 300000 ||
    !Array.isArray(d.normalizations) ||
    !Array.isArray(d.losses) ||
    !Array.isArray(d.repair.changes) ||
    !Array.isArray(d.repair.responses) ||
    d.repair.responses.length > 2
  )
    throw Error("草稿历史数据无效");
  if (
    !d.background ||
    !["auto", "solid", "image"].includes(d.background.mode) ||
    !/^#[a-f0-9]{6}$/i.test(d.background.color) ||
    (d.background.mode === "image" &&
      (typeof d.background.image !== "string" ||
        !/^data:image\/png;base64,[a-zA-Z0-9+/=]+$/.test(
          d.background.image,
        ))) ||
    (d.background.image && d.background.image.length > 12000000)
  )
    throw Error("草稿背景资源无效");
  if (
    d.normalizations.some(
      (n) =>
        !n ||
        typeof n.layerId !== "string" ||
        typeof n.field !== "string" ||
        typeof n.message !== "string",
    ) ||
    d.repair.changes.some(
      (c) =>
        !c ||
        typeof c.layerId !== "string" ||
        !Array.isArray(c.fields) ||
        c.fields.some((f) => typeof f !== "string"),
    ) ||
    d.repair.responses.some(
      (r) => typeof r !== "string" || r.length > 100000,
    ) ||
    d.losses.some(
      (l) =>
        !l ||
        typeof l.id !== "string" ||
        !Number.isInteger(l.index) ||
        l.reason !== "user-confirmed-optional-decoration",
    )
  )
    throw Error("草稿修改记录无效");
  if (
    d.issues !== undefined &&
    (!Array.isArray(d.issues) ||
      d.issues.length > 5000 ||
      d.issues.some(
        (i) =>
          !i ||
          !Number.isInteger(i.index) ||
          i.index < -1 ||
          typeof i.layerId !== "string" ||
          typeof i.field !== "string" ||
          typeof i.code !== "string" ||
          typeof i.message !== "string",
      ))
  )
    throw Error("草稿诊断记录无效");
  validateDesignChoices(d.choices, d.references);
  return analyzeDesignDraft(d.currentRaw, d.choices, d.references);
}

export function draftIssueCategory(issue: DesignIssue) {
  if (
    ["bounds", "x", "y", "w", "h", "size"].includes(issue.field) ||
    /COLLISION|OVERFLOW/.test(issue.code)
  )
    return "布局/可读性";
  if (
    /font|icon|reference|source|unit/i.test(issue.field) ||
    /FONT|ICON|SOURCE/.test(issue.code) ||
    /字体|字形|数据源|绑定|单位|图片|资源|来源/.test(issue.message)
  )
    return "绑定/资源";
  if (
    /REQUIRED|NUMBER_REQUIRED|BOOLEAN_REQUIRED|STRING_REQUIRED/.test(issue.code)
  )
    return "可修正格式";
  return "结构/能力";
}

export function describeDraftPatch(raw: string, index: number, patch: unknown) {
  const before = decode(raw).layers[index],
    after = decode(patchDraft(raw, index, patch)).layers[index];
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter(
      (field) => JSON.stringify(before[field]) !== JSON.stringify(after[field]),
    )
    .map((field) => ({ field, before: before[field], after: after[field] }));
}
