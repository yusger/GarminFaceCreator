export type BenchmarkTrial = {
  caseId: string;
  origin: "mock" | "paid";
  initial: { raw: string; structure: boolean; design: boolean; error?: string };
  repairs: { raw: string; design: boolean; error?: string }[];
  sdk?: boolean;
  visual?: boolean;
  usage?: Record<string, number>;
};
export function summarizeDesignBenchmark(trials: BenchmarkTrial[]) {
  const keys = trials.map((t) => t.caseId);
  if (new Set(keys).size !== keys.length)
    throw Error("同一用例须保留唯一任务，不能用重试覆盖失败分母");
  if (
    trials.some(
      (t) => t.repairs.length > 2 || (t.initial.design && !t.initial.structure),
    )
  )
    throw Error("评测轮数或阶段状态无效");
  const metric = (passed: number, attempted: number) => ({
    passed,
    attempted,
    rate: attempted ? passed / attempted : null,
  });
  return {
    trials: trials.length,
    origins: {
      mock: trials.filter((t) => t.origin === "mock").length,
      paid: trials.filter((t) => t.origin === "paid").length,
    },
    requests: trials.length + trials.reduce((n, t) => n + t.repairs.length, 0),
    firstStructure: metric(
      trials.filter((t) => t.initial.structure).length,
      trials.length,
    ),
    firstDesign: metric(
      trials.filter((t) => t.initial.design).length,
      trials.length,
    ),
    withinBudget: metric(
      trials.filter((t) => t.initial.design || t.repairs.at(-1)?.design).length,
      trials.length,
    ),
    sdk: metric(
      trials.filter((t) => t.sdk === true).length,
      trials.filter((t) => t.sdk !== undefined).length,
    ),
    manualVisual: metric(
      trials.filter((t) => t.visual === true).length,
      trials.filter((t) => t.visual !== undefined).length,
    ),
    usage: trials.reduce<Record<string, number>>((sum, t) => {
      for (const [k, v] of Object.entries(t.usage || {}))
        if (Number.isFinite(v) && v >= 0) sum[k] = (sum[k] || 0) + v;
      return sum;
    }, {}),
    records: trials,
  };
}
