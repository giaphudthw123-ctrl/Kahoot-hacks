# Kế hoạch spec-driven

Nguồn yêu cầu: [SPEC.md](SPEC.md). Tiến độ: [STATUS.md](STATUS.md).

## P0 — Kiểm chứng khả thi trước khi xây đầy đủ

1. Kiểm tra tài liệu/response contract của nhà cung cấp; tạo phép thử endpoint và model với key mới nhập cục bộ, không dùng key trong chat. Chưa có key thì đánh dấu chưa kiểm chứng, dùng mock cho phát triển.
2. Thu thập mẫu DOM đã bỏ PIN/nickname/token cho từng dạng câu trong phòng được phép. Xác minh câu chữ, lựa chọn, trạng thái và đồng hồ thực sự có trên tab người chơi.
3. Thử Google tab nền: truy vấn, đọc snippet, phân biệt bằng chứng rõ và nhắc lại truy vấn, xử lý CAPTCHA. Ghi loại câu không suy ra được đáp án.
4. Ghi độ trễ quan sát; đánh giá cửa sổ 5 giây. Kết quả đầu ra là ma trận hỗ trợ và quyết định khả thi, không phải lời hứa mọi câu đều trả lời được.

## P1 — Thiết kế kỹ thuật

- Chọn công nghệ app Windows và cách đóng gói; đề xuất ban đầu TypeScript + Electron, extension Manifest V3, core xử lý độc lập UI. Đây là lựa chọn đề xuất, chưa là phụ thuộc đã cài.
- Chọn kênh ghép nối app/extension sau khi so sánh Native Messaging và kết nối loopback có xác thực. Thiết kế vòng đời kết nối, quyền, cài đặt và lưu key trước khi triển khai.
- Định nghĩa QuestionSnapshot, AnswerCandidate, deadline, session/question generation, cancellation và trạng thái dừng.
- Thiết kế bộ đối chiếu Google với điều kiện từ chối rõ; tránh coi các phép so chuỗi đơn giản là bộ giải tổng quát.
- Đầu ra: DESIGN.md với quyết định, lý do và các giới hạn từ P0.

## P2 — Chia việc và triển khai từng lát chức năng

1. TASKS.md liên kết từng công việc đến FR/AC; scaffold dự án và công cụ kiểm tra.
2. Core điều phối hai nhánh, deadline, khóa gửi, dự phòng và hủy; kiểm thử độc lập trước.
3. UI cài đặt, key storage, trạng thái, thông báo và khay hệ thống.
4. Extension ghép nối, chọn tab, adapter Kahoot và thao tác tham gia.
5. Nhánh API với validate đầu ra; nhánh Google với quản lý tab nền và nhận diện bằng chứng.
6. Tích hợp theo từng dạng câu; chỉ gắn nhãn đã hỗ trợ khi có bằng chứng kiểm chứng.

## P3 — Kiểm thử

- Unit test các cuộc đua API/Google, hai kết quả cùng lúc, kết quả muộn sau Dừng/đổi câu, deadline và đáp án không hợp lệ.
- Fixture test từng loại câu, thiếu đồng hồ, người dùng trả lời tay, mất kết nối, tab bị đóng và kết quả Google mơ hồ.
- Kiểm tra tích hợp app/extension và xác thực kênh kết nối; kiểm tra key không rò qua log/URL/extension.
- Chạy nghiệm thu Windows + Brave bằng phòng được phép. Linux build hoặc mock không đủ xác nhận khay hệ thống, installer và tương tác Brave trên Windows.

## P4 — Đóng gói và bàn giao

- Build Windows zip portable và gói extension; bổ sung installer NSIS khi môi trường hỗ trợ. Hướng dẫn cài, kết nối, dùng key mới, dừng, thoát và gỡ cài đặt.
- Báo rõ mục nào đã kiểm thử, chưa kiểm thử, tỷ lệ đúng/độ trễ đo được và hạn chế từng dạng câu.
- Không triển khai nhiều người chơi hoặc nền tảng khác trong giai đoạn này.

## Cách điều phối

Trợ lý chủ trì lần lượt spec → feasibility → design → tasks → implementation → verification. Không yêu cầu duyệt lại các lựa chọn thường lệ đã nằm trong phạm vi; hỏi khi cần dữ liệu thực tế không tự thu thập được hoặc thay đổi cam kết. Cuối mỗi giai đoạn cập nhật STATUS.md, gồm bằng chứng và việc kế tiếp. Không coi checklist được đánh dấu là bằng chứng đã chạy test.
