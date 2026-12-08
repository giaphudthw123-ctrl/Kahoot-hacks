# Thiết kế v1

Trạng thái: v0.1.1 đã triển khai và kiểm thử cục bộ/fixture; tích hợp dịch vụ thực chưa nghiệm thu.
Nguồn: SPEC.md, PLAN.md. Ngày 08/12/2026.

## Bằng chứng P0

- Node 24.22.3, npm 11.19.1 có sẵn trong workspace Linux.
- GET `https://kahoot.it`: HTTP 200. Chỉ chứng minh trang truy cập được, không chứng minh DOM câu hỏi hay thao tác trả lời.
- GET `https://100miliongrok.top/v1/models`, không gửi key: HTTP 403; body “Your request was blocked.” Không kết luận key sai, model tồn tại hay API tương thích chỉ từ phản hồi này. Không thử vượt chặn.
- Chưa có phòng thử, snapshot DOM từng loại câu, key mới hoặc Windows Brave trong phiên làm việc này.
- Đã đọc controller asset công khai được trang Kahoot tham chiếu: `controller-EYmcZ0Vq.js`. Có selector thực và guard `isTrusted`; xem VERIFICATION.md. Chưa có snapshot DOM từ phòng thật.
- Google tab nền và bộ đối chiếu chưa được thử thực tế. Không công bố khả năng giải mọi câu từ snippet.

## Thành phần

1. **Core độc lập**: JavaScript ES modules với JSDoc, chạy trực tiếp bằng Node và kiểm thử bằng `node:test`. Không cần cài phụ thuộc cho core. Electron/extension dùng cùng hợp đồng dữ liệu. Đây là lựa chọn thay TypeScript ở bản scaffold để kiểm chứng logic trước khi thêm build tool.
2. **Windows app**: Electron; renderer sandbox, contextIsolation, không nodeIntegration. Main process giữ key và điều phối. Dự kiến `safeStorage` trên Windows để mã hóa gắn tài khoản OS; không lưu plaintext dự phòng khi mã hóa không sẵn có. Đóng cửa sổ thu vào khay; Quit mới thoát.
3. **Extension MV3**: popup ghép nối/chọn tab; service worker quản lý kết nối và tab tìm kiếm; content script đọc DOM, quan sát và thao tác trên đúng tab. Không nhúng key/API vào extension.
4. **API provider**: main process gửi dữ liệu tối thiểu, kiểm tra JSON nghiêm ngặt. Adapter OpenAI-compatible chỉ kích hoạt sau khi được kiểm chứng với nhà cung cấp.
5. **Google provider**: extension mở `active:false`, chỉ quản lý tab do mình tạo, trả candidate hoặc unknown cùng question token. Không dùng lại API chính để giả lập một nhánh độc lập. CAPTCHA/consent/bị chặn là unknown. Bộ nhận diện đáp án cần fixture để chứng minh chất lượng; so chuỗi lựa chọn trong toàn trang không đủ.

## Kênh app–extension: quyết định v1

Chọn WebSocket loopback xác thực thay cho Native Messaging trong bản đầu. Native Messaging có lợi thế allowlist extension nhưng cần host bridge và registry/installer gắn extension ID; loopback phù hợp thử nghiệm extension unpacked và app đang chạy. Native Messaging là hướng nâng cấp nếu installer yêu cầu.

- Chỉ bind `127.0.0.1`; không mở LAN. Cổng ứng dụng cấu hình riêng, không dùng cổng dịch vụ hệ thống của Cloud.
- App tạo mã ghép nối ngẫu nhiên 96 bit, lưu mã hóa trên máy, giữ cố định qua lần mở app và ghép nối. Mã không hết hạn; chỉ đổi và thu hồi token khi người dùng bấm Đổi mã. Có IPC Sao chép mã, phân biệt mã app với API key AI.
- Chỉ chấp nhận Origin `chrome-extension://<id đã ghép nối>`; bắt tay xác minh mã cố định, sau đó cấp token ngẫu nhiên 256 bit. Không gửi token qua URL.
- Token chỉ lưu extension local storage và kho bí mật app; đổi token khi hủy ghép nối. Chỉ một extension/tab được điều khiển trong v1.
- Giới hạn kích thước/tần suất message, validate schema cả hai phía. Website bình thường không được gọi API bridge; không expose content-script message qua `window.postMessage`.
- Bản tin ứng dụng heartbeat mỗi 20 giây giữ MV3 worker hoạt động (control ping/pong không đủ). Extension tự reconnect với backoff và alarm dự phòng. Khi gián đoạn, hủy công việc cũ, giữ ý định chạy/session/core history; sau nối lại cùng tab/phòng thì tiếp tục từ câu mới. Dừng/Thoát, đóng tab, rời phòng hoặc debugger bị hủy vẫn kết thúc phiên. Không tái sử dụng lệnh gửi cũ.

