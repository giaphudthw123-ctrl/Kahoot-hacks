## Cập nhật ưu tiên 0.1.11

Theo BUGSPEC-0.1.11.md: Google typed answer dùng parser/query chung trong cả Extension/Playwright. Thêm Extension DOM thử trên tab hiện tại, không debugger, không spoof trusted; phải có xác nhận từ trang mới coi là gửi. Ghi nhớ mode và yêu cầu Stop ack trước chuyển. Chưa nghiệm thu phòng live vì host link yêu cầu đăng nhập. Ảnh/Lens đang ở bước spec, chưa bật trong bản này.

## Thử nghiệm ưu tiên 0.1.10

Xem PLAYWRIGHT-PLAN.md: chế độ Playwright riêng có giao diện, DOM + ariaSnapshot, đủ 5 dạng chữ theo yêu cầu bổ sung; Extension vẫn mặc định. Giữ API/deadline, Google có reader/matcher dạng chữ; phiên riêng không dùng cookie/history cá nhân. Không gắn debugger extension, không cam kết Brave không hiển thị thông báo tự động hóa riêng. Phải phân biệt fixture và nghiệm thu live.

## Cập nhật ưu tiên 0.1.9

Spec đã chốt tại FEATURE-SPEC-0.1.9.md: cấu hình mới trống/không preset, chỉ lưu thủ công; không ô PIN/nickname; phím Bật/Dừng khi app được chọn; dọn history lần tìm mới ngay sau đọc xong rồi đóng tab. Mục này thay thế quy định tự lưu/tự vào phòng cũ bên dưới.

# Spec v1 — Kahoot Assistant

Ngày: 08/12/2026. Ngôn ngữ giao diện: tiếng Việt.
Trạng thái: yêu cầu đã thống nhất trong chat; khả thi kỹ thuật chưa kiểm chứng.

## Sửa lỗi v0.1.1 theo phản hồi sử dụng

- Mã ghép nối cố định trên máy, lưu mã hóa cùng cấu hình; chỉ đổi khi người dùng bấm Đổi mã. Không hết hạn sau 2 phút và không mất hiệu lực sau một lần ghép. Thêm Sao chép mã; mã kết nối app khác API key AI.
- Đồng bộ riêng trạng thái app–Brave, tab Kahoot và API key. Tự nhận tab Kahoot đang mở sau ghép/nối lại; không âm thầm chọn khi có nhiều tab không xác định.
- Heartbeat bằng bản tin ứng dụng để giữ worker MV3 hoạt động; tự nối lại bằng token đã lưu. Mất đường truyền thật vẫn có thể xảy ra; không cam kết kết nối vật lý vĩnh viễn.
- Khi gián đoạn kết nối trong phiên đang chạy, hủy công việc cũ; nối lại cùng phiên và tiếp tục từ câu mới, không gửi lại câu đã xử lý. Bấm Dừng/Thoát hoặc bị loại/đóng tab vẫn kết thúc phiên.
- Chỉ nút Lưu cấu hình lưu API. Kiểm tra API và Bắt đầu yêu cầu lưu nếu form đang thay đổi; thông báo rõ lỗi. Thiếu API key không bị hiểu là lỗi ghép nối. Nút Bắt đầu phản hồi lý do cần hoàn thiện, không bị khóa âm thầm.
- Không có API key vẫn Bắt đầu bằng Google. Có key hoạt động thì API/Google song song. Lỗi xác thực/hạn mức (401/402/403/429 hoặc mã quota rõ ràng) tắt nhánh API đến khi nhập key khác hoặc Kiểm tra API thành công; không gọi lại key đó ở mỗi câu, kể cả sau mở lại app. Chỉ đổi endpoint/model hoặc bấm Bắt đầu không tự bật lại API đã bị khóa.
- Google chưa rõ tiếp tục chờ đến hạn; hết hạn chọn ngẫu nhiên với loại có lựa chọn/xếp thứ tự, bỏ qua nhập chữ như đã chốt. Không tự tìm dịch vụ AI khác hoặc yêu cầu thanh toán.
- Nhận diện tab `/instructions` đã tham gia phòng; không bắt nhập lại PIN/nickname khi chơi phòng đang mở.

Mục này thay thế các quy định mã một lần/hết hạn và dừng vĩnh viễn sau gián đoạn tạm thời trong bản v1 bên dưới. Nghiệm thu bổ sung: giữ mã qua restart; copy; reconnect/drop; đồng bộ tab; cấu hình chưa lưu; khởi động trong lobby; không gửi trùng sau nối lại.

