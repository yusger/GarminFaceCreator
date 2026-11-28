import { test, expect } from "@playwright/test";
import { build } from "vite";
import { normalizeDesignResponse, approvedDesignIcons } from "../src/aiDesign";
import { regularPolygon, validPolygon, polygonArea } from "../src/geometry";
const c = {
  name: "Group",
  target: "venu445mm",
  deviceSize: "45mm",
  style: "DIGITAL" as const,
  seconds: false,
  date: false,
  dateLocale: "en" as const,
  sources: ["heartRate", "battery"],
  instruction: "keep grouped icon and reading",
  complexity: 3 as const,
};
const response = {
  backgroundColor: "#000000",
  layers: [
    {
      id: "clock",
      name: "时间",
      kind: "time",
      x: 90,
      y: 175,
      w: 274,
      h: 80,
      size: 64,
      color: "#FFFFFF",
      aod: true,
      aodColor: "#778899",
      timePart: "full",
    },
    {
      id: "hr",
      name: "心率",
      kind: "metric",
      x: 210,
      y: 330,
      w: 80,
      h: 30,
      size: 22,
      color: "#FFFFFF",
      aod: false,
      source: "heartRate",
      metricDecoration: false,
      unit: "",
    },
    {
      id: "battery_icon",
      name: "电量图标",
      kind: "image",
      x: 360,
      y: 332,
      w: 24,
      h: 24,
      size: 1,
      color: "#FFFFFF",
      aod: false,
      iconId: approvedDesignIcons[0].id,
      groupId: "battery",
      groupName: "电量组",
    },
    {
      id: "battery",
      name: "电量",
      kind: "metric",
      x: 390,
      y: 330,
      w: 60,
      h: 30,
      size: 22,
      color: "#FFFFFF",
      aod: false,
      source: "battery",
      metricDecoration: false,
      unit: "%",
      groupId: "battery",
      groupName: "电量组",
    },
  ],
};
let harness: string;
test.beforeAll(async () => {
  const b = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: {
        entry: "frontend/tests/fixtures/layoutIntentHarness.ts",
        name: "CorrectionHarness",
        formats: ["iife"],
      },
    },
  });
  harness = (Array.isArray(b) ? b[0] : b).output.find(
    (x) => x.type === "chunk" && x.isEntry,
  )!.code;
});
test("equivalent polygon cleanup preserves area and refuses approximate, crossing, hole and over-budget reconstruction", () => {
  const clean = (points: any) => {
    const raw = JSON.stringify({
      backgroundColor: "#000000",
      layers: [
        {
          id: "subject",
          name: "subject",
          kind: "polygon",
          size: 1,
          polygonPoints: points,
        },
      ],
    });
    return { raw, ...normalizeDesignResponse(raw) };
  };
  const original = [
      [0, 0],
      [0.5, 0],
      [1, 0],
      [1, 1],
      [0, 1],
      [0, 0],
    ],
    exact = clean(original),
    points = JSON.parse(exact.raw).layers[0].polygonPoints;
  expect(points).toHaveLength(4);
  expect(Math.abs(polygonArea(original as any))).toBe(
    Math.abs(polygonArea(points)),
  );
  expect(validPolygon(points)).toBe(true);
  const closed = [...regularPolygon(32), regularPolygon(32)[0]];
  expect(JSON.parse(clean(closed).raw).layers[0].polygonPoints).toHaveLength(
    32,
  );
  for (const polygon of [
    [
      [0, 0],
      [0.5, 1e-12],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
    [
      [0, 0],
      [1, 1],
      [0, 1],
      [1, 0],
    ],
    [
      [
        [0, 0],
        [1, 0],
        [1, 1],
      ],
      [
        [0.2, 0.2],
        [0.3, 0.2],
        [0.3, 0.3],
      ],
    ],
    regularPolygon(34),
  ]) {
    const r = clean(polygon);
    expect(r.edits.filter((e) => e.field === "polygonPoints")).toEqual([]);
    expect(JSON.parse(r.raw).layers[0].polygonPoints).toEqual(polygon);
  }
});
test("bounded candidates move the whole icon/readout group without changing bindings or creating neighboring collisions", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const raw = JSON.stringify(response);
  const result = await page.evaluate(
    async ({ raw, c }) => {
      const h = (window as any).gfcIntent,
        p = {
          time: "23:59",
          seconds: 0,
          heartRate: 72,
          steps: 4500,
          battery: 78,
        },
        options = await h.proposeLayoutCorrections(raw, 3, c, [], p);
      if (!options.length) return { error: "No candidates" };
      const proposal = options[0],
        next = h.applyLayoutCorrection(raw, proposal),
        analysis = h.analyzeDesignDraft(next, c, []),
        before = JSON.parse(raw),
        after = JSON.parse(next),
        errors = [];
      for (const stale of [
        raw + " ",
        JSON.stringify({ ...before, backgroundColor: "#001122" }),
      ])
        try {
          h.applyLayoutCorrection(stale, proposal);
          errors.push("accepted");
        } catch {}
      const tampered = {
        ...proposal,
        raw: JSON.stringify({
          ...after,
          layers: after.layers.map((l: any, i: number) =>
            i ? l : { ...l, color: "#FF0000" },
          ),
        }),
      };
      try {
        h.applyLayoutCorrection(raw, tampered);
        errors.push("tamper accepted");
      } catch {}
      return {
        count: options.length,
        changes: proposal.changes,
        kind: analysis.kind,
        remaining: proposal.remaining,
        before,
        after,
        errors,
      };
    },
    { raw, c },
  );
  expect(result.error).toBeUndefined();
  expect(result.count).toBeGreaterThan(0);
  expect(result.count).toBeLessThanOrEqual(3);
  expect(result.changes.map((x: any) => x.id)).toEqual([
    "battery_icon",
    "battery",
  ]);
  expect(result.kind).toBe("valid");
  expect(result.remaining).toBe(0);
  expect(result.errors).toEqual([]);
  expect(result.after.layers.slice(0, 2)).toEqual(
    result.before.layers.slice(0, 2),
  );
  const shifts = result.changes.map((x: any) => [
    x.after.x - x.before.x,
    x.after.y - x.before.y,
  ]);
  expect(shifts[0]).toEqual(shifts[1]);
  expect(result.after.layers[3].source).toBe("battery");
});

