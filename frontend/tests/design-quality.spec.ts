import { test, expect } from "@playwright/test";
import { build } from "vite";
let harness: string;
test.beforeAll(async () => {
  const r = await build({
    configFile: false,
    logLevel: "silent",
    build: {
      write: false,
      minify: false,
      lib: {
        entry: "frontend/tests/fixtures/layoutIntentHarness.ts",
        name: "QualityHarness",
        formats: ["iife"],
      },
    },
  });
  harness = (Array.isArray(r) ? r[0] : r).output.find(
    (x) => x.type === "chunk" && x.isEntry,
  )!.code;
});
test("native design output parameters are capability gated and do not claim strict schema", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const r = await page.evaluate(() => {
    const h = (window as any).gfcIntent,
      base = { url: "https://api.example.com/v1", model: "unknown" };
    return {
      unknown: h.designOutputParameters(base),
      deepseek: h.designOutputParameters({
        ...base,
        url: "https://api.deepseek.com/v1",
        model: "deepseek-flash",
      }),
      future: h.designOutputParameters({
        ...base,
        url: "https://api.deepseek.com/v1",
        model: "unverified",
      }),
      compatible: h.designOutputParameters({
        ...base,
        designOutput: "compat",
        modelParameters: { unknown: ["response_format"] },
      }),
      metadata: h.designOutputParameters({
        ...base,
        modelParameters: { unknown: ["response_format"] },
      }),
      schema: h.designOutputParameters(
        {
          ...base,
          designOutput: "schema",
          url: "https://openrouter.ai/api/v1",
        },
        { type: "object" },
      ),
      repair: h.designOutputParameters({ ...base, designOutput: "schema" }),
    };
  });
  expect(r.unknown).toEqual({});
  expect(r.future).toEqual({});
  expect(r.compatible).toEqual({});
  expect(r.deepseek.response_format.type).toBe("json_object");
  expect(r.metadata.response_format.type).toBe("json_object");
  expect(r.schema.response_format.json_schema.strict).toBe(false);
  expect(r.schema.provider.require_parameters).toBe(true);
  expect(r.repair.response_format.type).toBe("json_object");
});
test("exact design cache excludes keys, invalidates content changes, retains failed run outputs and never resets repair budget", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const r = await page.evaluate(async () => {
    const h = (window as any).gfcIntent,
      p = {
        id: "q",
        name: "Q",
        url: "https://api.example.com/v1",
        model: "mock",
        key: "private-test-secret",
        remember: false,
        temperature: 0.2,
        tokens: 4096,
      },
      choices = {
        name: "Quality",
        target: "venu445mm",
        deviceSize: "45mm",
        style: "DIGITAL",
        date: true,
        dateLocale: "en",
        seconds: false,
        sources: ["steps"],
        instruction: "clean",
        complexity: 3,
      },
      bg = { mode: "solid", color: "#000000" },
      refs = [
        {
          id: "a",
          name: "a",
          usage: "asset",
          data: "data:image/png;base64,AAAA",
        },
      ],
      key = h.designCacheIdentity(p, choices, refs, bg),
      task = h.startDesignTask();
    await h.reserveDesignRequest(task.id, "initial");
    await h.reserveDesignRequest(task.id, "repair");
    const value = {
      originalRaw: '{"failed":true}',
      currentRaw: '{"stillFailed":true}',
      normalizations: [],
      repair: { rounds: 1, changes: [], responses: ["invalid patch"] },
      task: h.readDesignTask(task.id),
    };
    await h.putDesignCache(key, value);
    const hit = await h.findDesignCache(key);
    await h.reserveDesignRequest(task.id, "repair");
    const resumed = h.resumeDesignTask(hit.task);
    let over = "";
    try {
      await h.reserveDesignRequest(task.id, "repair");
    } catch (e) {
      over = (e as Error).message;
    }
    const changed = await Promise.all(
      [
        h.designCacheIdentity(
          p,
          { ...choices, instruction: "changed" },
          refs,
          bg,
        ),
        h.designCacheIdentity({ ...p, tokens: 2048 }, choices, refs, bg),
        h.designCacheIdentity(
          p,
          choices,
          [{ ...refs[0], data: "data:image/png;base64,AAAB" }],
          bg,
        ),
        h.designCacheIdentity(p, choices, refs, { ...bg, color: "#111111" }),
      ].map((k) => h.findDesignCache(k)),
    );
    const refreshedKey = h.designCacheIdentity(
      { ...p, key: "another-key", remember: true },
      choices,
      refs,
      bg,
    );
    for (let i = 0; i < 6; i++) {
      const t = h.startDesignTask();
      await h.reserveDesignRequest(t.id, "initial");
      await h.putDesignCache(key + i, {
        ...value,
        task: h.readDesignTask(t.id),
      });
    }
    const runs = await h.readDesignRuns();
    return {
      sameKey: refreshedKey === key,
      secret: key.includes(p.key),
      hit,
      changed,
      resumed,
      over,
      runCount: runs.length,
      original: runs.find((r: any) => r.id === task.id)?.originalRaw,
    };
  });
  expect(r.sameKey).toBe(true);
  expect(r.secret).toBe(false);
  expect(r.hit.repair.rounds).toBe(1);
  expect(r.changed).toEqual([null, null, null, null]);
  expect(r.resumed.repairs).toBe(2);
  expect(r.over).toContain("最多");
  expect(r.runCount).toBe(7);
  expect(r.original).toBe('{"failed":true}');
});

