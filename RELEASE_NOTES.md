# Kahoot Assistant 0.1.2 — bản thử nghiệm

Sửa luồng nhập PIN → nickname: điền trước khi nút gửi bật, đọc lại giá trị, chờ chuyển trang. Tên dài báo giới hạn thực tế; không tự cắt và không gộp lỗi nhập tên thành mất kết nối.

Đọc DOM qua Inspector/CDP và đối chiếu với ánh xạ nút trước khi giải. App hiển thị câu, các lựa chọn, nguồn đọc và lý do nhường. Câu có đủ chữ vẫn được xử lý khi có ảnh minh họa/footer nickname. Không đọc đáp án ẩn của host.

Google nền đọc AI Overview khi có, ánh xạ nội dung như “goes” sang lựa chọn “B. goes”, hoặc đáp án đúng/sai rõ ràng. Không bảo đảm Google luôn tạo tổng quan AI; kết quả mơ hồ tiếp tục chờ API/deadline. Google matcher chỉ hỗ trợ chọn một/đúng-sai; dạng khác vẫn chờ API hoặc dùng dự phòng.

## Cập nhật

Tải `Kahoot-Assistant-0.1.2-Windows-x64.zip`, giải nén toàn bộ. Thoát app cũ bằng menu khay, mở exe mới, cập nhật cả extension từ thư mục đi kèm và tải lại tab Kahoot. App và popup phải hiển thị 0.1.2. Mã ghép nối cố định, reconnect và Google-only giữ nguyên.

## Kiểm chứng và giới hạn

49 unit/integration test và các kịch bản DOM/CDP cục bộ đạt. Đã kiểm tra worker thật, bridge thật, content script thật và trusted input CDP trên DOM fixture: PIN → Hào Việt → lobby, lỗi maxlength và đọc câu qua Inspector. Workflow bắt buộc kiểm tra lại CDP trên Windows, UI Windows và chính exe đã đóng gói trước khi phát hành.

Fixture không thay thế nghiệm thu Brave/Kahoot/Google thật. Full unpacked MV3 integration bị chính sách Chromium Cloud chặn nên vẫn chưa xác minh; không tính skip là đạt. Không bảo đảm đúng mọi câu hoặc kịp câu 5 giây. Xem BUGSPEC-0.1.2.md và VERIFICATION.md để biết phạm vi bằng chứng.
