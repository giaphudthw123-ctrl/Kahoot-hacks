# Spec sửa lỗi 0.1.3 — thời gian chờ và Google A/Kahoot D

Ngày 08/12/2026. Thay thế mốc dự phòng 4 giây trong spec cũ theo xác nhận người dùng: **15 giây từ lúc phát hiện câu**, chỉ khi chưa đọc được đồng hồ phòng.

## Bằng chứng và giới hạn kết luận

Người dùng thấy Google AI Overview trả “A. Does, listen” cho câu “7. _____ she _____ to music every evening?”, Kahoot ghi nhận lựa chọn D; log app báo nguồn Google. Screenshot không đủ chứng minh app đã đọc nội dung nào ở thời điểm gửi.

Tái hiện trong code: đoạn direct snippet “Are, listening” không liên quan vẫn được nhận là D trước khi AI tải; khi cả AI A và snippet D xuất hiện, matcher cũ trả unknown do trộn nguồn. Đây là lỗi xác định được, chưa khẳng định là nguyên nhân duy nhất của phiên thật.

Asset controller công khai có `question-countdown__count` bên trong wrapper `question-countdown`; wrapper còn chứa accessibility announcer/footer. Đọc toàn bộ wrapper có thể không ra chuỗi số, dẫn tới mốc dự phòng cũ. Fixture phải có phần chữ này, không chỉ một số trần.

## Hành vi cần đạt

1. Có đồng hồ: dùng hạn đóng câu thực tế, giữ biên 1 giây để thao tác. Không thể kéo dài thời gian do host đặt.
2. Chưa có đồng hồ: chờ tối đa 15 giây từ phát hiện câu, không từ lúc provider bắt đầu. Đến hạn chưa có đáp án thì chọn ngẫu nhiên với dạng có lựa chọn, bỏ qua nhập chữ. Chỉ thao tác nếu câu còn mở và fingerprint còn đúng.
3. Đồng hồ xuất hiện muộn: thay hạn dự phòng bằng hạn phòng; các cập nhật sau không được đẩy dài hạn đã quan sát. Chuyển câu/Dừng hủy provider và bản đọc cũ.
4. Google: ưu tiên AI Overview; không để snippet thường đua thắng một overview đang hiện nhưng chưa rõ. Khi dùng snippet thay thế, cần có ngữ cảnh liên quan câu hỏi và đáp án duy nhất; không chỉ trùng một lựa chọn.
5. Query không nhân đôi nhãn “A. A.”. Ánh xạ dựa ID control và nội dung, không hardcode vị trí DOM/màu hoặc suy rằng chữ A trong nội dung tác giả luôn là index đầu tiên.
6. Trước click: xác minh ID, text, fingerprint, control ở tọa độ hiện tại. Sai ánh xạ/che khuất thì báo lỗi, không bấm đại.
7. Log ghi riêng Google AI Overview/kết quả thường trả lựa chọn gì, nút chuẩn bị bấm gì, và đáp án xác nhận đã gửi. Không gọi một kết quả thường là AI Overview.
8. Phase “answer sent/waiting” đến trong lúc giao dịch đang xác nhận không được làm mất kết quả xác nhận; phase khi còn giải vẫn hủy câu cũ.

## Tiêu chí kiểm thử

- Không gửi ngẫu nhiên ở giây 4; Google đến giây 8 vẫn thắng. Không có đồng hồ thì fallback đúng giây 15.
- Đồng hồ 5/20 giây và đồng hồ render muộn điều khiển deadline; cập nhật cũ/sai question ID không kéo dài câu khác.
- Câu nhạc trong screenshot: AI A và snippet D → A; chỉ snippet D thiếu ngữ cảnh → unknown.
- Worker + content script + bridge + CDP thật trên DOM fixture: AI A → bấm Does, listen, dù DOM render D trước A; kiểm tra điểm bấm trước khi dispatch Input.
- Đọc riêng numeric child khi wrapper có thông báo accessibility; countdown cập nhật được chuyển về app.
- Windows native/packaged exe và CDP regression phải đạt trước Release. Test fixture không thay nghiệm thu Google/Kahoot live.

## B-API — mẫu OpenAI-compatible streaming và lỗi 403

- Người dùng xác nhận Python chỉ là ví dụ từ nhà cung cấp, chưa chạy thành công bằng key của họ. Ảnh app trả HTTP 403. Không kết luận key sai hay streaming chắc chắn là nguyên nhân của 403.
- Key tiền tố hmg được gửi Bearer như mọi chuỗi key khác; không chặn vì tiền tố. Request dùng POST /chat/completions, model cấu hình và stream:true; chỉ chạy từ main process.
- Đọc SSE theo event, hỗ trợ UTF-8 bị chia chunk/CRLF, bỏ reasoning_content, chỉ nhận nội dung trả lời hoàn tất rồi validate JSON. Giữ đường đọc JSON nếu server không stream. Giới hạn 64 KiB, abort/hủy reader khi kết thúc.
- Phân loại lỗi bằng code allowlist (key/quota/model), HTML 403 báo trang lỗi máy chủ; JSON 403 không rõ vẫn báo dịch vụ từ chối. Không hiển thị raw body, secret hay tự retry 403.
- Tests dùng key giả và HTTP/SSE fixture. Chưa xác nhận quyền/hạn mức/key thật của dịch vụ. Windows native/packaged fixture cũng phải trả SSE để kiểm tra parser trong main process.
