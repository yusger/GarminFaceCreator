import { test, expect } from "@playwright/test";
test("gallery loads two rows, scrolls, searches the entire catalog and retries a failed package", async ({
  page,
}) => {
  test.setTimeout(180000);
  await page.setViewportSize({ width: 1850, height: 840 });
  const packages: string[] = [];
  await page.route("**/default-watchfaces/**", (r) => {
    packages.push(r.request().url());
    return packages.length === 1 ? r.abort() : r.continue();
  });
  await page.goto("/", { waitUntil: "domcontentloaded", timeout: 90000 });
  const cards = page.locator(".project-grid > *");
  await expect(cards).toHaveCount(10, { timeout: 60000 });
  expect(
    await cards.evaluateAll(
      (nodes) => new Set(nodes.map((n) => n.getBoundingClientRect().top)).size,
    ),
  ).toBe(2);
  await expect
    .poll(
      () =>
        page
          .locator(".reference-card img")
          .evaluateAll(
            (images) =>
              images.filter((i) => (i as HTMLImageElement).naturalWidth > 0)
                .length,
          ),
      { timeout: 30000 },
    )
    .toBe(7);
  expect(packages).toEqual([]);
  const search = page.getByPlaceholder("搜索项目");
  await search.fill("KISS");
  await expect(page.locator(".reference-card")).toHaveCount(1);
  await search.fill("");
  await page.locator(".gallery-more").scrollIntoViewIfNeeded();
  await expect(page.locator(".reference-card")).toHaveCount(13);
  expect(packages).toEqual([]);
  await page.getByRole("button", { name: "使用 ClownWatch" }).click();
  await expect(page.locator(".reference-card")).toHaveCount(13);
  await page.getByText("工程加载失败，点击重试").click();
  await expect(page.locator(".project-title")).toBeVisible({ timeout: 90000 });
  expect(packages.every((u) => u.includes("/clownwatch/"))).toBe(true);
});
