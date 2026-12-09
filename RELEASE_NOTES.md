# Kahoot Assistant 0.1.5 — bản thử nghiệm

- Bỏ cửa sổ Google riêng và tab neo about:blank của 0.1.4. Google mở tab nền trong **đúng cửa sổ chứa Kahoot**, active:false; không gọi tạo cửa sổ hoặc lệnh focus.
- Thêm **Lần xử lý gần nhất**, giữ câu/nguồn/đáp án/lý do gián đoạn hoặc ngẫu nhiên sau màn kết quả. Hiển thị trạng thái Google và đoạn AI đọc được, không coi mở tab là đã có đáp án.
- Giữ ba chế độ Google/API/Cả hai, API-only lỗi thì dừng, đồng hồ phòng và fallback 15 giây khi chưa có đồng hồ.

## Cập nhật

Tải `Kahoot-Assistant-0.1.5-Windows-x64.zip`, giải nén toàn bộ. Thoát app cũ từ menu khay; cập nhật **cả app và extension**, tải lại Kahoot. App/popup phải hiện 0.1.5. Đóng thủ công cửa sổ about:blank cũ nếu còn; bản mới không tự đóng cửa sổ từ phiên cũ vì không còn theo dõi quyền sở hữu của nó.

## Kiểm chứng

70 unit/integration tests và các kịch bản UI/DOM/CDP đã đạt. Test fixture chạy đúng câu 8 trong ảnh: Google fixture trả B → trusted CDP bấm B. Quy trình Windows bắt buộc qua CDP, UI native và chính exe đóng gói trước phát hành.

Chưa xác minh trên Brave/Kahoot/Google thật. Sửa tab trống không bảo đảm Google trả đúng/kịp, và chưa xác định được nguyên nhân duy nhất của lần chọn sai từ screenshot. Khi không có đáp án hợp lệ trước hạn, app vẫn chọn ngẫu nhiên theo spec và ghi rõ nguồn. Xem BUGSPEC-0.1.5.md.
