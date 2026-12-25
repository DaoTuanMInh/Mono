import test from "node:test";
import assert from "node:assert/strict";
import { createHmac, randomUUID } from "node:crypto";
import { createServer as http } from "node:http";
import { createServer } from "vite";

test("PSP webhook: test, signatures, rotation, retries, inbox and storage failure", async (t) => {
  const secret = randomUUID();
  const rows = new Map();
  let writes = 0,
    offline = false;
  const db = http(async (req, res) => {
    assert.equal(req.method, "POST");
    assert.equal(req.url, "/rest/v1/mono_psp_events?on_conflict=event_id");
    assert.equal(req.headers.apikey, "local-test-only");
    assert.match(req.headers.prefer, /resolution=ignore-duplicates/);
    let text = "";
    for await (const data of req) text += data;
    const row = JSON.parse(text);
    writes++;
    assert.ok(!text.includes("private text"));
    if (offline) {
      res.writeHead(400);
      return res.end('{"message":"test storage error"}');
    }
    if (!rows.has(row.event_id)) rows.set(row.event_id, row);
    res.writeHead(201);
    res.end();
  });
  await new Promise((resolve) => db.listen(0, "127.0.0.1", resolve));
  t.after(() => db.close());
  delete process.env.PSP_WEBHOOK_SECRET;
  process.env.SUPABASE_URL = "http://127.0.0.1:" + db.address().port;
  process.env.SUPABASE_SECRET_KEY = "local-test-only";
  const vite = await createServer({
    mode: "test",
    envDir: false,
    server: { host: "127.0.0.1", port: 5292 },
  });
  await vite.listen();
  t.after(() => vite.close());
  const url = vite.resolvedUrls.local[0] + "api/psp-webhook";
  const event = {
    eventId: randomUUID(),
    eventType: "webhook.test",
    integrationId: randomUUID(),
    ticketId: null,
    occurredAtUtc: new Date().toISOString(),
    data: { message: "private text • Tiếng Việt" },
  };
  const send = async ({
    ts = Math.floor(Date.now() / 1000),
    id = event.eventId,
    payload = JSON.stringify(event, null, 2),
    body = payload,
    signingKey = secret,
  } = {}) => {
    const signature = createHmac("sha256", signingKey)
      .update(ts + "." + payload)
      .digest("hex");
    const response = await fetch(url, {
      method: "POST",
      headers: {
        "Content-Type": "application/json; charset=utf-8",
        "X-PSP-Event-Id": id,
        "X-PSP-Timestamp": String(ts),
        "X-PSP-Webhook-Version": "3",
        "X-PSP-Signature": "v3=" + "0".repeat(64) + ",v2=" + signature,
      },
      body,
    });
    return response.status;
  };
  assert.equal((await fetch(url)).status, 405);
  assert.equal(await send(), 503);
  process.env.PSP_WEBHOOK_SECRET = secret;
  assert.equal(await send({ signingKey: "wrong-secret" }), 401);
  assert.equal(await send({ ts: Math.floor(Date.now() / 1000) - 301 }), 401);
  assert.equal(await send({ ts: Math.floor(Date.now() / 1000) + 600 }), 401);
  assert.equal(await send({ body: JSON.stringify(event) }), 401);
  assert.equal(await send({ id: randomUUID() }), 400);
  assert.equal(await send({ payload: "{" }), 400);
  assert.equal(writes, 0);
  assert.equal(await send(), 200);
  assert.equal(rows.get(event.eventId).ticket_id, null);
  Object.assign(event, {
    eventType: "ticket.status_changed",
    ticketId: randomUUID(),
    eventId: randomUUID(),
    data: { currentStatus: "InProgress" },
  });
  offline = true;
  assert.equal(await send(), 503);
  offline = false;
  assert.deepEqual(await Promise.all([send(), send()]), [200, 200]);
  assert.equal(rows.size, 2);
  assert.equal(rows.get(event.eventId).ticket_status, "InProgress");
  delete process.env.SUPABASE_URL;
  assert.equal(await send(), 503);
  delete process.env.SUPABASE_SECRET_KEY;
  delete process.env.SUPABASE_PUBLISHABLE_KEY;
  assert.equal(await send(), 200);
  assert.equal(await send({ signingKey: "wrong" }), 401);
});
