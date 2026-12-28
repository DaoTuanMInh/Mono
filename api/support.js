import { login } from "../server/login.js";
import { fileType, maxSize } from "../src/ticketFiles.js";
import { ticketsEndpoint } from "../server/psp.js";
import { createHash, createHmac, randomUUID } from "node:crypto";
import { orderLines, total, money, discountFor } from "../src/catalog.js";
const uuid = /^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/;
const hash = (s) => createHash("sha256").update(s).digest("hex");
function ticket(input, externalId, demo) {
  const field = (k, max) => {
    const s = input[k];
    if (typeof s !== "string" || !s.trim() || s.length > max) throw Error(k);
    return s.trim();
  };
  const requester = {
    externalId,
    fullName: field("name", 100),
    email: field("email", 200),
  };
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(requester.email)) throw Error("email");
  let title, description, type, priority;
  if (input.cart) {
    const items = orderLines(input.cart);
    const discount = discountFor(items, input.coupon, demo);
    if (input.coupon && !discount) throw Error("coupon");
    const note = input.note?.trim();
    if (note?.length > 250) throw Error("note");
    requester.phoneNumber = field("phone", 20);
    if (!/^\+?[0-9 ]{8,19}$/.test(requester.phoneNumber)) throw Error("phone");
    title =
      "Đặt hàng • " +
      items
        .slice(0, 3)
        .map((p) => p.name)
        .join(", ") +
      (items.length > 3 ? " và " + (items.length - 3) + " mẫu khác" : "");
    description = [
      ...items.map(
        (p) => p.name + " × " + p.qty + " = " + money(p.qty * p.price),
      ),
      ...(discount
        ? ["Giảm giá " + input.coupon + ": −" + money(discount)]
        : []),
      "Tổng cộng: " + money(total(items) - discount),
      "Điện thoại: " + requester.phoneNumber,
      "Giao đến: " + field("address", 400),
      ...(note ? ["Ghi chú: " + note] : []),
    ].join("\n");
    type = "Request";
    priority = "Medium";
  } else {
    title = field("title", 500);
    description = field("description", 4000);
    type = field("type", 12);
    priority = field("priority", 12);
    if (
      !["Bug", "Question", "Request"].includes(type) ||
      !["Low", "Medium", "High", "Urgent"].includes(priority)
    )
      throw Error("Invalid ticket options");
  }
  const attachmentIds = input.attachmentIds ?? [];
  if (
    !Array.isArray(attachmentIds) ||
    attachmentIds.length > 5 ||
    new Set(attachmentIds).size !== attachmentIds.length ||
    attachmentIds.some((id) => typeof id !== "string" || !uuid.test(id)) ||
    ((demo || input.cart) && attachmentIds.length)
  )
    throw Error("attachments");
  return {
    requester,
    ticket: { title, description, type, priority, attachmentIds },
    issueChatToken: true,
  };
}
export default async function handler(req, res) {
  const send = (status, data) => {
    res.writeHead(status, {
      "Content-Type": "application/json",
      "Cache-Control": "no-store",
    });
    res.end(JSON.stringify(data));
  };
  const {
    PSP_API_KEY: key,
    PSP_HMAC_SECRET: secret,
    PSP_BASE_URL: url,
  } = process.env;
  const demo = !key && !secret && !url;
  const upload =
    req.method === "POST" &&
    req.headers["content-type"] === "application/octet-stream";
  if (!demo && !(key && secret && url))
    return send(503, { error: "Cấu hình PSP chưa đầy đủ." });
  if (
    req.method !== "GET" &&
    (req.method !== "POST" ||
      (!upload &&
        !req.headers["content-type"]?.startsWith("application/json")) ||
      req.headers["sec-fetch-site"] === "cross-site")
  )
    return send(403, { error: "Yêu cầu không hợp lệ." });
  let account;
  try {
    account = await login(req, res, send, demo);
  } catch {
    return send(503, { error: "Không thể kết nối dịch vụ đăng nhập." });
  }
  if (!account) return;
  const user = "mono_" + hash(account.id).slice(0, 32);
  const input = upload
    ? {}
    : { ...req.body, email: account.email, name: account.name };
  const sign = (s) => createHmac("sha256", secret).update(s).digest("hex");
  const proof = (id) => sign("mono-ticket:" + user + ":" + id);
  const id = input.ticketId;
  const listing = input.action === "history",
    page = Number(input.page || 1);
  let data;
  let contentType = "application/json";
  if (upload) {
    if (demo) return send(400, { error: "Chế độ thử không hỗ trợ tệp." });
    if (
      !Buffer.isBuffer(req.body) ||
      !req.body.length ||
      req.body.length > maxSize
    )
      return send(413, {
        error: "Tệp phải có nội dung và không vượt quá 4 MB.",
      });
    try {
      const name = decodeURIComponent(req.headers["x-file-name"] || "");
      const type = fileType(name);
      if (!type) throw Error();
      const form = new FormData();
      form.append("file", new Blob([req.body], { type }), name);
      // Sign exactly the multipart bytes sent to PSP, including the generated boundary.
      const encoded = new Response(form);
      contentType = encoded.headers.get("content-type");
      data = Buffer.from(await encoded.arrayBuffer());
    } catch {
      return send(400, { error: "Tên hoặc định dạng tệp không hợp lệ." });
    }
  } else if (listing) {
    if (demo || id || !Number.isInteger(page) || page < 1 || page > 10000)
      return send(400, { error: "Yêu cầu lịch sử không hợp lệ." });
  } else if (id) {
    if (demo || !uuid.test(id) || input.proof !== proof(id))
      return send(403, { error: "Phiên hỗ trợ đã hết hạn." });
    data = { externalId: user };
  } else {
    try {
      if (!uuid.test(input.requestId)) throw Error();
      data = ticket(input, user, demo);
    } catch {
      return send(400, { error: "Vui lòng kiểm tra lại thông tin đã nhập." });
    }
    if (demo)
      return send(200, {
        demo,
        title: data.ticket.title,
        type: data.ticket.type,
        priority: data.ticket.priority,
        code: "DEMO-" + input.requestId.slice(0, 6),
        description: data.ticket.description,
      });
  }
  try {
    const { origin, pathname } = ticketsEndpoint(url);
    res.setHeader("X-Mono-PSP-Origin", origin);
    const method = listing ? "GET" : "POST";
    const path = upload
      ? pathname.replace(/\/tickets$/, "/uploads")
      : pathname +
        (listing
          ? "?pageNumber=" + page + "&pageSize=20"
          : id
            ? "/" + id + "/chat-tokens"
            : "");
    const body = upload ? data : listing ? "" : JSON.stringify(data),
      digest = hash(body),
      timestamp = String(Math.floor(Date.now() / 1000)),
      nonce = randomUUID();
    const headers = {
      "Content-Type": contentType,
      "X-API-Key": key,
      "X-Timestamp": timestamp,
      "X-Nonce": nonce,
      "X-External-User-Id": user,
      "X-Body-SHA256": digest,
      "X-Signature": sign(
        [method, path, timestamp, nonce, digest, user].join("\n"),
      ),
    };
    if (!id && !listing && !upload)
      headers["Idempotency-Key"] = hash(user + input.requestId + digest);
    const response = await fetch(origin + path, {
      method,
      headers,
      body: listing ? undefined : body,
      redirect: "error",
      signal: AbortSignal.timeout(20000),
    });
    const result = (await response.json()).data;
    if (upload) {
      const uploaded = result?.id || result?.attachmentId;
      if (!response.ok || !uuid.test(uploaded))
        return send(502, {
          error: "PSP không nhận được tệp (HTTP " + response.status + ").",
        });
      return send(200, { id: uploaded });
    }
    if (listing) {
      if (!response.ok || !Array.isArray(result?.items))
        return send(502, { error: "Không tải được lịch sử từ PSP." });
      const items = result.items
        .filter((t) => t.externalUserId === user && uuid.test(t.id))
        .map((t) => ({
          ticketId: t.id,
          code: t.code,
          proof: proof(t.id),
          title: t.title,
          status: t.status,
          type: t.type ?? t.ticketType,
          priority: t.priority,
          createdDate: t.createdDate,
        }));
      return send(200, { items, more: page < result.totalPages });
    }
    if (
      !response.ok ||
      !result?.chatToken ||
      (!id && !uuid.test(result.ticketId))
    )
      return send(502, {
        error:
          "PSP chưa xác nhận yêu cầu (HTTP " +
          response.status +
          "). Vui lòng thử lại.",
      });
    if (id) return send(200, { chatToken: result.chatToken, origin });
    return send(200, {
      origin,
      chatToken: result.chatToken,
      ticketId: result.ticketId,
      type: result.type ?? data.ticket.type,
      priority: result.priority ?? data.ticket.priority,
      status: result.status,
      code: result.code,
      proof: proof(result.ticketId),
    });
  } catch {
    return send(502, { error: "Không thể kết nối PSP. Vui lòng thử lại." });
  }
}
