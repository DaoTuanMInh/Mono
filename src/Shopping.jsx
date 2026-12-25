import React, { useState, useEffect } from "react";
import {
  Check,
  Plus,
  SlidersHorizontal,
  X,
  ArrowRight,
  ChevronRight,
  PackageOpen,
  MessagesSquare,
  ArrowUpRight,
  Scale,
  Tag,
  RotateCw,
} from "lucide-react";
import { catalog, orderLines, discountFor, money, total } from "./catalog";
import { api } from "./Account";
import "./shopping.css";

export function Filters({ params, update }) {
  const [opened, toggle] = useState(false);
  const min = params.get("min"),
    max = params.get("max"),
    sale = params.get("sale");
  const [error, fail] = useState("");
  const active = min || max || sale;
  useEffect(() => {
    if (!opened) return;
    const close = (e) => {
      if (
        e.key === "Escape" ||
        (e.type === "pointerdown" && !e.target.closest(".filterBox"))
      )
        toggle(false);
    };
    document.addEventListener("pointerdown", close);
    document.addEventListener("keydown", close);
    return () => {
      document.removeEventListener("pointerdown", close);
      document.removeEventListener("keydown", close);
    };
  }, [opened]);
  return (
    <div className="filterBox">
      <button
        className="filterToggle"
        aria-expanded={opened}
        onClick={() => toggle(!opened)}
      >
        <SlidersHorizontal size={16} /> Bộ lọc{active && <i />}
      </button>
      {opened && (
        <form
          className="filterForm"
          onSubmit={(e) => {
            e.preventDefault();
            const f = new FormData(e.currentTarget);
            if (f.get("max") && Number(f.get("min")) > Number(f.get("max"))) {
              fail("Giá tối đa phải lớn hơn hoặc bằng giá tối thiểu.");
              return;
            }
            update({
              min: f.get("min"),
              max: f.get("max"),
              sale: f.get("sale"),
              limit: null,
            });
            fail("");
            toggle(false);
          }}
        >
          <div className="row">
            <strong>Lọc theo giá</strong>
            <button
              type="button"
              aria-label="Đóng bộ lọc"
              onClick={() => toggle(false)}
            >
              <X size={18} />
            </button>
          </div>
          <div className="row">
            {["min", "max"].map((n, i) => (
              <label key={n}>
                {i ? "Đến (₫)" : "Từ (₫)"}
                <input
                  type="number"
                  min="0"
                  max="999999999"
                  placeholder={i ? "Tối đa" : "0"}
                  defaultValue={i ? max : min}
                  name={n}
                />
              </label>
            ))}
          </div>
          <label className="saleChoice">
            <input
              type="checkbox"
              defaultChecked={!!sale}
              name="sale"
              value="1"
            />
            Chỉ sản phẩm giảm giá
          </label>
          {error && <aside>{error}</aside>}
          <div className="row">
            <button
              type="button"
              onClick={() => {
                update({ min: null, max: null, sale: null, limit: null });
                fail("");
                toggle(false);
              }}
            >
              Đặt lại
            </button>
            <button className="primary">Áp dụng</button>
          </div>
        </form>
      )}
    </div>
  );
}

export function CompareButton({ p, selected, choose }) {
  const checked = selected.includes(p.id);
  return (
    <button
      className="compareBtn"
      aria-pressed={checked}
      aria-label={"So sánh " + p.name}
      onClick={() => choose(p.id)}
    >
      {checked ? <Check size={14} /> : <Plus size={14} />}
      {checked ? "Đã chọn" : "So sánh"}
    </button>
  );
}
export function Compare({ selected, choose, open, add, visit }) {
  const products = selected.map((id) => catalog[id]);
  const low = Math.min(...products.map((p) => p.price));
  return (
    <div className="compareBody">
      <p>Chọn tối đa 3 sản phẩm để xem cạnh nhau.</p>
      <div className="matrixWrap">
        <table className="matrix">
          <tbody>
            <tr>
              {products.map((p) => (
                <th key={p.id}>
                  <button
                    className="removePick"
                    aria-label={"Bỏ " + p.name}
                    onClick={() => choose(p.id)}
                  >
                    <X size={16} />
                  </button>
                  <button className="pickLink" onClick={() => open(p)}>
                    <img src={"/photo" + p.photo + ".jpg"} />
                    {p.name}
                  </button>
                </th>
              ))}
            </tr>
            {[
              ["Giá bán", (p) => money(p.price)],
              ["Tiết kiệm", (p) => (p.old ? money(p.old - p.price) : "—")],
              ["Danh mục", (p) => p.category],
              ["Đặc điểm", (p) => p.desc],
            ].map(([title, value]) => (
              <React.Fragment key={title}>
                <tr>
                  <th className="labelRow" colSpan={products.length}>
                    {title}
                  </th>
                </tr>
                <tr>
                  {products.map((p) => (
                    <td
                      key={p.id}
                      className={
                        title === "Giá bán" &&
                        p.price === low &&
                        products.length > 1
                          ? "cheapest"
                          : ""
                      }
                    >
                      {value(p)}
                    </td>
                  ))}
                </tr>
              </React.Fragment>
            ))}
            <tr>
              {products.map((p) => (
                <td key={p.id}>
                  <button className="primary" onClick={() => add(p)}>
                    Thêm vào giỏ
                  </button>
                </td>
              ))}
            </tr>
          </tbody>
        </table>
      </div>
      <button className="morePick" onClick={() => visit("Sản phẩm")}>
        Xem thêm sản phẩm <ArrowRight size={16} />
      </button>
    </div>
  );
}
export function ComparisonTray({ selected, show, clear }) {
  return (
    <div className="compareTray">
      <Scale size={19} />
      <button onClick={() => show("So sánh")}>
        So sánh ({selected.length}/3)
        <ArrowUpRight size={16} />
      </button>
      <button aria-label="Bỏ chọn tất cả" onClick={clear}>
        <X size={16} />
      </button>
    </div>
  );
}

