# Kahoot Assistant 0.1.1 — bản thử nghiệm

Ứng dụng Windows x64 kết hợp extension Brave cho một người chơi Kahoot trong phòng được phép.

## Tải và chạy

Tải `Kahoot-Assistant-0.1.1-Windows-x64.zip`, giải nén toàn bộ, mở `Kahoot Assistant.exe`. Trong Brave, dùng `brave://extensions` → Developer mode → Load unpacked → chọn thư mục `extension` cạnh exe. Ghép nối theo HUONG-DAN.md. Key mới chỉ nhập trực tiếp trong app.

## Sửa lỗi và chiến lược mới

- Mã kết nối cố định, lưu mã hóa, có nút Sao chép; chỉ đổi theo yêu cầu.
- Heartbeat bằng bản tin ứng dụng, tự reconnect/token restore, auto nhận tab, trạng thái riêng app/tab/API.
- Tạm ngưng và tiếp tục cùng phiên sau gián đoạn/reload; chống gửi lại câu cũ.
- Nhận phòng /instructions đã tham gia, không ép PIN/nickname lần nữa.
- Kiểm tra API/Bắt đầu dùng cấu hình hiện tại; lỗi cụ thể; không khóa Start vì chưa có key.
- Google-only khi không key hoặc API hết hạn mức/xác thực. API chỉ bật lại khi đổi key hay test API thành công.

Cập nhật **cả app và extension** lên 0.1.1. Thoát app cũ ở khay, gỡ extension cũ/Load unpacked thư mục mới và tải lại tab Kahoot.

## Đã có

- UI Windows, cấu hình mã hóa OS, kết nối cục bộ app/extension, Bắt đầu/Dừng, khay và thông báo tạm thời.
- Core chạy API/Google song song, kiểm tra đáp án, deadline, chọn ngẫu nhiên dự phòng và chống gửi trùng.
- Extension đọc DOM, trusted input qua debugger và tab Google nền; adapter còn thử nghiệm.
- 47 test cục bộ đạt, 2 UI/DOM fixture đạt; 1 full MV3 skip vì chính sách Chromium Cloud chặn unpacked extension.

## Giới hạn cần đọc

Chưa nghiệm thu trên Windows/Brave/Kahoot thật. API `/models` không key trả 403 và Google HTTP probe chuyển tới challenge 429 trong Cloud; chưa xác minh model/hạn mức hoặc Google live. Không bảo đảm đúng mọi câu hoặc kịp câu 5 giây. Google matcher chỉ xử lý bảo thủ một số câu chọn một có chữ rõ ràng, còn các dạng khác chờ API.

Bản zip build thành công, chưa ký mã. NSIS installer chưa build thành công do Wine/ntdll; không có installer hợp lệ trong bản này. Xem USER_GUIDE.md và VERIFICATION.md trong repository.
