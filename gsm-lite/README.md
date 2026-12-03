# GSM Lite

Ứng dụng desktop quản lý modem GSM — SMS, Gọi điện, USSD, AT Command, tra cứu tài khoản SIM.

## Cài đặt

```bash
npm install
npm start
```

## Lần đầu dùng

### 1. Cài driver modem
- Cắm modem USB GSM vào máy tính
- Cài driver CH340 / Prolific / Huawei tương ứng

### 2. Cài đặt Google Drive (tùy chọn)
1. Vào [Google Cloud Console](https://console.cloud.google.com)
2. Tạo project → Enable Drive API
3. Tạo OAuth2 credentials → Download JSON
4. Đặt file vào `credentials/oauth2.json`
5. Mở app → Dashboard → "Đăng nhập Drive"

### 3. Kết nối modem
1. Mở app → Dashboard phải → chọn COM port
2. Nhấn "Kết nối"
3. App tự động query thông tin SIM và tài khoản

## Build exe

```bash
npm run build
```

File `.exe` sẽ xuất hiện trong thư mục `dist/`.

## Cấu trúc dữ liệu Drive

```
GSM-Lite/
  SMS/YYYY-MM-DD.json      ← mỗi dòng 1 tin nhắn
  Calls/YYYY-MM-DD.json    ← mỗi dòng 1 cuộc gọi
```

## Hỗ trợ modem

- Huawei E3372, E8372
- ZTE MF823, MF831  
- Quectel EC21, EC25
- Bất kỳ modem GSM/LTE hỗ trợ AT Command
