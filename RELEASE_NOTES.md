# Kahoot Assistant 0.1.0 — bản thử nghiệm

Ứng dụng Windows x64 kết hợp extension Brave cho một người chơi Kahoot trong phòng được phép.

## Tải và chạy

Tải `Kahoot-Assistant-0.1.0-Windows-x64.zip`, giải nén toàn bộ, mở `Kahoot Assistant.exe`. Trong Brave, dùng `brave://extensions` → Developer mode → Load unpacked → chọn thư mục `extension` cạnh exe. Ghép nối theo HUONG-DAN.md. Key mới chỉ nhập trực tiếp trong app.

## Đã có

- UI Windows, cấu hình mã hóa OS, kết nối cục bộ app/extension, Bắt đầu/Dừng, khay và thông báo tạm thời.
- Core chạy API/Google song song, kiểm tra đáp án, deadline, chọn ngẫu nhiên dự phòng và chống gửi trùng.
- Extension đọc DOM, trusted input qua debugger và tab Google nền; adapter còn thử nghiệm.
- 39 test cục bộ đạt, 2 UI/DOM fixture đạt; 1 full MV3 skip vì chính sách Chromium Cloud chặn unpacked extension.

## Giới hạn cần đọc

Chưa nghiệm thu trên Windows/Brave/Kahoot thật. API `/models` không key trả 403 và Google HTTP probe chuyển tới challenge 429 trong Cloud; chưa xác minh model/hạn mức hoặc Google live. Không bảo đảm đúng mọi câu hoặc kịp câu 5 giây. Google matcher chỉ xử lý bảo thủ một số câu chọn một có chữ rõ ràng, còn các dạng khác chờ API.

Bản zip build thành công, chưa ký mã. NSIS installer chưa build thành công do Wine/ntdll; không có installer hợp lệ trong bản này. Xem USER_GUIDE.md và VERIFICATION.md trong repository.
