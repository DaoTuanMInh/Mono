import React, { useState, useEffect, useRef } from "react";
import { Send, Plus, RefreshCw, Paperclip, X } from "lucide-react";
import {
  Bill,
  rememberTicket,
  TicketInfo,
  ticketTypes,
  priorities,
} from "./Shopping";
import { money, orderLines } from "./catalog";
import { api } from "./Account";
import PSPChat from "./psp-chat-sdk";
import { fileType, maxSize, types } from "./ticketFiles";
import "./ticketFiles.css";

function FilePreview({ file }) {
  const [src, setSrc] = useState("");
  useEffect(() => {
    if (!fileType(file.name).startsWith("image/")) return;
    const url = URL.createObjectURL(file);
    setSrc(url);
    return () => URL.revokeObjectURL(url);
  }, [file]);
  return src ? <img src={src} alt={file.name} /> : <Paperclip size={18} />;
}

async function uploadTicketFile(file) {
  const response = await fetch("/api/support", {
    method: "POST",
    headers: {
      "Content-Type": "application/octet-stream",
      "X-File-Name": encodeURIComponent(file.name),
    },
    body: file,
    signal: AbortSignal.timeout(35000),
  });
  const result = await response.json().catch(() => ({}));
  if (!response.ok || !result.id)
    throw Error(result.error || "Không tải được tệp. Hãy thử lại.");
  return result.id;
}
function readSession(email) {
  const saved = JSON.parse(sessionStorage.getItem("monoChat") || "null");
  return saved?.owner === email ? saved : null;
}
export default function Support({
  cart,
  done,
  order,
  config,
  product,
  coupon,
  show,
}) {
  const [session, setSession] = useState(() =>
    order ? null : readSession(config.owner || config.email),
  );
  const [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [files, setFiles] = useState([]),
    [progress, setProgress] = useState(""),
    [drag, setDrag] = useState(false);
  const picker = useRef(null),
    uploaded = useRef(new WeakMap());
  function addFiles(list) {
    if (busy || order || config.demo) return;
    const next = [...files];
    let warning = "";
    for (const file of list) {
      if (next.length >= 5) {
        warning = "Chỉ được chọn tối đa 5 tệp.";
        break;
      }
      if (!fileType(file.name)) {
        warning = "Tên hoặc định dạng tệp không được hỗ trợ.";
        continue;
      }
      if (!file.size || file.size > maxSize) {
        warning = "Mỗi tệp phải có nội dung và không vượt quá 4 MB.";
        continue;
      }
      if (!next.includes(file)) next.push(file);
    }
    fail(warning);
    setFiles(next);
  }

  async function submit(e) {
    e.preventDefault();
    if (busy) return;
    const data = Object.fromEntries(new FormData(e.target));
    if (order) {
      data.cart = cart;
      data.coupon = coupon;
    }
    const requestId = sessionStorage.monoAttempt || crypto.randomUUID();
    sessionStorage.monoAttempt = requestId;
    wait(true);
    fail("");
    try {
      const attachmentIds = [];
      for (const file of files) {
        setProgress(
          `Đang tải tệp ${attachmentIds.length + 1}/${files.length} · ${file.name}`,
        );
        let saved = uploaded.current.get(file);
        if (!saved || Date.now() - saved.time > 115 * 60000) {
          const id = await uploadTicketFile(file);
          saved = { id, time: Date.now() };
          uploaded.current.set(file, saved);
        }
        attachmentIds.push(saved.id);
      }
      if (attachmentIds.length) data.attachmentIds = attachmentIds;
      setProgress("Đang gửi ticket…");
      const s = await api({ ...data, requestId });
      try {
        rememberTicket(s, config.owner || config.email, order ? cart : null);
      } catch {
        sessionStorage.removeItem("monoChat");
      }
      sessionStorage.removeItem("monoAttempt");
      setFiles([]);
      setSession(s);
      if (order) done();
    } catch (err) {
      fail(err.message);
    } finally {
      setProgress("");
      wait(false);
    }
  }
  if (session)
    return (
      <Chat
        show={show}
        session={session}
        reset={() => {
          sessionStorage.removeItem("monoChat");
          setSession(null);
        }}
      />
    );
  return (
    <form
      onSubmit={submit}
      onPaste={(e) => {
        if (!order && !config.demo && e.clipboardData.files.length) {
          e.preventDefault();
          addFiles(e.clipboardData.files);
        }
      }}
    >
      {!order && (
        <button
          type="button"
          className="historyLink"
          onClick={() => show("Đơn hàng & ticket")}
        >
          Lịch sử ticket
        </button>
      )}
      {config?.demo && (
        <aside>
          Bản thử nghiệm · Dữ liệu chỉ hiển thị trên trình duyệt, chưa gửi đến
          cửa hàng.
        </aside>
      )}
      {order ? (
        <p>Thanh toán khi nhận hàng. Nhân viên sẽ xác nhận đơn qua chat.</p>
      ) : (
        <p>
          Hãy mô tả một lỗi trong mỗi ticket. Bạn có thể đính kèm ảnh chụp màn
          hình hoặc tệp để đội phát triển kiểm tra.
        </p>
      )}
      <p style={{ overflowWrap: "anywhere" }}>
        {order ? "Người đặt hàng" : "Người báo lỗi"} ·{" "}
        <strong>{config.name}</strong>
        <br />
        {config.email}
      </p>
      {order ? (
        <>
          <label>
            Điện thoại
            <input
              name="phone"
              type="tel"
              pattern="[+]?[0-9 ]{8,19}"
              required
              autoComplete="tel"
            />
          </label>
          <label>
            Địa chỉ nhận hàng
            <textarea name="address" required maxLength={400} />
          </label>
          <label>
            Ghi chú giao hàng (tùy chọn)
            <input
              name="note"
              maxLength={250}
              placeholder="Ví dụ: Gọi trước khi giao"
            />
          </label>
          <div className="receipt">
            {orderLines(cart).map((p) => (
              <div key={p.id} className="row">
                <span>
                  {p.name} × {p.qty}
                </span>
                <strong>{money(p.price * p.qty)}</strong>
              </div>
            ))}
          </div>
          <Bill lines={orderLines(cart)} coupon={coupon} demo={config.demo} />
        </>
      ) : (
        <>
          <label>
            Tiêu đề ticket *
            <input
              name="title"
              required
              maxLength={500}
              placeholder={
                product
                  ? "Không thêm được " + product + " vào giỏ"
                  : "Ví dụ: Giỏ hàng không cập nhật số lượng sản phẩm"
              }
            />
          </label>
          <div className="ticketOptions">
            <label>
              Loại ticket *
              <select name="type" defaultValue="" required>
                <option disabled value="">
                  Chọn loại
                </option>
                {Object.entries(ticketTypes).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
            <label>
              Mức ưu tiên *
              <select name="priority" defaultValue="" required>
                <option disabled value="">
                  Chọn mức
                </option>
                {Object.entries(priorities).map(([key, label]) => (
                  <option key={key} value={key}>
                    {label}
                  </option>
                ))}
              </select>
            </label>
          </div>
          <label>
            Mô tả chi tiết *
            <textarea
              name="description"
              required
              maxLength={4000}
              rows={7}
              placeholder={
                "Trang gặp lỗi (URL)\nThiết bị và trình duyệt\nCác bước tái hiện\nKết quả thực tế\nKết quả mong đợi"
              }
            />
          </label>
          {!config.demo && (
            <section className="ticketFiles" aria-label="Tệp đính kèm">
              <div className="row">
                <strong>Đính kèm (tùy chọn)</strong>
                <small>{files.length}/5</small>
              </div>
              <input
                hidden
                multiple
                type="file"
                ref={picker}
                disabled={busy}
                aria-label="Chọn tệp đính kèm"
                accept={Object.keys(types)
                  .map((ext) => "." + ext)
                  .join(",")}
                onChange={(e) => {
                  addFiles(e.target.files);
                  e.target.value = "";
                }}
              />
              <button
                type="button"
                className={"fileDrop" + (drag ? " dragging" : "")}
                disabled={busy}
                onClick={() => picker.current.click()}
                onDragOver={(e) => {
                  e.preventDefault();
                  setDrag(true);
                }}
                onDragLeave={() => setDrag(false)}
                onDrop={(e) => {
                  e.preventDefault();
                  setDrag(false);
                  addFiles(e.dataTransfer.files);
                }}
              >
                <Paperclip size={20} />
                <strong>Chọn tệp hoặc kéo thả vào đây</strong>
                <small>Dán ảnh bằng Ctrl + V · Tối đa 4 MB mỗi tệp</small>
              </button>
              <small>
                JPG, PNG, WebP, GIF, PDF, TXT, LOG, CSV, DOCX, XLSX, PPTX, ZIP
              </small>
              {files.map((file, i) => (
                <div className="fileItem" key={i + file.name}>
                  <FilePreview file={file} />
                  <div>
                    {file.name}
                    <small>{Math.ceil(file.size / 1024)} KB</small>
                  </div>
                  <button
                    type="button"
                    disabled={busy}
                    aria-label={"Xóa " + file.name}
                    onClick={() => {
                      setFiles(files.filter((x) => x !== file));
                      fail("");
                    }}
                  >
                    <X size={17} />
                  </button>
                </div>
              ))}
              {progress && <small role="status">{progress}</small>}
            </section>
          )}
        </>
      )}
      {error && <aside>{error}</aside>}
      <button className="primary" disabled={busy || !config}>
        {busy ? "Đang gửi…" : order ? "Gửi đơn hàng" : "Gửi ticket"}{" "}
        <Send size={17} />
      </button>
    </form>
  );
}
function Attachment({ file, origin }) {
  let url;
  try {
    url = new URL(file.url, origin);
  } catch {
    return <span>{file.fileName}</span>;
  }
  if (url.origin !== origin || !["https:", "http:"].includes(url.protocol))
    return <span>{file.fileName}</span>;
  return (
    <a
      href={url.href}
      className="attachment"
      rel="noopener noreferrer"
      target="_blank"
    >
      <Paperclip size={15} />
      {file.fileName}
    </a>
  );
}
function Chat({ session: s, reset, show }) {
  const [messages, update] = useState([]),
    [status, setStatus] = useState(""),
    [error, fail] = useState(""),
    [retry, reload] = useState(0),
    [busy, wait] = useState(false);
  const [upload, attach] = useState(null),
    [pending, setPending] = useState(false),
    [resolution, decide] = useState(""),
    [origin, setOrigin] = useState("");
  const picker = useRef();
  function selectFile(e) {
    const file = e.target.files[0];
    e.target.value = "";
    if (!file) return;
    if (
      !["image/jpeg", "image/png", "application/pdf"].includes(file.type) ||
      !file.size ||
      file.size > 15 * 1024 * 1024
    ) {
      fail("Chọn ảnh JPG, PNG hoặc PDF tối đa 15 MB.");
      return;
    }
    fail("");
    attach({ file });
  }
  async function resolve(e) {
    e.preventDefault();
    const reason = e.target.elements.reason?.value.trim();
    if (resolution === "reopen" && !reason) return;
    wait(true);
    fail("");
    try {
      if (resolution === "confirm") {
        await client.current.confirmResolved();
        setStatus("Closed");
      } else {
        await client.current.requestReopen(reason);
        setPending(true);
      }
      decide("");
    } catch {
      fail(
        "Không cập nhật được ticket. Hãy kết nối lại để kiểm tra trạng thái.",
      );
    } finally {
      wait(false);
    }
  }
  const client = useRef(),
    end = useRef();
  const add = (m) =>
    update((list) => (list.some((x) => x.id === m.id) ? list : [...list, m]));
  useEffect(() => {
    end.current?.scrollIntoView({ block: "nearest" });
  }, [messages]);
  useEffect(() => {
    if (s.demo) {
      update(
        JSON.parse(sessionStorage.getItem(s.code) || "null") || [
          { content: s.description, id: 1 },
          {
            id: 2,
            sender: { type: "Staff" },
            content:
              "Đây là cuộc trao đổi mô phỏng. Ticket chưa được gửi đến PSP.",
          },
        ],
      );
      setStatus("Demo");
      return;
    }
    let stopped = false,
      sub,
      timer,
      controller,
      wake;
    async function connect(attempt) {
      fail("");
      setStatus("");
      const refresh = () => api({ ticketId: s.ticketId, proof: s.proof });
      const token = !attempt && !retry && s.chatToken ? s : await refresh();
      if (stopped) return;
      const chat = PSPChat.init({
        ticketId: s.ticketId,
        baseUrl: "/api/psp-chat",
        chatToken: token.chatToken,
        onRefreshToken: async () => (await refresh()).chatToken,
      });
      controller = new AbortController();
      const history = await chat.getMessages({
        limit: 100,
        signal: AbortSignal.any([
          controller.signal,
          AbortSignal.timeout(15000),
        ]),
      });
      controller = null;
      if (stopped) return;
      if (!Array.isArray(history?.items) || !history.ticketStatus)
        throw new Error("Invalid chat history");
      update(history.items);
      setOrigin(token.origin);
      setPending(history.pendingReopenRequest?.status === "Pending");
      decide("");
      setStatus(history.ticketStatus);
      client.current = chat;
      // Only advance the cursor from ordered API pages: a later SSE event
      // must not skip an earlier message missed by the stream.
      let cursor = history.items.at(-1)?.id,
        failures = 0,
        retryAt = 0;
      const offline = "Gián đoạn kết nối chat. Đang thử lại…";
      function schedule(delay) {
        clearTimeout(timer);
        if (!stopped && !controller && !document.hidden)
          timer = setTimeout(sync, Math.max(delay, retryAt - Date.now()));
      }
      async function sync() {
        if (stopped || document.hidden || controller) return;
        controller = new AbortController();
        const timeout = setTimeout(() => controller.abort(), 10000);
        let delay = 2000;
        try {
          const next = await chat.getMessages({
            afterId: cursor,
            limit: 100,
            signal: controller.signal,
          });
          if (stopped) return;
          if (next.items.length) {
            cursor = next.items.at(-1).id;
            if (next.items.length === 100) delay = 0;
            update((list) => {
              const seen = new Set(list.map((m) => m.id));
              const fresh = next.items.filter((m) => !seen.has(m.id));
              if (!fresh.length) return list;
              return [...list, ...fresh].sort(
                (a, b) => Date.parse(a.createdAt) - Date.parse(b.createdAt),
              );
            });
          }
          setStatus(next.ticketStatus);
          setPending(next.pendingReopenRequest?.status === "Pending");
          failures = 0;
          fail((message) => (message === offline ? "" : message));
        } catch (err) {
          if (stopped) return;
          failures++;
          if (err.status === 429) retryAt = Date.now() + 60000;
          delay = Math.min(30000, 1000 * 2 ** failures);
          if (failures >= 2) fail(offline);
        } finally {
          clearTimeout(timeout);
          controller = null;
          schedule(delay);
        }
      }
      wake = () => schedule(0);
      document.addEventListener("visibilitychange", wake);
      window.addEventListener("focus", wake);
      window.addEventListener("online", wake);
      schedule(2000);
      if (new URL(token.origin).hostname.endsWith(".trycloudflare.com")) return;
      sub = chat.subscribe({
        initialLastMessageId: cursor,
        onMessage: (m) => {
          if (!stopped) {
            add(m);
            fail("");
          }
        },
        onStatusChanged: (e) => {
          setStatus(e.currentStatus);
          decide("");
        },
        onReopenRequestUpdated: () => reload((n) => n + 1),
        onConnected: wake,
        onError: () => schedule(500),
      });
    }
    async function openChat(attempt = 0) {
      try {
        await connect(attempt);
      } catch (err) {
        if (stopped) return;
        const code = err.status;
        if (
          attempt < 2 &&
          (!code ||
            code >= 500 ||
            code === 408 ||
            (attempt === 0 && [401, 403, 404].includes(code)))
        ) {
          timer = setTimeout(() => openChat(attempt + 1), 1000 * 2 ** attempt);
          return;
        }
        if (code === 429) {
          fail(
            "PSP đang giới hạn lượt truy cập. Chat sẽ tự kết nối lại sau một phút.",
          );
          timer = setTimeout(() => openChat(2), 60000);
          return;
        }
        fail(
          code === 403 || code === 401
            ? "Phiên chat không còn hợp lệ. Hãy mở lại ticket từ Lịch sử ticket."
            : `Chưa tải được tin nhắn${code ? " (HTTP " + code + ")" : ""}. Ticket vẫn được lưu.`,
        );
      }
    }
    openChat();
    return () => {
      stopped = true;
      clearTimeout(timer);
      controller?.abort();
      if (wake) {
        document.removeEventListener("visibilitychange", wake);
        window.removeEventListener("focus", wake);
        window.removeEventListener("online", wake);
      }
      sub?.unsubscribe();
    };
  }, [retry, s]);
  async function send(e) {
    e.preventDefault();
    const input = e.target.elements.content,
      content = input.value.trim();
    if (!content && !upload) return;
    wait(true);
    try {
      let attachmentId = upload?.id;
      if (upload && !attachmentId) {
        const result = await client.current.uploadFile(upload.file);
        attachmentId = result.attachmentId || result.id;
        if (!attachmentId) throw Error();
        attach({ ...upload, id: attachmentId });
      }
      const m = s.demo
        ? { id: crypto.randomUUID(), content }
        : await client.current.sendMessage({
            content,
            attachmentIds: attachmentId ? [attachmentId] : [],
          });
      attach(null);
      add(m);
      if (s.demo) sessionStorage[s.code] = JSON.stringify([...messages, m]);
      input.value = "";
      fail("");
    } catch {
      fail("Gửi chưa thành công. Hãy thử lại.");
    } finally {
      wait(false);
    }
  }
  const locked = ["Closed", "ReturnedToCreator"].includes(status);
  return (
    <>
      <div className="row">
        <strong>{s.code}</strong>
        <button onClick={reset}>
          <Plus size={16} /> Ticket mới
        </button>
      </div>
      {error && (
        <aside>
          {error}
          <button onClick={() => reload(retry + 1)}>
            <RefreshCw size={16} />
            Kết nối lại
          </button>
        </aside>
      )}
      <div className="row chatStatus">
        <button
          className="historyLink"
          onClick={() => show("Đơn hàng & ticket")}
        >
          Lịch sử ticket
        </button>
      </div>
      <TicketInfo ticket={s} status={status || s.status} />
      <div className="messages" aria-live="polite">
        {messages.map((m) => (
          <div
            key={m.id}
            className={m.sender?.type === "Staff" ? "staff" : "me"}
          >
            {m.content}
            {m.attachments?.map((a) => (
              <Attachment key={a.id} file={a} origin={origin} />
            ))}
          </div>
        ))}
        <div ref={end} />
      </div>
      {status === "Resolved" &&
        (pending ? (
          <aside>Yêu cầu mở lại ticket đang chờ duyệt.</aside>
        ) : resolution ? (
          <form onSubmit={resolve} className="decision">
            {resolution === "reopen" ? (
              <label>
                Lý do mở lại ticket
                <textarea required maxLength={1000} name="reason" />
              </label>
            ) : (
              <p>Bạn đã kiểm tra lại và muốn đóng ticket này?</p>
            )}
            <div className="row">
              <button type="button" disabled={busy} onClick={() => decide("")}>
                Quay lại
              </button>
              <button disabled={busy}>
                {resolution === "confirm" ? "Đóng ticket" : "Gửi lý do"}
              </button>
            </div>
          </form>
        ) : (
          <div className="decision row">
            <button onClick={() => decide("confirm")}>Xác nhận đã xử lý</button>
            <button onClick={() => decide("reopen")}>Yêu cầu mở lại</button>
          </div>
        ))}
      {upload && !locked && (
        <div className="row fileChip">
          <span>{upload.file.name}</span>
          <button
            aria-label="Bỏ tệp"
            disabled={busy}
            onClick={() => attach(null)}
          >
            <X size={17} />
          </button>
        </div>
      )}
      {locked ? (
        <p>Ticket đã ngừng nhận tin nhắn.</p>
      ) : (
        <form className="row" onSubmit={send}>
          {!s.demo && (
            <>
              <input
                type="file"
                ref={picker}
                hidden
                style={{ display: "none" }}
                accept="image/png,image/jpeg,application/pdf"
                onChange={selectFile}
              />
              <button
                type="button"
                aria-label="Đính kèm tệp"
                title="JPG, PNG, PDF · Tối đa 15 MB"
                disabled={!status || busy}
                onClick={() => picker.current.click()}
              >
                <Paperclip size={20} />
              </button>
            </>
          )}
          <input
            name="content"
            placeholder="Nhập tin nhắn…"
            maxLength={4000}
            required={!upload}
            disabled={!status || busy}
          />
          <button
            className="primary"
            aria-label="Gửi"
            disabled={!status || busy}
          >
            <Send size={18} />
          </button>
        </form>
      )}
    </>
  );
}
