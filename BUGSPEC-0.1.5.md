# Spec sửa lỗi 0.1.5 — bỏ cửa sổ riêng, giữ bằng chứng lần trả lời

Ngày 09/12/2026. Người dùng thấy cửa sổ mới bật lên với about:blank và tab Google, đồng thời có câu bị chọn sai. Người dùng cho phép quay về tab trong cửa sổ Brave đang mở.

## Kết luận xác định được

- about:blank là tab neo do app 0.1.4 tạo, không phải lỗi của Brave. Mock focused:false/minimized không chứng minh cửa sổ không bật lên trên Windows thật. Bỏ cơ chế này.
- Ảnh câu 8 hiện đủ chữ và lựa chọn; câu đúng là B. am, going. Ảnh không chứa đáp án Google đã đọc hoặc log lựa chọn gửi, nên chưa xác định được lựa chọn sai do Google, ánh xạ, fallback ngẫu nhiên hay gián đoạn.
- Màn kết quả xóa reading hiện tại và log ready/reconnect có thể che mất trạng thái đang xử lý. Cần giữ bản ghi cuối để phân biệt các nguyên nhân.

## Yêu cầu

1. Tìm windowId từ chính tab Kahoot đã chọn qua tabs.get, xác minh vẫn thuộc https://kahoot.it. Không dựa cửa sổ last-focused.
2. Tạo đúng một tab tìm kiếm cho mỗi job bằng tabs.create({windowId,openerTabId:kahootTabId,active:false,url:googleSearchURL}). Không gọi windows.create, không tạo about:blank, không gọi lệnh focus/active:true.
3. Kết thúc/hủy/Dừng chỉ đóng tab do job/app tạo, kể cả callback tạo tab về muộn. Không đóng Kahoot hoặc tab người dùng.
4. Giữ ba chế độ nguồn và chính sách lỗi của 0.1.4. Hạn chờ theo phòng; chưa có đồng hồ thì 15 giây, vẫn xác minh câu còn mở trước khi gửi.
5. LastAttempt giữ câu, lựa chọn, source Google/API/random, đáp án yêu cầu gửi, target, trạng thái xác nhận và lý do hủy/ngẫu nhiên. Dữ liệu này ở bộ nhớ, không lưu cùng vault/key và không mất ngay khi sang màn kết quả.
6. Trạng thái Google phân biệt loading/no-overview/ambiguous/matched/blocked/closed. Đoạn AI đã đọc giới hạn 800 ký tự, hiển thị text thuần. Không coi mở tab là đã tìm được đáp án.
7. Join-ready không ghi đè thông báo xử lý khi đã có reading. Mất kết nối/tải lại tab ghi rõ lần xử lý bị gián đoạn. Không đổi chính sách chống gửi lại câu cũ sau nối lại trong bản này.
8. Đã gửi không đồng nghĩa đúng. UI phải ghi chưa xác minh đúng/sai; khi hết hạn không có đáp án hợp lệ, ghi nguồn Ngẫu nhiên.

## Kiểm thử và giới hạn

- Tab mock xác minh đúng window/opener/active:false, không cửa sổ hoặc blank; callback muộn/abort dọn đúng tab.
- Worker + bridge + content script + CDP fixture: AI A bấm A ở câu nhạc, AI B bấm B cho đúng câu 8, không mở cửa sổ. Đây không phải bằng chứng Google thật sẽ trả B kịp hạn.
- Controller/UI giữ bản ghi sau waiting/Stop và nhận diện gián đoạn, ambiguity.
- Windows native và exe đóng gói phải đạt trước release. Chưa nghiệm thu trên Brave/Kahoot/Google thật; không tuyên bố nguyên nhân duy nhất của việc chọn sai đã được sửa.