test("task reservations are atomic across simultaneous repair attempts", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const r = await page.evaluate(async () => {
    const h = (window as any).gfcIntent,
      t = h.startDesignTask();
    await h.reserveDesignRequest(t.id, "initial");
    const results = await Promise.allSettled([
      h.reserveDesignRequest(t.id, "repair"),
      h.reserveDesignRequest(t.id, "repair"),
      h.reserveDesignRequest(t.id, "repair"),
    ]);
    return {
      statuses: results.map((r) => r.status),
      task: h.readDesignTask(t.id),
    };
  });
  expect(r.statuses.filter((s) => s === "fulfilled")).toHaveLength(2);
  expect(r.statuses.filter((s) => s === "rejected")).toHaveLength(1);
  expect(r.task.repairs).toBe(2);
});
test("benchmark keeps failure denominators, original outputs and unattempted SDK/visual separate", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const r = await page.evaluate(() => {
    const h = (window as any).gfcIntent;
    return h.summarizeDesignBenchmark([
      {
        caseId: "a",
        origin: "mock",
        initial: { raw: "bad", structure: false, design: false },
        repairs: [
          { raw: "patch1", design: false },
          { raw: "patch2", design: true },
        ],
        sdk: true,
        visual: false,
        usage: { total_tokens: 100 },
      },
      {
        caseId: "b",
        origin: "mock",
        initial: { raw: "good", structure: true, design: true },
        repairs: [],
      },
      {
        caseId: "c",
        origin: "mock",
        initial: { raw: "fail", structure: true, design: false },
        repairs: [],
        sdk: false,
      },
    ]);
  });
  expect(r.firstDesign).toEqual({ passed: 1, attempted: 3, rate: 1 / 3 });
  expect(r.withinBudget.passed).toBe(2);
  expect(r.sdk).toEqual({ passed: 1, attempted: 2, rate: 0.5 });
  expect(r.manualVisual).toEqual({ passed: 0, attempted: 1, rate: 0 });
  expect(r.requests).toBe(5);
  expect(r.records[0].initial.raw).toBe("bad");
  expect(r.origins.paid).toBe(0);
});