test("113 shows grouped position differences before explicit application and keeps undo without a second model call", async ({
  page,
}) => {
  let calls = 0;
  await page.addInitScript(() =>
    localStorage.setItem(
      "gfc-profiles",
      JSON.stringify([
        {
          id: "correction",
          name: "Correction",
          url: "https://api.example.com/v1",
          model: "mock",
          key: "",
          remember: false,
          temperature: 0.2,
          tokens: 4096,
        },
      ]),
    ),
  );
  await page.route("https://api.example.com/v1/chat/completions", async (r) => {
    calls++;
    const design = structuredClone(response);
    design.layers.push({
      id: "steps",
      name: "步数",
      kind: "metric",
      x: 78,
      y: 330,
      w: 80,
      h: 30,
      size: 22,
      color: "#FFFFFF",
      aod: false,
      source: "steps",
      metricDecoration: false,
      unit: "",
    } as any);
    design.layers.push({
      id: "date",
      name: "日期",
      kind: "date",
      x: 142,
      y: 125,
      w: 170,
      h: 26,
      size: 18,
      color: "#AAAAAA",
      aod: false,
      dateLocale: "en",
    } as any);
    await r.fulfill({
      json: { choices: [{ message: { content: JSON.stringify(design) } }] },
    });
  });
  await page.goto("/");
  await page.getByRole("button", { name: "AI 创建表盘", exact: false }).click();
  await page.getByLabel("生成方式", { exact: true }).selectOption("free");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "生成表盘项目", exact: true }).click();
  const draft = page.getByRole("region", { name: "待修复草稿" });
  await expect(draft).toBeVisible();
  await draft
    .getByRole("button", { name: /待修复 · 电量 \(battery\)/ })
    .click();
  await draft
    .getByRole("button", { name: "查找分组位置建议", exact: true })
    .click();
  await expect(
    draft.getByRole("button", { name: "确认应用位置建议 1", exact: true }),
  ).toBeVisible({ timeout: 30000 });
  await expect(
    draft.getByRole("table", { name: "分组位置变化" }).first(),
  ).toContainText("电量图标");
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toHaveCount(0);
  expect(calls).toBe(1);
  await draft
    .getByRole("button", { name: "确认应用位置建议 1", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toBeVisible();
  expect(calls).toBe(1);
  await page.getByRole("button", { name: "撤销草稿修改", exact: true }).click();
  await expect(draft).toBeVisible();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toHaveCount(0);
  expect(calls).toBe(1);
});
