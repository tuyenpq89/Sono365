# SoNo365 - Sổ Nợ 365

Web quản lý phải thu, phải trả và kế hoạch trả nợ, hỗ trợ tiếng Việt / English.

**Web:** https://tuyenpq89.github.io/Sono365/

## Tài khoản và dữ liệu
- Màn hình Đăng nhập / Đăng ký xuất hiện trước giao diện app.
- Supabase project `SoNo365` (Singapore) cung cấp xác thực email / mật khẩu.
- Khóa publishable trong giao diện là khóa công khai; không đưa khóa secret hay service_role lên GitHub.
- Mỗi tài khoản có dữ liệu riêng trên trình duyệt và bản Cloud được bảo vệ bằng Row Level Security.
- Trong **Sao lưu & Dữ liệu**, bấm **Đẩy lên Cloud** để lưu toàn bộ sổ; bấm **Tải từ Cloud** để khôi phục trên thiết bị khác. Bao gồm danh bạ, lịch sử thanh toán, ghi chú và ảnh bằng chứng. Đây là thao tác lưu / tải thủ công.
- Khi có yêu cầu xác nhận email, mở email xác nhận rồi quay lại web để đăng nhập.
- Cấu hình Supabase Auth Site URL và Redirect URLs thành `https://tuyenpq89.github.io/Sono365/` để liên kết xác nhận quay về ứng dụng.
- Dữ liệu cũ trước khi có tài khoản được giữ trong bộ nhớ trình duyệt cũ, không tự chuyển cho tài khoản mới. Dùng bản sao lưu JSON để nhập dữ liệu vào tài khoản mong muốn.

## Excel và sao lưu
- Nút Xuất Excel tạo file `.xlsx` thật với 5 trang: Tổng hợp, Sổ công nợ, Lịch sử thu/trả, Danh bạ, Bằng chứng.
- Xuất toàn bộ sổ, kể cả khoản đã tất toán; giữ số điện thoại và mã bản ghi dưới dạng văn bản.
- Ảnh bằng chứng được nhúng vào file; đơn vị tiền tệ là VND.
- Bản sao lưu JSON vẫn được hỗ trợ. Nhập danh bạ `.VCF` / `.CSV` vẫn được giữ.

## Triển khai
Ứng dụng HTML/JS tĩnh. GitHub Pages xuất bản nhánh `main` từ `/ (root)`.
Các tệp `index.html`, `i18n.js`, `export-xlsx.js`, `sw.js`, `manifest.json`, `icon.svg` nằm cùng thư mục.
Thư viện biểu đồ, giao diện, Supabase và ExcelJS sử dụng CDN. Xuất Excel lần đầu cần kết nối mạng.

`supabase-schema.sql` mô tả bảng và chính sách đang dùng. Không chạy lại chính sách đã tồn tại.
`supabase-client.js` là module kết nối tùy chọn; `index.html` có luồng tài khoản chính.

## Cài trên điện thoại
Chrome Android: menu → Thêm vào màn hình chính / Cài đặt ứng dụng.
Safari iPhone: Chia sẻ → Thêm vào Màn hình chính.
