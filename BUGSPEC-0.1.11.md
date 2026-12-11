# Spec 0.1.11 — Nhập chữ và Extension DOM trên tab Brave hiện tại

Chốt ngày 11/12/2026: người dùng đang dùng 0.1.10; Playwright phiên riêng gây bất tiện đăng nhập/CAPTCHA/cửa sổ. Người dùng chọn “Thử Extension DOM trên tab hiện tại, không debugger; nếu Kahoot từ chối thì báo lỗi”. Không đổi sang CDP nếu chưa có chỉ dẫn mới.

## Lỗi nhập chữ đã tìm thấy

- Extension còn dùng searchUrl/matchEvidence cũ chỉ chọn một/đúng-sai, nên câu nhập chữ gửi yêu cầu A/B/C/D hoặc không nhận được text answer.
- Dùng chung extension/google-answers.mjs cho cả Extension và Playwright. Text hỏi nội dung, multiple hỏi các nhãn, order hỏi nhãn theo thứ tự; không thêm A/B/C/D vào text query.
- Giữ số âm/số thập phân và bỏ Markdown bọc đáp án. Không dùng lời AI yêu cầu người dùng cung cấp lựa chọn làm đáp án.
- Evidence/log dùng text cho câu nhập chữ. Không ép text thành ids hoặc chọn ngẫu nhiên chữ.

## DOM thử trên tab hiện tại

- Thêm lựa chọn Extension DOM và nút “Dùng tab hiện tại không debugger — DOM thử”. Vẫn chọn tab bằng popup extension, tự vào phòng.
- Trước chuyển chế độ phải nhận Stop ack từ extension cũ; nếu debugger chưa detach thì không báo chuyển thành công. Lưu lựa chọn chế độ qua restart.
- Worker DOM không gọi chrome.debugger.attach/sendCommand và không tự bật debugger khi bị từ chối. Snapshot từ content script có version/session/question fingerprint.
- Claim/validate question và answer trước hành động; đọc lại trước từng bước. Click node DOM; nhập text qua native value setter + input/change event; multiple xác minh checkbox; order dùng public ArrowUp keyboard event và xác minh thứ tự cuối.
- Đây là input DOM, isTrusted có thể false. Chỉ báo submitted nếu DOM trang thể hiện waiting/answer sent. Không xác nhận được thì báo lỗi, người dùng tự trả lời; không giả sự kiện trusted, không bỏ bảo vệ của trang.
- Bản legacy Extension debugger vẫn có thanh Brave; Playwright vẫn là phiên riêng. Không hứa DOM sẽ được Kahoot thật chấp nhận trước kiểm thử live.

## Kiểm chứng

- 94 unit/integration tests: parser text/number/Markdown/refusal, route/Stop acknowledgement và các regression trước.
- Worker/content/CDP harness kiểm tra Google text Hà Nội/-12.34 và đúng query; DOM trên fixture từ chối input false phải fail; fixture chấp nhận input false gửi đúng cả 5 dạng; DOM không có bất cứ attach/detach/sendCommand. Detach fail không trả Stop thành công.
- Windows native/packaged xác minh chế độ DOM được nhớ qua restart. Không đồng nhất fixture với live Kahoot.

## Live host và roadmap ảnh

Bài người dùng chọn: quizId 44dd4362-95b1-4974-baae-d29bee4bbf4e. Link host trong Cloud Browser đang yêu cầu đăng nhập; chưa tổ chức live và chưa kiểm tra bài thật. Chỉ tiếp tục sau khi người dùng tự đăng nhập, không nhận credential trong chat.

Ảnh là bước tiếp theo: ưu tiên đề xuất chỉ chụp vùng ảnh câu hỏi, gửi Google Lens kèm phần chữ/options, không chụp tên/người chơi hoặc toàn màn hình. Không cam kết Lens luôn có lời giải. Cần chốt Google Lens/API thị giác/cả hai và chứng minh UI cụ thể trước triển khai. Video/âm thanh/speech-to-text chưa thuộc bản sửa này. Không vượt CAPTCHA hay đổi fingerprint/proxy.
