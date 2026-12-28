import test from "node:test";
import assert from "node:assert/strict";
import { randomUUID } from "node:crypto";
import chat from "./api/psp-chat.js";
import { ticketsEndpoint } from "./server/psp.js";

test("Ticket URLs preserve the configured host and include the API prefix once", () => {
  for (const suffix of ["", "/api/v1", "/api/v1/"]) {
    assert.equal(
      ticketsEndpoint("https://api.example.com" + suffix).href,
      "https://api.example.com/api/v1/external/tickets",
    );
  }
  assert.equal(
    ticketsEndpoint("https://other.example.com/custom/api/v1").href,
    "https://other.example.com/custom/api/v1/external/tickets",
  );
});

test("Chat uses the PSP staff gateway, preserving SSE and excluding cookies", async (t) => {
  const gateway = "https://api.example.com";
  process.env.PSP_BASE_URL = gateway + "/api/v1";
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
