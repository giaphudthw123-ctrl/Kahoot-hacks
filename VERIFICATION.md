# Kiểm chứng 0.1.11

94 unit/integration tests. Google parser chung cho Extension/Playwright; text query không có yêu cầu A/B/C/D, typed Hà Nội/-12.34 đi qua worker và content submit. Negative decimal/Markdown/refusal cases. Stop acknowledgement false giữ mode cũ.

DOM fixture: trang từ chối isTrusted:false phải trả submit-unconfirmed; trang chấp nhận DOM ghi input false và đúng đáp án cả single/boolean/multiple/text/order. So sánh tổng debugger attach/detach/command không tăng trong phiên DOM. Mô phỏng detach bị từ chối thì Stop trả stopped:false và DOM Start bị chặn; retry detach thành công mới bắt đầu DOM.

Windows native/packaged kiểm tra nhớ DOM mode qua restart và runtime cũ còn nguyên. Cần đối chiếu run 0.1.11. Chưa có nghiệm thu live Brave/Kahoot: link host của bài người dùng cung cấp chuyển đăng nhập trong Cloud Browser; không có credential và không truy cập dữ liệu host ẩn. Không tuyên bố CAPTCHA được khắc phục.

---

# Kiểm chứng 0.1.10 — Playwright

91 unit/integration tests đạt. Migration xóa endpoint/model cũ một lần; Windows native/packaged thêm fixture vault cũ để xác minh hai ô trống, pairing/key giữ, rồi nhập/lưu mới và restart vẫn giữ.  Browser fixture mới dùng Playwright thật/Chromium, không chrome.debugger extension: ariaSnapshot có câu; Google reader/matcher cho cả 5 dạng; trusted mouse/input/keyboard gửi đúng single/boolean/multiple/text/order; B được bấm đúng khi đảo DOM; manual/stale/Stop đang chờ actionability không gửi; resume cùng câu không giải lại; consent/CAPTCHA fixture trả blocked và đóng tab search.

Unit thêm route tách peer, phát hiện Brave cài chuẩn, parser Google nhiều nhãn/thứ tự/chữ và dữ liệu mơ hồ. App UI chọn chế độ và quay lại Extension. Windows native/packaged thêm kiểm tra UI và runtime dependency, phải đối chiếu run 0.1.10.

Windows đã phát hiện race đổi câu trong lúc claim; đã cố định ID/fingerprint của lệnh trước await, kiểm tra lại ở từng bước. Regression chủ động đổi current trong lúc read để không phụ thuộc tốc độ máy. Các run trước đã bị chặn phát hành khi test này chưa đạt.

Phiên thử production là Brave riêng có giao diện, nhưng môi trường test dùng Chromium và route.fulfill fixture. Chưa đo live Google/Kahoot/Brave hoặc chứng minh không có bất kỳ thanh tự động hóa nào. Không sao chép profile cá nhân, không bypass CAPTCHA. Headless Google không thuộc lần thử này.

---

# Kiểm chứng 0.1.9

87 unit/integration tests đạt: URL Google mới có mã riêng, chỉ deleteUrl URL sở hữu trước đóng tab, cùng mã redirect, lỗi vẫn đóng tab; phím và modifier chính xác; từ chối auto-join. UI profile mới trống, không PIN/name/preset, draft không gửi/lưu, modal giữ/hủy và Ctrl+K Bật/Dừng. DOM/CDP fixture xác nhận các URL search được xóa sau xử lý.

Windows native/packaged bổ sung lưu thủ công và hotkey qua restart, cần đối chiếu run 0.1.9. Runtime Chrome history trong fixture là mock; không đồng nhất với dọn history live Brave. Google My Activity ngoài phạm vi.

---

# Kiểm chứng 0.1.8

Input nguyên cấu trúc ảnh gồm heading AI, check mark riêng dòng, nhãn Bắt đầu/Kết thúc phần được đánh dấu, A. Do, drink và giải thích. Trước sửa matcher trả null; sau sửa trả A. Có trường hợp nhãn English, check mark không wrapper, metadata không có đáp án, nhãn/nội dung mâu thuẫn và nhãn nằm sau heading Giải thích.

83 unit/integration tests. DOM reader/worker/bridge/content/trusted CDP kiểm tra control A nhận click đúng nội dung khi DOM đảo [D,C,A,B]. Windows/native/packaged phải đối chiếu run 0.1.8; fixture không thay cho Google/Kahoot thật của người dùng.

---

# Kiểm chứng bổ sung 0.1.7

80 unit/integration tests đạt và UI Electron kiểm tra nút preset HMS. Tests mới bao gồm giới hạn API 15000 ms, abort/timeout, hms/free model, phase callbacks không chứa secret, usage-only SSE, upstream_busy và Google tiếp tục khi API timeout/bận.

