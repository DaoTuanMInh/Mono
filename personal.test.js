import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { chromium } from "playwright";
import { randomUUID, createHmac } from "node:crypto";

test("PSP-only sign-in, same-email isolation, logout and re-entry", async (t) => {
  for (const key of Object.keys(process.env))
    if (key.startsWith("SUPABASE_")) delete process.env[key];
  Object.assign(process.env, {
    PSP_BASE_URL: "https://psp.invalid",
    PSP_API_KEY: "test",
    PSP_HMAC_SECRET: randomUUID(),
    PSP_WEBHOOK_SECRET: randomUUID(),
  });
  const server = await createServer({
    mode: "test",
    server: { host: "127.0.0.1", port: 0, hmr: false },
  });
  await server.listen();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage();
  page.setDefaultTimeout(15000);
  const base = server.resolvedUrls.local[0];
  const url = base + "api/support";
  const post = (data) => page.request.post(url, { data });
  const owner = async () => (await (await page.request.get(url)).json()).owner;
  assert.equal((await post({ action: "history" })).status(), 401);
  await page.goto(base);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await click("Tài khoản");
  const email = "shop@example.com";
  await page.locator("[name=email]").fill(email);
  await click("Lần đầu sử dụng? Tạo mã cá nhân");
  await page.locator("[name=name]").fill("Nguyễn Minh");
  await click("Tạo mã cá nhân");
  const code = await page.getByLabel("Mã cá nhân của bạn").inputValue();
  assert.equal(
    (
      await post({ action: "verify", email: "other@example.com", code })
    ).status(),
    401,
  );
  await click("Đăng nhập");
  await page.getByText("Email liên hệ chưa xác minh").waitFor();
  const first = await owner();
  assert.ok(first);
  await click("Đăng xuất");
  await page.locator("[name=email]").waitFor();
  assert.equal(await owner(), undefined);
  const second = await (
    await post({ action: "issue", email, name: "Tester 2" })
  ).json();
  assert.equal(
    (
      await post({ action: "verify", email, code: second.personalCode })
    ).status(),
    200,
  );
  assert.notEqual(await owner(), first);
  assert.equal((await post({ action: "verify", email, code })).status(), 200);
  assert.equal(await owner(), first);
  const profile = async () => (await (await page.request.get(url)).json()).name;
  assert.equal(await profile(), "Nguyễn Minh");
  const id = "a".repeat(22);
  const legacy =
    id +
    "." +
    createHmac("sha256", process.env.PSP_HMAC_SECRET)
      .update("mono-v1:access:" + JSON.stringify([id, email]))
      .digest("base64url");
  await post({ action: "verify", email, code: legacy });
  assert.equal(await profile(), "");
  assert.equal((await post({ action: "profile", name: "  " })).status(), 400);
  await post({ action: "profile", name: "Tester cũ" });
  await post({ action: "logout" });
  await post({ action: "verify", email, code: legacy });
  assert.equal(await profile(), "Tester cũ");
});
