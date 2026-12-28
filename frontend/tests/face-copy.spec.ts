import { expect, test, type Page } from "@playwright/test";
import { readFile } from "node:fs/promises";
const endpoint = "https://vision.example.invalid/v1/chat/completions";
async function open(page: Page, vision = true) {
  await page.addInitScript(
    (supportsImages) =>
      localStorage.setItem(
        "gfc-profiles",
        JSON.stringify([
          {
            id: "copy",
            name: "FaceCopy test",
            model: "vision-test",
            url: "https://vision.example.invalid/v1",
            supportsImages,
            key: "",
            temperature: 0.2,
            tokens: 8000,
          },
        ]),
      ),
    vision,
  );
  await page.goto("/");
  await page.getByRole("button", { name: /^FaceCopy/ }).click();
  const dialog = page.getByRole("dialog", { name: "FaceCopy" });
  const sample = await page.evaluate(() => {
    const c = document.createElement("canvas");
    c.width = c.height = 454;
    const g = c.getContext("2d")!;
    g.fillStyle = "black";
    g.beginPath();
    g.arc(227, 227, 227, 0, Math.PI * 2);
    g.fill();
    g.fillStyle = "#66ffcc";
    g.font = "80px Arial";
    g.fillText("06:28", 112, 230);
    g.font = "24px Arial";
    g.fillText("58", 200, 322);
    return c.toDataURL().split(",")[1];
  });
  await dialog.getByLabel("选择表盘图片").setInputFiles({
    name: "private-face.png",
    mimeType: "image/png",
    buffer: process.env.GFC_COPY_SAMPLE
      ? await readFile(process.env.GFC_COPY_SAMPLE)
      : Buffer.from(sample, "base64"),
  });
  await expect(dialog.getByAltText("选区预览")).toBeVisible();
  return dialog;
}
const analysis = {
  background: "#000000",
  time: "06:28",
  items: [
    {
      kind: "ring",
      name: "电量环",
      source: "battery",
      box: [8, 8, 984, 984],
      color: "#ff9999",
      stroke: 9,
    },
    {
      kind: "time",
      source: "full",
      name: "主时间",
      box: [180, 310, 640, 180],
      color: "#66ffcc",
      confidence: 1,
    },
    {
      kind: "metric",
      source: "unknown",
      name: "未确认",
      box: [420, 678, 160, 70],
      color: "#ffffff",
    },
    { kind: "date", name: "日期", box: [350, 539, 300, 50], color: "#ffffff" },
    { kind: "art", name: "天气装饰", box: [267, 80, 84, 74], color: "#ffffff" },
  ],
};
test("FaceCopy · crop, confirm sources, correct, save editable project and generate locally", async ({
  page,
}) => {
  const requests: any[] = [];
  const errors: string[] = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.route(endpoint, (r) => {
    const content = r.request().postDataJSON().messages[1].content;
    requests.push(content);
    const result =
      requests.length === 1
        ? { result: analysis }
        : requests.length === 2
          ? { changes: [{ index: 1, source: "battery" }] }
          : { changes: [{ index: 1, color: "#ffaaaa" }] };
    return r.fulfill({
      json: { choices: [{ message: { content: JSON.stringify(result) } }] },
    });
  });
  const d = await open(page);
  await d.getByRole("combobox", { name: "尺寸" }).selectOption("41mm");
  await d.getByRole("button", { name: "识别并重建" }).click();
  const adopt = d.getByText("采用设计并编辑");
  await expect(adopt).toBeDisabled();
  expect(requests).toHaveLength(1);
  expect(JSON.parse(requests[0][0].text).device.screenWidth).toBe(390);
  expect(requests[0][1].image_url.url).toMatch(/^data:image\/png;base64,/);
  await d.getByLabel("绑定 未确认").selectOption("heartRate");
  await expect(adopt).toBeEnabled();
  await expect(d.locator(".fc-live svg")).toContainText("06:28");
  await d.getByText("差异", { exact: true }).click();
  await d.getByText("AI 校正一次").click();
  await expect(d.getByRole("status")).toContainText("只能修改");
  await d.getByText("AI 校正一次").click();
  await expect(d.getByLabel("配色 主时间")).toHaveValue("#ffaaaa");
  await d.getByText("恢复校正前").click();
  await expect(d.getByLabel("配色 主时间")).toHaveValue("#66ffcc");
  expect(requests[2].length).toBe(3);
  await adopt.click();
  await expect(page.locator(".project-title")).toBeVisible();
  await page.getByText("本地生成（试验）", { exact: true }).click();
  await expect(page.getByText(/本地生成完成/).first()).toBeVisible();
  const stored = await page.evaluate(async () => {
    const history = localStorage.getItem("gfc-ai-request-history-v1") || "";
    return new Promise<any>((res, rej) => {
      const db = indexedDB.open("garmin-face-creator");
      db.onsuccess = () => {
        const r = db.result
          .transaction("projects")
          .objectStore("projects")
          .getAll();
        r.onsuccess = () =>
          res({
            p: r.result.find((p) => p.name === "FaceCopy"),
            leaked: history.includes("data:image"),
          });
        r.onerror = rej;
      };
    });
  });
  expect(stored.leaked).toBe(false);
  expect(stored.p.target).toBe("venu441mm");
  expect(stored.p.layers).toHaveLength(5);
  expect(stored.p.layers[2].source).toBe("heartRate");
  expect(stored.p.files).toEqual([]);
  expect(errors).toEqual([]);
});
test("FaceCopy · local layout resolves overlapping readings without another request and can undo", async ({
  page,
}) => {
  let sent = 0;
  await page.route(endpoint, (r) => {
    sent++;
    const result = {
      ...analysis,
      items: [
        analysis.items[1],
        { ...analysis.items[2], source: "steps", box: [420, 460, 160, 70] },
      ],
    };
    return r.fulfill({
      json: { choices: [{ message: { content: JSON.stringify(result) } }] },
    });
  });
  const d = await open(page);
  await d.getByText("识别并重建").click();
  const reading = d.locator(".fc-live [data-layer]").last();
  await expect(reading).toBeVisible();
  const y = () =>
    reading.evaluate(
      (el) => (el as SVGGElement).transform.baseVal.consolidate()!.matrix.f,
    );
  const before = await y();
  await d.getByText("本地避让").click();
  await expect(d.getByRole("status")).toContainText("已调整 1 个");
  expect(await y()).toBeGreaterThan(before);
  await d.getByText("恢复校正前").click();
  expect(await y()).toBeCloseTo(before);
  expect(sent).toBe(1);
});
test("FaceCopy · vision disabled does not send a picture", async ({ page }) => {
  let sent = false;
  await page.route(endpoint, (r) => {
    sent = true;
    return r.abort();
  });
  const d = await open(page, false);
  await expect(d.getByText("识别并重建")).toBeDisabled();
  expect(sent).toBe(false);
});
test("FaceCopy · prevents whole-face image fallback and invalid boxes", async ({
  page,
}) => {
  let n = 0;
  await page.route(endpoint, (r) =>
    r.fulfill({
      json: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                items: [
                  {
                    kind: "art",
                    box: n++ ? [990, 5, 20, 8] : [0, 0, 1000, 1000],
                  },
                ],
              }),
            },
          },
        ],
      },
    }),
  );
  const d = await open(page);
  await d.getByText("识别并重建").click();
  await expect(d.getByRole("status")).toContainText("局部装饰");
  await d.getByText("识别并重建").click();
  await expect(d.getByRole("status")).toContainText("坐标");
  expect(n).toBe(2);
});
test("FaceCopy · refine pixels, match a library font, fit ticks and keep a private tracing layer", async ({
  page,
}) => {
  let sent = 0;
  await page.route(endpoint, (r) => {
    sent++;
    return r.fulfill({
      json: {
        choices: [
          {
            message: {
              content: JSON.stringify({
                ...analysis,
                items: [
                  { ...analysis.items[0], count: 48 },
                  {
                    ...analysis.items[1],
                    box: [240, 365, 520, 210],
                    color: "#66eeee",
                  },
                ],
              }),
            },
          },
        ],
      },
    });
  });
  const d = await open(page);
  const sample = await page.evaluate(async () => {
    const face = await new FontFace(
      "Known",
      "url(/fonts/Rajdhani-Bold.ttf)",
    ).load();
    document.fonts.add(face);
    const c = document.createElement("canvas");
    c.width = c.height = 768;
    const g = c.getContext("2d")!;
    g.translate(384, 384);
    g.fillStyle = "#000";
    g.beginPath();
    g.arc(0, 0, 384, 0, Math.PI * 2);
    g.fill();
    g.strokeStyle = "#ff9933";
    g.lineWidth = 4;
    for (let i = 0; i < 60; i++) {
      g.beginPath();
      g.moveTo(0, -349);
      g.lineTo(0, -375);
      g.stroke();
      g.rotate(Math.PI / 30);
    }
    g.fillStyle = "#42decd";
    g.font = "150px Known";
    g.textAlign = "center";
    g.fillText("06:28", 0, 25);
    return c.toDataURL().split(",")[1];
  });
  // Replace the main photo through the picker.
  await d
    .getByRole("button", { name: /移除|删除/ })
    .first()
    .click();
  await d.getByLabel("选择表盘图片").setInputFiles({
    name: "known.png",
    mimeType: "image/png",
    buffer: Buffer.from(sample, "base64"),
  });
  await d.getByText("识别并重建").click();
  await expect(d.getByText(/外圈 60 格/)).toBeVisible();
  await d.getByText("按原图校准").click();
  // The first match may need to fetch the bundled fonts over the public connection.
  await expect(d.getByRole("status")).toContainText("文字定位 1 处", {
    timeout: 30000,
  });
  await expect(d.getByLabel("配色 主时间")).toHaveValue(
    /^#4.decd$|^#4.d[ce]c[bcde]$/,
  );
  await expect(d.getByLabel("字体 主时间")).toHaveValue("rajdhani_bold");
  await d.getByText("应用识别刻度").click();
  await expect(d.getByLabel("刻度数 电量环")).toHaveValue("60");
  await expect(d.getByLabel("绑定 电量环")).toHaveValue("battery");
  await d.getByText("恢复校正前").click();
  await expect(d.getByLabel("刻度数 电量环")).toHaveValue("48");
  await d.getByText("应用识别刻度").click();
  await d.getByLabel(/保留选区为编辑器参考底图/).check();
  await d.getByText("采用设计并编辑").click();
  const toggle = page.getByRole("button", { name: /参考底图/ });
  await toggle.click();
  const image = page.getByAltText("本机参考底图");
  await expect(image).toBeVisible();
  await expect(image).toHaveCSS("pointer-events", "none");
  await expect(page.locator(".watch-holder svg img.fc-trace")).toHaveCount(0);
  await page.getByLabel("底图不透明度").fill("74");
  await expect(image).toHaveCSS("opacity", "0.74");
  await toggle.focus();
  await page.keyboard.press("r");
  await expect(image).toHaveCount(0);
  await page.reload();
  await page
    .locator(".project-card")
    .filter({ hasText: "FaceCopy" })
    .first()
    .locator(".project-thumbnail")
    .click();
  await toggle.click();
  await expect(image).toBeVisible();
  const state = await page.evaluate(
    () =>
      new Promise<any>((resolve, reject) => {
        const db = indexedDB.open("garmin-face-creator");
        db.onsuccess = () => {
          const request = db.result
            .transaction("projects")
            .objectStore("projects")
            .getAll();
          request.onsuccess = () =>
            resolve(request.result.find((p) => p.name === "FaceCopy"));
          request.onerror = () => reject(request.error);
        };
      }),
  );
  expect(JSON.stringify(state)).not.toContain("data:image");
  expect(state.layers[0].ringTicks).toBe(60);
  expect(state.layers[1].customFont.id).toBe("rajdhani_bold");
  page.once("dialog", (dialog) => dialog.accept());
  await page.getByText("移除底图").click();
  await expect(toggle).toHaveCount(0);
  expect(sent).toBe(1);
});
