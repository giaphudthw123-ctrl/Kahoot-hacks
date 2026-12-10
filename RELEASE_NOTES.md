# Kahoot Assistant 0.1.9 — Dọn history, phím tắt và phòng đang mở

- Đọc được Google thì dọn URL tìm kiếm mới của app rồi đóng tab ngay. Thêm quyền history; không quét/xóa lịch sử cũ hoặc tìm kiếm thủ công.
- Nút Sửa phím cạnh Bắt đầu: bắt phím, tick Ctrl/Alt/Shift, Lưu/Hủy/Xóa. Bật/Dừng chỉ khi cửa sổ app được chọn, giữ tổ hợp qua restart.
- Bỏ endpoint/model điền sẵn và preset HMS. Chỉ Lưu cấu hình mới lưu; Bắt đầu/Kiểm tra API yêu cầu lưu khi form thay đổi.
- Bỏ ô PIN/nickname: tự vào phòng trên Brave trước khi Bắt đầu.

87 unit/integration tests và DOM/CDP/UI đã đạt. Windows native/packaged phải đạt trước phát hành. History/Google/Kahoot ở test vẫn là fixture, chưa nghiệm thu extension trên máy người dùng. Dọn history không xóa Google My Activity.

Cập nhật **cả app và extension 0.1.9**, chấp nhận quyền history, tải lại tab Kahoot. API vẫn tối đa 15 giây.

---

# Kahoot Assistant 0.1.8 — Nhận đáp án sau dòng đánh dấu Google

- Sửa trường hợp AI Overview đã có `A. Do, drink` nhưng app tiếp tục chờ vì gặp `[Bắt đầu phần được đánh dấu]` trước đáp án.
- Bỏ dòng ký hiệu và nhãn highlight đã biết, đọc nhãn đầu dòng trả lời, đối chiếu nội dung với option hiện tại rồi bấm control đúng mã.
- Prompt Google đổi thành “Chọn đáp án đúng. Chỉ trả về A, B, C, D.” Nhận cả câu trả lời chỉ có một nhãn.
- Giữ API tối đa 15 giây và Google chạy song song khi chọn Cả hai.
- 83 unit/integration tests cùng DOM/CDP và UI đã đạt ở workspace. Windows/native/packaged bắt buộc trước phát hành. Kiểm thử Google/Kahoot dùng fixture, không tuyên bố đã nghiệm thu phòng thật trên máy người dùng.

Cập nhật cả app và extension **0.1.8**, tải lại tab Kahoot. Tải ZIP Windows và extension ở Assets của bản phát hành này.

---

# Kahoot Assistant 0.1.7 — Google chọn đúng nhãn, HMS và API tối đa 15 giây

- Default mới: `https://100milionseek.top/v1`, model `deepseek-v4.1-flash-free`; nút **Điền endpoint/model HMS mới**. Cấu hình đã lưu được giữ; nhập key của bạn khi đổi endpoint.
- Giới hạn API **tối đa 15 giây**, kể cả Kiểm tra API. Phân biệt timeout, request bị hủy, lỗi kết nối và máy chủ upstream_busy. Có trạng thái đang kết nối/chờ nội dung/nhận nội dung.
- **Cả hai** chạy API và Google song song: API chậm/bận thì Google tiếp tục. Chỉ API lỗi vẫn báo và dừng theo lựa chọn trước.

- Google chỉ nhận đáp án rõ từ AI Overview. Không chốt sớm từ snippet thường trước khi AI tải xong. Test đúng `✅ **A. Does, listen**` và `✅ **B. rises**`, đảo thứ tự nút và kiểm tra mã/nội dung/ô bấm.

## Đã thử thật

Curl với mẫu người dùng trả HTTP 200 SSE và đủ nội dung sau 25,3 giây; provider app nhận đúng B cho 1+1 sau 25,4 giây. Probe giới hạn 15 giây: kết nối TLS khoảng 0,074 giây, gửi 137 byte nhưng chưa có byte phản hồi đầu tiên khi hết hạn. Có lần dịch vụ báo 503 upstream_busy. SDK khác không bảo đảm rút ngắn hàng đợi/upstream. Xem verification/hms-live-probe-2026-12-09.json; báo cáo không chứa key.

## Cập nhật

Tải `Kahoot-Assistant-0.1.7-Windows-x64.zip`, thoát app cũ từ khay, cập nhật **cả app và extension 0.1.7**, tải lại Kahoot. Bấm điền HMS, nhập key mới, chọn **Cả hai** nếu muốn Google dự phòng. Không có key được nhúng sẵn trong bản phát hành.

80 unit/integration tests và UI preset đã đạt; workflow Windows bắt buộc qua DOM/CDP, UI và exe đóng gói trước phát hành. Live probe chạy ở Cloud, không bảo đảm độ trễ trên mọi máy hoặc hỗ trợ mọi chuẩn API. Bản này không tăng hạn chờ lên 60 giây.
