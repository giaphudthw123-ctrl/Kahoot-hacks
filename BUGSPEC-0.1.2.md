# Spec sửa lỗi 0.1.2 — nickname và câu hỏi hiển thị

Trạng thái: đã đủ rõ để triển khai hai lỗi chính theo xác nhận người dùng ngày 08/12/2026. Chưa nghiệm thu bản sửa; không gọi bản sửa là đạt cho tới khi có bằng chứng tương ứng.

## Bằng chứng từ sử dụng thật

- Người dùng nhập nickname ngắn “Hào Việt” trong app nhưng vẫn phải tự nhập trên Brave. Do đó không được quy mọi lỗi cho giới hạn độ dài.
- Khi bấm Bắt đầu, Brave đang ở trang nhập PIN. Ca tái hiện chính phải chạy trọn chuỗi PIN → nickname → lobby, không chỉ bắt đầu từ lobby hoặc ô nickname.
- Tab có lúc ở `kahoot.it/join`, hiện ô Biệt danh và nút “OK, đi!”.
- Tab `kahoot.it/gameblock` hiện đủ câu tiếng Anh cùng bốn lựa chọn, hoặc câu chữ đúng/sai có ảnh minh họa. App vẫn đứng chờ/nhường thao tác cho người dùng.
- Người dùng xác nhận khi câu tiếng Anh hiện đủ, app có thông báo “cần bạn tự trả lời”. Đây là ca phân loại nhường thao tác sai cần tái hiện; chưa có bằng chứng rằng nguyên nhân duy nhất là media.
- Thanh debugger của extension đã xuất hiện; có quyền debugger không đồng nghĩa bộ đọc đã lấy đúng dữ liệu.
- App có thể còn hiện “đã ở trong phòng” dựa trên trạng thái cũ. Phải kiểm tra trạng thái DOM hiện tại trước mỗi bước thay vì tin nhãn đã cache.

## Đã xác định trong code

- N01: `joinStep` gọi `pointFor` trên nút submit ngay cả trước khi nhập. Nút disabled bình thường ở ô trống làm bước đọc/fill lỗi trước khi gõ. Fixture cũ luôn bật nút nên không bắt được lỗi này.
- N02: Ô đầy maxlength có thể chặn Ctrl+A bằng keydown handler. Không được dựa duy nhất vào Ctrl+A để thay giá trị.
- N03: Lỗi join bị gộp thành “mất kết nối” hoặc page-unavailable, làm mất nguyên nhân và khiến người dùng không biết phải sửa gì.
- Q01: Quy tắc media quá rộng: chỉ thấy ảnh đã đánh dấu phải tự làm.
- Q02: Kiểm tra nickname/footer có thể kết luận lobby trước khi xét các nút câu hỏi. Phải ưu tiên đọc câu hỏi/nút hiện có.
- Q03: Selector thực tế có thể không trùng fixture. Chưa có DOM thật của câu trong ảnh; không được tuyên bố selector đã đúng chỉ từ screenshot.

## Quyết định người dùng đã chốt

- Không tự cắt tên. Tên vượt giới hạn: báo giới hạn thực tế và yêu cầu nhập lại trong app.
- Câu có đủ chữ và lựa chọn: tự giải phần chữ, bỏ qua ảnh minh họa.
- Chỉ nhường người dùng khi thiếu dữ liệu chữ, khảo sát/ý kiến hoặc câu yêu cầu nhìn/nghe media để trả lời.
- Bổ sung đọc trang đang render bằng Debugger/Inspector. View Source HTML ban đầu không phải nguồn bảo đảm có câu hỏi của trang React.
- Các chính sách mã cố định/reconnect/Google-only/quota từ 0.1.1 giữ nguyên.

## Hành vi cần đạt

### B-NICK — nhập và gửi tên