Có request live bằng key được người dùng cho phép trong phạm vi kiểm tra: HTTPX 503 upstream_busy; curl 200 SSE/SQLite sau 25,315 giây; app provider 1+1 trả B sau 25,445 giây; curl giới hạn 15 giây gửi 137 byte, TLS 0,074 giây nhưng không có phản hồi đầu tiên. Đây là các request chẩn đoán, không phải bỏ giới hạn API trong app. Báo cáo sanitized: verification/hms-live-probe-2026-12-09.json. Không có credential trong repo/CI.

Đã tái hiện worker cũ lấy A từ direct snippet “The sun rise in the east.” trước khi AI Overview B xuất hiện. Sau sửa: worker đợi AI, nhận B, rồi CDP bấm đúng control B chứa “B. rises” khi DOM đảo thứ tự [D,C,A,B]. Exact markdown A. Does, listen cũng đi qua worker và bấm A khi A nằm cuối DOM. Event bằng chứng và target được đối chiếu cùng questionId, mã và nội dung. Đây là DOM/CDP fixture, không phải capture Google live của máy người dùng.

Windows/native/packaged phải đối chiếu run 0.1.7. Live probe Cloud không chứng minh toàn bộ mạng Windows hoặc mọi nhà cung cấp; hỗ trợ chuẩn OpenAI-compatible, không mọi dạng API.

---

# Kiểm chứng bổ sung 0.1.6

75/75 unit/integration tests đạt. Đã chạy cùng input screenshot qua source 0.1.5 và code sửa: q14 before=null/after=C; q16 before=null/after=D. Regression bao gồm substring, nhãn trực tiếp có emoji, normalized options trùng, mâu thuẫn/list/unknown, mixed app/extension và script Kahoot cũ.

Browser test dùng DOM AI Overview fixture thật để đọc text, đưa qua worker và bridge thật, rồi trusted CDP bấm C/D trên DOM Kahoot fixture. Có kiểm tra receiver Google thiếu yêu cầu inject, reader khác version bị từ chối. Runtime message/tabs API và trang Google/Kahoot vẫn là fixture; không đồng nhất với live Brave của người dùng.

Windows/native/packaged phải đối chiếu run 0.1.6; các báo cáo trước bên dưới là lịch sử. Root matcher đã được tái hiện, chưa tuyên bố mọi DOM Google live đã được đọc đúng.

---

# Kiểm chứng bổ sung 0.1.5

69/70 unit/integration tests đạt; API tab mock xác nhận windowId của Kahoot, openerTabId, active:false, không windows.create/about:blank, race hủy dọn đúng tab. Controller giữ lastAttempt sau result/Stop và ghi rõ Google ambiguity/kết nối gián đoạn.

Browser UI kiểm tra giữ bản ghi khi reading đã bị xóa; CDP fixture chạy câu nhạc chọn A và câu 8 “I ... not ... to school today because I’m sick” với Google fixture B → click B. Google/window/runtime chuyển thông điệp vẫn là mock, không coi đây là nghiệm thu Google/Kahoot thật.

Workflow Windows kiểm tra DOM/CDP, UI native và packaged exe; cần đối chiếu run 0.1.5. Các báo cáo cũ dưới đây là lịch sử. Việc bỏ cửa sổ riêng sửa được nguyên nhân tab blank, chưa đủ chứng minh mọi câu sẽ được chọn đúng hoặc kịp hạn.

---

# Kiểm chứng bổ sung 0.1.4

67/67 unit/integration tests đạt: ba nguồn độc lập, API-only lỗi/thiếu key/blocked dừng và không Google, worker từ chối search trong API-only. Window mock kiểm tra normal/incognito:false/focused:false/minimized, inactive search tabs, reuse và cleanup khi abort/create đua nhau; giữ tab không sở hữu.

UI Electron kiểm tra ba lựa chọn được lưu/hiển thị. CDP fixture vẫn đọc, nhập tên và chọn đúng câu nhạc; Chrome.windows trong harness là mock. Windows native/packaged bổ sung kiểm tra source mode qua khởi động lại và vault mã hóa; kết quả phải đối chiếu run 0.1.4. Không coi bằng chứng bản cũ dưới đây là kiểm chứng run mới.

Chưa nghiệm thu focus/minimize thực tế của extension Brave: Cloud quản trị chặn unpacked MV3. Không tuyên bố browser focus hoặc live Google/Kahoot/API đã đạt từ mock.

---

# Kiểm chứng bổ sung 0.1.3

55/60 unit/integration tests đạt; kiểm tra fallback 15 giây, Google đến sau giây 4, cập nhật đồng hồ muộn/không kéo dài hạn và không hủy xác nhận click ở phase answer-sent. Matcher có hai regression tái hiện lỗi trước khi sửa: snippet D đơn lẻ được nhận nhầm và AI A bị trộn với snippet D.