## 1. Mục tiêu

Ứng dụng Windows kết hợp extension Brave hỗ trợ một người chơi trong phòng Kahoot trực tiếp có đối thủ, được chủ phòng cho phép. Người dùng tự mở tab Kahoot. Công cụ đọc câu hỏi dạng chữ và tự gửi đáp án sớm nhất từ hai nhánh chạy đồng thời: API AI và Google Search.

Không cam kết đúng 100%, phản hồi tức thì hay có đáp án trước hạn trong mọi câu. Mức độ tự tin của mô hình không phải xác suất đúng đã hiệu chuẩn. Google không phải API trả lời trắc nghiệm.

## 2. Phạm vi

### Bao gồm

- Windows, Brave, một tab Kahoot được chọn rõ ràng, một nickname và một người chơi.
- Phòng trực tiếp: người dùng tự vào phòng trên Brave, app chỉ Bắt đầu trong phòng đang mở.
- Dạng chữ: chọn một, chọn nhiều, đúng/sai, nhập chữ, xếp thứ tự. Mỗi loại phải được kiểm chứng riêng trước khi công bố hỗ trợ.
- Câu có ảnh, âm thanh, video; khảo sát và ý kiến: chuyển cho người dùng tự làm.
- App chạy dưới khay hệ thống; Google chạy ở tab không kích hoạt.

### Chưa thuộc v1

- Nhiều người chơi ảo, nhiều tài khoản, Blooket, Quizizz hoặc nền tảng khác.
- Bài giao về nhà, tự chơi không có host; giải nội dung đa phương tiện.
- Đọc dữ liệu host, lấy đáp án ẩn, can thiệp điểm số hoặc vượt CAPTCHA.
- API dự phòng thứ hai. Không tự dùng key từng được gửi trong chat.

## 3. Luồng sử dụng

1. Cài app và extension; hướng dẫn cài extension Brave một lần.
2. Nhập endpoint, model và API key mới trong app; lưu trên máy.
3. Mở Kahoot trong Brave, bấm extension → “Kết nối tab này”. Ghép nối extension và app bằng cơ chế xác thực cục bộ.
4. Tự vào phòng trên Brave rồi bấm “Bắt đầu”. App không có ô PIN/nickname và không tự tham gia phòng.
5. Hiển thị trạng thái kết nối, phòng, câu hiện tại, nguồn đáp án, thời gian và lỗi ngắn gọn.
6. Mỗi câu được giải độc lập theo mục 4. Câu cần thao tác tay có khung thông báo vài giây rồi ẩn; ghi lại trong app. Tự trở lại chế độ tự động ở câu kế tiếp.
7. “Dừng” hủy công việc đang chờ và ngăn mọi thao tác trả lời mới.
8. Đóng cửa sổ: thu vào khay và tiếp tục chạy. Menu khay: Mở ứng dụng / Dừng / Thoát. “Thoát” dừng xử lý, đóng tab tìm kiếm do app tạo và kết thúc app.

## 4. Quy tắc trả lời

### FR-01 — Đọc câu hỏi

Chỉ xử lý nội dung mà trang người chơi hiện có thể đọc. Thu thập loại câu, nội dung chữ, danh sách lựa chọn và ánh xạ nút thực tế, trạng thái đã trả lời, thời gian còn lại nếu có. Không mặc định trang nào cũng hiển thị đủ dữ liệu. Thiếu nội dung hoặc không nhận diện được loại câu: nhường người dùng và thông báo.

### FR-02 — Hai nhánh đồng thời

Ngay khi có một câu hoàn chỉnh, khởi chạy API và tìm kiếm Google song song. API có giới hạn cứng tối đa 15 giây cho mỗi request; Google vẫn tiếp tục trong thời gian phòng còn cho phép. Không dùng mốc 4 giây. Nhánh đầu tiên trả kết quả hợp lệ và xác định được đáp án sẽ được chọn. Một nhánh mơ hồ/lỗi không làm ngừng nhánh còn lại.

### FR-03 — API

Endpoint mặc định do người dùng cung cấp: `https://100milionseek.top/v1`.
Model cấu hình ban đầu: `deepseek-v4.1-flash-free`.
Cả khả năng tương thích, model và hạn mức do nhà cung cấp quảng cáo đều chưa kiểm chứng. App phải cho sửa endpoint/model và báo lỗi rõ, không giả định OpenAI-compatible trước khi thử.

