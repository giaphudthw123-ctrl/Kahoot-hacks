# Kahoot Assistant 0.1.6 — sửa nhận đáp án Google AI Overview

Đã tái hiện hai lỗi đúng dữ liệu người dùng gửi: bản cũ trả unknown cho “C. is running” khi có lựa chọn “running”, và không nhận “✅ D. is, cleaning” khi thiếu dòng “Đáp án đúng là…”. Bản sửa nhận C/D tương ứng và trả đáp án ngay khi khớp.

- Ưu tiên cụm trả lời hoàn chỉnh dài nhất; nhãn rõ ràng phân biệt được các lựa chọn trùng chữ sau normalize. Vẫn từ chối nhãn/text mâu thuẫn hoặc nhiều đáp án.
- Kiểm tra app/extension/content script cùng phiên bản, yêu cầu reload khi cần. Google reader có version và được yêu cầu inject nếu receiver chưa sẵn sàng.
- Giữ Google ở tab nền cùng cửa sổ Kahoot, ba nguồn đáp án, LastAttempt và deadline hiện tại.

## Cập nhật bắt buộc

Tải `Kahoot-Assistant-0.1.6-Windows-x64.zip`, giải nén toàn bộ. Thoát app cũ từ menu khay, nạp **extension đi kèm 0.1.6**, mở exe mới và **tải lại tab Kahoot**. App/popup cần cùng 0.1.6. Không đồng bộ phiên bản sẽ báo lỗi trước khi chơi.

## Bằng chứng và giới hạn

75 unit/integration tests đạt. Browser fixture chạy reader → worker/bridge → trusted CDP bấm đúng C/D cho câu 14/16. Workflow Windows bắt buộc qua DOM/CDP, UI native và exe đóng gói trước release.

Đây là lỗi matcher xác định được từ input trong ảnh, chưa phải xác nhận toàn bộ Google/Kahoot live. AI Overview có thể đổi DOM hoặc không có đáp án; app vẫn giữ thông báo/diagnostic và chính sách dự phòng. Xem BUGSPEC-0.1.6.md, VERIFICATION.md.
