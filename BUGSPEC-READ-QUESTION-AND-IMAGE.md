# Sửa đọc câu hỏi trong Debugger và SendInput, đọc ảnh trong Playwright

## Hiện tượng

| Chế độ | Báo cáo | Điều đã xác minh |
| --- | --- | --- |
| Debugger | Có lượt app không lấy được câu hỏi đang hiện trên tab Brave. | Cần tái hiện để biết lỗi ở bước chọn tab, đọc DOM, đối chiếu CDP hay chuyển dữ liệu về app. |
| Chuột thật (SendInput) | Có lượt app không lấy được câu hỏi. Có lượt Google vừa mở đã đóng. | Ảnh câu graffiti cho thấy app đã đọc đủ câu hỏi và bốn lựa chọn trong một lượt. Lỗi tab Google chưa có URL là một trường hợp riêng, đã có bản sửa và kiểm thử mô phỏng ở 0.2.1. |
| Playwright + snapshot | Đọc được câu “Bức họa huyền thoại này có tên là gì?” nhưng dừng ở `media-required`. | Màn chơi có ảnh và ô nhập chữ. App ghi 0 lựa chọn và chưa chuyển ảnh sang Lens. Zero lựa chọn là hợp lệ với dạng điền chữ. |

## Yêu cầu

### Debugger và SendInput nhận câu hỏi

- Khi app đã kết nối với đúng tab người chơi, bấm **Bắt đầu** giữa câu hoặc ở phòng chờ đều phải đọc được câu đang mở khi dữ liệu hiển thị đủ. App ghi câu hỏi, dạng câu, các lựa chọn nếu có và thời gian còn lại nếu trang hiển thị.
- Khi giao diện tạm trống lúc chuyển câu hoặc khi Brave đang nạp lại tab, kiểm tra lại theo cơ chế quét hiện có. Chỉ bắt đầu tìm khi dữ liệu thuộc đúng tab, đúng phiên và đúng câu. Sau khi kết nối lại, không gửi lại câu đã được xác nhận.
- Debugger đối chiếu snapshot với DOM hiện tại trước khi gửi. SendInput đọc qua extension và chỉ cần tab trước mặt ở bước di chuột hoặc gõ. Việc đọc câu hỏi và chờ Google không phụ thuộc vị trí chuột.
- Log phân biệt các bước **Chờ tab Kahoot**, **Đã đọc câu hỏi**, **Đang tải Google**, **Đã có đáp án** và **Chưa gửi được**. Khi tab Google tạm thời chưa có URL, vẫn chờ trong hạn câu. Chỉ ghi tab đã đóng khi trình duyệt xác nhận.

### Playwright xử lý câu cần nhìn ảnh

- Đọc ảnh hiển thị trong vùng nội dung câu hỏi. Hỗ trợ ảnh thường mang selector `media-container__media-image` và ảnh hiển thị qua `question-image-with-effect` khi nguồn ảnh đã thực sự hiện. Đây là hai cấu trúc quan sát được trong mã trình điều khiển công khai của Kahoot. Chỉ dùng URL ảnh thuộc nguồn Kahoot được hỗ trợ. Các bản sao cùng URL được tính là một ảnh.
- Nếu câu cần ảnh nhưng ảnh chưa tải, ghi **Đang chờ ảnh câu hỏi** và đọc lại trong hạn câu. Nếu câu đủ nghĩa bằng chữ, chẳng hạn câu về thành phố gắn với graffiti, tiếp tục tìm bằng chữ dù có ảnh minh họa.
- Với Google, gắn ảnh vào Lens trước. Khi có phiên ảnh, gửi nguyên câu hỏi và lựa chọn qua cùng mã `vsrid`. Đọc kết quả của lượt có cả ảnh và câu hỏi rồi kiểm tra theo dạng trả lời. Với API, dùng luồng model hỗ trợ ảnh đã có.
- Với câu điền chữ về tranh Mona Lisa, chấp nhận một tên chính là `Mona Lisa`. Chỉ báo đã gửi sau khi Kahoot xác nhận. Khi ảnh không đọc được, Lens yêu cầu xác minh hoặc không có đáp án hợp lệ trước hạn, ghi đúng lý do và chuyển sang câu kế tiếp. Giữ mốc 15 giây khi không đọc được đồng hồ.

## Tiêu chí nghiệm thu

| Ca kiểm thử | Kết quả cần có |
| --- | --- |
| Bắt đầu giữa câu trắc nghiệm trong Debugger và SendInput | Cả hai hiển thị cùng câu và đủ bốn lựa chọn trước khi mở Google. |
| Chuyển câu hoặc tải lại tab đã chọn | Quét được câu mới sau khi tab sẵn sàng. Bỏ snapshot cũ và không gửi trùng. |
| Tab Google nền chưa có URL hoặc còn `about:blank` | Tab được giữ để tải. Tab thật sự đóng mới có log tương ứng. |
| Câu graffiti kèm ảnh minh họa | Tra theo chữ và có thể khớp lựa chọn **Thành phố New York**. |
| Câu Mona Lisa ở Playwright, ảnh dùng đúng selector thật hoặc tải muộn | App nhận dạng câu điền chữ, giữ `vsrid` khi gửi prompt và điền đúng `Mona Lisa` nếu nguồn trả đáp án hợp lệ. |
| Ảnh bị chặn, nhiều ảnh khác nhau không xác định được, hoặc hết giờ | Ghi đúng trạng thái, bỏ qua câu và không gửi đáp án muộn. |

## Kế hoạch triển khai

1. Thu trạng thái của từng lớp từ tab Brave tới app cho hai chế độ bị mất câu. Tái hiện với tình huống vào giữa câu, chuyển câu và tải lại tab. Sửa điểm dữ liệu bị rơi sau khi xác định được.
2. Viết kiểm thử ảnh với selector thật của Kahoot trước khi sửa adapter. Dùng cùng bộ đọc cho cả ba chế độ. Kiểm tra riêng luồng Lens hai bước và xác nhận ô nhập.
3. Chạy kiểm thử hồi quy, sau đó thử ba chế độ trên Brave Windows trong phòng do người dùng host. Ghi lại kết quả riêng cho đọc câu, tìm đáp án và gửi đáp án.

Bằng chứng tham chiếu gồm ảnh người dùng gửi và [mã trình điều khiển công khai của Kahoot](https://assets-cdn.kahoot.it/controller/v2/assets/controller-BA5Rdnii.js).

## Kết quả tái hiện

- Với Debugger, khi DOM tạm trống lúc React cập nhật, extension báo phase `unknown`. App hủy lượt, nhưng khi DOM hiện lại extension vẫn giữ fingerprint cũ nên không gửi lại snapshot. Ca kiểm thử tái hiện lỗi trước khi sửa và chạy lại cùng luồng trong SendInput.
- Trong Playwright, mẫu câu Mona Lisa dùng `img[role="button"][data-functional-selector="media-container__media-image"]`, khác với nút có thẻ ảnh bên trong mà bộ đọc cũ tìm. Kiểm thử dùng ảnh tải muộn, rồi xác nhận Lens nhận URL, giữ mã phiên ảnh, trả tên tranh và gửi đúng vào ô chữ.
- Phòng thử live của quiz mặc định tắt **Show questions on devices**. Host thấy mệnh đề, còn người chơi chỉ thấy biểu tượng, nên app cần hiển thị nguyên nhân thiếu chữ và đợi câu có dữ liệu hiển thị.
