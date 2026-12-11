# Kahoot Assistant 0.1.12 — Xác nhận đã gửi đáp án

Khi câu vừa hết giờ, màn hình kết quả có thể xuất hiện dù trang chưa nhận đáp án. Extension và Playwright giờ chỉ ghi “Đã gửi” khi thấy xác nhận gửi trên trang. Nếu thiếu xác nhận, mục Lần xử lý gần nhất sẽ báo chưa xác nhận gửi.

Ca hết giờ trong lúc bấm đã được tái hiện và kiểm tra trên Chromium với trang mô phỏng. Cập nhật cả app và extension 0.1.12 rồi tải lại tab Kahoot.

---

# Kahoot Assistant 0.1.11 — Nhập chữ và DOM trên tab Brave hiện tại

- Sửa nhánh Google của Extension cho câu nhập chữ: hỏi nội dung đáp án, không yêu cầu A/B/C/D. Dùng chung parser nhiều dạng với Playwright; giữ số âm/thập phân và bỏ Markdown bọc ngoài.
- Thêm **Extension DOM — thử nghiệm, tab hiện tại** và nút chuyển nhanh. Dùng tab/profile Brave đang mở qua extension, không gọi debugger trong phiên DOM. Nếu Kahoot không nhận input DOM thì báo chưa xác nhận gửi; không tự bật debugger.
- Xác nhận dừng/gỡ debugger trước chuyển, ghi nhớ chế độ qua restart, popup ghi rõ cơ chế đang dùng.

94 unit/integration tests và browser/UI fixture đạt ở workspace. DOM được kiểm tra cả trang chấp nhận và trang từ chối input false; không coi đây là nghiệm thu live Kahoot. Windows native/packaged bắt buộc trước phát hành. Phòng host người dùng chọn vẫn yêu cầu đăng nhập Cloud Browser.

Cập nhật **cả app và extension 0.1.11**, tải lại tab Kahoot. Trong app bấm **Dùng tab hiện tại không debugger — DOM thử**. Nếu app cũ còn ở khay, Thoát bản cũ trước khi mở exe mới. Không cam kết tránh CAPTCHA. Ảnh/Lens, video và âm thanh chưa triển khai trong bản này.

---

# Kahoot Assistant 0.1.10 — Thử Playwright + snapshot

- Khi cập nhật, xóa endpoint/model cũ một lần và chuyển Chỉ Google; giữ ghép nối/key mã hóa. Giá trị tự nhập/Lưu sau đó vẫn giữ qua restart.
- Thêm chế độ Playwright riêng trong app, có nút Mở/Đóng Brave thử. Mặc định vẫn Extension, chỉ đổi khi Dừng.
- Brave phiên riêng có giao diện, tự vào phòng; không dùng profile/cookie cá nhân và không gắn chrome.debugger của extension. Brave vẫn có thể hiện thông báo tự động hóa riêng.
- Đọc DOM + ariaSnapshot, gửi đủ 5 dạng chữ: chọn một, đúng/sai, chọn nhiều, nhập chữ và xếp thứ tự. Giữ API tối đa 15 giây và nhánh Google song song; Google có parser riêng cho nhiều nhãn/thứ tự/nội dung ngắn.
- Kiểm tra control/câu hiện tại, manual/Stop, không gửi trùng sau resume. CAPTCHA/consent báo blocked.

91 unit/integration tests và browser/UI fixtures đã đạt. Windows native/packaged phải đạt trước phát hành. Thử thực bằng Chromium trên fixture, chưa nghiệm thu live Brave/Kahoot/Google hoặc vị trí tiêu điểm thực tế trên máy người dùng. Google vẫn có giao diện, có thể chuyển tiêu điểm thoáng qua khi mở tab.

Cập nhật cả app và extension **0.1.10** nếu vẫn dùng chế độ Extension. Muốn thử: chọn Playwright → Mở Brave thử → tự vào phòng → Bắt đầu. Plan chi tiết: PLAYWRIGHT-PLAN.md.

---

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
