# Ba chế độ điều khiển và câu hỏi có ảnh

- Giữ Debugger và Playwright + snapshot. Thay lựa chọn Extension DOM bằng Chuột thật trên Windows. Chế độ này dùng SendInput trên tab Kahoot đã chọn, khi Brave và tab đó đang ở trước. Nếu vị trí hoặc tiêu điểm đổi, dừng thao tác và báo lỗi. Chỉ ghi đã gửi khi Kahoot xác nhận.
- Nếu câu đủ chữ, làm phần chữ dù có ảnh minh họa. Nếu cần nhìn ảnh câu hỏi, nguồn Google đưa ảnh vào Lens, sau đó gửi câu hỏi qua phiên ảnh có mã vsrid; nguồn API dùng model hỗ trợ ảnh. Khi dùng cả hai, mỗi nguồn có thể trả lời độc lập. Chờ theo giới hạn hiện tại, tối đa 15 giây khi thiếu đồng hồ. API có hạn 15 giây. Ảnh không xác định được hoặc kết quả mơ hồ thì bỏ qua câu. Video, âm thanh và các lựa chọn chỉ có ảnh nằm ngoài bản này.
- Dòng cuối prompt quy định định dạng. Chọn một trả về một nhãn, đúng/sai trả về một phán đoán, điền chữ trả về một đáp án ngắn, chọn nhiều trả về các nhãn hợp lệ, sắp xếp trả về hoán vị đầy đủ. Kiểm tra kết quả theo câu hiện tại ngay cả khi Google thêm nội dung.

## Kế hoạch kiểm thử

1. Xác minh đúng đích khi điều khiển chuột, các dạng nhập chữ/chọn/sắp xếp, và các trường hợp mất tiêu điểm, hết giờ hoặc không có xác nhận.
2. Dùng câu ảnh minh họa, câu nhận dạng tranh, trang Lens bị chặn và phản hồi API có ảnh để kiểm tra đường đi của ảnh và đáp án.
3. Chạy kiểm tra toàn repo, ghi lỗi tái hiện được vào spec rồi sửa và chạy lại. Kiểm tra Brave trên Windows và Google Lens thật riêng với các bài mô phỏng.

## Lỗi tái hiện và kiểm tra lại

- Playwright đôi lúc trả snapshot của dạng trước khi quét lúc khởi động chồng lên lần quét định kỳ. Chờ lần quét đang chạy kết thúc trước khi đọc câu của phiên mới.
- Khi một thẻ sắp xếp đổi chỗ, DOM có thể mất focus. Xác định lại đúng thẻ và kiểm tra số bước còn lại trước mỗi lần gửi ArrowUp. Đối chiếu thứ tự cuối cùng trước khi gửi.
- Cursor có thể chưa cập nhật ngay sau SendInput. Chờ ngắn để xác nhận vị trí thực và kiểm tra lại tọa độ qua sự kiện chuột trong tab trước khi bấm.
- Bản Windows cần adapter trong app.asar và thư mục extension cạnh exe. Kiểm tra cả hai vị trí trong ZIP.

### Tab Google mới chưa có URL

Ở chế độ SendInput, log có thể báo “Tab Google đã đóng” ngay sau “Đang tải Google”, dù ảnh chụp cho thấy câu và bốn lựa chọn đã được đọc. Tái hiện bằng tab nền tồn tại nhưng Brave chưa trả URL và bộ đọc Google chưa sẵn sàng.

- Giữ tab trong thời gian tải, chờ URL Google thật rồi mới thử bộ đọc. Không xem URL trống hoặc trang `about:blank` lúc tải là bằng chứng tab đã đóng.
- Chỉ báo “Tab đã đóng” khi Brave xác nhận không còn tab. Hủy tìm kiếm và dọn tab theo hạn câu như trước.
- Kiểm thử hồi quy dùng chế độ SendInput với tab tải chậm, rồi kiểm tra riêng trường hợp tab thật sự đóng.