async function profileAndOpen(page: import("@playwright/test").Page) {
  await page.addInitScript(() =>
    localStorage.setItem(
      "gfc-profiles",
      JSON.stringify([
        {
          id: "quality",
          name: "Quality",
          url: "https://api.example.com/v1",
          model: "mock",
          key: "",
          remember: false,
          temperature: 0.2,
          tokens: 4096,
          designOutput: "json",
        },
      ]),
    ),
  );
  await page.goto("/");
  await page.getByRole("button", { name: "AI 创建表盘", exact: false }).click();
}
async function toGenerate(page: import("@playwright/test").Page) {
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
}
test("113 caches editable designs explicitly, makes fresh regeneration requests and archives both tasks", async ({
  page,
}) => {
  let calls = 0,
    builds = 0;
  await page.route("https://api.example.com/v1/chat/completions", async (r) => {
    calls++;
    const b = r.request().postDataJSON(),
      c = JSON.parse(b.messages[1].content).choices;
    expect(b.response_format).toEqual({ type: "json_object" });
    await r.fulfill({
      json: {
        usage: { total_tokens: 123 },
        choices: [
          {
            message: {
              content: JSON.stringify({
                protocol: "gfc-layout-intent-v1",
                composition: "balanced",
                palette: {
                  background: "#0B1B2B",
                  primary: "#E8EDF2",
                  secondary: "#A0B0C0",
                  accent: "#20DBD0",
                  aod: "#778899",
                },
                fonts: { clock: "rajdhani_bold", data: "rajdhani_light" },
                density: "comfortable",
                sourceOrder: c.sources,
                labels: "short",
                motif: "none",
                aodSources: [],
              }),
            },
          },
        ],
      },
    });
  });
  page.on("request", (r) => {
    if (r.url().endsWith("/api/builds") && r.method() === "POST") builds++;
  });
  await profileAndOpen(page);
  await toGenerate(page);
  await page.getByRole("button", { name: "生成表盘项目", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toBeVisible();
  await page
    .getByRole("button", { name: "复用已有设计（不调用模型）", exact: true })
    .click();
  await expect(
    page.getByText(
      "已复用并重新校验浏览器设计；未调用模型，采用前仍会再次检查。",
      { exact: true },
    ),
  ).toBeVisible();
  expect(calls).toBe(1);
  await page.getByRole("button", { name: "重新生成设计", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toBeVisible();
  expect(calls).toBe(2);
  const download = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "下载设计任务记录", exact: true })
    .click();
  const { readFile } = await import("node:fs/promises");
  const records = JSON.parse(
    await readFile((await (await download).path())!, "utf-8"),
  ).records;
  expect(records).toHaveLength(2);
  expect(new Set(records.map((r: any) => r.task.id)).size).toBe(2);
  await page.getByRole("button", { name: "关闭AI创建", exact: true }).click();
  await page.getByRole("button", { name: "AI 创建表盘", exact: false }).click();
  await toGenerate(page);
  await page
    .getByRole("button", { name: "复用已有设计（不调用模型）", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toBeVisible();
  expect(calls).toBe(2);
  expect(builds).toBe(0);
  await page
    .getByLabel("设计提示词", { exact: true })
    .fill("different request");
  await page
    .getByRole("button", { name: "复用已有设计（不调用模型）", exact: true })
    .click();
  await expect(
    page.getByText("没有与当前型号、需求、资源及模型参数完全匹配的设计缓存。", {
      exact: true,
    }),
  ).toBeVisible();
  expect(calls).toBe(2);
});
test("113 cache restore cannot reset two consumed explicit repair attempts", async ({
  page,
}) => {
  let calls = 0;
  await page.route("https://api.example.com/v1/chat/completions", async (r) => {
    calls++;
    const b = r.request().postDataJSON(),
      p = JSON.parse(b.messages[1].content);
    if (p.protocol === "gfc-design-repair-v1") {
      await r.fulfill({
        json: {
          choices: [
            {
              message: {
                content: JSON.stringify({
                  patches: [
                    { id: "data_0", set: { x: 448 - calls }, unset: [] },
                  ],
                }),
              },
            },
          ],
        },
      });
      return;
    }
    const common = { size: 22, color: "#FFFFFF", aod: false };
    const layers: any[] = [
      {
        ...common,
        id: "clock",
        name: "主时间",
        kind: "time",
        x: 90,
        y: 175,
        w: 274,
        h: 80,
        size: 64,
        aod: true,
        aodColor: "#778899",
        timePart: "full",
      },
      {
        ...common,
        id: "date",
        name: "日期",
        kind: "date",
        x: 142,
        y: 125,
        w: 170,
        h: 26,
        size: 18,
        dateLocale: "en",
      },
    ];
    p.choices.sources.forEach((source: string, i: number) =>
      layers.push({
        ...common,
        id: "data_" + i,
        name: source,
        kind: "metric",
        x: i === 0 ? 449 : 72 + i * 106,
        y: 310,
        w: 90,
        h: 36,
        source,
        label: "",
        unit: "",
        precision: 0,
        metricDecoration: false,
      }),
    );
    await r.fulfill({
      json: {
        choices: [
          {
            message: {
              content: JSON.stringify({ backgroundColor: "#000000", layers }),
            },
          },
        ],
      },
    });
  });
  await profileAndOpen(page);
  await page.getByLabel("生成方式", { exact: true }).selectOption("free");
  await toGenerate(page);
  await page.getByRole("button", { name: "生成表盘项目", exact: true }).click();
  await page
    .getByRole("button", { name: "AI 局部修复（0/2）", exact: true })
    .click();
  await page
    .getByRole("button", { name: "AI 局部修复（1/2）", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "AI 局部修复（2/2）", exact: true }),
  ).toBeDisabled();
  await expect.poll(()=>calls).toBe(3);
  // Await the serialized cache write before closing, as the UI download does.
  const done = page.waitForEvent("download");
  await page
    .getByRole("button", { name: "下载设计任务记录", exact: true })
    .click();
  await done;
  await page.getByRole("button", { name: "关闭AI创建", exact: true }).click();
  await page.getByRole("button", { name: "AI 创建表盘", exact: false }).click();
  await page.getByLabel("生成方式", { exact: true }).selectOption("free");
  await toGenerate(page);
  await page
    .getByRole("button", { name: "复用已有设计（不调用模型）", exact: true })
    .click();
  await expect(
    page.getByRole("button", { name: "AI 局部修复（2/2）", exact: true }),
  ).toBeDisabled();
  await expect.poll(()=>calls).toBe(3);
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toHaveCount(0);
});
