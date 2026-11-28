import { test, expect } from "@playwright/test";
import { build } from "vite";
import { readFile } from "node:fs/promises";
let harness: string;
test.beforeAll(async () => {
  const b = await build({
    configFile: false,
    logLevel: "silent",
    define: { "process.env.NODE_ENV": JSON.stringify("production") },
    build: {
      write: false,
      minify: false,
      lib: {
        entry: "scripts/reference-design-harness.ts",
        name: "ReferenceQuality",
        formats: ["iife"],
      },
    },
  });
  harness = (Array.isArray(b) ? b[0] : b).output.find(
    (x) => x.type === "chunk" && x.isEntry,
  )!.code;
});
test("PulseManiac selects exactly one body at all four-state boundaries, missing HR and AOD", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const r = await page.evaluate(async () => {
    const h = (window as any).gfcReferenceDesign,
      p = await h.loadReferencePackage(
        h.referenceAttributions.find((d: any) => d.template === "pulsemaniac"),
      ),
      bodies = p.layers.filter(
        (l: any) =>
          l.kind === "image" &&
          l.visibility &&
          !l.libraryIcon &&
          !l.assetId?.endsWith("-heart"),
      );
    return [null, 0, 99, 100, 119, 120, 140, 141, 160].map((hr) => ({
      hr,
      active: bodies.flatMap((l: any, i: number) =>
        h.conditionVisible(l.visibility, { heartRate: hr }) ? [i] : [],
      ),
      aod: bodies.flatMap((l: any, i: number) =>
        l.aod && h.conditionVisible(l.visibility, { heartRate: hr }, true)
          ? [i]
          : [],
      ),
    }));
  });
  expect(r.map((x) => x.active)).toEqual([
    [0],
    [0],
    [0],
    [1],
    [1],
    [2],
    [2],
    [3],
    [3],
  ]);
  expect(r.every((x) => JSON.stringify(x.aod) === "[0]")).toBe(true);
});
test("trail battery bounds contain real glyphs without moving a single displayed pixel in all themes and both sizes", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const design = JSON.parse(
    await readFile("resources/default-watchfaces/trail/design.json", "utf-8"),
  );
  const r = await page.evaluate(async (design) => {
    const h = (window as any).gfcReferenceDesign,
      hydrated = await h.loadReferencePackage(
        h.referenceAttributions.find((d: any) => d.template === "trail"),
      ),
      images = new Map(hydrated.layers.map((l: any) => [l.id, l.image])),
      after = structuredClone(design);
    for (const layers of [after.layers, after.multiDevice.master])
      for (const l of layers) if (images.get(l.id)) l.image = images.get(l.id);
    const result = [];
    for (const target of ["venu445mm", "venu441mm"]) {
      const q = h.projectForDevice(
        after,
        h.deviceKey({
          target,
          deviceSize: target === "venu445mm" ? "45mm" : "41mm",
        }),
      );
      for (const theme of q.themes.presets) {
        const p = { ...q, themes: { ...q.themes, activeId: theme.id } },
          old = structuredClone(p);
        for (const l of old.layers)
          if (l.id.endsWith("_battery_value")) {
            l.y = 403;
            l.h = 22;
          }
        const preview = {
          time: "12:34",
          seconds: 30,
          calendarDate: "2026-11-29",
          heartRate: 80,
          steps: 4500,
          battery: 50,
        };
        const before = await h.captureWatchface(old, preview, false),
          next = await h.captureWatchface(p, preview, false),
          report = await h.inspectReadability(p, preview);
        result.push({
          target,
          theme: theme.id,
          identical: before.data === next.data,
          errors: report.errors,
        });
      }
    }
    return result;
  }, design);
  expect(r).toHaveLength(6);
  for (const x of r) {
    expect(x.identical, x.target + "/" + x.theme).toBe(true);
    expect(x.errors, x.target + "/" + x.theme).toEqual([]);
  }
});

test("SkyRing editable readings fit fixed long and negative cases while sample solar/history labels remain explicit static text", async ({
  page,
}) => {
  await page.goto("/");
  await page.addScriptTag({ content: harness });
  const design = JSON.parse(
    await readFile("resources/default-watchfaces/skyring/design.json", "utf-8"),
  );
  const r = await page.evaluate(async (design) => {
    const h = (window as any).gfcReferenceDesign,
      p = await h.loadReferencePackage(
        h.referenceAttributions.find((d: any) => d.template === "skyring"),
      );
    p.layers = p.layers.map((l: any) => ({
      ...l,
      ...design.layers.find((s: any) => s.id === l.id),
    }));
    const report = await h.inspectReadability(p, {
      time: "12:34",
      seconds: 30,
      calendarDate: "2026-11-29",
      heartRate: 80,
      steps: 4500,
      battery: 50,
    });
    return {
      errors: report.errors,
      staticRange: p.layers.find((l: any) => l.id === "skyring-150"),
      source: p.layers.find((l: any) => l.id === "skyring-155").source,
    };
  }, design);
  expect(r.errors).toEqual([]);
  expect(r.staticRange.kind).toBe("text");
  expect(r.staticRange.text).toBe("25/18");
  expect(r.source).toBe("windSpeed");
});
