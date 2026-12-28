import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "vite";
import { createServer as http } from "node:http";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { chromium } from "playwright";
test("PSP ticket, SDK history, token refresh, SSE and chat", async (t) => {
  const ticketId = randomUUID();
  const attachmentId = randomUUID();
  const preUploads = [];
  let resolution = "New",
    reopenReason = "";
  let created,
    refresh = 0,
    sent,
    guest;
  const profiles = new Map();
  let missed = false,
    creations = 0,
    firstHistory = true;
  const psp = http(async (req, res) => {
    const h = req.headers;
    res.setHeader("Access-Control-Allow-Origin", "*");
    res.setHeader(
      "Access-Control-Allow-Headers",
      "authorization, content-type",
    );
    res.setHeader("Access-Control-Allow-Methods", "GET,POST,OPTIONS");
    if (req.method === "OPTIONS") return res.end();
    const chunks = [];
    for await (const part of req) chunks.push(part);
    const bytes = Buffer.concat(chunks);
    const raw = bytes.toString();
    if (req.url.startsWith("/auth/v1/")) {
      res.setHeader("Content-Type", "application/json");
      if (req.url.includes("/otp")) return res.end("{}");
      const email =
        req.method === "POST"
          ? JSON.parse(raw).email
          : h.authorization.slice(7);
      if (req.method === "PUT") profiles.set(email, JSON.parse(raw).data);
      const user = {
        id: email,
        user_metadata: profiles.get(email),
        email,
        email_confirmed_at: new Date().toISOString(),
      };
      if (req.url.includes("/verify"))
        return res.end(
          JSON.stringify({
            access_token: email,
            refresh_token: "mock",
            expires_in: 3600,
            token_type: "bearer",
            user,
          }),
        );
      return res.end(JSON.stringify(user));
    }
    const json = (data) => res.end(JSON.stringify({ data }));
    if (
      req.url === "/api/v1/external/uploads" ||
      req.url.includes("/tickets?") ||
      req.url.endsWith("/tickets") ||
      req.url.endsWith("/chat-tokens")
    ) {
      assert.equal(h["x-api-key"], "test");
      const digest = createHash("sha256").update(bytes).digest("hex");
      assert.equal(digest, h["x-body-sha256"]);
      const canonical = [
        req.method,
        req.url,
        h["x-timestamp"],
        h["x-nonce"],
        digest,
        h["x-external-user-id"],
      ].join("\n");
      assert.equal(
        h["x-signature"],
        createHmac("sha256", "secret").update(canonical).digest("hex"),
      );
      if (req.url === "/api/v1/external/uploads") {
        assert.equal(h["x-external-user-id"], guest);
        assert.match(h["content-type"], /multipart\/form-data; boundary=/);
        assert.match(raw, /name="file"; filename="(test.png|notes.txt)"/);
        const id = randomUUID();
        preUploads.push(id);
        return json({ id });
      }
      if (req.url.includes("/tickets?")) {
        assert.equal(req.method, "GET");
        assert.equal(raw, "");
        assert.equal(h["x-external-user-id"], guest);
        assert.equal(
          req.url,
          "/api/v1/external/tickets?pageNumber=1&pageSize=20",
        );
        const summary = {
          id: ticketId,
          code: "TEST-01",
          title: created.ticket.title,
          priority: created.ticket.priority,
          externalUserId: guest,
          status: "New",
          createdDate: new Date().toISOString(),
        };
        return json({
          items: [
            summary,
            {
              ...summary,
              id: randomUUID(),
              externalUserId: "different",
              code: "NOT-MINE",
            },
          ],
          totalPages: 1,
        });
      }
      if (req.url.endsWith("/tickets")) {
        creations++;
        created = JSON.parse(raw);
        guest = created.requester.externalId;
        assert.equal(guest, h["x-external-user-id"]);
        assert.ok(h["idempotency-key"]);
        return json({ ticketId, code: "TEST-01", chatToken: "expired" });
      }
      assert.equal(h["x-external-user-id"], guest);
      refresh++;
      return json({ chatToken: "valid" });
    }
    if (h.authorization !== "Bearer valid") {
      res.writeHead(401);
      return res.end();
    }
    if (req.url.endsWith("/stream")) {
      res.writeHead(200, { "Content-Type": "text/event-stream" });
      return res.write(
        'event: message.created\ndata: {"id":"staff","sender":{"type":"Staff"},"content":"Chào bạn"}\n\n',
      );
    }
    if (req.url.endsWith("/uploads")) {
      assert.match(h["content-type"], /multipart\/form-data/);
      assert.match(raw, /invoice.pdf/);
      return json({ attachmentId });
    }
    if (req.url.endsWith("/confirm")) {
      resolution = "Closed";
      return json({});
    }
    if (req.url.endsWith("/reopen-requests")) {
      reopenReason = JSON.parse(raw).reason;
      return json({});
    }
    if (req.method === "GET" && req.url.includes("afterId=")) {
      const cursor = new URL(req.url, "http://localhost").searchParams.get(
        "afterId",
      );
      return json({
        items:
          missed && cursor === "1"
            ? [
                { id: "staff", sender: { type: "Staff" }, content: "Chào bạn" },
                {
                  id: "missed",
                  sender: { type: "Staff" },
                  content: "Tin chỉ có trong lịch sử",
                },
              ]
            : [],
        ticketStatus: resolution,
        pendingReopenRequest: reopenReason ? { status: "Pending" } : null,
      });
    }
    if (req.method === "GET" && firstHistory) {
      firstHistory = false;
      res.writeHead(503);
      return res.end();
    }
    if (req.method === "GET")
      return json({
        items: [{ id: "1", content: created.ticket.description }],
        ticketStatus: resolution,
      });
    sent = JSON.parse(raw);
    json({ id: "2", content: sent.content });
  });
  await new Promise((resolve) => psp.listen(0, "127.0.0.1", resolve));
  t.after(() => {
    psp.closeAllConnections();
    psp.close();
  });
  Object.assign(process.env, {
    PSP_BASE_URL: "http://127.0.0.1:" + psp.address().port + "/api/v1",
    PSP_API_KEY: "test",
    SUPABASE_URL: "http://127.0.0.1:" + psp.address().port,
    SUPABASE_PUBLISHABLE_KEY: "mock",
    PSP_HMAC_SECRET: "secret",
  });
  const server = await createServer({
    mode: "test",
    server: { host: "127.0.0.1", port: 5207 },
  });
  await server.listen();
  t.after(() => server.close());
  const browser = await chromium.launch({ channel: "chrome" });
  t.after(() => browser.close());
  const page = await browser.newPage({ viewport: { width: 390, height: 844 } });
  page.setDefaultTimeout(6000);
  page.on("pageerror", (e) => console.error(e));
  await page.goto(server.resolvedUrls.local[0]);
  const click = (name) =>
    page.getByRole("button", { name, exact: true }).click();
  await page.emulateMedia({ reducedMotion: "no-preference" });
  await click("Tạm dừng");
  assert.equal(
    await page
      .locator(".track i")
      .evaluate((el) => getComputedStyle(el).animationPlayState),
    "paused",
  );
  await click("Sau");
  assert.equal(await page.locator("h1").innerText(), "Mono Watch Ultra");
  const banner = page.locator(".hero");
  await banner.dispatchEvent("touchstart", {
    touches: [{ identifier: 1, clientX: 55, clientY: 240 }],
  });
  await banner.dispatchEvent("touchend", {
    changedTouches: [{ identifier: 1, clientX: 230, clientY: 240 }],
  });
  await page.getByRole("heading", { name: "Mono Air Max" }).waitFor();
  await click("Tiếp tục");
  await page
    .locator(".track i")
    .evaluate((el) => el.getAnimations()[0].finish());
  await page.getByRole("heading", { name: "Mono Watch Ultra" }).waitFor();
  await click("Trước");
  await page.emulateMedia({ reducedMotion: "reduce" });
  await page.locator(".timeline button").waitFor({ state: "hidden" });
  assert.equal(await page.locator("article").count(), 12);
  for (let i = 0; i < 6; i++) await click("Xem thêm");
  assert.equal(await page.locator("article").count(), 82);
  const cards = await page
    .locator("article a.image")
    .evaluateAll((links) => links.map((a) => a.href));
  assert.equal(new Set(cards).size, 82);
  await page.locator("article img").evaluateAll((imgs) =>
    Promise.all(
      imgs.map((img) => {
        img.loading = "eager";
        return img.decode();
      }),
    ),
  );
  const details = await browser.newPage({
    viewport: { width: 375, height: 820 },
    reducedMotion: "reduce",
  });
  await details.goto(
    new URL(cards[0]).origin + "/san-pham?sort=latest&limit=82",
  );
  const latest = (
    await details
      .locator("article a.image")
      .evaluateAll((links) => links.map((a) => a.href))
  ).slice(0, 50);
  assert.equal(latest.length, 50);
  for (const url of latest) {
    await details.evaluate((href) => {
      history.pushState(null, "", href);
      dispatchEvent(new PopStateEvent("popstate"));
    }, url);
    await details.waitForFunction(
      () =>
        document
          .querySelector(".itemText h1")
          ?.textContent.toLowerCase()
          .replaceAll(" ", "-") === location.pathname.split("/").pop(),
    );
    assert.equal(
      await details.evaluate(() => document.documentElement.scrollWidth),
      375,
    );
  }
  await details.close();
  await page.locator("footer").getByText("Laptop").click();
  assert.equal(await page.locator("article").count(), 9);
  await page.getByLabel("Sắp xếp sản phẩm").selectOption("low");
  assert.equal(
    await page.locator("article img").first().getAttribute("alt"),
    "Mono Book Air",
  );
  await page.locator(".search input").fill("dong ho");
  await click("Xem thêm");
  assert.equal(await page.locator("article").count(), 15);
  await page.locator("footer .logo").click();
  await click("Thêm Mono Book 14");
  await click("Đóng");
  await click("Thêm Mono Edge Pro");
  await click("Đóng");
  await click("Mua ngay");
  await click("Thêm vào giỏ");
  await page.getByRole("button", { name: "Tăng", exact: true }).first().click();

  await click("Đặt hàng");
  await page.locator("[name=email]").fill("test@example.com");
  await click("Nhận mã đăng nhập");
  await page.locator("[name=code]").fill("123456");
  await click("Đăng nhập");
  await page.locator("[name=name]").fill("Tester Mono");
  await click("Lưu họ tên");
  for (const [key, value] of Object.entries({
    phone: "0912345678",
    address: "Test address",
  }))
    await page.locator("[name=" + key + "]").fill(value);
  await click("Gửi đơn hàng");
  await page.getByText("Chào bạn").waitFor();
  assert.match(created.ticket.description, /44\.460\.000/);
  assert.match(created.ticket.description, /Mono Book 14/);
  assert.equal(creations, 1);
  assert.equal(refresh, 2);
  // Keep the stream open, but deliberately omit a staff message.
  missed = true;
  await page.getByText("Tin chỉ có trong lịch sử").waitFor({ timeout: 4500 });
  assert.equal(await page.getByText("Chào bạn").count(), 1);
  missed = false;
  await page.locator("[name=content]").fill("Test message");
  await page.locator("input[type=file]").setInputFiles({
    name: "invoice.pdf",
    mimeType: "application/pdf",
    buffer: Buffer.from("%PDF-test"),
  });
  await page.getByText("invoice.pdf").waitFor();
  await click("Gửi");
  await page.getByText("Test message").waitFor();
  assert.ok(sent.clientMessageId);
  assert.deepEqual(sent.attachmentIds, [attachmentId]);
  resolution = "Resolved";
  await page.reload();
  await click("Trao đổi về ticket");
  await page.getByText("Chào bạn").waitFor();
  assert.equal(refresh, 3);
  await click("Yêu cầu mở lại");
  await page.locator("[name=reason]").fill("Chưa nhận được phản hồi");
  await click("Gửi lý do");
  await page.getByText("Yêu cầu mở lại ticket đang chờ duyệt.").waitFor();
  assert.equal(reopenReason, "Chưa nhận được phản hồi");
  await click("Lịch sử ticket");
  await page.getByText("Đã tiếp nhận").waitFor();
  const fields = page.locator(".ticketInfo dd");
  assert.deepEqual(await fields.allTextContents(), [
    "Đã tiếp nhận",
    "Yêu cầu hỗ trợ",
    "Trung bình",
  ]);
  assert.equal(await page.locator(".ticket").count(), 1);
  await click("Mở chat");
  await page.getByText("Chào bạn").waitFor();
  assert.equal(refresh, 4);
  assert.deepEqual(await fields.allTextContents(), [
    "Đã giải quyết",
    "Yêu cầu hỗ trợ",
    "Trung bình",
  ]);
  await click("Xác nhận đã xử lý");
  await click("Đóng ticket");
  await page.getByText("Ticket đã ngừng nhận tin nhắn.").waitFor();
  assert.equal(resolution, "Closed");
  resolution = "New";
  const proof = await page.evaluate(
    () => JSON.parse(sessionStorage.monoChat).proof,
  );
  const other = await browser.newContext();
  const url = server.resolvedUrls.local[0] + "api/support";
  assert.equal(created.requester.email, "test@example.com");
  assert.match(created.ticket.description, /Mono Edge Pro/);
  assert.equal(
    (await other.request.post(url, { data: { ticketId, proof } })).status(),
    401,
  );
  assert.equal(
    (await other.request.post(url, { data: { title: "test" } })).status(),
    401,
  );
  await other.request.post(url, {
    data: { action: "verify", email: "other@example.com", code: "123456" },
  });
  assert.equal(
    (await other.request.post(url, { data: { ticketId, proof } })).status(),
    403,
  );
  await click("Ticket mới");
  const type = page.locator('select[name="type"]');
  const priority = page.locator('select[name="priority"]');
  assert.equal(await type.inputValue(), "");
  assert.equal(await priority.inputValue(), "");
  const draft = {
    name: "Test",
    title: "Test",
    description: "Test",
    requestId: randomUUID(),
  };
  for (const opts of [
    {},
    { type: "Bug", priority: "Unknown" },
    { type: "Unknown", priority: "High" },
  ]) {
    assert.equal(
      (await page.request.post(url, { data: { ...draft, ...opts } })).status(),
      400,
    );
  }
  for (const [key, value] of Object.entries({
    title: "Test",
    description: "Không mở được trang sản phẩm",
  }))
    await page.locator("[name=" + key + "]").fill(value);
  assert.equal(await page.locator("[name=name]").count(), 0);
  await type.selectOption("Bug");
  await priority.selectOption("Urgent");
  const picker = page.locator(".ticketFiles input");
  await picker.setInputFiles({
    name: "empty.txt",
    mimeType: "text/plain",
    buffer: Buffer.alloc(0),
  });
  await page.getByText(/Mỗi tệp phải có nội dung/).waitFor();
  const note = {
    name: "notes.txt",
    mimeType: "text/plain",
    buffer: Buffer.from("report"),
  };
  await picker.setInputFiles([
    note,
    {
      name: "test.png",
      mimeType: "image/png",
      buffer: Buffer.from(
        "iVBORw0KGgoAAAANSUhEUgAAAAEAAAABCAQAAAC1HAwCAAAAC0lEQVR42mNk+A8AAQUBAScY42YAAAAASUVORK5CYII=",
        "base64",
      ),
    },
  ]);
  await page.locator(".ticketFiles img").waitFor();
  await click("Xóa notes.txt");
  assert.equal(await page.locator(".fileItem").count(), 1);
  await picker.setInputFiles(note);
  await click("Gửi ticket");
  await page.getByText("Chào bạn").waitFor();
  assert.equal(preUploads.length, 2);
  assert.deepEqual(created.ticket.attachmentIds, preUploads);
  assert.equal(created.requester.fullName, "Tester Mono");
  assert.equal(created.ticket.type, "Bug");
  assert.equal(created.ticket.priority, "Urgent");
  assert.deepEqual(await fields.allTextContents(), [
    "Đã tiếp nhận",
    "Lỗi (Bug)",
    "Khẩn cấp",
  ]);
  assert.equal(created.ticket.description, "Không mở được trang sản phẩm");
  await click("Đóng");
  await click("Tài khoản");
  await click("Đăng xuất");
  await page.getByRole("heading", { name: "Đăng nhập" }).waitFor();
  await click("Đóng");
  await click("Trao đổi về ticket");
  await page.getByRole("button", { name: "Nhận mã đăng nhập" }).waitFor();
  const shop = await browser.newPage({
    viewport: { width: 1280, height: 850 },
    reducedMotion: "reduce",
  });
  shop.setDefaultTimeout(4500);
  const base = server.resolvedUrls.local[0];
  await shop.goto(base + "bo-suu-tap");
  await shop.getByText("Góc làm việc", { exact: false }).first().click();
  await shop.getByText("Thêm cả bộ vào giỏ").click();
  assert.equal(await shop.locator(".panel .line").count(), 3);
  await shop.getByLabel("Đóng", { exact: true }).click();
  await shop.locator("nav").getByText("Sản phẩm").click();
  await shop.locator(".tabs").getByText("Laptop").click();
  await shop.getByLabel("Sắp xếp sản phẩm").selectOption("low");
  await shop.locator("article a").first().click();
  await shop.waitForURL("**/san-pham/mono-book-air");
  await shop.reload();
  await shop.locator(".itemPage").waitFor();
  await shop.getByLabel("Tăng số lượng").click();
  await shop.locator(".purchase .primary").click();
  await shop.locator(".panel").waitFor();
  assert.match(await shop.locator(".panel h3").innerText(), /43\.750\.000/);
  await shop.goBack();
  await shop.locator(".fullCatalog").waitFor();
  assert.equal(await shop.locator("article").count(), 9);
  assert.equal(await shop.locator("select").inputValue(), "low");
  await shop.goto(base + "uu-dai");
  await shop.locator(".sale").first().waitFor();
  assert.equal(await shop.locator(".new").count(), 0);
  await shop.locator("footer").getByText("Giới thiệu Mono").click();
  await shop.locator(".about").waitFor();
  await shop.locator("nav").getByText("Báo lỗi").click();
  await shop.getByText("2. Mô tả cách tái hiện").waitFor();
  await shop.getByText("Tạo ticket báo lỗi").click();
  await shop.getByRole("heading", { name: "Đăng nhập" }).waitFor();
});
