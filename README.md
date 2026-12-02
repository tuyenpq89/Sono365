# SoNo365 — Bộ cài đặt Web Online (PWA) & Đồng bộ Supabase

## 1. Đưa lên Web Online & Cài lên điện thoại (PWA)
1. Giải nén thư mục `sono365-deploy`.
2. Kéo-thả toàn bộ thư mục lên **Netlify Drop** (`https://app.netlify.com/drop`) hoặc **Cloudflare Pages**.
3. Mở đường dẫn HTTPS vừa tạo trên điện thoại:
   - **iPhone (Safari):** Bấm nút **Chia sẻ (Share)** → **Thêm vào Màn hình chính (Add to Home Screen)**.
   - **Android (Chrome):** Bấm menu `⋮` → **Cài đặt ứng dụng / Thêm vào màn hình chính**.

## 2. Kích hoạt đồng bộ nhiều thiết bị với Supabase
1. Tạo project miễn phí trên Supabase (`https://supabase.com`).
2. Vào **SQL Editor**, dán toàn bộ nội dung file `supabase-schema.sql` và bấm **Run** để tạo bảng, bật Row-Level Security (RLS) theo từng `user_id` và tạo bucket riêng tư `proof-images`.
3. Lấy `Project URL` và `anon public key` trong **Project Settings → API** và truyền vào hàm `createSoNoCloud(url, key)` trong `supabase-client.js`.

## Web đang chạy
https://sono365.spiffyfeast128.chatgpt.site

Bản web hiện yêu cầu đăng nhập ChatGPT của chủ sở hữu. Dữ liệu được lưu trong trình duyệt; Supabase và Google Drive cần cấu hình riêng.