DOM/CDP fixture bổ sung đúng câu nhạc của người dùng: worker search nhận AI A thay vì snippet D, xác minh điểm bấm rồi trusted Input chọn control A ngay cả khi A nằm cuối DOM. Đồng hồ có numeric child + accessibility text vẫn đọc đúng và gửi cập nhật thời gian về bridge.

Kết quả Windows 0.1.3 cần đối chiếu Actions run của bản phát hành. Bằng chứng 0.1.2/0.1.1 dưới đây là lịch sử. Test API mới dùng key giả dạng hmg và SSE fixture: request stream:true, CRLF/UTF-8 qua từng byte, dữ liệu thiếu/hỏng/quá lớn, phân loại 403/key/quota/model và không lộ raw body. Không gọi bằng key thật. Windows desktop fixture đã chuyển sang SSE. Các test này không xác minh Google/Kahoot live hoặc extension Brave trên máy người dùng.

---

# Kiểm chứng bổ sung 0.1.2

Ngày 08/12/2026. `npm run check` đạt; 49/49 unit/integration tests đạt. Browser suite: 5 đạt, 2 skip (Windows-only và full unpacked MV3 bị policy Cloud chặn).

Các test mới dùng Chromium/CDP thật với DOM fixture: đọc câu tiếng Anh/bốn lựa chọn, đúng-sai có ảnh minh họa, footer, title selector dự phòng; bấm trusted Input; đọc Google AI Overview hiển thị, bỏ khối ẩn và dừng khi challenge. Một test ghép worker thật + content script thật + WebSocket bridge thật + CDP thật chạy PIN → Hào Việt → lobby, tên quá maxlength báo 15 và giữ kết nối, bắt đầu từ nickname, snapshot thực sự đi qua Inspector.

Đây không phải nghiệm thu DOM Kahoot hay AI Overview trên Google live. Cloud không cho nạp extension unpacked; test harness chỉ mô phỏng đường chuyển thông điệp Chrome runtime/tabs, không bỏ qua policy. Fixture AI không chứng minh Google luôn tạo đáp án hoặc đúng với mọi câu. Matcher Google chỉ hỗ trợ chọn một/đúng-sai.

Workflow Windows 0.1.2 chạy CDP/DOM test mới, desktop native và packaged exe trước Release. Xem run tương ứng của bản phát hành để xác minh kết quả; bằng chứng 0.1.1 bên dưới là lịch sử, không thay cho run 0.1.2.

---

## Kết quả Windows đã xác nhận

