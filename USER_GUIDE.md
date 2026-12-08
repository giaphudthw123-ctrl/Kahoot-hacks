# Hướng dẫn dùng bản thử nghiệm 0.1.0

## Cài trên Windows

1. Giải nén toàn bộ `Kahoot-Assistant-0.1.0-Windows-x64.zip` vào một thư mục cố định. Không chạy exe trực tiếp trong zip, không di chuyển riêng exe khỏi thư mục đi kèm.
2. Mở `Kahoot Assistant.exe`. Không cần cài Node.js để dùng gói Windows.
3. Mở Brave → `brave://extensions` → Developer mode → **Load unpacked** → chọn thư mục `extension` nằm cạnh exe.
4. Tải lại tab Kahoot nếu đã mở trước khi cài extension.

Gói zip là bản Windows x64 dạng thư mục nén. Nếu dùng bộ cài `.exe` được cung cấp kèm bản phát hành, chạy bộ cài, chọn thư mục và cài app; sau đó chọn thư mục `extension` trong nơi đã cài khi Load unpacked. Cả hai dạng chưa ký mã và chưa nghiệm thu trên Windows thật; xem KIEM-THU.md đi kèm.

## Ghép nối và cấu hình

1. Mở app và extension. Nhập mã trong app vào popup extension, bấm **Ghép nối**. Mã dùng một lần, hết hạn sau tối đa 2 phút; tạo mã mới trong app nếu cần.
2. App lưu token ghép nối và API key bằng Electron safeStorage, mã hóa gắn tài khoản Windows. Extension chỉ giữ token kết nối app, không giữ API key.
3. Kiểm tra endpoint và model trong app. Nhập **key mới**, bấm **Lưu cấu hình**. Không dùng lại key từng gửi trong chat. Endpoint/model mặc định chưa được xác thực với dịch vụ thật.
4. Bấm **Kiểm tra API** để gửi câu mẫu với key đã lưu. Đây là một request thật, có thể tiêu tốn hạn mức dịch vụ. Nếu lỗi HTTP/model/định dạng thì xử lý trước khi chơi.
5. Sau khi mở lại app, dùng **Kết nối lại app** trong extension. Nếu token không còn hợp lệ, dùng mã ghép nối mới.

## Bắt đầu

1. Mở `https://kahoot.it/` ở trang nhập PIN. Trong popup extension chọn **Kết nối tab này**.
2. Trong app nhập PIN, nickname rồi **Bắt đầu**. Nickname phải đáp ứng giới hạn thực tế của phòng, thường là 15 ký tự.
3. Brave hiện thông báo debugger. Công cụ dùng quyền này để gửi chuột/bàn phím trusted, không cần mở DevTools. Mở DevTools cùng tab hoặc hủy debugger có thể khiến công cụ dừng.
4. Khi thấy đủ câu hỏi và các lựa chọn bằng chữ, API và Google Search chạy đồng thời. Google mở tab nền, không chuyển tiêu điểm, rồi tự đóng khi câu kết thúc hoặc tác vụ bị hủy.
5. Đáp án hợp lệ đến trước được dùng. Nếu đọc được đồng hồ, dành biên khoảng 1 giây để thao tác; nếu không, mốc dự phòng là 4 giây kể từ lúc phát hiện câu.
6. Hết thời gian mà chưa có đáp án: chọn ngẫu nhiên với câu có lựa chọn/xếp thứ tự; bỏ qua nhập chữ.

App chỉ điều khiển tab đã chọn. Nên bắt đầu từ trang nhập PIN; xác minh PIN của phòng đã tham gia sẵn chưa được kiểm chứng. App không tự rời phòng hoặc vào lại sau khi bị loại.

## Tự làm, dừng và chạy nền

- Ảnh, âm thanh, video, khảo sát/ý kiến hoặc dạng chưa đọc được: hiện thông báo khoảng 4 giây để bạn tự làm; tự tiếp tục ở câu kế tiếp.
- Nếu bạn thao tác trước lúc công cụ bắt đầu gửi, app nhường câu đó cho bạn. Đừng thao tác đồng thời trong giao dịch chọn nhiều/xếp thứ tự: không thể phân biệt tuyệt đối input trusted của người dùng và công cụ trong cửa sổ này.
- **Dừng** hủy tác vụ. Mất kết nối, đóng/tải lại tab, mất debugger hoặc bị loại sẽ dừng. Chọn lại tab/Bắt đầu theo trạng thái app.
- Đóng cửa sổ app: thu xuống khay, tiếp tục chạy. Khung cần bạn trả lời vẫn hiện tạm thời, không giành bàn phím.
- Menu khay: **Mở ứng dụng / Dừng / Thoát**. Thoát dừng tác vụ, dọn tab Google và kết thúc app. Khi extension bị crash/reload đột ngột, có thể cần đóng thủ công tab Google còn lại.

## Giới hạn

- Chưa nghiệm thu với phòng Kahoot thật trên Windows/Brave. Selector được quan sát từ asset công khai và kiểm tra trên fixture mô phỏng; giao diện thực có thể khác.
- API adapter tạm giả định `/chat/completions` kiểu OpenAI-compatible và JSON đầu ra. Model, key, tốc độ, hạn mức nhà cung cấp chưa xác nhận. GET `/models` không key trong Cloud trả 403, không đủ kết luận chat completion với key có hoạt động hay không.
- Google hiện nhận diện bảo thủ một số đáp án rõ ràng dạng chọn một bằng chữ; không giải được mọi loại câu. Chọn nhiều, nhập chữ, xếp thứ tự, phủ định, đúng/sai cần suy luận: Google trả “không rõ”, vẫn chờ API. API vẫn xử lý được các dạng hợp đồng này.
- Không vượt CAPTCHA/trang chặn, không giả định Google tuân thủ prompt A/B/C/D. Không cam kết đúng 100% hoặc kịp câu 5 giây.
- Nếu trang người chơi không có chữ, app không đọc từ màn hình host. Không lấy đáp án ẩn hoặc can thiệp điểm số. Dùng trong phòng được chủ phòng cho phép.

## Khi có lỗi

| Dấu hiệu | Xử lý |
|---|---|
| Chưa kết nối extension | Mở app; nhập mã mới hoặc Kết nối lại app. |
| Chưa chọn tab | Tải lại Kahoot sau khi cài extension; Kết nối tab này. |
| Không khởi động được | Kiểm tra trang nhập PIN, nickname, debugger và kết nối. |
| API http-403/401/model lỗi | Kiểm tra cấu hình trực tiếp với nhà cung cấp; bấm Kiểm tra API. |
| Câu cần tự làm | Thiếu chữ, đa phương tiện, khảo sát hoặc adapter chưa hỗ trợ. |
| submit-unconfirmed | Chưa thấy tín hiệu đã nhận đáp án; công cụ không tự gửi lại câu đó. |
| Google không có đáp án | Mơ hồ, loại chưa hỗ trợ, bị chặn hoặc DOM thay đổi; API/dự phòng vẫn áp dụng. |

Báo lỗi bằng trạng thái và thông báo đã che dữ liệu riêng. Không gửi API key, cookie hoặc token ghép nối.
