> Bản 0.1.1 sửa mã cố định/copy, heartbeat/reconnect, nhận phòng đang mở và cấu hình API chưa lưu. Không có key vẫn Bắt đầu bằng Google; lỗi quota/xác thực tạm ngưng API đến khi đổi key hoặc test thành công. Cần cập nhật cả app lẫn extension.

# Kahoot Assistant 0.1.1

App Windows (Electron) + extension Brave (Manifest V3), một người chơi. Có mã app, bridge xác thực, core, API adapter, Google nền và adapter DOM thử nghiệm. **Chưa nghiệm thu Windows/Brave/Kahoot thật.**

- [Cài đặt và sử dụng](USER_GUIDE.md)
- [Báo cáo kiểm chứng và giới hạn](VERIFICATION.md)

- [Yêu cầu](SPEC.md)
- [Thiết kế và bằng chứng khả thi](DESIGN.md)
- [Công việc](TASKS.md)
- [Tiến độ](STATUS.md)

Node >=22. Để chạy app từ source:

```sh
npm ci
npm run setup:electron
npm run prepare
npm start
```

Kiểm tra và đóng gói:

```sh
npm test
npm run check
npm run test:browser
npm run dist:extension
npm run dist:win
```

Gói Windows trong `release/` chứa exe, thư mục extension và hướng dẫn; không cần Node để chạy. Lệnh dist:win xây zip chưa ký mã. Lệnh dist:installer dành cho bộ cài NSIS, nên chạy trên Windows; lần build installer trên Cloud chưa thành công do Wine. Trạng thái artifact và nghiệm thu được ghi trong STATUS.md.

Browser test dùng `/usr/bin/chromium`, có thể đổi bằng CHROMIUM_PATH. Full MV3 cần môi trường cho phép extension unpacked; khi quản trị chặn sẽ skip và ghi rõ lý do. Test Electron headless không kiểm chứng tray thật. `npm run demo` chỉ là mô phỏng core; nút Kiểm tra API trong app mới gọi dịch vụ thật với key nhập trên máy.

Không đưa API key vào source hoặc chat. Key đã lộ cần thay mới; phần tích hợp thực sẽ nhận key trên máy người dùng.
