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
  if (!r.ok) throw Object.assign(Error(result.error), { status: r.status });
  return result;
}
export default function Account({ account, refresh, panel, show }) {
  const [email, setEmail] = useState(""),
    [sent, setSent] = useState(null),
    [error, fail] = useState(""),
    [busy, wait] = useState(false);
  const [copied, setCopied] = useState(false);
  const [registering, register] = useState(false);
  const complete = account.email && !account.name;
  const nameField = (
    <label>
      Họ và tên *
      <input
        name="name"
        required
        maxLength={100}
        autoComplete="name"
        pattern=".*\S.*"
      />
    </label>
  );
  async function submit(e) {
    e.preventDefault();
    const name = e.currentTarget.elements.namedItem("name")?.value;
    const code = e.target.elements?.code?.value;
    wait(true);
    fail("");
    try {
      if (complete) {
        await api({ action: "profile", name });
        await refresh();
      } else if (account.email) {
        await api({ action: "logout" });
        clearTickets();
        localStorage.setItem("monoSessionChange", crypto.randomUUID());
        await refresh();
      } else if (account.personal && registering && !sent) {
        setSent(await api({ action: "issue", email, name }));
        setCopied(false);
      } else if (sent || account.personal) {
        await api({
          action: "verify",
          email,
          code: sent?.personalCode || code,
        });
        clearTickets();
        register(false);
        setSent(null);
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
      {complete ? (
        <>
          <p>
            Bổ sung họ tên cho {account.email}. Mono sẽ dùng tên này cho các
            ticket và đơn hàng sau.
          </p>
          {nameField}
          <button
            type="button"
            onClick={async () => {
              await api({ action: "logout" });
              clearTickets();
              await refresh();
            }}
          >
            Đổi tài khoản
          </button>
        </>
      ) : account.email ? (
        <>
          <strong>{account.name}</strong>
          <p>
            {account.personal
              ? "Email liên hệ chưa xác minh"
              : "Bạn đang đăng nhập bằng"}
          </p>
          <strong>{account.email}</strong>
          <div className="accountLinks">
            {["Đơn hàng & ticket", "Giỏ hàng", "Yêu thích"].map((key) => (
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
              : panel === "Báo lỗi"
                ? "Đăng nhập để báo lỗi website, theo dõi tiến độ sửa lỗi và trao đổi với đội phát triển."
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
          {account.personal && (
            <>
              <p>
                Email chỉ dùng để liên hệ. Mỗi mã mới tạo một tài khoản riêng.
                Giữ mã để xem lại đơn hàng và ticket đã gửi.
              </p>
              {sent ? (
                <>
                  <label>
                    Mã cá nhân của bạn
                    <input
                      readOnly
                      value={sent.personalCode}
                      onFocus={(e) => e.target.select()}
                    />
                  </label>
                  <button
                    type="button"
                    onClick={async () => {
                      try {
                        await navigator.clipboard.writeText(sent.personalCode);
                        setCopied(true);
                      } catch {
                        fail("Hãy chọn và sao chép mã trong ô trên.");
                      }
                    }}
                  >
                    {copied ? "Đã sao chép" : "Sao chép mã cá nhân"}
                  </button>
                  <button type="button" onClick={() => setSent(null)}>
                    Quay lại
                  </button>
                </>
              ) : registering ? (
                <>
                  {nameField}
                  <button
                    type="button"
                    className="historyLink"
                    onClick={() => {
                      register(false);
                      fail("");
                    }}
                  >
                    Đã có mã? Đăng nhập
                  </button>
                </>
              ) : (
                <>
                  <label>
                    Mã cá nhân
                    <input
                      type="password"
                      name="code"
                      autoComplete="current-password"
                      placeholder="Dán mã đã lưu"
                    />
                  </label>
                  <button
                    type="button"
                    className="historyLink"
                    onClick={() => {
                      register(true);
                      fail("");
                    }}
                    disabled={busy}
                  >
                    Lần đầu sử dụng? Tạo mã cá nhân
                  </button>
                </>
              )}
            </>
          )}
          {sent && !account.personal && (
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
          : complete
            ? "Lưu họ tên"
            : account.email
              ? "Đăng xuất"
              : registering && !sent
                ? "Tạo mã cá nhân"
                : sent || account.personal
                  ? "Đăng nhập"
                  : "Nhận mã đăng nhập"}
        <ArrowRight size={18} />
      </button>
    </form>
  );
}
