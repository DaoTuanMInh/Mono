import { test } from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";
test("motion, rapid navigation and reduced motion", async (t) => {
  const server = await createServer({
    mode: "test",
    envDir: false,
    server: { host: "127.0.0.1", port: 5280 },
  });
  await server.listen();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const p = await browser.newPage({
    viewport: { width: 1240, height: 850 },
    reducedMotion: "no-preference",
  });
  const errors = [];
  p.on("pageerror", (error) => errors.push(error.message));
  p.setDefaultTimeout(6000);
  await p.goto(server.resolvedUrls.local[0]);
  await p.waitForSelector(".hero");
  await p.evaluate(() => {
    for (const label of ["Sau", "Sau", "Trước"])
      document
        .querySelector('.arrows button[aria-label="' + label + '"]')
        .click();
  });
  await p.getByRole("heading", { name: "Mono Watch Ultra" }).waitFor();
  await p.locator(".tabs").scrollIntoViewIfNeeded();
  await p.evaluate(() => {
    for (const i of [2, 3, 0])
      document.querySelectorAll(".tabs button")[i].click();
  });
  await p.locator('.grid article[data-sku="0"]').waitFor();
  await p.locator('.grid article[data-sku="0"] a').click();
  await p.waitForURL("**/san-pham/mono-air-max");
  await p.waitForFunction(
    () => !document.querySelector("[style*=view-transition-name]"),
  );
  await p.locator(".purchase .primary").click();
  await p.locator(".fromProduct").waitFor({ state: "attached" });
  await p.emulateMedia({ reducedMotion: "reduce" });
  await p.waitForFunction(() => !document.querySelector(".flyingProduct"));
  await p.getByLabel("Đóng", { exact: true }).click();
  await p.goBack();
  await p.waitForSelector(".grid");
  assert.equal(await p.evaluate(() => document.getAnimations().length), 0);
  assert.equal(await p.locator("article").count(), 12);
  assert.deepEqual(errors, []);
});
