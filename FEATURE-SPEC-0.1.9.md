# Spec 0.1.9 — Dọn tìm kiếm mới, phím tắt trong app và API tự nhập

Đã chốt theo phản hồi người dùng ngày 10/12/2026.

## Cấu hình API

- Endpoint và Model trống khi chưa có cấu hình đã lưu; placeholder trống, bỏ preset HMS. Cấu hình đã lưu được giữ, không tự ghi đè bằng nhà cung cấp cụ thể.
- Chỉ nút Lưu cấu hình ghi endpoint/model/key/chế độ. Bắt đầu và Kiểm tra API không tự lưu; nếu form khác cấu hình đã lưu, yêu cầu bấm Lưu trước. Google không cần endpoint/model/key.
- Hỗ trợ OpenAI-compatible chat/completions + Bearer; không cam kết mọi chuẩn API. Giữ API tối đa 15 giây.

## Phòng đang mở

- Bỏ hai ô nhập PIN và Nickname khỏi app. Người dùng tự vào phòng Kahoot trên Brave.
- Bắt đầu chỉ dùng tab đã trong lobby/question/waiting/intro. Nếu chưa vào phòng, báo để người dùng vào phòng; không tự nhập hoặc gửi PIN/nickname dù caller cung cấp.

## Phím tắt

- Phím tắt Bật/Dừng chỉ khi cửa sổ app được chọn. Không đăng ký phím toàn hệ thống, không điều khiển khi Brave đang được chọn.
- Nhãn và nút Sửa cạnh Bắt đầu. Hộp thoại có ô bắt phím chính, tick Ctrl/Alt/Shift, xem trước, Lưu/Hủy/Xóa. Mặc định chưa đặt.
- Phím chữ/số/mũi tên/Space/Enter cần modifier; F1–F12 có thể dùng độc lập. Không dùng Escape hoặc phím modifier riêng làm phím chính. Không nhận repeat, composition, Meta hoặc modifier thừa.
- Escape/Hủy không đổi cấu hình. Trong hộp thoại hoặc khi đang gõ input/select/contenteditable không Bật/Dừng. Phím đã lưu đi qua cùng form Start/Stop, kiểm tra kết nối/cấu hình và busy guard.
- Lưu hotkey.json riêng, chỉ chứa tổ hợp phím, không key API; giữ qua restart. Không kiểm tra trùng phím toàn OS vì không đăng ký phím toàn hệ thống.

## Lịch sử

- Chỉ tự dọn các tìm kiếm mới do app tạo. Không quét/xóa lịch sử cũ, không thêm nút dọn cũ.
- Đọc được kết quả Google thì xóa history URL của lần tìm đó rồi đóng tab ngay; không đợi hết câu. Hết hạn/hủy/Dừng cũng đi qua cleanup.
- URL tìm mới có mã ngẫu nhiên riêng kahoot_assistant để deleteUrl không xóa lần tìm thủ công cùng câu. Chỉ dọn URL gốc đã tạo và URL hiện tại cùng mã, đúng Google Search. Không deleteAll/deleteRange/search lịch sử.
- Cần quyền history. Lỗi xóa báo lên app; vẫn đóng tab do app tạo. Không đóng tab Kahoot hoặc tab người dùng khác.
- Phạm vi là history cục bộ Brave, không Google My Activity. Crash/reload extension đột ngột hoặc Google loại bỏ mã URL có thể để lại mục/tab cần dọn tay; không cam kết dọn được khi tiến trình bị kết thúc cưỡng bức.

## Nghiệm thu

- 87 unit/integration tests, gồm modifier/repeat, từ chối auto-join, history URL riêng/redirect/error và cleanup race hiện có.
- UI profile mới trống, không preset/PIN/nickname; draft Test API không lưu/gửi; modal Save/Cancel và Ctrl+K Bật/Dừng.
- Browser/CDP fixture: nhận đáp án, bấm đúng control, deleteUrl đúng các tab app tạo.
- Windows native/packaged bắt buộc kiểm tra lưu thủ công và hotkey qua restart trước phát hành. Không coi fixture là nghiệm thu live Brave history/Google/Kahoot.
