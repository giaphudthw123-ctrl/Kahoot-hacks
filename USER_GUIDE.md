# Hướng dẫn dùng bản thử nghiệm 0.2.2

## Tải xuống

Mở [GitHub Releases](https://github.com/giaphudthw123-ctrl/Kahoot-hacks/releases), chọn **0.2.2** rồi tải `Kahoot-Assistant-0.2.2-Windows-x64.zip` trong **Assets**. Tệp ZIP có sẵn sau khi bản phát hành được đăng. [Lệnh tải bằng PowerShell](https://github.com/giaphudthw123-ctrl/Kahoot-hacks#tải-bằng-powershell) lưu ZIP vào thư mục hiện tại.

## Cài trên Windows

1. Giải nén toàn bộ `Kahoot-Assistant-0.2.2-Windows-x64.zip` vào một thư mục cố định. Không chạy exe trực tiếp trong zip, không di chuyển riêng exe khỏi thư mục đi kèm.
2. Mở `Kahoot Assistant.exe`. Không cần cài Node.js để dùng gói Windows.
3. Mở Brave → `brave://extensions` → Developer mode → **Load unpacked** → chọn thư mục `extension` nằm cạnh exe.
4. Tải lại tab Kahoot nếu đã mở trước khi cài extension.

Gói zip là bản Windows x64 dạng thư mục nén. Nếu dùng bộ cài `.exe` được cung cấp kèm bản phát hành, chạy bộ cài, chọn thư mục và cài app; sau đó chọn thư mục `extension` trong nơi đã cài khi Load unpacked. Cả hai dạng chưa ký mã và chưa nghiệm thu trên Windows thật; xem KIEM-THU.md đi kèm.

## Ghép nối và cấu hình

1. Mở app và extension. Nhập mã trong app vào popup extension, bấm **Ghép nối**. Mã cố định được lưu mã hóa trên máy, không tự hết hạn hoặc đổi sau ghép nối. Dùng nút Sao chép mã. Chỉ bấm Đổi mã nếu muốn thu hồi ghép nối và ghép lại.
2. App lưu token ghép nối và API key bằng Electron safeStorage, mã hóa gắn tài khoản Windows. Extension chỉ giữ token kết nối app, không giữ API key.
3. Kiểm tra endpoint và model trong app. API key không bắt buộc. Không có key thì vẫn Bắt đầu bằng Google. Nếu có key, nhập **key mới**; bấm **Lưu cấu hình** trước khi Kiểm tra API hoặc Bắt đầu. Không dùng lại key từng gửi trong chat. Endpoint/model không tự điền sẵn; giữ trống nếu chỉ dùng Google.
4. Bấm **Kiểm tra API** để gửi câu mẫu với key đã lưu. Đây là một request thật, có thể tiêu tốn hạn mức dịch vụ. Nếu lỗi HTTP/model/định dạng thì xử lý trước khi chơi.
5. Extension tự nối lại bằng token đã lưu khi mở lại app/Brave. Có thể dùng Kiểm tra / nối lại app để yêu cầu ngay. Chỉ ghép lại khi chủ động đổi mã hoặc xóa extension.

## Bắt đầu

1. Tự vào phòng tại `https://kahoot.it/` trong Brave. Trong popup extension chọn **Kết nối tab này**.
2. Bấm **Bắt đầu** trong app; app không có ô nhập PIN/nickname và không tự vào phòng.
3. Chọn **Debugger**, **Playwright + snapshot**, hoặc **Chuột thật (SendInput)** theo hướng dẫn bên dưới.
4. Khi thấy đủ câu hỏi và các lựa chọn bằng chữ, API và Google Search chạy đồng thời. Google mở tab nền, không chuyển tiêu điểm, đọc được kết quả thì xóa mục history của lần tìm đó và đóng tab ngay; hủy/hết hạn cũng dọn tab.
5. Đáp án hợp lệ đến trước được dùng. Nếu đọc được đồng hồ, dành biên khoảng 1 giây để thao tác; nếu không, mốc dự phòng là 15 giây kể từ lúc phát hiện câu.
6. Hết thời gian mà chưa có đáp án: chọn ngẫu nhiên với câu có lựa chọn/xếp thứ tự; bỏ qua nhập chữ.

App chỉ điều khiển tab đã chọn. Khi đang ở /instructions hoặc phòng đang mở, app nhận diện lobby và không bắt nhập lại PIN/nickname; nếu chưa nhận diện được, hãy dùng Kết nối tab này. App không tự rời phòng hoặc vào lại sau khi bị loại.

## Tự làm, dừng và chạy nền

- Câu bắt buộc nhìn/nghe media, khảo sát/ý kiến hoặc dạng chưa đọc được: hiện thông báo khoảng 4 giây để bạn tự làm; tự tiếp tục ở câu kế tiếp.
- Nếu bạn thao tác trước lúc công cụ bắt đầu gửi, app nhường câu đó cho bạn. Đừng thao tác đồng thời trong giao dịch chọn nhiều/xếp thứ tự: không thể phân biệt tuyệt đối input trusted của người dùng và công cụ trong cửa sổ này.
- **Dừng** hủy chơi nhưng giữ kết nối app. Gián đoạn bridge hoặc tải lại tab làm tạm ngưng, tự nối lại cùng phiên và tiếp tục từ câu mới. Đóng tab, bị loại, rời phòng hoặc hủy debugger sẽ kết thúc phiên. Không thể đảm bảo đường truyền vật lý không bao giờ đứt.
- Đóng cửa sổ app: thu xuống khay, tiếp tục chạy. Khung cần bạn trả lời vẫn hiện tạm thời, không giành bàn phím.
- Menu khay: **Mở ứng dụng / Dừng / Thoát**. Thoát dừng tác vụ, dọn tab Google và kết thúc app. Khi extension bị crash/reload đột ngột, có thể cần đóng thủ công tab Google còn lại.

## Giới hạn

- Chưa nghiệm thu với phòng Kahoot thật trên Windows/Brave. Selector được quan sát từ asset công khai và kiểm tra trên fixture mô phỏng; giao diện thực có thể khác.
- API adapter tạm giả định `/chat/completions` kiểu OpenAI-compatible và JSON đầu ra. Model, key, tốc độ, hạn mức nhà cung cấp chưa xác nhận. GET `/models` không key trong Cloud trả 403, không đủ kết luận chat completion với key có hoạt động hay không.
- Google hiện nhận diện bảo thủ một số đáp án rõ ràng dạng chọn một bằng chữ; không giải được mọi loại câu. Chọn nhiều, nhập chữ, xếp thứ tự, phủ định, đúng/sai cần suy luận: Google trả “không rõ”, vẫn chờ API. API vẫn xử lý được các dạng hợp đồng này.
- Không vượt CAPTCHA/trang chặn, không giả định Google tuân thủ prompt A/B/C/D. Không cam kết đúng 100% hoặc kịp câu 5 giây.
- Nếu trang người chơi không có chữ, app không đọc từ màn hình host. Không lấy đáp án ẩn hoặc can thiệp điểm số. Dùng trong phòng được chủ phòng cho phép.


## Cập nhật từ 0.1.0

1. Chọn **Thoát** ở biểu tượng app cũ trong khay hệ thống; đóng cửa sổ thôi chưa thoát.
2. Giải nén bản 0.1.3 và chạy exe mới; kiểm tra app hiển thị v0.1.3.
3. Gỡ extension cũ, rồi Load unpacked thư mục extension đi kèm bản 0.1.3. Nếu chỉ bấm Reload ở đường dẫn bản cũ thì vẫn là code cũ.
4. Tải lại tab Kahoot; extension phải hiện v0.1.3. Bấm Sao chép mã trong app, ghép nối một lần.
5. App hiển thị riêng App ↔ Brave, tab Kahoot và chế độ đáp án. Mã ghép nối khác API key AI.

## Google-only và khi API hết hạn mức

- Không có key: chơi bằng Google, không khóa nút Bắt đầu.
- Có key hoạt động: chạy API và Google đồng thời.
- API báo 401/402/403/429 hoặc mã quota: tạm ngưng API và lưu trạng thái đó, tiếp tục bằng Google. Không thử lại key ấy ở mỗi câu hoặc sau mở lại app.
- Chỉ nhập key khác hoặc Kiểm tra API thành công mới bật API lại. Chỉ bấm Bắt đầu hay đổi model không tự bật lại.
- Google chưa rõ chờ đến hạn rồi chọn ngẫu nhiên; nhập chữ bỏ qua. Google-only không đảm bảo đúng mọi câu và vẫn chịu CAPTCHA/giới hạn của Google.

## Khi có lỗi

| Dấu hiệu | Xử lý |
|---|---|
| Chưa kết nối extension | Mở app; nhập mã mới hoặc Kết nối lại app. |
| Chưa chọn tab | Tải lại Kahoot sau khi cài extension; Kết nối tab này. |
| Không khởi động được | Tự vào phòng trên Brave, kiểm tra debugger và kết nối. |
| API http-403/401/model lỗi | Kiểm tra cấu hình trực tiếp với nhà cung cấp; bấm Kiểm tra API. |
| Câu cần tự làm | Thiếu chữ, đa phương tiện, khảo sát hoặc adapter chưa hỗ trợ. |
| submit-unconfirmed | Chưa thấy tín hiệu đã nhận đáp án; công cụ không tự gửi lại câu đó. |
| Google không có đáp án | Mơ hồ, loại chưa hỗ trợ, bị chặn hoặc DOM thay đổi; API/dự phòng vẫn áp dụng. |

Báo lỗi bằng trạng thái và thông báo đã che dữ liệu riêng. Không gửi API key, cookie hoặc token ghép nối.

## Chẩn đoán 0.1.3

- Cập nhật cả app và extension; thoát app cũ bằng menu khay, nạp thư mục extension mới rồi tải lại Kahoot.
- App hiển thị **Dữ liệu đọc từ tab**: câu, lựa chọn, nguồn Inspector/CDP và lý do nhường. Ảnh minh họa không ngăn giải câu đủ chữ.
- Tự vào phòng trên Brave trước khi Bắt đầu; app không nhập PIN hoặc tên.
- Google đọc AI Overview khi có, đối chiếu nội dung với lựa chọn; Google không bảo đảm hiện tổng quan AI hoặc trả đúng định dạng. Không có kết quả rõ thì tiếp tục chờ API/deadline.
- AI Overview hiện chỉ hỗ trợ chọn một/đúng-sai. Các kiểu khác vẫn cần API để giải; không có đáp án đến hạn thì dùng dự phòng.

## Thời gian và log đáp án 0.1.3

Không có đồng hồ: chờ tối đa 15 giây từ khi phát hiện câu; chỉ đoán nếu câu vẫn mở. Có đồng hồ hoặc đồng hồ hiện muộn: dùng thời gian phòng, không tự kéo dài câu. Log tách “Google AI Overview trả”, “Kết quả Google thường trả” và “Nút chuẩn bị bấm”, kèm ID/nội dung để kiểm tra ánh xạ.

API 0.1.3 dùng streaming theo mẫu nhà cung cấp. 403 vẫn có thể do quyền truy cập dịch vụ; key tiền tố hmg không bị app chặn. Chỉ nhập key trong app. HTML 403, key không hợp lệ, quota và quyền model có thông báo riêng khi nhà cung cấp trả mã lỗi nhận diện được.

## Ba nguồn đáp án 0.1.4

Chọn **Chỉ Google Search**, **Chỉ API key**, hoặc **Cả hai** trong phần Cấu hình API. Chế độ chỉ được lưu khi bấm Lưu cấu hình và qua lần mở lại app. Chỉ API thiếu key hoặc lỗi sẽ báo và dừng, không tự chuyển Google; Chỉ Google không gửi câu hỏi tới API kể cả có key. Cả hai giữ fallback Google nếu API tạm ngưng.

Google mở tab nền trong đúng cửa sổ Brave chứa Kahoot, không mở cửa sổ mới hoặc about:blank. Dừng chỉ dọn tab app tạo. Thanh debugger vẫn do Brave hiển thị.

## Chẩn đoán lựa chọn 0.1.5

Mục **Lần xử lý gần nhất** còn giữ dữ liệu sau màn kết quả: app đã gửi từ Google/API hay chọn ngẫu nhiên, lựa chọn nào, hoặc vì sao bị hủy. Google có trạng thái đang tải/chưa có AI Overview/chưa khớp/đã khớp/bị chặn; đoạn AI hiển thị chỉ là bằng chứng đã đọc, không bảo đảm đúng. Nếu Google không trả kịp hạn phòng, app vẫn dùng dự phòng đã chốt. Cửa sổ blank còn sót từ 0.1.4 cần tự đóng; 0.1.5 không tạo thêm.

## Cập nhật bộ đọc 0.1.6

App và extension phải cùng 0.1.6; sau khi nạp extension mới phải reload Kahoot. App sẽ báo lỗi nếu khác phiên bản, không tự dùng bộ đọc cũ. Khi bộ đọc Google đã trả response, LastAttempt hiển thị thêm phiên bản bộ đọc và trạng thái đã/chưa khớp.

Bản này sửa cụm đáp án chứa nhau (is running/running) và dòng nhãn trực tiếp như “✅ D. is, cleaning”. Không cần có câu “Đáp án đúng là”. Nếu Google trả nhãn/nội dung mâu thuẫn hoặc chưa đủ rõ thì vẫn chưa chọn từ Google.

## HMS mới và hạn API 0.1.7

Không có preset nhà cung cấp. Nếu dùng API, tự nhập endpoint/model/key đúng chuẩn OpenAI-compatible rồi bấm Lưu cấu hình. Đổi endpoint cần nhập key cho endpoint mới.

Mọi API request tối đa 15 giây hoặc ngắn hơn nếu câu đóng/Google thắng/Dừng. Chọn **Cả hai** để Google chạy song song và tiếp tục khi API quá 15 giây/bận. Chỉ API lỗi sẽ dừng. Kiểm tra API giữ 15 giây; báo timeout không đồng nghĩa key sai. SSE/OpenAI SDK không bảo đảm model free hết chờ xử lý; có probe thật nhận đáp án sau khoảng 25 giây.

Google 0.1.7 chờ AI Overview rõ ràng; không chốt từ kết quả tìm kiếm thường trong lúc AI còn tải. Nếu cần kiểm tra lựa chọn, xem hai dòng Hoạt động: **Google AI Overview trả** và **Nút chuẩn bị bấm**. Hai dòng phải có cùng mã và nội dung đáp án. Mã được lấy từ control của câu hiện tại, không dựa vào vị trí nút trong DOM.

Bản 0.1.10 nhận được đáp án đứng sau dòng `[Bắt đầu phần được đánh dấu]` của AI Overview. Cập nhật cả app và extension cùng phiên bản rồi tải lại tab Kahoot.

## Phím tắt và dọn history 0.1.10

Bấm Sửa cạnh Bắt đầu, chọn phím chính và tick Ctrl/Alt/Shift rồi Lưu. Hủy/Escape giữ phím cũ, Xóa bỏ phím tắt. Phím Bật/Dừng chỉ hoạt động khi app được chọn, không khi ở Brave hoặc đang gõ trong ô nhập/hộp sửa phím.

Extension cần quyền **history** để dọn URL tìm kiếm mới do app tạo ngay sau khi đọc xong. Không dọn lịch sử cũ, tìm kiếm thủ công hoặc Google My Activity. Nếu báo chưa xóa được history, kiểm tra quyền extension. Crash/reload đột ngột có thể để lại tab/mục cần dọn tay.

## Chế độ Playwright + snapshot thử nghiệm 0.1.10

1. Dừng phiên hiện tại. Trong **Cơ chế điều khiển**, chọn **Playwright + snapshot — Brave riêng**.
2. Bấm **Mở Brave thử**. App tìm Brave ở thư mục cài chuẩn; không tự tải trình duyệt, không dùng cửa sổ Brave cá nhân đang mở. Nếu không tìm thấy, dùng lại Extension.
3. Tự vào phòng trong cửa sổ mới. Phiên riêng tạm thời không sao chép cookie/đăng nhập/history cá nhân, sẽ đóng khi thoát app.
4. Cấu hình Google/API như bình thường rồi Bắt đầu. Có chọn một, đúng/sai, chọn nhiều, nhập chữ, xếp thứ tự theo DOM đọc được. Câu cần ảnh dùng Lens hoặc API hỗ trợ ảnh. Video, âm thanh và khảo sát vẫn do bạn xử lý.
5. Mở mục Snapshot accessibility gần nhất để xem cấu trúc chữ. Snapshot không bảo đảm đáp án đúng; app vẫn xác minh câu và control trước khi gửi.
6. Dừng hoặc Đóng Brave thử để kết thúc. Đổi lại Extension khi muốn dùng cơ chế cũ.

Không dùng chrome.debugger của extension trong chế độ thử, nên không tạo thanh debugger của extension. Brave có thể vẫn hiện thông báo tự động hóa riêng. Tab Google có thể giành tiêu điểm thoáng qua khi tạo; app đưa tab Kahoot trở lại trước mặt. Google chạy có giao diện trong bước thử này, CAPTCHA/consent bị chặn thì dừng nhánh đó, không vượt chặn. Trình duyệt thử không dùng profile history thường; chưa tích hợp dọn history của một profile Brave bền vững.

Bằng chứng tự động hiện tại dùng Chromium và DOM fixture có handler kiểm tra input trusted, không phải phòng Kahoot thật trên Brave của bạn. Chỉ coi kết quả tại máy bạn là nghiệm thu tương thích live.

Cập nhật 0.1.10 xóa endpoint/model đã lưu từ các bản cũ một lần, chuyển Chỉ Google. Ghép nối và key mã hóa vẫn giữ. Muốn dùng API, tự nhập endpoint/model và key cho endpoint đó rồi bấm Lưu; các giá trị mới không bị xóa ở lần mở sau.

## Chuột thật trên Windows

Chọn **Chuột thật (SendInput)** trong app, rồi bấm Bắt đầu. Đưa cửa sổ Brave và tab Kahoot đã ghép nối lên trước. App dùng chuột thật và bàn phím Windows. Tránh di chuột trong lúc app đang gửi. Nếu mất tiêu điểm hoặc vị trí nút đổi, app dừng thao tác cho câu đó. Chọn **Debugger** để dùng DevTools Protocol và **Playwright + snapshot** để mở Brave riêng.

## Câu hỏi có ảnh

Ảnh minh họa đi kèm câu đủ chữ được bỏ qua. Câu yêu cầu nhìn ảnh gửi ảnh công khai trên CDN của Kahoot sang Google Lens rồi tìm nội dung câu hỏi trong cùng phiên ảnh nếu chọn Google, hoặc tải ảnh và gửi đến model hỗ trợ ảnh nếu chọn API. Chế độ Cả hai chạy hai nguồn song song. Chưa có đáp án ảnh hợp lệ trước hạn thì bỏ qua câu. Video, âm thanh và lựa chọn chỉ có ảnh chưa được hỗ trợ.