export function Recent({ ids, open, clear }) {
  if (!ids.length) return null;
  return (
    <section className="recent">
      <div className="row">
        <h2>Đã xem gần đây</h2>
        <button onClick={clear}>Xóa lịch sử</button>
      </div>
      <div className="recentRow">
        {ids
          .map((id) => catalog[id])
          .map((p) => (
            <button key={p.id} onClick={() => open(p)}>
              <img src={"/photo" + p.photo + ".jpg"} loading="lazy" alt="" />
              <span>
                {p.name}
                <strong>{money(p.price)}</strong>
              </span>
            </button>
          ))}
      </div>
    </section>
  );
}
export function Bill({ lines, coupon, demo, setCoupon }) {
  const [code, type] = useState(""),
    [error, fail] = useState("");
  const amount = total(lines),
    saved = discountFor(lines, coupon, demo);
  const savings = lines.reduce(
    (sum, p) => sum + ((p.old || p.price) - p.price) * p.qty,
    0,
  );
  return (
    <div className="bill">
      {setCoupon && demo && (
        <details>
          <summary>
            <Tag size={16} /> Mã giảm giá thử nghiệm
          </summary>
          <p>MONO10 giảm 10% cho đơn từ 1 triệu đồng, tối đa 500.000 ₫.</p>
          <form
            className="row"
            onSubmit={(e) => {
              e.preventDefault();
              const normalized = code.trim().toUpperCase();
              if (!discountFor(lines, normalized, demo)) {
                fail("Kiểm tra mã và giá trị tối thiểu của đơn hàng.");
                return;
              }
              fail("");
              setCoupon(normalized);
            }}
          >
            <input
              name="coupon"
              aria-label="Mã giảm giá"
              value={code}
              onChange={(e) => type(e.target.value)}
              placeholder="Nhập mã"
            />
            <button>Áp dụng</button>
          </form>
          {error && <aside>{error}</aside>}
        </details>
      )}
      {savings > 0 && (
        <div className="row">
          <span>Đã giảm trên sản phẩm</span>
          <strong>{money(savings)}</strong>
        </div>
      )}
      <div className="row">
        Tạm tính<span>{money(amount)}</span>
      </div>
      {saved > 0 && (
        <div className="row">
          <span>{coupon}</span>−{money(saved)}
          {setCoupon && <button onClick={() => setCoupon("")}>Bỏ mã</button>}
        </div>
      )}
      <div className="row">
        Phí giao hàng<span>Xác nhận qua chat</span>
      </div>
      <h3>
        Tổng cộng · <span key={amount - saved}>{money(amount - saved)}</span>
      </h3>
    </div>
  );
}

