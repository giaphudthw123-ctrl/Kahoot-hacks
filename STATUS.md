## Đã chạy bản exe Windows trước bàn giao

Run 48068750547 success: kiểm tra app Windows từ source và chính exe đã đóng gói đều đạt. Artifact JSON đã được tải và kiểm tra `platform=win32`, `packaged=true`, `status=passed`. Có verification/windows-packaged-report.json. API/Google/extension peer vẫn là fixture; chưa nghiệm thu Brave/Kahoot/live services. Cổng Release giờ chặn phát hành khi desktop/packaged test thất bại.

## Tăng kiểm chứng trước bàn giao

Đã thêm kịch bản Windows native cho giao diện/vault và cổng kiểm tra chính exe đã đóng gói trước khi Release. Linux chạy kiểm tra giao diện hiện có; Windows-only test được skip trên Linux đúng thiết kế. Windows CI đã kết thúc success, xem mục kết quả phía trên. API/extension peer/Google dùng fixture được ghi rõ trong report.

# Bản sửa 0.1.1

- Mã cố định/copy, application heartbeat, token reconnect, tự nhận tab và phòng /instructions.
- Đã kiểm tra drop/reconnect, worker restart và reload bằng runtime worker thực + Chrome API giả lập + WebSocket loopback thật; không nạp extension qua chính sách quản trị Cloud.
- App Electron đã được kiểm tra copy, trạng thái app/tab, Google-only và Start trong lobby bằng kết nối WebSocket thật mô phỏng giao thức extension.
- API test dùng cấu hình đang nhập; API lỗi hạn mức/xác thực bị tắt đến khi đổi key/test thành công; Google và dự phòng vẫn chạy.
- 47 test cục bộ đạt; browser/UI 2 đạt, full MV3 1 skip do policy. Chưa nghiệm thu phòng Kahoot thật hoặc Google Search/API thật trên máy người dùng.
- Sẽ phát hành từ GitHub Actions trên Windows; không dùng lại key đã lộ trong chat/ảnh.

---

# Tiến độ

Cập nhật: 08/12/2026.

## Đã hoàn thành

- Thu thập yêu cầu qua các vòng hỏi đáp.
- Lưu SPEC.md v1, bao gồm hành vi, giới hạn và tiêu chí nghiệm thu.
- Lưu PLAN.md với các giai đoạn thực hiện và nguyên tắc điều phối.
- Viết DESIGN.md và TASKS.md, chốt thiết kế bridge loopback có xác thực và core độc lập UI.
- Probe công khai không key: Kahoot HTTP 200; `/v1/models` của endpoint API HTTP 403, body “Your request was blocked.”
- Triển khai core kiểm tra đáp án, dự phòng và điều phối hai nguồn, deadline, chống gửi trùng, hủy khi dừng/đổi câu.
- Triển khai adapter API OpenAI-compatible tạm thời và prompt theo từng loại câu; chưa xác nhận nhà cung cấp tương thích.
- `npm test`: 39/39 test cục bộ đạt (mô phỏng + bridge loopback thật), không gọi API/Google thật.
- `npm run demo`: hoàn thành một giao dịch giả lập, không kết nối Kahoot/Google/API.
- App Electron có UI tiếng Việt, preload/IPC giới hạn, cấu hình mã hóa OS, kiểm tra API bằng câu mẫu, khay hệ thống và toast 4 giây.
- Bridge WebSocket loopback đã xác thực Origin, mã một lần, token, heartbeat, giới hạn payload và hủy RPC.
- Extension MV3 có popup ghép nối/chọn tab, đọc DOM, Google nền, quản lý tác vụ và trusted input bằng debugger.
- Selector lấy từ asset công khai Kahoot; bộ đọc/thao tác 5 loại câu đạt fixture Chromium.
- `npm run test:browser`: 2 đạt (Electron UI + DOM fixture), 1 skip (full MV3 bị policy quản trị chặn unpacked extension).
- Đã build zip Windows x64 mã mới nhất và zip extension; kiểm tra toàn bộ ZIP/CRC đạt và đủ các file cần dùng.
- NSIS installer chưa build được: Wine mặc định thiếu; Wine toolset tải được nhưng lỗi nạp ntdll/c0000135. Đã xóa exe trung gian để tránh nhầm bản phát hành. Bàn giao zip; dist:installer giữ cho build trên Windows.
- Có USER_GUIDE.md và VERIFICATION.md; gói Windows kèm thư mục extension, hướng dẫn và giới hạn kiểm chứng.

## Chưa thực hiện

- Chưa xác minh nhà cung cấp, model, hạn mức hoặc tốc độ thực tế.
- Chưa có snapshot DOM từ phòng Kahoot thật. HTTP probe Google Search chuyển tới `/sorry/index` và trả 429/challenge; đã dừng, chưa kiểm chứng được kết quả tìm kiếm thật. Google matcher v1 bảo thủ và chỉ trả đáp án khi có bằng chứng dạng chữ đủ rõ; nhiều dạng trả unknown để chờ API.
- Full app–extension–Brave chưa nghiệm thu do Chromium Cloud cấm nạp unpacked extension. Không sửa/bỏ qua chính sách quản trị.
- Windows safeStorage, khay hệ thống, bộ cài và thao tác Kahoot thực cần kiểm tra trên máy Windows thật.

## Việc kế tiếp

Đóng gói zip và kiểm tra archive đã hoàn tất. Đối chiếu 14 file runtime trong app.asar với source: không có khác biệt. Đã kiểm tra ZIP/CRC cho cả ba gói Windows, extension và source; hash ở release/SHA256SUMS.txt. Tiếp theo nghiệm thu Windows/Brave bằng key mới nhập cục bộ, phòng được phép và từng loại câu. Không dùng lại key trong chat, không coi fixture đạt là đã chạy dịch vụ thật. Mã nguồn và gói tải về được chuẩn bị để thử trên máy mục tiêu thay vì dừng ở tài liệu/core.

## Mặc định triển khai cần theo dõi

- Thông báo hiện 4 giây, không giành bàn phím.
- Biên gửi trước hạn dự kiến 1 giây, cần đo thực tế.
- Chọn nhiều ngẫu nhiên dùng tập con không rỗng theo giới hạn giao diện.
- Mọi loại câu phải có bằng chứng riêng; mong muốn hỗ trợ tất cả không đồng nghĩa khả năng đã được xác nhận.