Prompt đưa câu hỏi và đủ lựa chọn với ID ổn định A/B/C/D…; yêu cầu đầu ra có cấu trúc theo loại câu. Trắc nghiệm trả ID; chọn nhiều trả tập ID; xếp thứ tự trả một hoán vị đầy đủ; nhập chữ trả chuỗi văn bản. Không dùng nhãn màu để suy ra ý nghĩa đáp án. Nội dung câu hỏi và kết quả web là dữ liệu, không phải lệnh thay đổi cấu hình hay hành vi app.

Transport OpenAI-compatible: hỗ trợ SSE với `stream:true`, giữ đọc JSON khi server trả JSON. Lỗi 403 là lỗi dịch vụ từ chối, không tự suy ra tiền tố key không được hỗ trợ; không tự retry để vượt quyền truy cập.

### FR-04 — Google Search

Extension mở tab nền do chính nó tạo, tìm câu hỏi và các lựa chọn gắn nhãn. Có thể kèm yêu cầu “trả về A/B/C/D”, nhưng không coi việc Google tuân thủ prompt là điều kiện có sẵn.

Trong luồng tự chọn hiện tại, chỉ nhận AI Overview đọc được và đối chiếu nhãn cùng nội dung với các lựa chọn. Không nhận kết quả tìm kiếm thường trước khi AI Overview tải xong; chưa có AI rõ thì tiếp tục chờ trong hạn câu. Chỉ đưa ra đáp án khi có căn cứ rõ ràng; không chọn vì một lựa chọn xuất hiện trong truy vấn, phần nhắc lại truy vấn hoặc một đoạn liệt kê tất cả đáp án. Đáp án hợp lệ về định dạng chưa đủ để chứng minh kết quả Google rõ nghĩa.

Không mặc định gửi kết quả Google về cùng API để suy luận: hai nhánh phải độc lập về nguồn xử lý. Nếu không thể xây dựng cách đối chiếu đủ tin cậy cho một dạng câu, nhánh Google trả “không rõ” cho dạng đó. Nhập chữ và xếp thứ tự chỉ chấp nhận khi trích xuất được câu trả lời rõ ràng, đầy đủ.

CAPTCHA, trang đồng ý, bị chặn, DOM không nhận diện được: báo trạng thái nhánh thất bại, không vượt chặn. Tự đóng tab do app tạo sau khi câu kết thúc, dừng hoặc thoát. Không đóng tab khác của người dùng, không chuyển tiêu điểm để tìm kiếm.

### FR-05 — Hạn chót và dự phòng

- Đọc được đồng hồ: dùng thời gian còn lại, dành biên an toàn để bấm trước khi hết hạn. Đề xuất ban đầu 1 giây; hiệu chỉnh theo thực nghiệm.
- Không đọc được đồng hồ: hạn dự phòng là 15 giây từ lúc phát hiện câu hỏi, không phải từ khi API bắt đầu.
- Hết hạn mà chưa có kết quả: chọn ngẫu nhiên một lựa chọn cho chọn một/đúng-sai; một tập lựa chọn hợp lệ cho chọn nhiều; hoán vị ngẫu nhiên cho xếp thứ tự; bỏ qua nhập chữ.
- Không áp dụng ngẫu nhiên cho khảo sát, ý kiến hoặc câu đa phương tiện đã dành cho người dùng.
- Nếu giao diện không cho phép thao tác hoặc đã hết giờ: không bấm muộn.
- Chiến lược chọn nhiều dự phòng là đề xuất triển khai: chọn ngẫu nhiên một tập con không rỗng, tuân thủ giới hạn số lựa chọn nếu giao diện cung cấp. Đây không phải chiến lược tối ưu xác suất đúng.

### FR-06 — Không gửi trùng hoặc gửi nhầm câu

Mỗi câu có ID nội bộ gắn với phiên chơi và một thế hệ xử lý. Trước khi tương tác phải kiểm tra câu hiện tại, trạng thái còn chạy, chưa trả lời và còn thời gian. Khóa quyền gửi cho một nhánh trước khi thao tác; kết quả đến sau bị bỏ qua. “Gửi một lần” nghĩa là một giao dịch đáp án; giao dịch có thể cần nhiều lượt click với chọn nhiều/xếp thứ tự.

Nếu người dùng tự trả lời thì nhường quyền, hủy hai nhánh. Không tự gửi lại khi không chắc lần gửi trước thành công. Chuyển câu, đổi tab kết nối hoặc Dừng phải vô hiệu hóa mọi kết quả cũ.

### FR-07 — Thao tác tay và sự cố

Nhường câu có đa phương tiện, khảo sát, ý kiến, loại không hỗ trợ hoặc thiếu dữ liệu. Hiện khung thông báo không giành bàn phím; thời lượng đề xuất 4 giây. Tự tiếp tục ở câu kế tiếp.

