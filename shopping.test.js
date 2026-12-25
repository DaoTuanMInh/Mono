import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";
import { catalog, discountFor, orderLines } from "./src/catalog.js";
test("coupon eligibility and server order validation", () => {
  assert.equal(discountFor(orderLines({ 0: 1 }), "MONO10", false), 0);
  assert.equal(discountFor(orderLines({ 0: 1 }), "MONO10", true), 399000);
  assert.equal(discountFor(orderLines({ 11: 1 }), "MONO10", true), 0);
  assert.equal(discountFor(orderLines({ 0: 2 }), "MONO10", true), 500000);
  assert.throws(() => orderLines({ 0: 100 }));
  assert.throws(() => orderLines({ 0: -1 }));
  assert.throws(() => orderLines({ 83: 1 }));
});
test("shopping and demo checkout", async (t) => {
  for (const name of Object.keys(process.env))
    if (/^(PSP_|SUPABASE_|VERCEL$)/.test(name)) delete process.env[name];
  const server = await createServer({
    mode: "test",
    envDir: false,
    server: { host: "127.0.0.1", port: 5248 },
  });
  await server.listen();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const base = server.resolvedUrls.local[0];
  const page = await browser.newPage({
    viewport: { width: 390, height: 844 },
    reducedMotion: "reduce",
  });
  page.setDefaultTimeout(5000);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  const errors = [];
  page.on("pageerror", (e) => errors.push(e.message));
  await page.goto(base + "san-pham");
  assert.equal(
    (await (await page.request.get(base + "api/support")).json()).local,
    true,
  );
  await click("Bộ lọc");
  await page.locator("[name=max]").fill("1000000");
  await page.locator("[name=sale]").check();
  await click("Áp dụng");
  assert.equal(
    await page.locator("article").count(),
    catalog.filter((p) => p.old && p.price <= 1000000).length,
  );
  await click("Bộ lọc");
  await click("Đặt lại");
  await click("So sánh Mono Air Max");
  await click("So sánh Mono Watch Ultra");
  await click("So sánh (2/3)");
  assert.equal(await page.locator(".pickLink").count(), 2);
  await click("Đóng");
  await click("Bỏ chọn tất cả");
  await click("Thêm Mono Air Max");
  await page.locator(".bill summary").click();
  await page.getByLabel("Mã giảm giá", { exact: true }).fill("mono10");
  await click("Áp dụng");
  await page.getByText("Tổng cộng · 3.591.000 ₫").waitFor();
  await click("Đặt hàng");
  await page.locator("[name=email]").fill("demo@example.com");
  await click("Nhận mã đăng nhập");
  const code = (await page.locator("aside").innerText()).match(/[0-9]{6}/)[0];
  await page.locator("[name=code]").fill(code);
  await click("Đăng nhập");
  await page.locator("[name=name]").fill("Demo");
  await click("Lưu họ tên");
  await page.locator("[name=address]").fill("Demo address");
  await page.locator("[name=phone]").fill("0912345678");
  await page.locator("[name=note]").fill("Gọi trước");
  await click("Gửi đơn hàng");
  await page.locator(".messages .me").waitFor();
  assert.match(await page.locator(".messages .me").innerText(), /3\.591\.000/);
  assert.match(await page.locator(".messages .me").innerText(), /Gọi trước/);
  await click("Lịch sử ticket");
  await click("Mua lại");
  await page.locator(".lineName").waitFor();
  await click("Đóng");
  await page.goto(base + "san-pham/mono-buds-pro");
  await page.locator(".buySingle").click();
  assert.equal(await page.locator("[name=name]").count(), 0);
  await page.locator("[name=address]").fill("Demo address");
  await page.locator("[name=phone]").fill("0912345678");
  await click("Gửi đơn hàng");
  await page.locator(".messages .me").waitFor();
  await page.reload();
  await click("Giỏ hàng");
  assert.equal(await page.locator(".lineName").innerText(), "Mono Air Max");
  await click("Đóng");
  await click("Tài khoản");
  await page.locator(".accountLinks").getByText("Đơn hàng & ticket").click();
  assert.equal(await page.locator(".ticket").count(), 2);
  await page.locator(".ticket").last().getByText("Mở chat").click();
  await page.locator(".messages .me").waitFor();
  assert.match(await page.locator(".messages .me").innerText(), /Gọi trước/);
  assert.deepEqual(errors, []);
});
