# Spec 0.1.7 — HMS endpoint và giới hạn API 15 giây

Ngày 09/12/2026. Người dùng cung cấp endpoint/model mới, cho phép dùng key thử request, rồi chốt **API tối đa 15 giây**, API chậm thì Google tiếp tục trong chế độ Cả hai. Không nâng timeout kiểm tra lên 60 giây.

## Kiểm chứng thật

- Endpoint https://100milionseek.top/v1, model deepseek-v4.1-flash-free, OpenAI-compatible Bearer + stream:true.
- Một probe trả 503 upstream_busy sau 0,53 giây. Curl đúng mẫu SQLite trả HTTP 200 SSE, đủ 3 dòng sau 25,315 giây. Bộ provider app trả đúng B cho 1+1 sau 25,445 giây trong probe chẩn đoán.
- Probe tiếp theo giới hạn đúng 15 giây: DNS/TCP/TLS sẵn sàng gửi sau 0,074 giây, đã gửi 137 byte, chưa có phản hồi đầu tiên và curl timeout lúc 15,002 giây. Không chứng minh mọi mạng Windows có cùng độ trễ; bằng chứng chậm sau bước kết nối, không kết luận hoàn toàn do một nguyên nhân hạ tầng.
- Key dùng được trong các request thành công. Không lưu key trong source/repo/report; không gửi vào CI. Báo cáo sanitized tại verification/hms-live-probe-2026-12-09.json.

## Hành vi cần đạt

1. Default mới cho profile mới; có nút điền endpoint/model HMS. Không tự ghi đè cấu hình tùy chỉnh hoặc nhúng key đã gửi trong chat.
2. Đổi endpoint khi có key đã lưu phải nhập key cho endpoint mới, không âm thầm chuyển key cũ sang domain khác. Đổi model cùng endpoint vẫn có thể giữ key.
3. Provider áp hạn cứng tối đa 15000 ms cho toàn request (kết nối + chờ + đọc stream), kết hợp deadline/cancel của caller; deadline nào sớm hơn áp dụng. Cấu hình không được nâng trên 15 giây.
4. Kiểm tra API cũng giữ 15 giây. Hiển thị giai đoạn connecting / waiting-content / receiving / complete, không log key hoặc raw body lỗi.
5. Phân biệt request-timeout, cancelled, connection-error và service-busy. upstream_busy là lỗi dịch vụ tạm thời, không coi là key sai hoặc vô hiệu hóa key vĩnh viễn.
6. Cả hai: API và Google bắt đầu song song; API timeout/busy không hủy Google hoặc khóa API cho câu sau. Google không phải đợi 15 giây mới bắt đầu. Câu Kahoot hết giờ trước thì vẫn dừng theo phòng.
7. Chỉ API giữ chính sách đã chốt: lỗi thì báo và dừng, không tự mở Google. Người dùng muốn fallback cần chọn Cả hai.
8. Không hứa tương thích mọi dịch vụ/API key. Hỗ trợ OpenAI-compatible chat/completions + Bearer, SSE/JSON hiện có; chuẩn OAuth/Anthropic/Gemini riêng không được ngầm nhận là đã hỗ trợ.

## Nghiệm thu

- Cap 15000, timeout khác cancel, hms Bearer/free model, choices=[] SSE, tiến trình không lộ dữ liệu, upstream_busy phân loại đúng.
- Controller: transient API error để Google hoàn tất, không apiBlocked vĩnh viễn; Chỉ API không fallback.
- UI preset đúng endpoint/model. Windows native và packaged bắt buộc trước Release. Live probe thật không đồng nhất với nghiệm thu app trên mạng Windows của người dùng.

## Google chọn sai nhãn/ô — bổ sung cùng phiên

Người dùng cung cấp `✅ **A. Does, listen**`, `✅ **B. rises**`, hỏi kiểm tra parser và ô extension bấm. Parser hiện tại giữ đúng hai nhãn; đã tái hiện lỗi ở worker: direct snippet A đến trước AI B nên bị chốt A sớm.

- Luồng tự chọn Google chỉ dùng các block AI Overview; direct/snippet không được thắng trước AI.
- Nhãn và nội dung AI phải khớp cùng option; A. rises khi A là rise phải trả unknown.
- ID control là data-functional-selector answer-N, không dùng vị trí DOM hoặc tìm substring rises/rise. Xác minh điểm bấm và text hiện tại; lệch thì không bấm.
- Regression đi qua reader DOM → worker → bridge → content → trusted CDP, đảo DOM [D,C,A,B], xác nhận event ID/text và nút thật nhận click. Mô phỏng snippet A đến trước AI B, trước sửa thất bại A, sau sửa B.
- Giữ deadline và random fallback đã chốt; không nâng hạn API, không cam kết AI Google luôn xuất hiện hoặc luôn đúng.
