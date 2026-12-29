// Run after npm run prebuild when changing a built-in design.
import { chromium } from "@playwright/test";
import { createServer } from "vite";
import { mkdir, writeFile } from "node:fs/promises";

const server = await createServer({
  configFile: "frontend/vite.config.ts",
  server: { host: "127.0.0.1", port: 5196, strictPort: true },
});
await server.listen();
let browser;
try {
  browser = await chromium.launch({ channel: process.env.PLAYWRIGHT_CHANNEL });
  const page = await browser.newPage();
  const body = await server.transformIndexHtml(
    "/",
    "<html><head></head><body></body></html>",
  );
  await page.route("**/", (r) => r.fulfill({ contentType: "text/html", body }));
  await page.goto(server.resolvedUrls.local[0]);
  const covers = await page.evaluate(async () => {
    const { referenceAttributions } = await import("/src/attribution.ts");
    const { loadReferencePackage } = await import("/src/builtins.ts");
    const { captureWatchface } = await import("/src/watchfaceCapture.tsx");
    const { deviceLabel } = await import("/src/devices.ts");
    const results = [];
    for (const ref of referenceAttributions) {
      const project = await loadReferencePackage(ref);
      const shot = await captureWatchface(project, {
        time: "09:41",
        heartRate: 72,
        steps: 8642,
        battery: 78,
        seconds: 24,
        calendarDate: "2026-11-23",
        date: "MON 23",
        utcOffsetMinutes: 480,
      });
      const image = new Image();
      image.src = shot.data;
      await image.decode();
      const canvas = document.createElement("canvas");
      canvas.width = canvas.height = 320;
      const ctx = canvas.getContext("2d");
      ctx.imageSmoothingQuality = "high";
      ctx.drawImage(image, 0, 0, 320, 320);
      results.push([
        ref.template,
        deviceLabel(project),
        canvas.toDataURL("image/webp", 0.9).split(",")[1],
      ]);
    }
    return results;
  });
  const dir = "frontend/src/covers";
  await mkdir(dir, { recursive: true });
  for (const [name, , data] of covers)
    await writeFile(dir + "/" + name + ".webp", Buffer.from(data, "base64"));
  await writeFile(
    dir + "/devices.json",
    JSON.stringify(
      Object.fromEntries(covers.map(([name, label]) => [name, label])),
      null,
      2,
    ) + "\n",
  );
  console.log("Rendered", covers.length, "covers");
} finally {
  await browser?.close();
  await server.close();
}
