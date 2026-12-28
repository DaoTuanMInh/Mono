import { gateway, pspOrigin } from "../server/psp.js";

const ticketId = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const routes = {
  GET: ["messages", "stream"],
  POST: ["messages", "uploads", "confirm", "read", "reopen-requests"],
};

export default {
  async fetch(request) {
    const { searchParams, origin } = new URL(request.url);
    const id = searchParams.get("ticket");
    const action = searchParams.get("action");
    const { method, headers } = request;
    const error = (status) => new Response(null, { status });
    if (
      !process.env.PSP_BASE_URL ||
      pspOrigin(process.env.PSP_BASE_URL) !== gateway ||
      !ticketId.test(id) ||
      !Object.hasOwn(routes, method) ||
      !routes[method].includes(action)
    )
      return error(404);
    if (
      (headers.has("origin") && headers.get("origin") !== origin) ||
      (headers.has("sec-fetch-site") &&
        headers.get("sec-fetch-site") !== "same-origin")
    )
      return error(403);
    const authorization = headers.get("authorization");
    if (!/^Bearer [^\s]+$/i.test(authorization || "")) return error(401);
    const target = new URL(
      "/api/v1/external/tickets/" + id + "/" + action,
      gateway,
    );
    if (method === "GET" && action === "messages") {
      for (const key of ["limit", "beforeId", "afterId"])
        if (searchParams.has(key))
          target.searchParams.set(key, searchParams.get(key));
    }
    // Only forward the ticket token. PSP validates it against the ticket and browser origin.
    const upstream = new Headers({
      authorization,
      origin,
      accept: action === "stream" ? "text/event-stream" : "application/json",
    });
    if (method === "POST")
      upstream.set(
        "content-type",
        headers.get("content-type") || "application/json",
      );
    try {
      const response = await fetch(target, {
        method,
        headers: upstream,
        redirect: "error",
        signal: AbortSignal.any([
          request.signal,
          AbortSignal.timeout(action === "stream" ? 240000 : 25000),
        ]),
        ...(method === "POST" ? { body: request.body, duplex: "half" } : {}),
      });
      const type = response.headers.get("content-type") || "application/json";
      if (
        response.ok &&
        action === "stream" &&
        !type.startsWith("text/event-stream")
      )
        return error(502);
      return new Response(response.body, {
        status: response.status,
        headers: {
          "Content-Type": type.startsWith("text/event-stream")
            ? "text/event-stream"
            : "application/json",
          "Cache-Control": "no-store, no-transform",
          "X-Content-Type-Options": "nosniff",
          "X-Accel-Buffering": "no",
        },
      });
    } catch {
      return error(502);
    }
  },
};
