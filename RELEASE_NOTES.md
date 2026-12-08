# Kahoot Assistant 0.1.3 — bản thử nghiệm

- Không đọc được đồng hồ: chờ Google/API tối đa **15 giây**, thay mốc 4 giây. Có đồng hồ thì dùng thời gian phòng; đồng hồ xuất hiện muộn sẽ cập nhật hạn chờ.
- Đọc riêng `question-countdown__count`, tránh chữ thông báo accessibility khiến app tưởng không có đồng hồ.
- Ưu tiên Google AI Overview, không trộn với snippet thường; snippet phải liên quan ngữ cảnh câu hỏi. Bỏ nhãn query bị lặp “A. A.”.
- API dùng `stream: true` và đọc SSE như ví dụ nhà cung cấp; phân biệt lỗi HTML 403, key/quota/model bằng mã lỗi cho phép. Không bảo đảm hết 403 nếu máy chủ vẫn từ chối.
- Trước khi click kiểm tra ID/nội dung/vị trí nút; log rõ Google trả gì và nút nào được bấm. Tránh mất log xác nhận khi Kahoot chuyển sang answer-sent.

## Cập nhật

Tải `Kahoot-Assistant-0.1.3-Windows-x64.zip`, giải nén toàn bộ. Thoát app cũ từ menu khay, cập nhật **cả app và extension**, tải lại tab Kahoot. App/popup phải hiện 0.1.3; mã ghép nối cố định giữ nguyên.

## Kiểm chứng

60 unit/integration tests đạt. Các kịch bản DOM/CDP kiểm tra đúng câu “Does she listen…?”: Google AI A thắng snippet D, click control A dù thứ tự render đổi; wrapper đồng hồ chứa accessibility text vẫn đọc đúng số. CI Windows bắt buộc qua CDP, UI native và exe đóng gói trước phát hành.

Đây là bằng chứng fixture, chưa phải nghiệm thu trên Brave máy người dùng hoặc Google/Kahoot live. Không thể chờ 15 giây nếu host đóng câu sớm hơn. Không bảo đảm đúng mọi câu hoặc Google luôn tạo AI Overview. Xem BUGSPEC-0.1.3.md và VERIFICATION.md.