1. Bắt đầu được từ trang PIN hoặc từ trang đã nhập PIN và đang hỏi nickname. Nếu chỉ còn nickname, không yêu cầu nhập lại PIN.
2. Tìm đúng input hiện có, đọc maxlength/disabled/readOnly và giá trị hiện tại.
3. Tên hợp lệ: focus input, chọn toàn bộ bằng API selection của input, chèn text trusted qua debugger. Không cần nút submit bật để điền.
4. Đọc lại giá trị sau input event. Chỉ bấm gửi khi giá trị khớp và nút đã bật. Không coi việc gửi Input.insertText là đã nhập thành công.
5. Chỉ xác nhận vào phòng khi DOM chuyển sang lobby/question/waiting đã nhận diện; không chỉ dựa URL cũ hoặc footer.
6. Nếu quá giới hạn: báo rõ tối đa bao nhiêu ký tự và giữ nguyên tên trong app cho người dùng sửa; không tự rút gọn hoặc gửi tên khác.
7. Timeout/rejected/không ghi được input phải có thông báo riêng và vẫn giữ kết nối app–extension. Không bấm lại liên tục gây gửi trùng.

### B-READ — đọc bằng Inspector và xác minh dữ liệu

1. Khi câu hiện lên, đọc DOM render hiện tại của chính tab đã chọn, không lấy đáp án ẩn hoặc dữ liệu host.
2. Đường chính hoặc dự phòng qua Chrome Debugger/CDP đọc nội dung hiển thị; tránh phụ thuộc duy nhất một selector cũ. Dữ liệu cần có: câu hỏi, loại câu, lựa chọn với ID ổn định, thời gian nếu đọc được và ánh xạ tới đúng control.
3. Phần chữ đã đọc phải xuất hiện trong vùng chẩn đoán app: ít nhất câu hiện tại, số lựa chọn và nguồn đọc (content/inspector). Không hiển thị key/cookie/token/PIN.
4. Ảnh minh họa không tự làm câu bị nhường. Ảnh trong nội dung bắt buộc, lựa chọn chỉ có ảnh, hoặc câu tham chiếu rõ tới ảnh/video/âm thanh phải báo đúng lý do.
5. Nếu hai nguồn đọc mâu thuẫn hoặc chưa đủ chữ, không bấm theo dữ liệu cũ. Hiển thị chính xác thiếu câu hỏi, thiếu đáp án, media-required, hoặc không tìm được control.
6. Chuyển câu và reconnect phải vô hiệu hóa bản đọc cũ; không gửi lại câu đã trả lời.

## Tiêu chí nghiệm thu bổ sung

| ID | Kiểm tra |
|---|---|
| N-A1 | Input trống + submit disabled: tự điền được tên ngắn và gửi; không cần người dùng gõ tay. |
| N-A0 | Từ trang nhập PIN, nhập PIN hợp lệ → tự điền “Hào Việt” → gửi → xác nhận lobby; không cần gõ hoặc bấm trong Brave. |
| N-A2 | Bắt đầu trực tiếp tại bước nickname; PIN đã nhập không bị nhập lại. |
| N-A3 | Input đầy maxlength và chặn Ctrl+A vẫn thay được giá trị bằng trusted text input sau selection. |
| N-A4 | Tên quá dài báo đúng limit, không tự cắt/gửi và không báo mất kết nối. |
| N-A5 | Gửi bị từ chối không được log thành đã vào phòng; lỗi hiện rõ. |
| Q-A1 | Câu chữ trắc nghiệm đầy đủ như screenshot đọc đủ câu + bốn lựa chọn qua Inspector; có bằng chứng dữ liệu app nhận. |
| Q-A2 | Câu đúng/sai có ảnh minh họa vẫn giải phần chữ; câu phụ thuộc hình vẫn nhường và ghi lý do. |
| Q-A3 | Footer nickname luôn có mặt không che mất việc phát hiện câu hỏi. |
| Q-A4 | Thiếu selector chuyên biệt có fallback dựa DOM render/Inspector, hoặc báo cụ thể không đọc được; không giả vờ đã đọc. |
| Q-A5 | Chỉ bấm nút thuộc câu hiện tại, không lặp sau reconnect. |

### Bộ dữ liệu tái hiện bắt buộc

