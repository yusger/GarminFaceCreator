import { test, expect } from "@playwright/test";
import { build } from "vite";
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
        name: "ReadabilityHarness",
        formats: ["iife"],
      },
    },
  });
  harness = (Array.isArray(b) ? b[0] : b).output.find(
    (x) => x.type === "chunk" && x.isEntry,
  )!.code;
});
test("rendered readability keeps program layouts valid across device/time/data scenarios", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const failures = await page.evaluate(async () => {
    const h = (window as any).gfcIntent,
      result: any[] = [];
    for (const [target, deviceSize] of [
      ["venu445mm", "45mm"],
      ["venu441mm", "41mm"],
    ])
      for (const style of ["DIGITAL", "ANALOG", "HYBRID"])
        for (const n of [0, 1, 3, 5]) {
          const c = {
              name: "Read",
              target,
              deviceSize,
              style,
              date: true,
              dateLocale: "en",
              seconds: true,
              sources: [
                "heartRate",
                "steps",
                "battery",
                "calories",
                "distance",
              ].slice(0, n),
              instruction: "",
              complexity: 3,
            },
            intent = {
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
              motif: "yinYang",
              aodSources: c.sources.slice(0, 1),
            };
          const out = await h.instantiateLayoutIntent(
              JSON.stringify(intent),
              c,
              [],
            ),
            report = await h.inspectReadability(
              out.project,
              {
                time: "09:41",
                seconds: 24,
                heartRate: 72,
                steps: 4500,
                battery: 78,
              },
              out.raw,
            );
          if (report.errors.length)
            result.push({
              target,
              style,
              n,
              errors: report.errors.slice(0, 4),
            });
        }
    return result;
  });
  expect(failures).toEqual([]);
});