GitHub Actions run [48068750547](https://github.com/giaphudthw123-ctrl/Kahoot-hacks/actions/runs/48068750547) kết thúc success. Đã chạy kịch bản native Windows, sau đó chạy lại bằng chính `release/win-unpacked/Kahoot Assistant.exe`. Báo cáo tải từ artifact xác nhận `platform: win32`, `packaged: true`, `status: passed`: xem [JSON bằng chứng](verification/windows-packaged-report.json).

Thật: Windows exe, UI/preload/IPC, safeStorage encrypt/decrypt qua process restart, clipboard, bridge WebSocket, provider/arbiter. Fixture: API responses, extension protocol peer, question snapshots, Google candidates. Chưa xác nhận: extension Brave thật, DOM phòng Kahoot thật, live Google/API và click menu khay Windows. Không đồng nhất kết quả fixture với nghiệm thu dịch vụ thật.

---

# Báo cáo kiểm chứng 0.1.1

Ngày 08/12/2026. Môi trường: Linux Cloud, Node 24, Chromium 156, Electron 45.6.1.

## Kiểm thử hồi quy 0.1.1

- Reusable code + khởi động lại bridge giữ code/token; đổi mã chủ động thu hồi ghép nối.
- Runtime worker + Chrome API giả lập, WebSocket thật: heartbeat, token restore, tự inject content script vào tab mở trước, reconnect/drop/reload và giữ session.
- Không gửi lại cùng question ID sau reconnect.
- Google-only khi không key; quota 429/HTTP 200 error, tắt API qua các câu và trạng thái nạp lại.
- Electron UI + socket thật mô phỏng extension: trạng thái lobby, không bắt PIN/nickname, Sao chép mã, cấu hình hiện tại cho API test, Bắt đầu Google-only, Dừng vẫn giữ kết nối.
- Full MV3 vẫn skip theo policy Cloud; đây không phải bằng chứng nạp extension thật trong Brave trên Windows.

## Các phép kiểm tra

- `npm run check`: cú pháp JavaScript và JSON.
- `npm test`: 47/47 đạt cho đáp án, API mock, race/deadline/cancellation, WebSocket bridge thật trên loopback, AppController và đối chiếu bằng chứng Google.
- `npm run test:browser`: 2 đạt (UI Electron headless và adapter DOM fixture), 1 skip (full MV3 vì chính sách quản trị cấm unpacked extension); không tính skip là đạt.
- `npm run dist:win`: Windows x64 zip build thành công, chưa ký số; đã kiểm tra toàn bộ ZIP/CRC và đủ exe, app.asar, extension/shared validator, hướng dẫn. Đã chạy exe đã đóng gói trên Windows qua kịch bản fixture, xem bằng chứng phía trên.
- Bộ cài NSIS chưa build thành công: ban đầu thiếu Wine; toolset Wine 1.0.1 tải được nhưng không nạp được ntdll (c0000135). Đã loại bỏ exe trung gian, chỉ bàn giao zip hợp lệ. Có dist:installer để build tiếp trên Windows.
- `npm run dist:extension`: zip extension MV3 và shared validator.
- `npm audit --omit=dev`: 0 lỗ hổng được báo cho phụ thuộc runtime tại thời điểm kiểm tra.

## Trạng thái

| Phần | Kết quả |
|---|---|
| Race hai nguồn, khóa gửi, deadline, hủy, định dạng | Đạt test cục bộ/mô phỏng |
| Bridge Origin/token/mã cố định, RPC, abort | Đã thử WebSocket thật trên loopback |
| UI, preload IPC và ẩn cửa sổ | Đạt Electron Linux headless, Windows native và Windows packaged exe |
| Native khay hệ thống và Windows safeStorage | safeStorage encrypt/decrypt qua restart đã đạt trên Windows; tray được khởi tạo, chưa click menu khay. Linux headless tắt tray riêng |
| DOM/thao tác 5 loại câu | Đạt fixture, chưa nghiệm thu phòng Kahoot thật |
| Trusted input | Fixture từ chối `.click()`, nhận input Playwright; asset Kahoot có guard isTrusted |
| Full MV3 app–Brave–Kahoot | Chưa nghiệm thu; Chromium Cloud báo “Loading of unpacked extensions is disabled by the administrator.” Không bỏ qua chính sách |
| API người dùng | GET `/models` không key 403; chat completion với key mới chưa thử |
| Google thật | HTTP probe theo redirect tới `/sorry/index`, HTTP 429/challenge; đã dừng, chưa nghiệm thu selector/snippet và độ trễ |
| Tỷ lệ đúng, câu 5 giây | Chưa có số đo thực tế |

## Cơ sở adapter

Đọc asset công khai `https://assets-cdn.kahoot.it/controller/v2/assets/controller-EYmcZ0Vq.js` được tham chiếu từ kahoot.it ngày kiểm tra. Quan sát các selector: block-title, answer-${index}, question-choice-text-${index}, question-countdown, game-pin-input, username-input, multi-select-submit-button, text-answer-input, text-answer-submit, draggable-jumble-card-${index}, jumble-submit-button.

Asset chứa guard `(isInsideCreatorPreview() || e.isTrusted || !isProduction)` ở một số lựa chọn. Vì vậy extension dùng chrome.debugger với Input.dispatchMouseEvent/dispatchKeyEvent/insertText, vẫn ánh xạ nút từ DOM. Quan sát mã tĩnh không thay thế thử nghiệm end-to-end.

## Cần nghiệm thu trên máy Windows

1. Cài gói và extension Brave: mã hóa key, ghép nối, khay và thoát.
2. Key mới + nút Kiểm tra API: model, JSON, độ trễ.
3. Phòng được phép: từng loại câu, media/khảo sát, thao tác tay, Dừng, mất kết nối.
4. Google nền và dọn tab; đo tỷ lệ đúng/độ trễ thay vì giả định.

Build thành công và fixture đạt không chứng minh các mục trên đã hoạt động trên dịch vụ thật.

## Cổng nghiệm thu desktop Windows trước Release

Workflow đã bổ sung hai cổng bắt buộc: `npm run test:desktop` trên Windows, và cùng kịch bản chạy lại bằng `release/win-unpacked/Kahoot Assistant.exe` sau đóng gói. Nếu một cổng lỗi thì không phát hành. Artifact evidence chứa JSON phân biệt thật/fixture và ảnh giao diện.

Windows-only scenario kiểm tra cấu hình vừa nhập (không bấm Save trước), clipboard, Windows safeStorage qua restart thật, code/token giữ nguyên, Start trong lobby, gửi đáp án, nối lại không gửi trùng, quota → Google, không gọi lại API khi quota và chỉ bật lại sau test thành công. Native app/tray được khởi tạo; thao tác click menu khay và toàn bộ Brave/Kahoot thật vẫn chưa được tự động hóa.

Request API, extension peer và đáp án Google trong scenario là fixture, không phải dịch vụ thật. Không dùng key từ chat/ảnh. Chỉ được ghi nhận cổng Windows đã đạt sau khi run tương ứng thành công; Linux skip không tính là đạt.
