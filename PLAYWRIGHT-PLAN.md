# Plan thử Playwright + snapshot — 0.1.10

Mục tiêu: thử điều khiển cửa sổ Brave do app mở, không gắn chrome.debugger của extension vào tab. Không sửa cờ bảo mật hoặc vượt CAPTCHA. Brave có thể vẫn hiển thị thông báo tự động hóa riêng của trình duyệt.

1. Thêm chế độ thử riêng, mặc định vẫn Extension. Chỉ đổi khi đã Dừng; mở/đóng Brave riêng bằng nút trong app. Tìm Brave cài chuẩn trên Windows, báo rõ nếu không có. Không cài trình duyệt hoặc sao chép profile/cookie cá nhân.
2. Dùng Playwright mở cửa sổ có giao diện, phiên riêng tạm thời. Người dùng tự vào phòng. Chỉ tab kahoot.it do chế độ này sở hữu được điều khiển.
3. DOM adapter hiện có đọc câu/options/countdown; ariaSnapshot đọc cấu trúc accessibility để kiểm tra. Snapshot không thay thế xác minh ID/text/control trước click.
4. Theo yêu cầu bổ sung: đủ chọn một, đúng/sai, chọn nhiều, nhập chữ và xếp thứ tự bằng chữ; không giới hạn thử ở hai dạng. Mỗi dạng có test gửi và xác nhận riêng. Click bằng locator Playwright, kiểm tra câu chưa đổi, ID/text hiện tại, trạng thái đã gửi. Không dùng DOM click hoặc chrome.debugger; input phải được thử isTrusted.
5. Giữ controller, API 15 giây, Google/API song song và deadline hiện tại. Google đọc DOM AI Overview qua reader/matcher sẵn có, đóng tab tìm kiếm sau đọc/hủy. Phiên thử tạm thời không dùng history/profile Brave thường. CAPTCHA/consent trả blocked, không vượt chặn.
6. Stop/manual/tab đổi/câu đổi phải hủy candidate cũ. Không gửi lặp một câu. Đóng cửa sổ thử ngắt riêng chế độ này; Extension không tự chuyển phiên.
7. Kiểm thử thực bằng Chromium + DOM fixture: snapshot, reordered choices, trusted click, manual answer, stale question, Stop, unsupported/blocked. Kiểm thử Windows gồm runtime dependency trong exe. Chưa có phòng thật được chủ phòng cung cấp thì không tuyên bố nghiệm thu live Kahoot/Brave.

Tiêu chí phát hành: source + unit + browser fixture + Windows native + packaged đạt; chế độ thử được ghi rõ phạm vi/giới hạn, không thay mặc định.

Bổ sung sửa theo ảnh người dùng: reset endpoint/model cũ một lần ở 0.1.10 (không chỉ bỏ default). Chuyển Chỉ Google trong lần reset để vẫn Bắt đầu được; giữ token/key mã hóa, giá trị nhập/lưu mới không bị reset tiếp. Có nghiệm thu vault cũ trên Windows và restart sau lưu mới.

Ô Endpoint/Model trống có placeholder mờ “Nhập endpoint API của bạn” / “Nhập tên model”; không phải default value và không dùng nội dung placeholder cho request.