test("glyph checks separate box overlap, real collisions, states, occlusion, chart text and advisory risks", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const r = await page.evaluate(async () => {
    const h = (window as any).gfcIntent,
      p = h.project("Check", true),
      d = {
        time: "09:41",
        seconds: 24,
        heartRate: 72,
        steps: 4500,
        battery: 78,
      };
    const metric = (id: string, x: number, source = "heartRate") => ({
      ...h.layer("metric"),
      id,
      name: id,
      x,
      y: 300,
      w: 150,
      h: 36,
      size: 20,
      source,
      label: "",
      unit: "",
      textAlign: "left",
      threshold: false,
      metricDecoration: false,
      color: "#FFFFFF",
      aod: false,
    });
    p.backgroundColor = "#000000";
    p.layers = [metric("a", 90), metric("b", 210, "battery")];
    p.layers[0].w = 220;
    const rough = h.designLayoutIssues(p.layers).length,
      preflight = h.preflightLayoutIssues(p.layers).length,
      separated = await h.inspectReadability(p, d);
    p.layers = [
      {
        ...metric("long", 180, "temperature"),
        w: 78,
        precision: 1,
        unit: "°C",
      },
    ];
    const long = await h.inspectReadability(p, d);
    p.layers[0].missingValue = "DATA NOT AVAILABLE";
    const missing = await h.inspectReadability(p, d);
    p.layers = [
      { ...metric("a", 160), rotation: 45 },
      { ...metric("b", 160, "battery"), rotation: -45 },
    ];
    const rotatedSeparated = await h.inspectReadability(p, d);
    p.layers = p.layers.map((l: any) => ({ ...l, textAlign: "center" }));
    const rotated = await h.inspectReadability(p, d);
    p.layers = [
      {
        ...metric("a", 170),
        visibility: { source: "battery", max: 50 },
        aod: true,
        aodColor: "#999999",
      },
      {
        ...metric("b", 170, "battery"),
        visibility: { source: "battery", min: 50 },
        aod: true,
        aodColor: "#999999",
      },
    ];
    const exclusive = await h.inspectReadability(p, d);
    const clock = {
      ...h.layer("time"),
      id: "clock",
      name: "clock",
      x: 90,
      y: 175,
      w: 274,
      h: 80,
      size: 64,
      color: "#FFFFFF",
      timePart: "full",
      aod: false,
    };
    p.layers = [
      {
        ...h.layer("circle"),
        x: 0,
        y: 0,
        w: 454,
        h: 454,
        color: "#000000",
        fillEnabled: true,
        strokeEnabled: false,
      },
      clock,
      { ...h.layer("ring"), x: 8, y: 8, w: 438, h: 438, ringSource: "static" },
      { ...h.layer("hand"), x: 80, y: 80, w: 294, h: 294 },
    ];
    const decoration = await h.inspectReadability(p, d);
    p.layers.push({
      ...h.layer("rect"),
      id: "cover",
      name: "cover",
      x: 110,
      y: 160,
      w: 250,
      h: 110,
      fillEnabled: true,
      color: "#000000",
      opacity: 1,
      aod: false,
    });
    const covered = await h.inspectReadability(p, d);
    p.layers = [{ ...metric("tiny", 180), size: 10, color: "#444444" }];
    const risks = await h.inspectReadability(p, d);
    p.layers = [{ ...metric("invisible", 180), opacity: 0 }];
    const invisible = await h.inspectReadability(p, d);
    p.layers = [
      {
        ...h.layer("chart"),
        id: "chart",
        name: "chart",
        x: 150,
        y: 150,
        w: 90,
        h: 90,
        size: 18,
        source: "steps",
        aod: false,
        chart: {
          ...h.defaultChart,
          title: "A VERY LONG HISTORY TITLE",
          showTitle: true,
          showLabels: true,
        },
      },
    ];
    const chart = await h.inspectReadability(p, d);
    p.layers = [
      {
        ...h.layer("image"),
        id: "local-bg",
        assetId: "background-owned",
        x: 0,
        y: 0,
        w: 454,
        h: 454,
        aod: false,
      },
      { ...clock, id: "new-clock", w: 20 },
    ];
    const remap = await h.inspectReadability(
      p,
      d,
      JSON.stringify({ layers: [{ id: "raw-clock" }] }),
    );
    return {
      rough,
      preflight,
      separated: separated.errors,
      long: long.errors.map((e: any) => [e.code, e.scenario]),
      missing: missing.errors.map((e: any) => [e.code, e.scenario]),
      rotated: rotated.errors.map((e: any) => e.code),
      rotatedSeparated: rotatedSeparated.errors.map((e: any) => e.code),
      exclusive: exclusive.errors,
      decoration: decoration.errors,
      covered: covered.errors.map((e: any) => e.code),
      risks: risks.warnings.map((e: any) => e.code),
      invisible: invisible.errors.map((e: any) => e.code),
      chart: chart.errors.map((e: any) => e.code),
      remap: remap.errors
        .filter((e: any) => e.code === "TEXT_OVERFLOW")
        .map((e: any) => [e.layerId, e.index]),
    };
  });
  expect(r.rough).toBeGreaterThan(0);
  expect(r.preflight).toBe(0);
  expect(r.separated).toEqual([]);
  expect(r.long).toContainEqual(["TEXT_OVERFLOW", "long"]);
  expect(r.missing).toContainEqual(["TEXT_OVERFLOW", "missing"]);
  expect(r.rotated).toContain("TEXT_COLLISION");
  expect(r.rotatedSeparated).not.toContain("TEXT_COLLISION");
  expect(r.exclusive).toEqual([]);
  expect(r.decoration).toEqual([]);
  expect(r.covered).toContain("CONTENT_OCCLUDED");
  expect(r.risks).toContain("LOW_CONTRAST");
  expect(r.risks).toContain("SMALL_TEXT");
  expect(r.invisible).toContain("INVISIBLE_REQUIRED");
  expect(r.chart).toContain("CHART_TEXT_OVERFLOW");
  expect(r.remap.length).toBeGreaterThan(0);
  expect(r.remap.every((e: any) => e[0] === "raw-clock" && e[1] === 0)).toBe(
    true,
  );
});
test("baseline alignment preserves the reference, bindings and font choice in both physical sizes and rejects locks", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const result = await page.evaluate(async () => {
    const h = (window as any).gfcIntent,
      d = {
        time: "09:41",
        seconds: 24,
        heartRate: 72,
        steps: 4500,
        battery: 78,
      },
      results = [];
    for (const [target, deviceSize] of [
      ["venu445mm", "45mm"],
      ["venu441mm", "41mm"],
    ]) {
      const p = h.project("Baselines", true);
      p.target = target;
      p.deviceSize = deviceSize;
      p.backgroundColor = "#000000";
      p.layers = [
        {
          ...h.layer("time"),
          id: "clock",
          x: 90,
          y: 175,
          w: 274,
          h: 80,
          size: 64,
          color: "#FFFFFF",
          aod: false,
        },
        {
          ...h.layer("text"),
          id: "unit",
          x: 320,
          y: 275,
          w: 60,
          h: 30,
          size: 20,
          text: "km",
          textAlign: "left",
          color: "#FFFFFF",
          aod: false,
        },
      ];
      const next = await h.alignReadoutBaselines(
          p,
          ["clock", "unit"],
          "clock",
          d,
        ),
        report = await h.inspectReadability(next, d),
        scale = target === "venu445mm" ? 1 : 390 / 454;
      let locked = "";
      try {
        await h.alignReadoutBaselines(
          {
            ...p,
            layers: p.layers.map((l: any) =>
              l.id === "unit" ? { ...l, locked: true } : l,
            ),
          },
          ["clock", "unit"],
          "clock",
          d,
        );
      } catch (e) {
        locked = (e as Error).message;
      }
      results.push({
        sameReference:
          JSON.stringify(next.layers[0]) === JSON.stringify(p.layers[0]),
        delta:
          Math.abs(
            report.baselines.clock.active - report.baselines.unit.active,
          ) * scale,
        text: next.layers[1].text,
        font: next.layers[1].garminFont,
        originalFont: p.layers[1].garminFont,
        locked,
        errors: report.errors,
      });
    }
    return results;
  });
  for (const r of result) {
    expect(r.sameReference).toBe(true);
    expect(r.delta).toBeLessThanOrEqual(1);
    expect(r.text).toBe("km");
    expect(r.font).toBe(r.originalFont);
    expect(r.locked).toContain("未锁定");
    expect(r.errors).toEqual([]);
  }
});

