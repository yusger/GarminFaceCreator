import { test, expect } from "@playwright/test";
import { build } from "vite";
import {
  analyzeDesignDraft,
  patchDraft,
  describeDraftPatch,
  removeOptionalDraftLayer,
} from "../src/designDrafts";
const choices = {
  name: "Recover",
  target: "venu445mm",
  deviceSize: "45mm",
  style: "DIGITAL" as const,
  seconds: false,
  date: false,
  dateLocale: "en" as const,
  sources: [],
  instruction: "retain editable motif",
};
function response(c: any) {
  return {
    backgroundColor: "#0B1B2B",
    layers: [
      {
        id: "clock",
        name: "主时间",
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
      ...(c.date
        ? [
            {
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
              dateLocale: c.dateLocale,
            },
          ]
        : []),
      ...c.sources.map((source: string, i: number) => ({
        id: "metric_" + i,
        name: source,
        kind: "metric",
        x: 72 + i * 106,
        y: 310,
        w: 90,
        h: 36,
        size: 22,
        color: "#FFFFFF",
        aod: false,
        source,
        unit: "",
        label: "",
        precision: 0,
        metricDecoration: false,
      })),
      {
        id: "subject",
        name: "太极主体",
        kind: "polygon",
        x: 80,
        y: 60,
        w: 90,
        h: 90,
        size: 1,
        color: "#FFFFFF",
        aod: false,
        polygonPoints: [
          [0, 0],
          [1, 0],
          [0, 0],
        ],
      },
    ],
  };
}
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
        name: "DraftHarness",
        formats: ["iife"],
      },
    },
  });
  harness = (Array.isArray(b) ? b[0] : b).output.find(
    (x) => x.type === "chunk" && x.isEntry,
  )!.code;
});
test("one invalid polygon preserves the valid clock but keeps subject data quarantined until a full valid repair", () => {
  const raw = JSON.stringify(response(choices)),
    draft = analyzeDesignDraft(raw, choices, []);
  expect(draft.kind).toBe("draft");
  if (draft.kind !== "draft") throw Error("not a draft");
  expect(draft.preview.layers.map((l) => l.kind)).toEqual(["time"]);
  expect(draft.entries[0].id).toBe("clock");
  expect(draft.entries[0].valid).toBe(true);
  expect(draft.entries[0].safeLayerId).toBe(draft.preview.layers[0].id);
  expect(draft.entries[1].valid).toBe(false);
  expect(draft.entries[1].issues[0].code).toBe("POLYGON_INVALID");
  const fixed = patchDraft(raw, 1, {
    polygonPoints: [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ],
  });
  expect(analyzeDesignDraft(fixed, choices, []).kind).toBe("valid");
  expect(JSON.parse(raw).layers[1].polygonPoints).toHaveLength(3);
  expect(
    describeDraftPatch(raw, 0, { size: 40, garminFont: "small" }).map(
      (change) => change.field,
    ),
  ).toEqual(["size", "garminFont"]);
  expect(() => patchDraft(raw, 0, { id: "replacement" })).toThrow();
  expect(() => removeOptionalDraftLayer(raw, 0)).toThrow("必需");
  const removed = removeOptionalDraftLayer(raw, 1);
  expect(removed.loss.original).toEqual(response(choices).layers[1]);
  expect(removed.loss.reason).toBe("user-confirmed-optional-decoration");
  const incomplete = JSON.stringify({ ...response(choices), layers: [] });
  expect(analyzeDesignDraft(incomplete, choices, []).kind).toBe("fatal");
  const duplicate = response(choices);
  duplicate.layers[1].id = "clock";
  expect(analyzeDesignDraft(JSON.stringify(duplicate), choices, []).kind).toBe(
    "fatal",
  );
  expect(analyzeDesignDraft("{bad JSON", choices, []).kind).toBe("fatal");
  const withUnknown = response(choices);
  (withUnknown.layers[1] as any).unknown = "quarantined";
  const unsets = patchDraft(JSON.stringify(withUnknown), 1, {
    set: {
      polygonPoints: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    },
    unset: ["unknown"],
  });
  expect(analyzeDesignDraft(unsets, choices, []).kind).toBe("valid");
});
test("draft IndexedDB preserves source, materials, undo and paid-repair counts independently of normal projects", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const raw = JSON.stringify(response(choices));
  const saved = await page.evaluate(
    async ({ raw, choices }) => {
      const h = (window as any).gfcIntent;
      const d = await h.saveDesignDraft({
        choices,
        references: [
          {
            id: "local_asset",
            name: "owned.png",
            usage: "asset",
            data: "data:image/png;base64,iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mP8/x8AAwMCAO+a3ioAAAAASUVORK5CYII=",
          },
        ],
        background: { mode: "auto", color: "#000000" },
        originalRaw: raw,
        currentRaw: raw,
        history: [{ raw, lossCount: 0 }],
        losses: [],
        normalizations: [],
        repair: { rounds: 2, changes: [], responses: ["patch1", "patch2"] },
      });
      const list = await h.listDesignDrafts();
      return {
        draft: list[0],
        kind: h.validateDesignDraft(list[0]).kind,
        count: list.length,
      };
    },
    { raw, choices },
  );
  expect(saved.count).toBe(1);
  expect(saved.kind).toBe("draft");
  expect(saved.draft.repair.rounds).toBe(2);
  expect(saved.draft.originalRaw).toBe(raw);
  expect(saved.draft.references[0].data).toMatch(/^data:image\/png/);
  expect(saved.draft.history[0].raw).toBe(raw);
  await page.reload();
  await page.addScriptTag({ content: harness });
  expect(
    await page.evaluate(async () => {
      const h = (window as any).gfcIntent;
      const d = (await h.listDesignDrafts())[0];
      return { rounds: d.repair.rounds, kind: h.validateDesignDraft(d).kind };
    }),
  ).toEqual({ rounds: 2, kind: "draft" });
});
test("113 draft can save, reopen, repair an isolated shape and adopt without another model or backend build", async ({
  page,
}) => {
  let calls = 0,
    builds = 0;
  await page.addInitScript(() =>
    localStorage.setItem(
      "gfc-profiles",
      JSON.stringify([
        {
          id: "draft-test",
          name: "Draft",
          url: "https://api.example.com/v1",
          model: "mock-model",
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
    const body = r.request().postDataJSON(),
      content = body.messages[1].content,
      p = JSON.parse(typeof content === "string" ? content : content[0].text);
    await r.fulfill({
      json: {
        choices: [
          { message: { content: JSON.stringify(response(p.choices)) } },
        ],
      },
    });
  });
  page.on("request", (r) => {
    if (r.method() === "POST" && r.url().endsWith("/api/builds")) builds++;
  });
  await page.goto("/");
  await page.getByRole("button", { name: "AI 创建表盘", exact: false }).click();
  await page.getByLabel("生成方式", { exact: true }).selectOption("free");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "生成表盘项目", exact: true }).click();
  const draft = page.getByRole("region", { name: "待修复草稿" });
  await expect(draft).toBeVisible();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toHaveCount(0);
  await expect(
    draft.getByRole("button", { name: /待修复 · 太极主体/ }),
  ).toBeVisible();
  await draft
    .getByRole("button", { name: "保存待修复草稿", exact: true })
    .click();
  await expect(
    page.getByText("待修复草稿已保存在当前浏览器；未创建正常项目。", {
      exact: true,
    }),
  ).toBeVisible();
  await page.getByLabel("关闭AI创建").click();
  await page.getByRole("button", { name: "AI 创建表盘", exact: false }).click();
  const restore = page.getByLabel("恢复待修复草稿", { exact: true });
  await expect(restore.locator("option")).toHaveCount(2);
  await restore.selectOption({ index: 1 });
  await draft.getByRole("button", { name: /可预览 · 主时间/ }).click();
  const handle = draft.getByLabel("右下缩放", { exact: true });
  await handle.scrollIntoViewIfNeeded();
  const box = await handle.boundingBox();
  if (!box) throw Error("no resize handle");
  await page.mouse.move(box.x + box.width / 2, box.y + box.height / 2);
  await page.mouse.down();
  await page.mouse.move(box.x + box.width / 2 + 9, box.y + box.height / 2 + 5, {
    steps: 3,
  });
  await page.mouse.up();
  await expect(draft).toBeVisible();
  await expect(
    draft.getByRole("button", { name: "撤销草稿修改", exact: true }),
  ).toBeEnabled();
  await draft
    .getByRole("button", { name: "撤销草稿修改", exact: true })
    .click();
  await draft.getByRole("button", { name: /待修复 · 太极主体/ }).click();
  await draft.getByLabel("草稿图层修改").fill(
    JSON.stringify({
      polygonPoints: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    }),
  );
  await draft
    .getByRole("button", { name: "应用草稿字段修改", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toBeVisible();
  expect(calls).toBe(1);
  expect(builds).toBe(0);
  await page.getByRole("button", { name: "撤销草稿修改", exact: true }).click();
  await expect(draft).toBeVisible();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toHaveCount(0);
  expect(calls).toBe(1);
  await draft.getByRole("button", { name: /待修复 · 太极主体/ }).click();
  await draft.getByLabel("草稿图层修改").fill(
    JSON.stringify({
      polygonPoints: [
        [0, 0],
        [1, 0],
        [1, 1],
        [0, 1],
      ],
    }),
  );
  await draft
    .getByRole("button", { name: "应用草稿字段修改", exact: true })
    .click();
  await page
    .getByRole("button", { name: "采用设计并编辑", exact: true })
    .click();
  await expect(page.locator(".ai-design-dialog")).toHaveCount(0);
  expect(calls).toBe(1);
  expect(builds).toBe(0);
});

test("draft storage cap cannot be bypassed by supplying a new explicit ID", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const result = await page.evaluate(
    async ({ raw, choices }) => {
      const h = (window as any).gfcIntent,
        input = {
          choices,
          references: [],
          background: { mode: "auto", color: "#000000" },
          originalRaw: raw,
          currentRaw: raw,
          history: [],
          losses: [],
          normalizations: [],
          repair: { rounds: 0, changes: [], responses: [] },
        };
      let first: any;
      for (let n = 0; n < 5; n++) {
        const d = await h.saveDesignDraft(input);
        if (!first) first = d;
      }
      let error = "";
      try {
        await h.saveDesignDraft({ ...input, id: "explicit-sixth" });
      } catch (e) {
        error = (e as Error).message;
      }
      await h.saveDesignDraft({ ...input, id: first.id });
      return { error, count: (await h.listDesignDrafts()).length };
    },
    { raw: JSON.stringify(response(choices)), choices },
  );
  expect(result.error).toContain("5份");
  expect(result.count).toBe(5);
});
