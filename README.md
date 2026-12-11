# Kahoot Assistant

Ứng dụng Windows và extension Brave với ba chế độ điều khiển. Bản tải về hiện là bản thử nghiệm.

## Tải trên GitHub

1. Mở [Releases](https://github.com/giaphudthw123-ctrl/Kahoot-hacks/releases) và chọn bản có số phiên bản cao nhất.
2. Mở **Assets** và tải tệp `Kahoot-Assistant-<phiên-bản>-Windows-x64.zip`. Gói này có cả app và extension.
3. Giải nén toàn bộ, mở `Kahoot Assistant.exe` và nạp thư mục `extension` đi kèm theo [hướng dẫn cài đặt](USER_GUIDE.md#cài-trên-windows).

### Tải bằng PowerShell

Dán một dòng sau vào PowerShell để tải gói Windows của bản mới nhất đã có tệp tải về. ZIP được lưu trong thư mục đang mở trong PowerShell.

```powershell
$zip = (Invoke-RestMethod -Uri 'https://api.github.com/repos/giaphudthw123-ctrl/Kahoot-hacks/releases?per_page=30') | ForEach-Object { $_.assets } | Where-Object { $_.name -like 'Kahoot-Assistant-*-Windows-x64.zip' } | Select-Object -First 1; if (-not $zip) { throw 'Chưa có gói Windows trên GitHub Releases.' }; Invoke-WebRequest -Uri $zip.browser_download_url -OutFile $zip.name -UseBasicParsing
```

## Tài liệu

- [Cài đặt và sử dụng](USER_GUIDE.md)
- [Báo cáo kiểm chứng và giới hạn](VERIFICATION.md)

- [Yêu cầu](SPEC.md)
- [Thiết kế và bằng chứng khả thi](DESIGN.md)
- [Công việc](TASKS.md)
- [Tiến độ](STATUS.md)

Node >=22. Để chạy app từ source:

```sh
npm ci
npm run setup:electron
npm run prepare
npm start
```

Kiểm tra và đóng gói:

```sh
npm test
npm run check
npm run test:browser
npm run dist:extension
npm run dist:win
```

Gói Windows trong `release/` chứa exe, thư mục extension và hướng dẫn; không cần Node để chạy. Lệnh dist:win xây zip chưa ký mã. Lệnh dist:installer dành cho bộ cài NSIS, nên chạy trên Windows; lần build installer trên Cloud chưa thành công do Wine. Trạng thái artifact và nghiệm thu được ghi trong STATUS.md.

Browser test dùng `/usr/bin/chromium`, có thể đổi bằng CHROMIUM_PATH. Full MV3 cần môi trường cho phép extension unpacked; khi quản trị chặn sẽ skip và ghi rõ lý do. Test Electron headless không kiểm chứng tray thật. `npm run demo` chỉ là mô phỏng core; nút Kiểm tra API trong app mới gọi dịch vụ thật với key nhập trên máy.

Không đưa API key vào source hoặc chat. Key đã lộ cần thay mới; phần tích hợp thực sẽ nhận key trên máy người dùng.
