# Spec sửa lỗi 0.1.6 — AI Overview có đáp án nhưng matcher trả unknown

Ngày 09/12/2026. Đã đủ dữ liệu tái hiện từ câu 14 và 16 người dùng gửi. Việc người dùng tự bấm khi còn 2 giây là sau khi app đã chờ; manual-answer không phải nguyên nhân ban đầu trong ca này.

## Hai lỗi được xác nhận trước/sau

- Câu 14: Look! The dog _____ after the cat! Lựa chọn run / runs / is running / running. Google: “✅ Đáp án đúng là: C. is running”. Matcher 0.1.5 trả null vì thấy cả “is running” và “running”. Matcher sửa trả C.
- Câu 16: She _____ not _____ her room at the moment. Lựa chọn clean / cleans / is cleaning / is, cleaning. Google: “✅ D. is, cleaning”. Bản cũ chỉ nhận label khi có answer cue, và normalize làm C/D giống nhau. Matcher 0.1.5 trả null; bản sửa trả D.
- Cả hai before/after đã chạy cùng input qua module lấy từ git HEAD 0.1.5 và code sửa, không dựa riêng vào suy đoán screenshot.

## Hành vi cần đạt

1. Trong khối AI Overview, nhận answer cue hoặc nhãn A–T ở đầu dòng trả lời, sau emoji/ký hiệu đầu dòng. Không đọc chữ trong ô tìm kiếm làm bằng chứng.
2. Khớp cụm trả lời hoàn chỉnh ở đầu câu; ưu tiên cụm dài nhất. “running” nằm bên trong “is running” không tự trở thành đáp án thứ hai.
3. Nhãn phải khớp nội dung. Nếu các lựa chọn trùng chữ sau normalize (như is cleaning / is, cleaning), nhãn rõ ràng có thể phân biệt. Không có nhãn mà text trùng thì vẫn unknown.
4. Danh sách nhiều đáp án, hai nhãn khác nhau, nội dung mâu thuẫn nhãn hoặc diễn đạt chưa chắc chắn không được chọn đại. Đáp án hợp lệ phải được trả về ngay, không đợi deadline để random.
5. App và extension bản giao phải cùng phiên bản. Worker phải xác nhận content script của Kahoot hiện tại đúng phiên bản; script cũ cần reload, không âm thầm dùng tiếp.
6. Bộ đọc Google trả readerVersion. Worker từ chối reader khác phiên bản; nếu chưa có receiver thì yêu cầu inject google.js một lần, tiếp tục đợi trong hạn câu. Không thêm mốc chờ đáp án 4 giây.
7. App phân biệt chưa đọc AI Overview với đã đọc nhưng chưa khớp; hiển thị readerVersion trong LastAttempt khi đã nhận response. Bản sửa vẫn giữ source/candidate/submit diagnostics của 0.1.5.
8. Giữ tab Google nền cùng cửa sổ Kahoot, ba chế độ nguồn và deadline phòng / fallback 15 giây. Việc manual do người dùng thật vẫn hủy đúng như trước.

## Nghiệm thu

- Node before/after: q14 null→C, q16 null→D.
- Regression C is running/D running, emoji + bare D, normalized C/D trùng, thiếu cue, nhãn/text sai, danh sách và lựa chọn mơ hồ.
- Browser DOM AI Overview → reader → worker/bridge → trusted CDP click C ở câu 14 và D ở câu 16. Google DOM/runtime transport trong test là fixture, CDP/bridge/content script là code thật.
- Mixed app/extension và content script cũ bị chặn; receiver Google thiếu được yêu cầu inject, reader cũ trả lỗi rõ.
- Windows UI/native/packaged phải đạt trước phát hành. Chưa tuyên bố Google/Kahoot live đạt mọi trường hợp hoặc mọi markup AI Overview đã được hỗ trợ.

## Không thuộc bản sửa này

Listener manual còn có thể nhận nhầm một số shortcut/focus key theo rà soát trước. Đây không phải nguyên nhân người dùng xác nhận cho hai ca trên; thay đổi listener được tách ra để không làm rộng bản sửa matcher.
