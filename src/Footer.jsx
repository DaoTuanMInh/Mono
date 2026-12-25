import React from "react";
import {
  ArrowUp,
  ArrowUpRight,
  Truck,
  MessagesSquare,
  Wallet,
  ChevronDown,
} from "lucide-react";
const help = [
  [
    "Hướng dẫn mua hàng",
    Truck,
    "Chọn sản phẩm và bấm Thêm vào giỏ. Trong giỏ hàng, kiểm tra số lượng rồi chọn Đặt hàng. Đăng nhập, nhập thông tin giao hàng và bấm Gửi đơn hàng. Giữ lại mã ticket để đối chiếu với nhân viên.",
  ],
  [
    "Giao hàng và thanh toán",
    Wallet,
    "Bạn thanh toán khi nhận hàng. Tổng tiền trong giỏ là giá sản phẩm. Hãy xác nhận phí vận chuyển và ngày giao dự kiến với nhân viên trong khung chat trước khi nhận đơn.",
  ],
  [
    "Chăm sóc khách hàng",
    MessagesSquare,
    "Vào Tài khoản, chọn Đơn hàng & ticket rồi mở đúng đơn hàng để trao đổi về giao hàng, đổi trả hoặc bảo hành.",
  ],
];
export function startReport(show) {
  sessionStorage.removeItem("monoChat");
  show("Báo lỗi");
}
export function Guide({ show }) {
  return (
    <div className="guide">
      {help.map(([title, Icon, text]) => (
        <section key={title}>
          <h3>
            <Icon size={19} />
            {title}
          </h3>
          <p>{text}</p>
        </section>
      ))}

      <button className="primary" onClick={() => startReport(show)}>
        Báo lỗi website <ArrowUpRight size={18} />
      </button>
    </div>
  );
}
export default function Footer({ tabs, visit, show }) {
  return (
    <>
      <section className="faq wrap">
        <div>
          <h2>Câu hỏi thường gặp</h2>
          <button onClick={() => startReport(show)}>
            Báo lỗi website <ArrowUpRight size={17} />
          </button>
        </div>
        <div>
          {[
            [
              "Tôi có cần tài khoản để mua hàng?",
              "Bạn có thể xem sản phẩm và thêm vào giỏ ngay. Hãy đăng nhập trước khi gửi đơn hàng hoặc báo lỗi website.",
            ],
            ["Tôi có thể thanh toán bằng cách nào?", help[1][2]],
            [
              "Làm sao để thay đổi đơn hàng?",
              "Trước khi gửi đơn, hãy chỉnh số lượng trong giỏ hàng. Nếu đã gửi, vào Đơn hàng & ticket, mở đơn hàng và nhắn nội dung cần thay đổi.",
            ],
            ["Tôi cần làm gì để được hỗ trợ sau khi mua?", help[2][2]],
            [
              "Tôi phát hiện lỗi trên website thì báo ở đâu?",
              "Chọn Báo lỗi, đăng nhập và tạo ticket. Ghi rõ trang gặp lỗi, thao tác đã thực hiện và kết quả bạn nhìn thấy. Đội phát triển sẽ phản hồi trong ticket.",
            ],
          ].map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <ChevronDown size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>
      <footer>
        <div className="wrap">
          <div className="footCols">
            <div className="footBrand">
              <button className="logo" onClick={() => visit("Trang chủ")}>
                <i />
                <i />
                <i />
                Mono
              </button>
              <p>Thiết bị âm thanh, máy ảnh và phụ kiện công nghệ.</p>
              <button onClick={() => visit("Giới thiệu")}>
                Giới thiệu Mono
              </button>
              <button className="footChat" onClick={() => startReport(show)}>
                Báo lỗi website <ArrowUpRight size={16} />
              </button>
            </div>
            <div>
              <h3>Sản phẩm</h3>
              {tabs.slice(1).map((t, i) => (
                <button key={t} onClick={() => visit("Sản phẩm", i + 1)}>
                  {t}
                </button>
              ))}
            </div>
            <div>
              <h3>Mua sắm</h3>
              <button onClick={() => visit("Bộ sưu tập")}>Bộ sưu tập</button>
              <button onClick={() => visit("Ưu đãi")}>Ưu đãi</button>
              <button onClick={() => show("Yêu thích")}>Đã yêu thích</button>
              <button onClick={() => show("Giỏ hàng")}>Giỏ hàng của tôi</button>
              <button onClick={() => show("Hướng dẫn")}>
                Hướng dẫn mua hàng
              </button>
            </div>
            <div>
              <h3>Tài khoản</h3>
              <button onClick={() => visit("Báo lỗi")}>
                Hướng dẫn báo lỗi
              </button>
              <button onClick={() => show("Tài khoản")}>
                Tài khoản của tôi
              </button>
              <button onClick={() => show("Đơn hàng & ticket")}>
                Đơn hàng & ticket
              </button>
              <button onClick={() => startReport(show)}>Báo lỗi mới</button>
              <button onClick={() => show("Hướng dẫn")}>
                Giao hàng và thanh toán
              </button>
              <button
                onClick={() => document.querySelector(".faq").scrollIntoView()}
              >
                Câu hỏi thường gặp
              </button>
            </div>
          </div>
          <div className="row footBottom">
            <span>© {new Date().getFullYear()} Mono Store</span>
            <button onClick={() => window.scrollTo(0, 0)}>
              Về đầu trang <ArrowUp size={16} />
            </button>
          </div>
        </div>
      </footer>
    </>
  );
}
