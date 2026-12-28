import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import chat from "./api/psp-chat.js";
import { gateway, pspOrigin } from "./server/psp.js";

test("Chat uses the PSP staff gateway, preserving SSE and excluding cookies", async (t) => {
  process.env.PSP_BASE_URL = "http://backend:8080/api/v1";
  delete process.env.VERCEL;
  assert.equal(pspOrigin(process.env.PSP_BASE_URL), "http://backend:8080");
  process.env.VERCEL = "1";
  assert.equal(pspOrigin("https://api.example.com/api/v1"), "https://api.example.com");
  assert.equal(pspOrigin(process.env.PSP_BASE_URL), gateway);
  const id = randomUUID();
  const origin = "https://mono-ivory-ten.vercel.app";
  const request = (action, options = {}) =>
    chat.fetch(
      new Request(
        origin + "/api/psp-chat?ticket=" + id + "&action=" + action,
        options,
      ),
    );
  const headers = {
    authorization: "Bearer test",
    cookie: "mono_session=private",
    origin,
  };
  assert.equal((await request("stream")).status, 401);
  assert.equal((await request("chat-tokens", { headers })).status, 404);
  assert.equal(
    (
      await request("messages", {
        headers: { ...headers, origin: "https://invalid.example" },
      })
    ).status,
    403,
  );
  const mock = t.mock.method(globalThis, "fetch", async (url, options) => {
    assert.equal(url.origin, gateway);
    assert.equal(options.headers.get("cookie"), null);
    assert.equal(options.headers.get("authorization"), headers.authorization);
    assert.equal(options.headers.get("origin"), origin);
    if (url.pathname.endsWith("/stream"))
      return new Response(": connected\n\n", {
        headers: { "Content-Type": "text/event-stream" },
      });
    if (options.method === "POST")
      assert.equal(await new Response(options.body).text(), "{}");
    return Response.json({ data: {} });
  });
  const stream = await request("stream", { headers });
  assert.equal(await stream.text(), ": connected\n\n");
  assert.equal(
    (await request("messages&limit=10&afterId=last", { headers })).status,
    200,
  );
  assert.equal(
    mock.mock.calls[1].arguments[0].href,
    gateway +
      "/api/v1/external/tickets/" +
      id +
      "/messages?limit=10&afterId=last",
  );
  assert.equal(
    (await request("messages", { headers, method: "POST", body: "{}" })).status,
    200,
  );
});
