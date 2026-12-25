import React, { useState } from "react";
import { ArrowRight } from "lucide-react";
export function clearTickets() {
  for (const key of Object.keys(sessionStorage))
    if (/^(monoChat$|monoAttempt$|receipt:|monoDemoHistory:|DEMO-)/.test(key))
      sessionStorage.removeItem(key);
}
export async function api(data) {
  const r = await fetch(
    "/api/support",
    data
      ? {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify(data),
        }
      : {},
  );
  const result = await r.json();
  if (r.status === 401 && data?.action !== "verify")
    window.dispatchEvent(new Event("signed-out"));
  if (!r.ok) throw Error(result.error);
  return result;
}
export default function Account({ account, refresh, panel, show }) {
  const [email, setEmail] = useState(""),
    [sent, setSent] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  async function submit(e) {
    e.preventDefault();
    const code = e.target.elements.code?.value;
    wait(true);
    fail("");
    try {
      if (account.email) {
        await api({ action: "logout" });
        clearTickets();
        localStorage.setItem("monoSessionChange", crypto.randomUUID());
        await refresh();
      } else if (sent) {
        await api({ action: "verify", email, code });
        localStorage.setItem("monoSessionChange", crypto.randomUUID());
        await refresh();
      } else setSent(await api({ action: "otp", email }));
    } catch (err) {
      fail(err.message);
    } finally {
      wait(false);
    }
  }
  return (
    <form onSubmit={submit}>
      {account.email ? (
        <>
          <p>Bạn đang đăng nhập bằng</p>
          <strong>{account.email}</strong>
          <div className="accountLinks">
            {["Đơn hàng & hỗ trợ", "Giỏ hàng", "Yêu thích"].map((key) => (
              <button key={key} type="button" onClick={() => show(key)}>
                {key}
                <ArrowRight size={17} />
              </button>
            ))}
          </div>
        </>
      ) : (
        <>
          <p>
            {panel === "Đặt hàng"
              ? "Đăng nhập để gửi đơn hàng và nhận phản hồi qua chat."
              : panel === "Hỗ trợ"
                ? "Đăng nhập để tạo ticket và trò chuyện với nhân viên."
                : "Nhập email để đăng nhập hoặc tạo tài khoản Mono."}
          </p>
          <label>
            Email
            <input
              type="email"
              autoComplete="email"
              name="email"
              value={email}
              readOnly={!!sent}
              onChange={(e) => setEmail(e.target.value)}
              required
              maxLength={200}
            />
          </label>
          {account.local && (
            <aside>
              Chế độ thử trên máy. Không gửi email thật.
              {sent && <strong> Mã thử của bạn là {sent.demoCode}</strong>}
            </aside>
          )}
          {sent && (
            <>
              {!account.local && <p>Kiểm tra hộp thư để lấy mã đăng nhập.</p>}
              <label>
                Mã đăng nhập
                <input
                  name="code"
                  inputMode="numeric"
                  pattern="[0-9]{6,10}"
                  autoComplete="one-time-code"
                  required
                  autoFocus
                />
              </label>
              <button
                type="button"
                onClick={() => {
                  setSent(null);
                  fail("");
                }}
              >
                Đổi email hoặc gửi lại mã
              </button>
            </>
          )}
        </>
      )}
      {error && <aside>{error}</aside>}
      <button className="primary" disabled={busy}>
        {busy
          ? "Đang xử lý…"
          : account.email
            ? "Đăng xuất"
            : sent
              ? "Đăng nhập"
              : "Nhận mã đăng nhập"}
        <ArrowRight size={18} />
      </button>
    </form>
  );
}
