import { useRef, useState } from "react";
import type { Project } from "./domain";
import type { Preview } from "./previewData";
import {
  inspectReadability,
  readabilityScenarioLabels,
  type ReadabilityReport,
  type ReadabilityScenario,
} from "./readability";

export default function ReadabilityPanel({
  project,
  preview,
  onLocate,
  onScenario,
  onAlign,
  canAlign = false,
  disabled = false,
  aod = false,
}: {
  project: Project;
  aod?: boolean;
  preview: Preview;
  onLocate?: (id: string) => void;
  onScenario?: (preview: Preview, aod: boolean) => void;
  onAlign?: () => Promise<void>;
  canAlign?: boolean;
  disabled?: boolean;
}) {
  const [report, setReport] = useState<ReadabilityReport | null>(null),
    [busy, setBusy] = useState(false),
    [error, setError] = useState(""),
    [scenario, setScenario] = useState<ReadabilityScenario | "all">("all");
  const checkedProject = useRef<Project | null>(null),
    latestProject = useRef(project);
  latestProject.current = project;
  async function run() {
    const before = project;
    setBusy(true);
    setReport(null);
    checkedProject.current = null;
    setError("");
    try {
      const next = await inspectReadability(project, preview);
      if (latestProject.current !== before) {
        setError("设计已变化，未应用旧检查结果，请重新检查。");
        return;
      }
      setReport(next);
      checkedProject.current = before;
    } catch (e) {
      setError("可读性检查未完成：" + (e as Error).message);
    } finally {
      setBusy(false);
    }
  }

  const stale = !!report && checkedProject.current !== project,
    errors =
      report?.errors.filter(
        (i) => scenario === "all" || i.scenario === scenario,
      ) || [],
    warnings =
      report?.warnings.filter(
        (i) => scenario === "all" || !i.scenario || i.scenario === scenario,
      ) || [];
  function inspect(
    id: string,
    s: ReadabilityScenario | undefined,
    aod: boolean | undefined,
  ) {
    if (stale) return;
    onLocate?.(id);
    const state = report?.cases.find((c) => c.id === s);
    if (state) onScenario?.(state.preview, !!aod);
  }
  return (
    <details className="boundary-warning" data-readability-checks>
      <summary>
        可读性检查 ·{" "}
        {stale
          ? "结果已过期"
          : report
            ? `${report.errors.length}项问题 / ${report.warnings.length}项风险提示`
            : "尚未检查"}
      </summary>
      <p className="hint">
        检查固定读数状态及网页字形，不保证全部极值或真机清晰度。数值/单位可使用既有数据槽绑定；多选独立文字可对齐基线。
      </p>
      <button disabled={disabled || busy} onClick={() => void run()}>
        {busy ? "正在测量字形…" : "检查可读性"}
      </button>
      {onAlign && (
        <button
          disabled={disabled || busy || !canAlign}
          onClick={() => {
            setBusy(true);
            setError("");
            void onAlign()
              .catch((e) => setError((e as Error).message))
              .finally(() => setBusy(false));
          }}
        >
          对齐文字基线
        </button>
      )}
      {error && <p role="alert">{error}</p>}
      {stale && (
        <p role="status">设计已改变，之前的定位与状态预览暂停，请重新检查。</p>
      )}
      {report && !stale && (
        <>
          <label>
            问题状态
            <select
              aria-label="可读性问题状态"
              value={scenario}
              onChange={(e) => {
                const id = e.target.value as typeof scenario;
                setScenario(id);
                const state = report.cases.find((c) => c.id === id);
                if (state) onScenario?.(state.preview, aod);
              }}
            >
              <option value="all">全部状态</option>
              {report.cases.map((c) => (
                <option key={c.id} value={c.id}>
                  {readabilityScenarioLabels[c.id]}
                </option>
              ))}
            </select>
          </label>
          <p>
            {errors.length}项问题；{warnings.length}
            项风险提示。风险提示不等于真机不合格，也不代替检查。
          </p>
          {errors.map((i, n) => (
            <div key={"error" + n}>
              <p>{i.message}</p>
              {onLocate && (
                <button onClick={() => inspect(i.layerId, i.scenario, i.aod)}>
                  定位并预览{" "}
                  {project.layers.find((l) => l.id === i.layerId)?.name ||
                    i.layerId}
                </button>
              )}
            </div>
          ))}
          {warnings.map((i, n) => (
            <div key={"warning" + n}>
              <p>
                {i.name} · {i.message}
              </p>
              {onLocate && (
                <button onClick={() => inspect(i.layerId, i.scenario, i.aod)}>
                  定位风险 {i.name}
                </button>
              )}
            </div>
          ))}
          <ul>
            {report.coverage.map((line) => (
              <li key={line}>{line}</li>
            ))}
          </ul>
        </>
      )}
    </details>
  );
}