Bridge đã triển khai bằng ws, test loopback thật cho Origin/token/mã cố định/RPC/abort. App Electron và extension MV3 đã có mã; full MV3 chưa nghiệm thu do Chromium Cloud chặn unpacked extension. App chỉ lưu ghép nối sau khi kho mã hóa OS sẵn sàng. CSP extension giới hạn WebSocket ở cổng 43127; host permission loopback dùng pattern hợp lệ không có port.

## Hợp đồng câu hỏi

`QuestionSnapshot`: sessionId, questionId, kind, prompt, options[{id,text}], detectedAt, expiresAt|null, hasMedia, minSelections/maxSelections nếu được giao diện cung cấp.

- kind: single / multiple / boolean / text / order / survey / unsupported.
- ID lựa chọn ổn định trong một câu; ánh xạ DOM chỉ giữ ở extension, không truyền selector do API sinh ra.
- detectedAt và expiresAt dùng đồng hồ đơn điệu của core app. Extension gửi remainingMs với tuổi bản tin; app chuyển đổi và trừ thời gian truyền đo được. Không gửi timestamp `performance.now()` giữa các process rồi so trực tiếp.
- Dữ liệu thiếu/không hợp lệ/không hỗ trợ đi vào manual, không suy đoán selector hoặc gọi dự phòng ngẫu nhiên.

`AnswerCandidate`: `{ids:[...]}` hoặc `{text:"..."}`. Provider chịu trách nhiệm xác định đáp án rõ hay unknown; core chỉ kiểm tra định dạng và tính hợp lệ đối với câu hỏi, không tuyên bố kiểm chứng tính đúng về kiến thức.

Adapter API hiện gọi `/chat/completions`, chấp nhận JSON thuần trong `choices[0].message.content`; không gửi `response_format` trước khi nhà cung cấp xác nhận hỗ trợ. Từ chối chuyển hướng HTTP để tránh chuyển key, giới hạn body phản hồi 64 KiB, hủy bằng signal và chỉ trả mã lỗi đã làm sạch. Contract này được test bằng Response giả lập, chưa bằng endpoint người dùng.

`SubmitCommand`: sessionId, questionId, generation, answer, source, expiresRemainingMs, transactionId. Không chứa selector hoặc mã JavaScript từ AI. Extension chỉ thực thi trên tab đã ghép nối nếu snapshot và generation vẫn đúng, chưa thao tác tay, chưa hết giờ, app còn kết nối.

## Máy trạng thái và race

Idle → Solving → Committing → Completed. Solving có thể chuyển Manual, Skipped hoặc Cancelled. Sự cố mất phòng/kết nối → Stopped.

- Câu mới hủy mọi nhánh câu cũ trước khi bắt đầu. Snapshot trùng không khởi chạy lại câu đã xử lý.
- Core gọi hai provider trong cùng lượt xử lý; unknown và error không được tính là kết quả thắng.
- Khóa Committing trước thao tác bất đồng bộ. Một candidate hợp lệ thắng sẽ hủy nhánh còn lại và timer dự phòng.
- Tách abort của provider khỏi abort của giao dịch để hủy tìm kiếm không vô tình hủy lệnh gửi đã thắng.
- Deadline = expiresAt − 1.000ms, hoặc detectedAt + 4.000ms nếu thiếu đồng hồ. Không tự gia hạn khi nhận snapshot DOM lặp.
- Deadline hết: tạo đáp án dự phòng hợp lệ và khóa gửi. Nếu deadline/giờ thật đã qua khi nhận câu thì bỏ qua, không bấm muộn.
- Dừng/người dùng thao tác/đổi câu hủy lifecycle signal. Extension cũng kiểm tra lại trước mỗi click, đặc biệt giao dịch nhiều click. Không tự gửi lại khi không chắc giao dịch thành công.
- Kết quả API hoặc Google đến sau cancellation không được tác động state. Lỗi submit được ghi thành thất bại không retry.

