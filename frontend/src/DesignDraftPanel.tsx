import { useEffect, useState, useRef } from "react";
import type { Project, Layer } from "./domain";
import Scene, { type Preview } from "./Scene";
import { draftIssueCategory, type DraftAnalysis } from "./designDrafts";
export default function DesignDraftPanel({
  analysis,
  preview,
  busy,
  canUndo,
  onPatch,
  onUndo,
  onRemove,
  onSave,
  onDownload,
}: {
  analysis: Extract<DraftAnalysis, { kind: "draft" }>;
  preview: Preview;
  busy: boolean;
  canUndo: boolean;
  onPatch: (index: number, patch: unknown) => void;
  onUndo: () => void;
  onRemove: (index: number) => void;
  onSave: () => void;
  onDownload: () => void;
}) {
  const [index, setIndex] = useState(analysis.entries[0]?.index ?? 0),
    [text, setText] = useState('{"x":100,"y":300}'),
    [optional, setOptional] = useState(false),
    [error, setError] = useState("");
  const [dragPreview, setDragPreview] = useState<Project | null>(null),
    cleanup = useRef<(() => void) | null>(null);
  useEffect(() => () => cleanup.current?.(), []);
  function drag(e: React.PointerEvent<SVGGElement>, l: Layer, resize?: number) {
    if (busy || l.locked) return;
    const original = analysis.entries.find((item) => item.safeLayerId === l.id);
    if (!original) return;
    e.preventDefault();
    e.stopPropagation();
    setIndex(original.index);
    cleanup.current?.();
    const svg = e.currentTarget.ownerSVGElement;
    if (!svg) return;
    const point = (x: number, y: number) => {
      const matrix = svg.getScreenCTM();
      if (!matrix) throw Error("画布暂不可用");
      return new DOMPoint(x, y).matrixTransform(matrix.inverse());
    };
    const start = point(e.clientX, e.clientY),
      initial = { x: l.x, y: l.y, w: l.w, h: l.h };
    let latest = { ...initial },
      moved = false;
    const stop = () => {
      window.removeEventListener("pointermove", move);
      window.removeEventListener("pointerup", up);
      window.removeEventListener("pointercancel", cancel);
      window.removeEventListener("keydown", key);
      setDragPreview(null);
      cleanup.current = null;
    };
    const move = (event: PointerEvent) => {
      const p = point(event.clientX, event.clientY),
        dx = p.x - start.x,
        dy = p.y - start.y;
      let { x, y, w, h } = initial;
      if (resize === undefined) {
        x += dx;
        y += dy;
      } else {
        const left = resize === 0 || resize === 2,
          top = resize === 0 || resize === 1;
        if (left) {
          x = Math.min(x + dx, x + w - 1);
          w = initial.x + initial.w - x;
        } else w = Math.max(1, w + dx);
        if (top) {
          y = Math.min(y + dy, y + h - 1);
          h = initial.y + initial.h - y;
        } else h = Math.max(1, h + dy);
      }
      latest = {
        x: Math.round(x),
        y: Math.round(y),
        w: Math.max(1, Math.round(w)),
        h: Math.max(1, Math.round(h)),
      };
      moved = true;
      setDragPreview({
        ...analysis.preview,
        layers: analysis.preview.layers.map((item) =>
          item.id === l.id ? { ...item, ...latest } : item,
        ),
      });
    };
    const up = () => {
        stop();
        if (moved) onPatch(original.index, latest);
      },
      cancel = () => stop(),
      key = (event: KeyboardEvent) => {
        if (event.key === "Escape") stop();
      };
    window.addEventListener("pointermove", move);
    window.addEventListener("pointerup", up);
    window.addEventListener("pointercancel", cancel);
    window.addEventListener("keydown", key);
    cleanup.current = stop;
  }
  const entry =
    analysis.entries.find((e) => e.index === index) || analysis.entries[0];
  useEffect(() => {
    setOptional(false);
    setError("");
  }, [index, analysis]);
  return (
    <section className="design-draft" aria-label="待修复草稿">
      <h3>待修复草稿 · 不可采用或编译</h3>
      <p>
        仅显示通过图层校验的部分；未画出的内容保留在待修复列表中，不代表已删除或设计完成。必需时间、数据和主体问题修复后才能采用。
      </p>
      <Scene
        project={dragPreview || analysis.preview}
        preview={preview}
        selected={entry?.safeLayerId || ""}
        onDown={drag}
      />
      <ul>
        {analysis.entries.map((e) => (
          <li key={e.index}>
            <button disabled={busy} onClick={() => setIndex(e.index)}>
              {e.valid ? "可预览" : "待修复"} · {e.name} ({e.id})
            </button>
            {e.issues.map((i, j) => (
              <p key={j}>
                {draftIssueCategory(i)} · {i.field} · {i.message}
              </p>
            ))}
          </li>
        ))}
      </ul>
      {analysis.issues
        .filter((i) => i.index < 0)
        .map((i, j) => (
          <p key={j} role="status">
            整体要求：{i.message}
          </p>
        ))}
      {entry && (
        <fieldset disabled={busy}>
          <legend>修改 {entry.name}</legend>
          <p className="hint">
            填写已有图层的公开字段 JSON，例如位置、字号或 polygonPoints；或使用{" "}
            {"{set:{...},unset:[字段名]}"}{" "}
            明确删除错误字段，不运行代码。修改后重新完整校验。
          </p>
          <textarea
            aria-label="草稿图层修改"
            value={text}
            onChange={(e) => setText(e.target.value)}
          />
          <button
            onClick={() => {
              try {
                onPatch(entry.index, JSON.parse(text));
                setError("");
              } catch (e) {
                setError((e as Error).message);
              }
            }}
          >
            应用草稿字段修改
          </button>
          <label>
            <input
              type="checkbox"
              checked={optional}
              onChange={(e) => setOptional(e.target.checked)}
            />
            确认该层是可选装饰，接受内容损失
          </label>
          <button disabled={!optional} onClick={() => onRemove(entry.index)}>
            删除已确认的可选装饰
          </button>
        </fieldset>
      )}
      {error && <p role="alert">{error}</p>}
      <button disabled={busy || !canUndo} onClick={onUndo}>
        撤销草稿修改
      </button>
      <button disabled={busy} onClick={onSave}>
        保存待修复草稿
      </button>
      <button disabled={busy} onClick={onDownload}>
        下载完整草稿备份
      </button>
    </section>
  );
}