- Câu tiếng Anh: `1. She _____ to school every morning at 7 a.m.`; bốn lựa chọn `A. go`, `B. goes`, `C. is going`, `D. going`; có nền trang và footer nickname. Phải đọc đủ chữ, không phát sinh thông báo cần tự trả lời chỉ vì có ảnh/nền. Kiểm tra bộ đọc tách riêng khỏi việc Google có trả lời được hay không.
- Câu đúng/sai: `Khi một chất chỉ được tạo nên từ một loại nguyên tử duy nhất, nó được gọi là nguyên tố.`; lựa chọn `Đúng`, `Sai`; có ảnh minh họa. Phải đưa phần chữ tới bộ giải.
- Ca đối chứng cần media: câu yêu cầu xác định nội dung trong hình nhưng không có mô tả chữ tương đương. Phải nhường và ghi `media-required`, không tự suy đoán từ ảnh.

### Phân biệt trạng thái trên app

- Không đọc được DOM: hiển thị thiếu dữ liệu gì và nguồn đọc đã thử.
- Đã đọc đủ nhưng Google/API chưa có đáp án: hiển thị đang tìm đáp án; áp dụng chính sách hết giờ đã chốt, không đổi thành câu bắt buộc người dùng làm.
- Câu thực sự cần media hoặc thuộc loại chưa hỗ trợ: hiển thị lý do nhường cụ thể.
- Lỗi điền/gửi tên: giữ kết nối và hiển thị lỗi tham gia; không gọi là mất kết nối.

## Giới hạn bằng chứng

Fixture phải mô phỏng disabled button, input limit/keydown guard, footer luôn hiện và ảnh minh họa. Windows app/exe test vẫn bắt buộc. Những test đó không tự chứng minh DOM Kahoot thật đã được đọc; nghiệm thu live còn cần bản chẩn đoán DOM của tab thật hoặc một phòng thử được phép.

## B-GOOGLE — Google AI Overview

- Extension mở tab Google nền trên chính Brave; không cần API key cho nhánh này. Không dùng cổng debug mở ngoài máy.
- Query gồm câu hỏi, toàn bộ lựa chọn và yêu cầu trả ký tự cùng nội dung đáp án. Đây là yêu cầu tìm kiếm, không bảo đảm Google hiển thị AI Overview hoặc tuân thủ định dạng.
- Đọc khối tổng quan AI đang hiển thị dựa trên heading; không coi chữ trong ô tìm kiếm, header hay khối ẩn là bằng chứng đáp án.
- Đối chiếu ký tự/nội dung duy nhất với ID control. Hỗ trợ đáp án chỉ ghi nội dung (ví dụ “goes” với “B. goes”) hoặc đúng/sai rõ ràng; nhãn và nội dung mâu thuẫn, nhiều đáp án hay diễn đạt chưa chắc chắn đều là unknown.
- API/Google chạy song song khi API khả dụng; nguồn có đáp án hợp lệ trước được dùng. Không có AI Overview thì thử snippet rõ nghĩa như trước. Challenge/consent không được vượt qua tự động.
- Matcher Google hiện chỉ có câu một lựa chọn/đúng-sai. Chọn nhiều, nhập chữ, xếp thứ tự vẫn chờ API; hết giờ dùng chính sách dự phòng tương ứng. Không tuyên bố Google suy luận được tất cả các dạng.

## Bằng chứng triển khai cục bộ

- 49/49 unit/integration test đạt ở lần kiểm tra hiện tại.
- Browser test: 5 đạt, 2 skip (Windows-only và MV3 bị chính sách Cloud chặn).
- Có test đi qua worker thật + bridge WebSocket + content script thật + CDP Chromium thật: PIN → tự điền Hào Việt → gửi; bắt lỗi maxlength; bắt đầu ở bước nickname; nhận snapshot qua Inspector.
- Câu tiếng Anh/bốn lựa chọn, đúng/sai với ảnh minh họa, footer, selector title dự phòng và Google AI Overview đã kiểm tra trên DOM fixture. Chưa có xác nhận dịch vụ Kahoot/Google live hoặc Brave máy người dùng.
- Workflow Windows bổ sung cổng CDP/DOM trước desktop và packaged-exe tests. Kết quả Windows 0.1.2 cần ghi sau khi run hoàn tất.
