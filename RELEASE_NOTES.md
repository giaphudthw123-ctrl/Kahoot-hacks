# Kahoot Assistant 0.2.2 — Sửa đọc câu hỏi và ảnh

- Giữ câu hỏi đang xử lý khi giao diện Kahoot tạm trống trong lúc render.
- Đọc ảnh trên giao diện Kahoot và chờ ảnh tải trước khi tra Lens.
- Đợi tab Google nền tải xong khi Brave chưa trả URL. Tránh đóng tab và báo nhầm trước khi nhận được đáp án.
- Ba chế độ điều khiển gồm Debugger, Playwright + snapshot và Chuột thật (Windows SendInput).
- Câu cần nhìn ảnh có thể dùng Google Lens hoặc model API hỗ trợ ảnh. Câu đủ chữ bỏ qua ảnh minh họa.
- Prompt đặt định dạng trả về ở dòng cuối. Bộ lọc giữ một đáp án điền chữ và xác thực thứ tự đầy đủ cho câu sắp xếp.

Bản thử nghiệm này bao gồm các bản sửa của 0.1.12. Google Lens thật và thao tác SendInput trong phòng Kahoot live vẫn cần kiểm thử.

Cập nhật đồng thời app và extension rồi tải lại tab Kahoot.

Tải ZIP Windows x64 trong **Assets**. Xem [hướng dẫn tải và cài đặt](https://github.com/giaphudthw123-ctrl/Kahoot-hacks#tải-trên-github).