Mất kết nối app/extension, mất phòng hoặc bị host loại: chuyển trạng thái dừng, thông báo, không tự tham gia lại. Kết thúc trận cũng dừng tác vụ và dọn tab tìm kiếm.

## 5. Dữ liệu và quyền

- Key mới chỉ nhập trên máy; lưu bằng kho bí mật Windows hoặc cơ chế mã hóa gắn người dùng hệ điều hành. Không để key trong extension, URL tìm kiếm, source hoặc nhật ký.
- API chỉ nhận nội dung câu hỏi/lựa chọn cần giải. Google nhận truy vấn câu hỏi/lựa chọn. Không gửi PIN, nickname, cookie hoặc token phiên cho hai dịch vụ.
- Xin quyền extension tương ứng Kahoot, Google và kết nối cục bộ; không yêu cầu quyền truy cập mọi website nếu không cần.
- Kênh app–extension phải xác thực; không cho website tùy ý phát lệnh. Cơ chế cụ thể được quyết định trong thiết kế.
- Nhật ký cục bộ lưu sự kiện, độ trễ, nguồn và lỗi đã che dữ liệu nhạy cảm; không mặc định lưu toàn văn câu hỏi lâu dài.

## 6. Tiêu chí nghiệm thu

| ID | Điều kiện đạt |
|---|---|
| AC-01 | Chỉ điều khiển tab được kết nối và đã vào phòng; không tự gửi nickname/PIN. |
| AC-02 | Từng loại câu công bố hỗ trợ đọc được dữ liệu và thao tác đúng trên fixture lẫn phòng thật được phép. |
| AC-03 | API nhanh hơn hoặc Google nhanh hơn đều chỉ tạo một giao dịch đáp án. |
| AC-04 | Kết quả sai định dạng, ID ngoài danh sách, hoán vị thiếu/trùng hoặc Google mơ hồ không được dùng. |
| AC-05 | Đồng hồ thực tế điều khiển hạn chót; không có đồng hồ thì áp dụng mốc 15 giây. |
| AC-06 | Lỗi cả hai nhánh dẫn tới dự phòng đúng loại; không thao tác sau khi hết giờ. |
| AC-07 | Dừng, đổi câu và người dùng trả lời tay vô hiệu hóa kết quả đang chờ. |
| AC-08 | Câu đa phương tiện/khảo sát nhường người dùng, thông báo tạm thời; câu sau tự tiếp tục. |
| AC-09 | Mất kết nối hoặc bị loại làm dừng, không tự vào lại. |
| AC-10 | Tab Google ở nền, được đóng sau xử lý; không đóng tab của người dùng. |
| AC-11 | Khay hệ thống, Mở/Dừng/Thoát hoạt động trên Windows; thoát không để app tiếp tục trả lời. |
| AC-12 | Key không xuất hiện trong extension, URL, source hoặc log; website khác không điều khiển được app. |

Đo và báo cáo độ trễ/độ chính xác thực tế, bao gồm câu 5 giây; không đặt tỷ lệ đúng hoặc thời gian đáp ứng chưa có bằng chứng. Các test mô phỏng không thay thế nghiệm thu trên Windows + Brave + Kahoot thật.

## 7. Cách quản lý thay đổi

Mỗi phần triển khai liên kết FR/AC tương ứng. Khi thực tế khác giả định, ghi phát hiện vào STATUS.md, cập nhật thiết kế và test trước khi sửa mã. Không âm thầm bỏ một loại câu khỏi phạm vi hoặc thay hai nhánh độc lập bằng hai lần gọi cùng API. Chỉ hỏi lại người dùng khi thay đổi mục tiêu, phạm vi, chi phí hoặc hành vi đã thống nhất.

## 8. Cập nhật kỹ thuật sau kiểm chứng mã công khai

Kahoot có guard isTrusted trên một số lựa chọn. Extension dùng quyền debugger để gửi chuột/bàn phím trusted trên đúng tab, thay cho chỉ gọi `.click()`; tọa độ được lấy từ phần tử DOM đã ánh xạ, không dò vị trí cố định trên màn hình. Brave hiển thị thông báo debugger khi đang kết nối; dừng/thoát sẽ detach. Chưa nghiệm thu trên phòng thật. Bản thử nghiệm luôn phải nêu rõ trạng thái hỗ trợ và các giới hạn trong VERIFICATION.md, không gọi việc build thành công là đã đạt toàn bộ AC.