## Adapter Kahoot

Selector đã được quan sát trong asset công khai và triển khai adapter thử nghiệm, chưa xác minh trong phòng thật. Adapter đọc nội dung chữ hiện có, không đọc đáp án ẩn. Khi thiếu chữ, media, loại không hỗ trợ, bị che hoặc disabled thì nhường người dùng/từ chối thao tác.

Một số nút Kahoot kiểm tra `event.isTrusted`, nên `.click()` không đủ. Extension xin quyền debugger, chỉ attach tab đã chọn khi Bắt đầu. Content script tìm lại nút, kiểm tra snapshot và lấy tọa độ DOM; worker gửi trusted input qua CDP. Đây là cập nhật từ cách click đề xuất ban đầu dựa trên bằng chứng mã thực.

Chọn một/boolean: mouse press/release. Nhập chữ: focus bằng click, Ctrl+A, Input.insertText, bấm gửi. Chọn nhiều: đọc trạng thái checkbox, chỉnh đúng tập chọn rồi gửi. Xếp thứ tự: focus card và ArrowUp theo handler được quan sát trong asset, kiểm tra lại thứ tự rồi gửi. Mỗi bước chuẩn bị kiểm tra lại câu và trạng thái. Sau gửi chờ tối đa 1 giây để thấy waiting/answer feedback; không thấy thì báo submit-unconfirmed, không retry.

Fixture kiểm tra cả năm dạng và từ chối click không trusted. Extension thực chưa được nạp trong trình duyệt Cloud do chính sách quản trị; test tương ứng skip có lý do. Không được gọi fixture là nghiệm thu Windows/Brave/Kahoot.

Nhánh Google v1 chỉ so khớp bảo thủ đáp án chọn một có chữ đủ rõ. Các loại cần suy luận, phủ định, đúng/sai kiểu true/false, chọn nhiều, nhập chữ và thứ tự trả unknown ở nhánh này, vẫn chờ API. Không biến so khớp snippet thành lời hứa giải tổng quát.

## Kiểm chứng

Core dùng clock/provider/submit giả lập có thể điều khiển, test race và cancellation không phụ thuộc mạng. Tích hợp cần kiểm thử app/extension thật, sau đó Windows + Brave + phòng thử. Kết quả unit test chỉ chứng minh core, không chứng minh đúng đáp án Google hoặc khả năng bấm trên Kahoot.

## Quyết định v0.1.1: trạng thái và nguồn đáp án

- Worker runtime tách khỏi entry để kiểm thử Chrome API giả lập qua WebSocket thật. Snapshot trạng thái có protocol 2, version, tabId, title, phase, selected/running. App hỏi status sau auth; heartbeat và selected event sửa sai lệch trạng thái, UI poll app để tránh bỏ lỡ event. Không dùng chuỗi thông báo popup làm bằng chứng tab đã chọn.
- Tự chọn tab Kahoot active; fallback tab đã chọn hoặc duy nhất. Không tự chọn một tab tùy ý khi có nhiều ứng viên. Nếu tab mở trước khi cài, inject content script với version guard.
- Nhận /instructions là lobby sau khi loại trừ form/câu hỏi đã nhận diện; trong lobby không bắt PIN/nickname.
- Bắt đầu và Kiểm tra API gửi dữ liệu form hiện tại xuống main; main validate và lưu trước khi dùng. Không khóa Start âm thầm vì chưa có key. Lỗi URL/lưu/key/API và trạng thái app/tab tách riêng.
- Không key: không tạo provider API, chỉ Google. 401/402/403/429 hoặc mã quota rõ ràng tắt API và lưu trạng thái; chỉ key mới hoặc test mẫu thành công mới bật lại. Lỗi mạng/format khác ảnh hưởng câu hiện tại, Google vẫn chạy. Không tự trả phí hoặc đổi dịch vụ.
- Question ID hash từ fingerprint chữ/loại/lựa chọn/counter, không phụ thuộc lần activate. Core history được giữ qua reconnect để không gửi trùng câu cũ. Chỉ đổi session khi người dùng bắt đầu phiên mới.
- Full Brave/Kahoot end-to-end vẫn chưa nghiệm thu; 47 test cục bộ gồm drop/reconnect/reload, 2 UI/DOM fixture đạt và 1 MV3 skip theo policy Cloud.