const demoKey = (email) => "monoDemoHistory:" + email;
export function rememberTicket(s, email, cart) {
  const { chatToken, ...data } = s;
  const key = s.ticketId || s.code;
  sessionStorage.monoChat = JSON.stringify({ ...data, owner: email });
  if (s.ticketId && Object.hasOwn(ticketTypes, s.type)) {
    // Older PSP history responses omit the type. Store only the enum, never the chat token.
    try {
      localStorage.setItem("monoTicketType:" + s.ticketId, s.type);
    } catch {
      // Storage may be disabled. The current session still carries the type.
    }
  }
  if (cart) sessionStorage["receipt:" + key] = JSON.stringify(cart);
  if (s.demo) {
    const list = JSON.parse(sessionStorage.getItem(demoKey(email)) || "[]");
    sessionStorage[demoKey(email)] = JSON.stringify(
      [
        { ...data, createdDate: new Date().toISOString(), status: "Demo" },
        ...list.filter((t) => t.code !== s.code),
      ].slice(0, 50),
    );
  }
}
export const labels = {
  New: "Đã tiếp nhận",
  InProgress: "Đang xử lý",
  Assigned: "Đã phân công",
  WaitingForCustomer: "Chờ phản hồi",
  Resolved: "Đã giải quyết",
  Closed: "Đã đóng",
  Demo: "Thử nghiệm",
  ReturnedToCreator: "Đã trả lại",
};
export const ticketTypes = {
  Bug: "Lỗi (Bug)",
  Question: "Câu hỏi",
  Request: "Yêu cầu hỗ trợ",
};
export const priorities = {
  Low: "Thấp",
  Medium: "Trung bình",
  High: "Cao",
  Urgent: "Khẩn cấp",
};
export function TicketInfo({ ticket, status = ticket.status }) {
  let type = ticket.type;
  if (!type && ticket.ticketId) {
    try {
      type = localStorage.getItem("monoTicketType:" + ticket.ticketId);
    } catch {
      type = null;
    }
  }
  const value = (map, key) =>
    Object.hasOwn(map, key) ? map[key] : "Chưa có thông tin";
  return (
    <dl className="ticketInfo">
      <div>
        <dt>Trạng thái</dt>
        <dd data-status={status}>{value(labels, status)}</dd>
      </div>
      <div>
        <dt>Loại ticket</dt>
        <dd>{value(ticketTypes, type)}</dd>
      </div>
      <div>
        <dt>Mức ưu tiên</dt>
        <dd data-priority={ticket.priority}>
          {value(priorities, ticket.priority)}
        </dd>
      </div>
    </dl>
  );
}
export function Tickets({ account, show, reorder }) {
  const [items, set] = useState([]),
    [page, change] = useState(1),
    [more, next] = useState(false),
    [loading, wait] = useState(true),
    [error, fail] = useState(""),
    [query, search] = useState(""),
    [reload, retry] = useState(0);
  useEffect(() => {
    let stop = false;
    async function load() {
      wait(true);
      fail("");
      try {
        const response = account.demo
          ? {
              items: JSON.parse(
                sessionStorage.getItem(demoKey(account.email)) || "[]",
              ),
            }
          : await api({ action: "history", page });
        if (stop) return;
        set((list) =>
          page === 1
            ? response.items
            : [
                ...list,
                ...response.items.filter(
                  (t) => !list.some((a) => a.ticketId === t.ticketId),
                ),
              ],
        );
        next(response.more);
      } catch (e) {
        if (!stop) fail(e.message);
      } finally {
        if (!stop) wait(false);
      }
    }
    load();
    return () => {
      stop = true;
    };
  }, [page, reload, account.email, account.owner, account.demo]);
  const filtered = items.filter((t) =>
    (t.code + " " + t.title).toLowerCase().includes(query.toLowerCase().trim()),
  );
  function resume(ticket) {
    sessionStorage.monoChat = JSON.stringify({
      ...ticket,
      owner: account.owner || account.email,
    });
    show("Báo lỗi");
  }
  return (
    <div className="orders">
      <p>
        {account.demo
          ? "Bản thử lưu lịch sử trong tab này đến khi đăng xuất."
          : "Mở ticket để xem phản hồi, bổ sung thông tin hoặc báo kết quả kiểm tra lại."}
      </p>
      <input
        type="search"
        value={query}
        placeholder="Tìm theo mã hoặc tiêu đề"
        onChange={(e) => search(e.target.value)}
      />
      {filtered.map((t) => {
        const key = t.ticketId || t.code;
        const order = t.title.startsWith("Đặt hàng • ");
        const cart = JSON.parse(
          sessionStorage.getItem("receipt:" + key) || "null",
        );
        return (
          <div className="ticket" key={key}>
            <div className="row">
              <strong>{t.code}</strong>
            </div>
            <button onClick={() => resume(t)}>
              {order ? <PackageOpen size={20} /> : <MessagesSquare size={20} />}
              {t.title}
              <ChevronRight size={18} />
            </button>
            <TicketInfo ticket={t} />
            <div className="row">
              <time>{new Date(t.createdDate).toLocaleDateString("vi-VN")}</time>
              {cart && (
                <button onClick={() => reorder(orderLines(cart))}>
                  <RotateCw size={14} /> Mua lại
                </button>
              )}
              <button onClick={() => resume(t)}>
                Mở chat <ArrowUpRight size={15} />
              </button>
            </div>
          </div>
        );
      })}
      {loading ? (
        <p>Đang tải…</p>
      ) : error ? (
        <aside>
          {error}
          <button onClick={() => retry(reload + 1)}>Thử lại</button>
        </aside>
      ) : (
        <>
          {!filtered.length && (
            <p>
              {query
                ? "Không tìm thấy trong danh sách đã tải."
                : "Bạn chưa có ticket nào."}
            </p>
          )}
          {more && (
            <button onClick={() => change(page + 1)}>Tải thêm ticket</button>
          )}
        </>
      )}
      <button
        className="primary"
        onClick={() => {
          sessionStorage.removeItem("monoChat");
          show("Báo lỗi");
        }}
      >
        Báo lỗi mới <Plus size={18} />
      </button>
    </div>
  );
}
