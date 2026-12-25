import React, { useState } from "react";
import {
  ArrowRight,
  ArrowUpRight,
  ChevronRight,
  Heart,
  ShoppingBag,
  Plus,
  Minus,
  ZoomIn,
  ZoomOut,
  MessageCircleMore,
  Truck,
  Wallet,
  ChevronDown,
} from "lucide-react";
import { catalog, money } from "./catalog";

import { startReport } from "./Footer";
import "./pages.css";

export const paths = {
  "Trang chủ": "/",
  "Sản phẩm": "/san-pham",
  "Ưu đãi": "/uu-dai",
  "Bộ sưu tập": "/bo-suu-tap",
  "Báo lỗi": "/ho-tro",
  "Giới thiệu": "/gioi-thieu",
};
export const slug = (p) => p.name.toLowerCase().replaceAll(" ", "-");
const collections = [
  {
    slug: "goc-lam-viec",
    name: "Góc làm việc",
    image: 31,
    ids: [27, 21, 17],
    desc: "Bàn phím mỏng và chuột không dây tông trắng đi cùng laptop vỏ bạc. Ba món gọn nhẹ cho chiếc bàn nhỏ cạnh cửa sổ.",
  },
  {
    slug: "am-thanh",
    name: "Phòng nghe",
    image: 25,
    ids: [9, 28, 14],
    desc: "Tai nghe kiểm âm cho buổi tối, loa để bàn cho căn phòng và loa di động để mang theo khi ra ngoài.",
  },
  {
    slug: "nhiep-anh",
    name: "Sau ống kính",
    image: 21,
    ids: [18, 22, 0],
    desc: "Chụp chân dung với ống kính 50 mm, chọn ảnh trên màn hình 16 inch và dùng tai nghe chống ồn khi dựng video.",
  },
];
export function readPage() {
  const path = location.pathname.replace(/\/+$/, "") || "/";
  const item = catalog.find((p) => path === "/san-pham/" + slug(p));
  const kit = collections.find((c) => path === "/bo-suu-tap/" + c.slug);
  const name = item
    ? "Sản phẩm"
    : kit
      ? "Bộ sưu tập"
      : Object.keys(paths).find((k) => paths[k] === path) ||
        "Không tìm thấy trang";
  return { name, item, kit, path };
}
export function Crumbs({ name, item, kit, visit }) {
  return (
    <div className="crumbs">
      <button onClick={() => visit("Trang chủ")}>Trang chủ</button>
      <ChevronRight />
      {item || kit ? (
        <>
          <button onClick={() => visit(name)}>{name}</button>
          <ChevronRight />
          <span>{(item || kit).name}</span>
        </>
      ) : (
        <span>{name}</span>
      )}
    </div>
  );
}
export function ProductPage({
  p,
  liked,
  like,
  add,
  show,
  quantity,
  buy,
  compare,
}) {
  const [units, count] = useState(1);
  const [zoom, setZoom] = useState(false);
  const left = 99 - quantity;
  return (
    <section className="itemPage">
      <button
        className={"itemPhoto" + (zoom ? " enlarged" : "")}
        aria-label={zoom ? "Thu nhỏ ảnh" : "Phóng to ảnh"}
        onClick={() => setZoom(!zoom)}
      >
        <img src={"/photo" + p.photo + ".jpg"} alt={p.name} />
        <span>{zoom ? <ZoomOut /> : <ZoomIn />}</span>
      </button>
      <div className="itemText">
        <div className="row">
          <small>{p.category}</small>
          {compare}
        </div>
        <h1>{p.name}</h1>
        <div className="price">
          {money(p.price)} {p.old && <del>{money(p.old)}</del>}
        </div>
        <p>{p.desc}</p>
        <div className="row amount">
          <strong>Số lượng</strong>
          <div className="qty">
            <button
              aria-label="Giảm số lượng"
              disabled={units === 1}
              onClick={() => count(units - 1)}
            >
              <Minus size={16} />
            </button>
            <span key={units}>{units}</span>
            <button
              aria-label="Tăng số lượng"
              disabled={units >= left}
              onClick={() => count(units + 1)}
            >
              <Plus size={16} />
            </button>
          </div>
        </div>
        <div className="purchase">
          <button
            className="primary"
            disabled={units > left}
            onClick={() => {
              add(p, units);
              count(1);
            }}
          >
            <ShoppingBag size={18} />
            {units > left ? "Đã đạt giới hạn 99 món" : "Thêm vào giỏ"}
            {units > 1 && units <= left && " · " + money(units * p.price)}
          </button>
          <button
            className="save"
            aria-label="Lưu sản phẩm"
            aria-pressed={liked}
            onClick={() => like(p.id)}
          >
            <Heart size={21} fill={liked ? "currentColor" : "none"} />
          </button>
        </div>
        <button
          className="buySingle"
          disabled={units > left}
          onClick={() => buy(p, units)}
        >
          Mua ngay · {money(p.price * units)}
        </button>
        <details>
          <summary>
            <Truck size={19} />
            Giao hàng và thanh toán
            <ChevronDown size={17} />
          </summary>
          <p>
            Thanh toán khi nhận hàng. Nhân viên sẽ xác nhận thời gian giao và
            phí vận chuyển qua chat sau khi nhận đơn.
          </p>
        </details>
        <button className="ask" onClick={() => startReport(show)}>
          <MessageCircleMore size={19} />
          Báo lỗi trên trang này
          <ArrowUpRight size={17} />
        </button>
      </div>
    </section>
  );
}
export function Collections({ go, preview = false }) {
  return (
    <section className={"collections" + (preview ? " preview" : "")}>
      {preview ? (
        <div className="row">
          <h2>Bộ sưu tập</h2>
          <button onClick={() => go(paths["Bộ sưu tập"])}>
            Xem tất cả <ArrowRight size={17} />
          </button>
        </div>
      ) : (
        <>
          <h1>Bộ sưu tập</h1>
          <p>Ba cách kết hợp thiết bị cho công việc và sở thích của bạn.</p>
        </>
      )}
      <div className="posters">
        {collections.map((c) => (
          <button key={c.slug} onClick={() => go("/bo-suu-tap/" + c.slug)}>
            <img loading="lazy" src={"/editorial-" + c.image + ".jpg"} alt="" />
            <span>
              <em>{c.ids.length} sản phẩm</em>
              {c.name}
            </span>
            <ArrowUpRight />
          </button>
        ))}
      </div>
    </section>
  );
}
export function Kit({ kit, open, bundle, cart }) {
  const items = kit.ids.map((id) => catalog[id]);
  const full = items.some((p) => cart[p.id] >= 99);
  return (
    <section className="kit">
      <img src={"/editorial-" + kit.image + ".jpg"} alt={kit.name} />
      <div>
        <small>Bộ sưu tập</small>
        <h1>{kit.name}</h1>
        <p>{kit.desc}</p>
        {items.map((p) => (
          <button className="kitLine" key={p.id} onClick={() => open(p)}>
            <img src={"/photo" + p.photo + ".jpg"} alt="" />
            {p.name}
            <span>{money(p.price)}</span>
            <ChevronRight size={17} />
          </button>
        ))}
        <div className="row kitPrice">
          Tổng cộng
          <strong>{money(items.reduce((s, p) => s + p.price, 0))}</strong>
        </div>
        <button
          className="primary"
          disabled={full}
          onClick={() => bundle(items)}
        >
          <ShoppingBag size={18} />
          {full ? "Có sản phẩm đã đạt giới hạn" : "Thêm cả bộ vào giỏ"}
        </button>
      </div>
    </section>
  );
}
export function Deals() {
  const rate = Math.max(
    ...catalog
      .filter((p) => p.old)
      .map((p) => Math.round(100 * (1 - p.price / p.old))),
  );
  return (
    <section className="offers">
      <img src="/photo1.jpg" alt="" />
      <div>
        <small>Ưu đãi Mono</small>
        <h1>Giảm đến {rate}%</h1>
        <p>Giá ưu đãi đã được áp dụng trực tiếp cho từng sản phẩm.</p>
      </div>
    </section>
  );
}
export function About({ visit }) {
  return (
    <section className="about">
      <div className="aboutTop">
        <div>
          <small>Về Mono</small>
          <h1>Công nghệ trong đời sống thường ngày.</h1>
        </div>
        <div>
          <p>
            Từ chiếc tai nghe đeo trên đường đi làm đến máy ảnh mang theo cuối
            tuần, Mono sắp xếp thiết bị theo cách bạn dùng chúng.
          </p>
          <button onClick={() => visit("Bộ sưu tập")}>
            Khám phá bộ sưu tập <ArrowUpRight size={18} />
          </button>
        </div>
      </div>
      <img src="/editorial-2.jpg" alt="Laptop và tách cà phê bên cửa sổ" />
      <div className="aboutEnd">
        <h2>Từ lúc chọn đến khi nhận hàng</h2>
        <div>
          <p>
            So sánh giá trong từng danh mục, lưu các mẫu bạn thích và quay lại
            khi đã sẵn sàng. Khi bạn đặt hàng, Mono mở một cuộc trò chuyện riêng
            để xác nhận sản phẩm, phí giao và thời gian nhận.
          </p>
          <button className="primary" onClick={() => visit("Sản phẩm")}>
            Xem sản phẩm <ArrowRight size={18} />
          </button>
        </div>
      </div>
    </section>
  );
}
export function Help({ show }) {
  return (
    <section className="helpPage">
      <div className="helpHead">
        <div>
          <small>Kiểm thử website Mono</small>
          <h1>Báo lỗi website</h1>
          <p>
            Gửi ticket cho đội phát triển khi bạn phát hiện lỗi trong lúc kiểm
            thử. Theo dõi phản hồi và kiểm tra lại sau khi có bản sửa.
          </p>
        </div>
        <button className="primary" onClick={() => startReport(show)}>
          <MessageCircleMore size={20} />
          Tạo ticket báo lỗi
        </button>
      </div>
      <button className="historyLink" onClick={() => show("Đơn hàng & ticket")}>
        Xem ticket đã gửi <ArrowUpRight size={17} />
      </button>
      <div className="guide">
        <section>
          <h3>1. Xác định lỗi</h3>
          <p>
            Ghi lại đường dẫn, thiết bị và trình duyệt. Đặt tiêu đề nêu rõ chức
            năng nào gặp lỗi và điều gì đã xảy ra.
          </p>
        </section>
        <section>
          <h3>2. Mô tả cách tái hiện</h3>
          <p>
            Liệt kê từng bước thao tác. Nêu kết quả thực tế và kết quả mong đợi.
            Sau khi gửi, bạn có thể thêm ảnh đã che dữ liệu cá nhân.
          </p>
        </section>
        <section>
          <h3>3. Kiểm tra bản sửa</h3>
          <p>
            Khi đội phát triển báo đã sửa, hãy thử lại các bước cũ. Nếu lỗi vẫn
            còn, yêu cầu mở lại ticket và gửi kết quả mới.
          </p>
        </section>
      </div>
    </section>
  );
}
