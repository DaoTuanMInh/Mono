# Mono Store

Cửa hàng React + Vite, API Node trong `api/support.js`. Tích hợp theo `PSP_FE/apps/web/public/docs/psp-chat-integration-guide.md` và SDK v2.0.0 sao chép từ thư mục public của PSP_FE.

## Chạy trên máy

Dùng Node.js 22.12+ hoặc 24. Chạy ở thư mục chứa package.json.

```powershell
npm.cmd ci
npm.cmd run dev
```

Mở URL Vite in ra. Khi cả ba biến PSP để trống, trang chạy thử với chat mô phỏng và không chuyển đơn đi. Nếu chỉ cấu hình một phần, API báo lỗi. Để kết nối thật, sao chép .env.example thành .env.local và điền bốn biến PSP rồi khởi động lại.

## Dùng PSP trên máy với bản thử nghiệm Vercel

1. Chạy PSP tại `http://127.0.0.1:5092`. Trên Windows, đặt [cloudflared](https://github.com/cloudflare/cloudflared/releases) tại `%LOCALAPPDATA%\MonoStore\cloudflared.exe`.
2. Chạy `node scripts/psp-tunnel.mjs` và giữ cửa sổ đó mở. Cầu nối chỉ nghe trên `127.0.0.1:15092`, chỉ chuyển tiếp các đường dẫn external cần cho tích hợp. Không mở trực tiếp cổng 5092 ra Internet.
3. Dùng URL HTTPS có đuôi `.trycloudflare.com` trong log làm `PSP_BASE_URL`. Kiểm tra bằng cách gọi GET đến `/api/v1/external/tickets` không kèm khóa. PSP phải trả 401. Đường dẫn `/swagger` phải trả 404.
4. Làm theo phần Vercel bên dưới. Allowed Origins và URL webhook đều dùng tên miền cửa hàng trên Vercel. Chỉ PSP_BASE_URL dùng tên miền đường hầm.
5. Dùng Ctrl+C để dừng. Nếu khởi động lại đường hầm, cập nhật PSP_BASE_URL theo URL mới rồi triển khai lại. Khi ngừng thử nghiệm, gỡ URL tạm trên Vercel và triển khai lại. Máy cần có mạng, không ở chế độ ngủ và PSP phải đang chạy.

[Quick Tunnel](https://developers.cloudflare.com/cloudflare-one/networks/connectors/cloudflare-tunnel/do-more-with-tunnels/trycloudflare/) chỉ dành cho thử nghiệm. Mono chỉ kiểm tra tin mới định kỳ trên tên miền này vì Quick Tunnel không hỗ trợ SSE. Khi chạy lâu dài, dùng tên miền cố định cho PSP có hỗ trợ SSE.

## Đưa lên Vercel

1. Đưa mã nguồn đã giải nén lên kho Git riêng và chọn Import Project trong Vercel. Chọn thư mục gốc chứa package.json và api. Dùng preset Vite, lệnh build `npm run build`, đầu ra `dist`. Cần triển khai cả dự án để có hàm /api/support.
2. Trong phần Environment Variables của dự án, chọn Production và nhập PSP_BASE_URL, PSP_API_KEY, PSP_HMAC_SECRET, PSP_WEBHOOK_SECRET. Bỏ trống toàn bộ nhóm SUPABASE_ để thử bằng mã cá nhân. Không thêm tiền tố VITE_. Triển khai lại sau mỗi thay đổi.
3. Trên PSP, bật Integration và API Key, gắn đúng Product và Deployment. Thêm origin chính xác vào Allowed Origins, ví dụ `https://mono-example.vercel.app` và `http://127.0.0.1:5173` nếu dùng local. Nếu đổi tên miền hoặc dùng URL Preview khác, thêm origin tương ứng. Chat dùng SSE khi có hỗ trợ. Khi tab chat hiển thị, Mono kiểm tra tin bị bỏ sót qua afterId sau mỗi 2 giây và khi quay lại tab hoặc có mạng trở lại. Làm thêm các bước bên dưới để PSP gửi sự kiện nền cho Mono.
4. Với key thử nghiệm, chọn Hỗ trợ, đăng nhập bằng email rồi nhập họ tên, chủ đề, nội dung rồi tạo ticket. Kiểm tra mã ticket trong PSP và trả lời từ tài khoản nhân viên. Thử tải lại trang và mở chat. Thử đặt hàng riêng để kiểm tra số lượng và tổng tiền. Các thao tác này tạo ticket thật khi đã cấu hình.

| Biến máy chủ | Giá trị |
|---|---|
| PSP_BASE_URL | Mono dùng `http://backend:8080/api/v1` trong mạng riêng của PSP. Trên Vercel, `server/psp.js` chuyển địa chỉ này sang `https://psp.bn99.io.vn`. Hệ thống khác có thể đặt URL HTTPS riêng. |
| PSP_API_KEY | API Key do PSP cấp |
| PSP_HMAC_SECRET | HMAC Secret của key trên |
| SUPABASE_URL | URL dự án Supabase |
| SUPABASE_PUBLISHABLE_KEY | Publishable key của dự án, không dùng service role |
| PSP_WEBHOOK_SECRET | Webhook Signing Secret của Integration, dùng cho webhook |
| SUPABASE_SECRET_KEY | Secret key Supabase phía máy chủ, dùng để ghi webhook |

## Webhook PSP trên Vercel

Với bốn biến PSP, chỉ cần làm bước 2, 3 và gửi thử ở bước 5. API xác thực chữ ký, thời gian và cấu trúc sự kiện rồi trả HTTP 200 với mã `verified_without_storage`. Sự kiện đã nhận sẽ không được lưu hoặc phát lại sau khi bật lưu trữ. Lịch sử vẫn lấy từ PSP. Để bật OTP và lưu sự kiện, cấu hình đủ ba biến SUPABASE_ và thực hiện toàn bộ các bước sau.

1. Trong Supabase → SQL Editor, chạy [supabase/psp-webhook.sql](supabase/psp-webhook.sql) một lần để tạo bảng mono_psp_events. API chỉ dùng bảng này để ghi nhận sự kiện phía máy chủ. Giữ RLS và không cấp quyền cho anon hoặc authenticated.
2. Lấy tên miền Production thực tế của Mono trong Vercel → Domains. Trong PSP → Integration → Webhook Callback URL điền `https://<ten-mien-production>/api/psp-webhook`. Dùng HTTPS công khai, không thêm dấu / ở cuối, không chuyển hướng, không dùng localhost hoặc trang yêu cầu đăng nhập Vercel. Allowed Origins vẫn chỉ là origin website, không nối đường dẫn webhook.
3. Lưu cấu hình PSP. Nếu chưa được cấp Webhook Signing Secret sau khi thêm URL, dùng Rotate Webhook Secret trên PSP rồi lưu khóa mới trực tiếp vào PSP_WEBHOOK_SECRET. Khóa này riêng với PSP_HMAC_SECRET. Khi xoay khóa, cập nhật và redeploy trong khoảng PSP còn gửi song song hai chữ ký. Không gửi khóa trong chat.
4. Trong Vercel → Settings → Environment Variables, chọn Production, thêm PSP_WEBHOOK_SECRET và SUPABASE_SECRET_KEY. Lấy khóa thứ hai từ Supabase → Settings → API Keys → Secret keys. Đây là khóa đặc quyền chỉ dành cho server. Không thay SUPABASE_PUBLISHABLE_KEY bằng khóa này. Redeploy bản có api/psp-webhook.js.
5. Bấm **Gửi Webhook thử** trên PSP. Mong đợi HTTP 200 và một dòng webhook.test trong Supabase. Kiểm tra bằng câu lệnh sau.

```sql
select received_at, event_type, ticket_id, ticket_status, event_id
from public.mono_psp_events
order by received_at desc limit 10;
```

Mở bằng trình duyệt sẽ gửi GET nên HTTP 405 là bình thường. Chỉ POST có chữ ký mới được nhận. HTTP 401 báo sai chữ ký hoặc đồng hồ lệch quá 300 giây, 400 báo dữ liệu không hợp lệ, 413 báo quá 1 MiB, 503 báo thiếu cấu hình hoặc lỗi ghi Supabase. Khi gặp 503, kiểm tra biến môi trường, quyền ghi và bảng đã tạo. PSP có thể gửi lại sự kiện nghiệp vụ. Với webhook.test, bấm gửi thử lần nữa sau khi sửa.

Mono đối chiếu chữ ký HMAC-SHA256 trên timestamp và byte gốc, so khớp eventId với header và chống trùng bằng khóa chính event_id. Nhật ký lưu loại sự kiện, mã integration, mã ticket, trạng thái nếu có và thời gian. Không lưu nội dung chat, tệp, thông tin liên hệ hoặc địa chỉ. Chưa có tác vụ gửi email hay cập nhật vận đơn. Lịch sử khách hàng vẫn lấy từ API PSP.

## Đăng nhập

- Trên máy local khi bỏ trống tất cả biến, chọn Tài khoản hoặc Hỗ trợ, nhập email và bấm Nhận mã đăng nhập. Nhập mã thử hiển thị trên trang. Mã có hạn 5 phút và phiên demo mất khi máy chủ khởi động lại. Không dùng chế độ này để xác minh danh tính thật.
- Với bốn biến PSP, vào Tài khoản, nhập email liên hệ, chọn đăng ký, nhập họ tên và tạo mã cá nhân. Lưu mã an toàn rồi đăng nhập. Mã mới chứa họ tên đã ký, không chia sẻ mã. Với mã cũ, bổ sung họ tên một lần trên mỗi trình duyệt. Xóa cookie sẽ xóa họ tên đã bổ sung. Ticket và đơn hàng dùng họ tên từ tài khoản. Phiên kéo dài 1 giờ. Dùng lại email và mã cũ để xem lịch sử. Mỗi lần tạo mã sẽ tạo danh tính riêng. Không có khôi phục mã. Đổi PSP_HMAC_SECRET sẽ vô hiệu hóa mã và phiên cũ. Email chưa được xác minh nên chỉ dùng cho kiểm thử với dữ liệu thử nghiệm.
- Để dùng OTP cho khách thật, cấu hình Supabase trước khi mở bán. Tài khoản OTP tách biệt với mã thử. Bật Email trong Authentication, cho phép đăng ký nếu cần khách hàng mới. Sửa mẫu Magic Link để nội dung email chứa mã `{{ .Token }}`. Cấu hình SMTP cho khách hàng ngoài nhóm dự án. Xem [hướng dẫn OTP email của Supabase](https://supabase.com/docs/guides/auth/auth-email-passwordless).
- Khi bật Supabase, website nhận mã OTP, máy chủ xác minh và lưu access token trong cookie HttpOnly. Sau khi hết hạn, khách đăng nhập lại. Máy chủ lấy email và ID tài khoản từ Supabase khi tạo ticket hoặc cấp lại token. Đăng xuất xóa cookie và đóng chat trên trang. Token PSP đã phát có thể còn hiệu lực đến khi hết hạn (15 phút).
- Cần đăng nhập để gửi đơn vì đơn hàng cũng tạo ticket. Giỏ hàng và yêu thích dùng chung trên cùng trình duyệt, kể cả sau đăng xuất.

## Phạm vi

- Thay sản phẩm, giá và mô tả mẫu tại src/catalog.js. Ảnh chụp từ Unsplash trong public dùng để minh họa, có thể khác sản phẩm mẫu. Thay ảnh và thông số bằng dữ liệu đúng của cửa hàng trước khi bán. Banner nằm trong src/Showcase.jsx, ảnh thẻ sản phẩm trong src/main.jsx.
- Đặt hàng gửi ticket Request có chi tiết đơn và địa chỉ, tính giá lại trên máy chủ. Nhân viên xác nhận và thu tiền khi giao. Chưa có cổng thanh toán, quản lý kho hay cơ sở dữ liệu đơn hàng riêng.
- Hỗ trợ tạo ticket Bug, Question và Request. SDK hiển thị tối đa 100 tin gần nhất, nhận tin mới qua SSE và gửi văn bản. Chat token chỉ giữ trong bộ nhớ. Khi xin token mới, máy chủ kiểm tra bằng chứng gắn với tài khoản đã xác thực và ticket trước khi ký yêu cầu.
- Trong localStorage, trình duyệt lưu giỏ hàng, yêu thích, danh sách so sánh và tối đa 8 sản phẩm đã xem. Có thể xóa lịch sử ở mục Đã xem gần đây.
- Trước khi mở bán công khai, thay dữ liệu mẫu, cấu hình giới hạn yêu cầu cho /api/support trên Vercel và kiểm tra quy trình xử lý thông tin khách hàng.

## Mua sắm và chăm sóc khách hàng

- Có thể tìm không dấu, đặt khoảng giá và lọc hàng giảm giá. Chọn tối đa ba sản phẩm bằng nút So sánh bên dưới giá. Mua ngay trên trang chi tiết chỉ gửi sản phẩm đang xem và giữ nguyên giỏ hàng.
- Mã MONO10 chỉ sử dụng với đơn demo từ 1.000.000 ₫, giảm 10% tối đa 500.000 ₫. API từ chối mã này khi có cấu hình PSP thật. Phí vận chuyển do nhân viên xác nhận trong chat. Đơn hàng hỗ trợ ghi chú tối đa 250 ký tự.
- Vào Tài khoản → Đơn hàng & hỗ trợ để tìm theo tiêu đề hoặc mã ticket, mở lại chat và xem trạng thái xử lý yêu cầu. API đọc lịch sử PSP theo tài khoản từng trang 20 ticket. Tìm kiếm áp dụng cho các trang đã tải. Trạng thái ticket không phản ánh trạng thái giao hàng.
- Mua lại thêm các sản phẩm với giá hiện tại vào giỏ. Chức năng này cần bản ghi số lượng đã lưu trong sessionStorage của tab tạo đơn, mất khi đóng tab hoặc đăng xuất. Demo lưu tối đa 50 ticket gần đây trong tab. Khi kết nối PSP, danh sách ticket được lấy từ máy chủ ngay cả khi khách đổi thiết bị.
- Khi có PSP, mỗi tin nhắn có thể gửi một ảnh PNG, JPEG hoặc tệp PDF tối đa 15 MB. Tải lại cuộc trò chuyện để nhận liên kết tệp mới nếu chữ ký đã hết hạn. Khi trạng thái là Resolved, người dùng có thể xác nhận đóng hoặc gửi lý do mở lại và chờ duyệt.

## Kiểm tra

`npm run build` tạo giao diện production. `npm test` dùng Chrome cài trên máy, khởi chạy Vite và máy chủ giả lập PSP và Supabase trên localhost để kiểm tra giao diện, chữ ký, token, quyền truy cập, lịch sử, SSE và gửi chat. Không cần khóa thật.

## Nguồn ảnh

- [Ảnh 0 trên Unsplash](https://images.unsplash.com/photo-1546435770-a3e426bf472b)
- [Ảnh 3 trên Unsplash](https://images.unsplash.com/photo-1618366712010-f4ae9c647dcb)
- [Ảnh 7 trên Unsplash](https://images.unsplash.com/photo-1523275335684-37898b6baf30)
- [Ảnh 9 trên Unsplash](https://images.unsplash.com/photo-1600294037681-c80b4cb5b434)
- [Ảnh 10 trên Unsplash](https://images.unsplash.com/photo-1516035069371-29a1b244cc32)

- [Ảnh 11 trên Unsplash](https://images.unsplash.com/photo-1526170375885-4d8ecf77b99f)
- [Ảnh 6 trên Unsplash](https://images.unsplash.com/photo-1546868871-7041f2a55e12)
- [Ảnh 15 trên Unsplash](https://images.unsplash.com/photo-1545127398-14699f92334b)
- [Ảnh 17 trên Unsplash](https://images.unsplash.com/photo-1524592094714-0f0654e20314)
- [Ảnh 21 trên Unsplash](https://images.unsplash.com/photo-1510127034890-ba27508e9f1c)
- [Ảnh 1 trên Unsplash](https://images.unsplash.com/photo-1505740420928-5e560c06d30e)
- [Ảnh 19 trên Unsplash](https://images.unsplash.com/photo-1508685096489-7aacd43bd3b1)
- [Ảnh 8 trên Unsplash](https://images.unsplash.com/photo-1606220945770-b5b6c2c55bf1)

- [Ảnh 105 trên Unsplash](https://images.unsplash.com/photo-1588872657578-7efd1f1555ed)
- [Ảnh 107 trên Unsplash](https://images.unsplash.com/photo-1618384887929-16ec33fab9ef)
- [Ảnh 114 trên Unsplash](https://images.unsplash.com/photo-1608043152269-423dbba4e7e1)
- [Ảnh 123 trên Unsplash](https://images.unsplash.com/photo-1522312346375-d1a52e2b99b3)
- [Ảnh 103 trên Unsplash](https://images.unsplash.com/photo-1541807084-5c52b6b3adef)
- [Ảnh 111 trên Unsplash](https://images.unsplash.com/photo-1527814050087-3793815479db)
- [Ảnh 118 trên Unsplash](https://images.unsplash.com/photo-1495707902641-75cac588d2e9)
- [Ảnh 117 trên Unsplash](https://images.unsplash.com/photo-1543512214-318c7553f230)
- [Ảnh 124 trên Unsplash](https://images.unsplash.com/photo-1583394838336-acd977736f90)
- [Ảnh 106 trên Unsplash](https://images.unsplash.com/photo-1587829741301-dc798b83add3)
- [Ảnh 130 trên Unsplash](https://images.unsplash.com/photo-1531297484001-80022131f5a1)
- [Ảnh 115 trên Unsplash](https://images.unsplash.com/photo-1589003077984-894e133dabab)
- [Ảnh 122 trên Unsplash](https://images.unsplash.com/photo-1524805444758-089113d48a6d)
- [Ảnh 110 trên Unsplash](https://images.unsplash.com/photo-1615663245857-ac93bb7c39e7)
- [Ảnh 120 trên Unsplash](https://images.unsplash.com/photo-1502920917128-1aa500764cbd)
- [Ảnh 100 trên Unsplash](https://images.unsplash.com/photo-1496181133206-80ce9b88a853)
- [Ảnh 113 trên Unsplash](https://images.unsplash.com/photo-1545454675-3531b543be5d)
- [Ảnh 126 trên Unsplash](https://images.unsplash.com/photo-1613040809024-b4ef7ba99bc3)
- [Ảnh 109 trên Unsplash](https://images.unsplash.com/photo-1527864550417-7fd91fc51a46)
- [Ảnh 119 trên Unsplash](https://images.unsplash.com/photo-1516724562728-afc824a36e84)
- [Ảnh bộ sưu tập và giới thiệu 31](https://images.unsplash.com/photo-1511467687858-23d96c32e4ae)
- [Ảnh bộ sưu tập và giới thiệu 21](https://images.unsplash.com/photo-1512790182412-b19e6d62bc39)
- [Ảnh bộ sưu tập và giới thiệu 25](https://images.unsplash.com/photo-1484704849700-f032a568e944)
- [Ảnh bộ sưu tập và giới thiệu 2](https://images.unsplash.com/photo-1484788984921-03950022c9ef)

## Trang và đường dẫn

- /san-pham hiển thị danh mục. Bộ lọc, từ khóa, sắp xếp và số lượng hiển thị được lưu trên URL.
- /san-pham/mono-air-max là ví dụ trang chi tiết. Mỗi sản phẩm có đường dẫn lấy theo tên. Khi thêm sản phẩm, dùng tên riêng biệt và giữ thứ tự ID hiện tại để bảo toàn giỏ hàng.
- /uu-dai liệt kê sản phẩm có giá cũ.
- /bo-suu-tap và ba trang con goc-lam-viec, am-thanh, nhiep-anh có nút thêm cả bộ vào giỏ. Cấu hình trong src/Pages.jsx.
- /gioi-thieu và /ho-tro là các trang thông tin và hỗ trợ.
- Giữ vercel.json ở thư mục gốc để Vercel phục vụ index.html khi mở trực tiếp trang con. API vẫn chạy riêng ở /api/support.

## Ảnh cho 50 sản phẩm bổ sung

- [Ảnh 214 trên Unsplash](https://images.unsplash.com/photo-1592750475338-74b7b21085ab)
- [Ảnh 203 trên Unsplash](https://images.unsplash.com/photo-1523170335258-f5ed11844a49)
- [Ảnh 343 trên Unsplash](https://images.unsplash.com/photo-1606144042614-b2417e99c4e3)
- [Ảnh 253 trên Unsplash](https://images.unsplash.com/photo-1577174881658-0f30ed549adc)
- [Ảnh 359 trên Unsplash](https://images.unsplash.com/photo-1587033411391-5d9e51cce126)
- [Ảnh 239 trên Unsplash](https://images.unsplash.com/photo-1452780212940-6f5c0d14d848)
- [Ảnh 362 trên Unsplash](https://images.unsplash.com/photo-1589256469067-ea99122bbdc4)
- [Ảnh 271 trên Unsplash](https://images.unsplash.com/photo-1561112078-7d24e04c3407)
- [Ảnh 235 trên Unsplash](https://images.unsplash.com/photo-1611186871348-b1ce696e52c9)
- [Ảnh 204 trên Unsplash](https://images.unsplash.com/photo-1508057198894-247b23fe5ade)
- [Ảnh 257 trên Unsplash](https://images.unsplash.com/photo-1606841837239-c5a1a4a07af7)
- [Ảnh 346 trên Unsplash](https://images.unsplash.com/photo-1612287230202-1ff1d85d1bdf)
- [Ảnh 213 trên Unsplash](https://images.unsplash.com/photo-1511707171634-5f897ff02aa9)
- [Ảnh 240 trên Unsplash](https://images.unsplash.com/photo-1495121553079-4c61bcce1894)
- [Ảnh 266 trên Unsplash](https://images.unsplash.com/photo-1558089687-f282ffcbc126)
- [Ảnh 210 trên Unsplash](https://images.unsplash.com/photo-1544117519-31a4b719223d)
- [Ảnh 231 trên Unsplash](https://images.unsplash.com/photo-1593642632823-8f785ba67e45)
- [Ảnh 357 trên Unsplash](https://images.unsplash.com/photo-1561154464-82e9adf32764)
- [Ảnh 249 trên Unsplash](https://images.unsplash.com/photo-1608156639585-b3a032ef9689)
- [Ảnh 342 trên Unsplash](https://images.unsplash.com/photo-1538481199705-c710c4e965fc)
- [Ảnh 217 trên Unsplash](https://images.unsplash.com/photo-1592899677977-9c10ca588bbd)
- [Ảnh 202 trên Unsplash](https://images.unsplash.com/photo-1547996160-81dfa63595aa)
- [Ảnh 278 trên Unsplash](https://images.unsplash.com/photo-1486401899868-0e435ed85128)
- [Ảnh 255 trên Unsplash](https://images.unsplash.com/photo-1600086827875-a63b01f1335c)
- [Ảnh 365 trên Unsplash](https://images.unsplash.com/photo-1512446816042-444d641267d4)
- [Ảnh 229 trên Unsplash](https://images.unsplash.com/photo-1525547719571-a2d4ac8945e2)
- [Ảnh 241 trên Unsplash](https://images.unsplash.com/photo-1502982720700-bfff97f2ecac)
- [Ảnh 358 trên Unsplash](https://images.unsplash.com/photo-1589739900243-4b52cd9b104e)
- [Ảnh 218 trên Unsplash](https://images.unsplash.com/photo-1616348436168-de43ad0db179)
- [Ảnh 206 trên Unsplash](https://images.unsplash.com/photo-1539874754764-5a96559165b0)
- [Ảnh 350 trên Unsplash](https://images.unsplash.com/photo-1598331668826-20cecc596b86)
- [Ảnh 272 trên Unsplash](https://images.unsplash.com/photo-1616763355548-1b606f439f86)
- [Ảnh 275 trên Unsplash](https://images.unsplash.com/photo-1616440347437-b1c73416efc2)
- [Ảnh 216 trên Unsplash](https://images.unsplash.com/photo-1512499617640-c74ae3a79d37)
- [Ảnh 205 trên Unsplash](https://images.unsplash.com/photo-1434056886845-dac89ffe9b56)
- [Ảnh 232 trên Unsplash](https://images.unsplash.com/photo-1587614382346-4ec70e388b28)
- [Ảnh 264 trên Unsplash](https://images.unsplash.com/photo-1505740106531-4243f3831c78)
- [Ảnh 242 trên Unsplash](https://images.unsplash.com/photo-1500634245200-e5245c7574ef)
- [Ảnh 345 trên Unsplash](https://images.unsplash.com/photo-1607853202273-797f1c22a38e)
- [Ảnh 220 trên Unsplash](https://images.unsplash.com/photo-1567581935884-3349723552ca)
- [Ảnh 208 trên Unsplash](https://images.unsplash.com/photo-1542496658-e33a6d0d50f6)
- [Ảnh 368 trên Unsplash](https://images.unsplash.com/photo-1542751110-97427bbecf20)
- [Ảnh 212 trên Unsplash](https://images.unsplash.com/photo-1550009158-9ebf69173e03)
- [Ảnh 351 trên Unsplash](https://images.unsplash.com/photo-1527443224154-c4a3942d3acf)
- [Ảnh 361 trên Unsplash](https://images.unsplash.com/photo-1518444065439-e933c06ce9cd)
- [Ảnh 354 trên Unsplash](https://images.unsplash.com/photo-1618424181497-157f25b6ddd5)
- [Ảnh 211 trên Unsplash](https://images.unsplash.com/photo-1579586337278-3befd40fd17a)
- [Ảnh 215 trên Unsplash](https://images.unsplash.com/photo-1510557880182-3d4d3cba35a5)
- [Ảnh 381 trên Unsplash](https://images.unsplash.com/photo-1599669454699-248893623440)
- [Ảnh 209 trên Unsplash](https://images.unsplash.com/photo-1533139502658-0198f920d8e8)

## Chuyển động

Hiệu ứng được định nghĩa trong src/motion.css và src/motion.js. Ảnh chuyển từ danh mục sang chi tiết bằng View Transitions khi trình duyệt hỗ trợ. Trình duyệt khác mở trang trực tiếp. Banner tạm dừng khi ra ngoài khung nhìn. Bật giảm chuyển động trong hệ điều hành để bỏ các animation trang trí. Kiểm thử chuyển cảnh, đổi danh mục liên tục và giảm chuyển động nằm trong motion.test.js.
