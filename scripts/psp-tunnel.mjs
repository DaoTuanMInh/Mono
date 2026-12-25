import http from "node:http";
import { spawn } from "node:child_process";
import { join } from "node:path";

const guid = "[0-9a-fA-F]{8}(?:-[0-9a-fA-F]{4}){3}-[0-9a-fA-F]{12}";
const ticket = "/tickets/" + guid + "/";
const routes = {
  GET: new RegExp(
    "^/(products|tickets|tickets/" +
      guid +
      "/(messages|stream)|attachments/" +
      guid +
      "/content)$",
  ),
  POST: new RegExp(
    "^(/tickets|" +
      ticket +
      "(chat-tokens|messages|uploads|read|confirm|reopen-requests))$",
  ),
};
const allowed = new Set(
  "accept content-type content-length authorization origin range last-event-id access-control-request-method access-control-request-headers x-api-key x-timestamp x-nonce x-external-user-id x-body-sha256 x-signature idempotency-key".split(
    " ",
  ),
);
const server = http.createServer((req, res) => {
  const prefix = "/api/v1/external";
  const path = req.url.split("?")[0];
  const method =
    req.method === "OPTIONS"
      ? req.headers["access-control-request-method"]
      : req.method;
  if (
    !path.startsWith(prefix) ||
    !Object.hasOwn(routes, method) ||
    !routes[method].test(path.slice(prefix.length))
  ) {
    res.writeHead(404).end();
    return;
  }
  const upstream = http.request(
    {
      hostname: "127.0.0.1",
      port: 5092,
      path: req.url,
      method: req.method,
      headers: Object.fromEntries(
        Object.entries(req.headers).filter(([key]) => allowed.has(key)),
      ),
    },
    (response) => {
      const headers = { "cache-control": "no-store" };
      for (const [k, v] of Object.entries(response.headers)) {
        if (
          k.startsWith("access-control-") ||
          [
            "content-type",
            "content-length",
            "content-disposition",
            "content-range",
            "accept-ranges",
            "vary",
            "retry-after",
          ].includes(k)
        )
          headers[k] = v;
      }
      res.writeHead(response.statusCode, headers);
      res.flushHeaders();
      response.on("error", () => res.destroy()).pipe(res);
    },
  );
  res.on("close", () => upstream.destroy());
  upstream.on("error", () =>
    res.headersSent ? res.destroy() : res.writeHead(502).end(),
  );
  upstream.setTimeout(90000, () => upstream.destroy());
  req.pipe(upstream);
});
server.listen(15092, "127.0.0.1", () => {
  const bin =
    process.platform === "win32"
      ? join(process.env.LOCALAPPDATA, "MonoStore", "cloudflared.exe")
      : "cloudflared";
  const child = spawn(
    bin,
    [
      "tunnel",
      "--no-autoupdate",
      "--protocol",
      "http2",
      "--url",
      "http://127.0.0.1:15092",
    ],
    { stdio: "inherit", windowsHide: true },
  );
  child.on("exit", (code) => process.exit(code ?? 1));
  process.on("SIGINT", () => child.kill());
  process.on("SIGTERM", () => child.kill());
});
