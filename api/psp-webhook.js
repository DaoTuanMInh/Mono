import { createHmac, timingSafeEqual } from "node:crypto";
import { createClient } from "@supabase/supabase-js";

const uuid = /^[\da-f]{8}-(?:[\da-f]{4}-){3}[\da-f]{12}$/i;
const limit = 1024 * 1024;
function respond(status, code) {
  return Response.json(
    { ok: status === 200, code },
    {
      status,
      headers: {
        "Cache-Control": "no-store",
        ...(status === 405 ? { Allow: "POST" } : {}),
      },
    },
  );
}

// PSP may send two signatures during rotation. Only trust a signature
// computed with the secret configured for this deployment.
function verified(raw, timestamp, signatures, secret) {
  const expected = createHmac("sha256", secret)
    .update(timestamp + ".")
    .update(raw)
    .digest();
  return signatures.split(",").some((part) => {
    const match = /^v\d+=([\da-f]{64})$/i.exec(part.trim());
    return !!match && timingSafeEqual(expected, Buffer.from(match[1], "hex"));
  });
}

export default {
  async fetch(request) {
    if (request.method !== "POST") return respond(405, "post_required");
    const {
      PSP_WEBHOOK_SECRET: secret,
      SUPABASE_URL: url,
      SUPABASE_SECRET_KEY: key,
    } = process.env;
    const verifyOnly = !url && !key && !process.env.SUPABASE_PUBLISHABLE_KEY;
    if (!secret || (!verifyOnly && !(url && key)))
      return respond(503, "webhook_not_configured");
    const headers = request.headers;
    const timestamp = headers.get("x-psp-timestamp") || "";
    const signatures = headers.get("x-psp-signature") || "";
    if (
      !/^\d+$/.test(timestamp) ||
      Math.abs(Math.floor(Date.now() / 1000) - Number(timestamp)) > 300 ||
      !signatures
    )
      return respond(401, "invalid_signature");
    if (Number(headers.get("content-length")) > limit)
      return respond(413, "too_large");
    let event;
    try {
      const raw = Buffer.from(await request.arrayBuffer());
      if (raw.length > limit) return respond(413, "too_large");
      if (!verified(raw, timestamp, signatures, secret))
        return respond(401, "invalid_signature");
      event = JSON.parse(raw.toString("utf8"));
    } catch {
      return respond(400, "invalid_body");
    }
    if (
      !uuid.test(event?.eventId) ||
      event.eventId !== headers.get("x-psp-event-id") ||
      !uuid.test(event.integrationId) ||
      typeof event.eventType !== "string" ||
      !event.eventType ||
      event.eventType.length > 128 ||
      typeof event.occurredAtUtc !== "string" ||
      !Number.isFinite(Date.parse(event.occurredAtUtc)) ||
      (event.eventType === "webhook.test"
        ? event.ticketId != null
        : !uuid.test(event.ticketId))
    )
      return respond(400, "invalid_event");
    if (verifyOnly) return respond(200, "verified_without_storage");
    const status = event.data?.currentStatus ?? event.data?.status;
    const row = {
      event_id: event.eventId,
      integration_id: event.integrationId,
      event_type: event.eventType,
      ticket_id: event.ticketId ?? null,
      ticket_status:
        typeof status === "string" && /^[A-Za-z_]{1,64}$/.test(status)
          ? status
          : null,
      occurred_at: new Date(event.occurredAtUtc).toISOString(),
    };
    try {
      const db = createClient(url, key, {
        auth: {
          persistSession: false,
          autoRefreshToken: false,
          detectSessionInUrl: false,
        },
      });
      const { error } = await db
        .from("mono_psp_events")
        .upsert(row, { onConflict: "event_id", ignoreDuplicates: true })
        .abortSignal(AbortSignal.timeout(6500));
      if (error) return respond(503, "event_storage_unavailable");
      return respond(200, "accepted");
    } catch {
      return respond(503, "event_storage_unavailable");
    }
  },
};
