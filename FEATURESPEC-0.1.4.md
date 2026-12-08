# Spec tính năng 0.1.4 — nguồn đáp án và cửa sổ Google riêng

Trạng thái: đã chốt theo người dùng ngày 08/12/2026. Cửa sổ **thường riêng**, không ẩn danh; Chỉ API gặp lỗi thì báo và dừng. Không giả lập Ctrl+N vào cửa sổ đang dùng.

## Hành vi cần đạt

- UI có ba lựa chọn: Chỉ Google Search, Chỉ API key, Cả hai. Lưu qua lần mở lại app; chỉ đổi khi đã Dừng. Cấu hình cũ mặc định Cả hai.
- Chỉ Google không gọi API trong lúc chơi, kể cả có key đã lưu. Nút Kiểm tra API vẫn là thao tác kiểm tra riêng do người dùng chủ động bấm.
- Chỉ API cần key và API không bị tạm ngưng. Thiếu key/lỗi provider: báo rõ và dừng, không mở Google hoặc chọn ngẫu nhiên để thay cho lỗi provider.
- Cả hai giữ cuộc đua đáp án hợp lệ đầu tiên. Thiếu key hoặc API bị tạm ngưng thì Google vẫn tiếp tục như bản trước.
- Google mở cửa sổ Chrome/Brave **type normal, incognito false, focused false, state minimized**. Tab tìm kiếm active false thuộc đúng cửa sổ đó. Không chuyển tab/cửa sổ Kahoot bằng phím hay lệnh focus.
- Dùng lại một cửa sổ trong phiên, giữ một tab trống do app tạo để không phải bật cửa sổ mới mỗi câu. Tab câu hỏi được đóng sau khi xong/hủy. Dừng đóng các tab do app tạo; nếu người dùng tự thêm tab trong cửa sổ đó thì không đóng tab đó.
- Người dùng đóng cửa sổ tìm kiếm: tác vụ có thể trả unknown; lần tìm tiếp theo tạo lại cửa sổ riêng. Không tự dùng cửa sổ người dùng đang mở.
- Bắt đầu/Test API dùng cấu hình hiện đang chọn, không đòi Lưu riêng. Trạng thái nguồn phản ánh chế độ đã lưu và tình trạng API.
- Chuyển câu/Dừng hủy request; callback tạo cửa sổ trả về muộn vẫn phải dọn tab của app.
- Hạn chờ: theo đồng hồ phòng; không đọc được thì 15 giây. Không đổi vì chọn nguồn. Khi provider trả unknown mà không có lỗi, vẫn áp dụng dự phòng cũ.
- Thanh debugger do Brave quản lý giữ nguyên khi dùng CDP. Không dùng cờ hay can thiệp browser để vô hiệu thông báo bảo mật.

## Giới hạn

Cửa sổ có thể lóe thoáng hoặc hiện trên taskbar tùy Brave/OS. focused:false/minimized là yêu cầu qua browser API, chưa phải bằng chứng không bao giờ giành tiêu điểm trên máy người dùng. Không yêu cầu quyền ẩn danh vì tính năng đó đã được bỏ theo quyết định người dùng.

## Kiểm thử

- Mỗi mode chỉ gọi đúng nguồn; API-only thiếu key, blocked hoặc lỗi format/HTTP không mở Google và dừng.
- Worker API-only từ chối search RPC; không đụng browser windows.
- Window/tab API mock xác nhận ordinary/minimized/unfocused/inactive, reuse, race hủy sau tạo, không đóng tab Kahoot/user-added.
- UI chọn/lưu mode đúng; Windows native/packaged xác nhận mode được mã hóa và nạp lại qua process restart.
- DOM/CDP regression cũ vẫn phải đạt. API/window mock không thay nghiệm thu focus/minimize trên Brave thật. CI Windows UI/packaged vẫn bắt buộc trước Release.
