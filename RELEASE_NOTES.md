# Kahoot Assistant 0.1.4 — bản thử nghiệm

- Thêm bộ chọn **Chỉ Google Search / Chỉ API key / Cả hai**, lưu qua lần mở lại app. Chỉ Google không gọi API khi chơi. Chỉ API thiếu key/lỗi thì báo và dừng, không tự mở Google.
- Google dùng **cửa sổ thường riêng**, mở thu nhỏ với focused:false; tab tìm kiếm active:false. Giữ cửa sổ Kahoot hiện tại, không giả lập Ctrl+N. Dùng lại cửa sổ tìm kiếm trong phiên và dọn đúng tab do app tạo khi dừng.
- Giữ streaming API, ưu tiên AI Overview, kiểm tra nút và hạn chờ theo đồng hồ; chưa đọc được đồng hồ thì 15 giây.

## Cập nhật

Tải `Kahoot-Assistant-0.1.4-Windows-x64.zip`, giải nén toàn bộ. Thoát app cũ từ menu khay; cập nhật **cả app và extension**, tải lại Kahoot. App/popup phải hiện 0.1.4. Chọn nguồn ở phần Cấu hình API rồi Bắt đầu; mã ghép nối cố định giữ nguyên.

## Kiểm chứng và giới hạn

67 unit/integration tests và các kịch bản UI/DOM/CDP cục bộ đã đạt. Workflow Windows bắt buộc kiểm tra CDP, UI/native restart và chính exe đóng gói trước phát hành.

Chrome window APIs mới được kiểm tra bằng mock; full MV3 bị chính sách Cloud chặn. Chưa nghiệm thu không giành tiêu điểm trên Brave/Windows máy người dùng; cửa sổ vẫn có thể lóe thoáng tùy OS. Thanh debugger vẫn hiện. Google/Kahoot live và key API thật chưa được xác minh; 403 vẫn có thể do dịch vụ từ chối. Xem FEATURESPEC-0.1.4.md và VERIFICATION.md.