test("font loading failure is never reported as a passed readability check", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  await page.route("**/fonts/Unavailable.ttf", (r) =>
    r.fulfill({ status: 404, body: "not found" }),
  );
  const error = await page.evaluate(async () => {
    const h = (window as any).gfcIntent,
      p = h.project("Missing font", true);
    p.layers = [
      {
        ...h.layer("time"),
        customFont: {
          id: "unavailable",
          file: "Unavailable.ttf",
          family: "Unavailable",
        },
      },
    ];
    try {
      await h.inspectReadability(p, {
        time: "09:41",
        seconds: 0,
        heartRate: 72,
        steps: 4500,
        battery: 78,
      });
      return "passed";
    } catch (e) {
      return (e as Error).message;
    }
  });
  expect(error).toContain("字体加载失败");
});
test("113 creation exposes state-based readability preview before adoption and inspector checks afterwards", async ({
  page,
}) => {
  let calls = 0;
  await page.addInitScript(() =>
    localStorage.setItem(
      "gfc-profiles",
      JSON.stringify([
        {
          id: "readable",
          name: "Readable",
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
    const request = r.request().postDataJSON(),
      content = request.messages[1].content,
      c = JSON.parse(
        typeof content === "string" ? content : content[0].text,
      ).choices;
    const common = { color: "#FFFFFF", size: 22, aod: false },
      layers: any[] = [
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
      ];
    if (c.date)
      layers.push({
        ...common,
        id: "date",
        name: "日期",
        kind: "date",
        x: 142,
        y: 125,
        w: 170,
        h: 26,
        size: 18,
        dateLocale: c.dateLocale,
      });
    c.sources.forEach((source: string, i: number) =>
      layers.push({
        ...common,
        id: "data_" + i,
        name: source,
        kind: "metric",
        x: 72 + i * 106,
        y: 310,
        w: 90,
        h: 36,
        source,
        unit: "",
        label: "",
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
  await page.goto("/");
  await page.getByRole("button", { name: "AI 创建表盘", exact: false }).click();
  await page.getByLabel("生成方式", { exact: true }).selectOption("free");
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "下一步", exact: true }).click();
  await page.getByRole("button", { name: "生成表盘项目", exact: true }).click();
  await expect(
    page.getByRole("button", { name: "采用设计并编辑", exact: true }),
  ).toBeVisible({ timeout: 30000 });
  const checks = page.locator(".ai-design-result [data-readability-checks]");
  await checks.locator("summary").click();
  await checks.getByRole("button", { name: "检查可读性", exact: true }).click();
  await expect(
    checks.getByLabel("可读性问题状态", { exact: true }),
  ).toBeVisible();
  await checks
    .getByLabel("可读性问题状态", { exact: true })
    .selectOption("long");
  await expect(page.locator(".ai-design-result svg").first()).toContainText(
    "99999",
  );
  await page
    .getByRole("checkbox", { name: "查看息屏预览", exact: true })
    .check();
  await expect(page.locator(".ai-design-result svg").first()).not.toContainText(
    "99999",
  );
  expect(calls).toBe(1);
  await page
    .getByRole("button", { name: "采用设计并编辑", exact: true })
    .click();
  await expect(page.locator(".ai-design-dialog")).toHaveCount(0);
  const inspector = page.locator(".inspector [data-readability-checks]");
  await expect(inspector).toBeVisible();
  await inspector.locator("summary").click();
  await expect(
    inspector.getByRole("button", { name: "对齐文字基线", exact: true }),
  ).toBeDisabled();
});

test("chalk central-baseline dates stay separate from the lower clock as rendered by Scene", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const r = await page.evaluate(async () => {
    const h = (window as any).gfcIntent,
      p = h.project("Chalk baselines", true);
    p.backgroundColor = "#000000";
    p.layers = [
      {
        ...h.layer("date"),
        id: "date",
        x: 102,
        y: 318,
        w: 250,
        h: 25,
        size: 16,
        garminFont: "chalk",
        dateLocale: "en",
        aod: false,
        color: "#8A93A0",
      },
      {
        ...h.layer("time"),
        id: "clock",
        x: 87,
        y: 335,
        w: 280,
        h: 69,
        size: 62,
        garminFont: "chalk",
        aod: true,
        aodSize: 54,
        aodColor: "#888888",
        color: "#E8ECF1",
      },
    ];
    const report = await h.inspectReadability(p, {
      time: "12:34",
      seconds: 30,
      calendarDate: "2026-11-29",
      heartRate: 80,
      steps: 4500,
      battery: 50,
    });
    return { errors: report.errors, baselines: report.baselines };
  });
  expect(r.errors).toEqual([]);
  expect(r.baselines.date.active).toBeGreaterThan(330.5);
  expect(r.baselines.clock.active).toBeGreaterThan(369.5);
});
