# Bản sửa 0.1.1

Đã triển khai mã cố định/copy, protocol status v2, heartbeat/token reconnect, tự nhận tab/lobby, form config hiện tại, Google-only và ngưng API khi hết hạn mức. 47 test cục bộ và 2 browser/UI fixture đạt; full MV3 vẫn bị policy Cloud chặn. Nghiệm thu dịch vụ thật vẫn mở.

---

# Công việc

Đánh dấu x chỉ khi có artifact hoặc kết quả kiểm chứng. Spec: SPEC.md.

| ID | Công việc | Yêu cầu | Trạng thái |
|---|---|---|---|
| T01 | Probe công khai không key, ghi bằng chứng/giới hạn | P0, FR-01/03 | Xong; API 403, Kahoot 200; chưa có test xác thực |
| T02 | Thiết kế dữ liệu, bridge, lifecycle và deadline | FR-01…07 | Xong bản thiết kế, chưa nghiệm thu tích hợp |
| T03 | Core validation và dự phòng từng loại câu | AC-04/06 | Xong phần core, test mô phỏng đạt; chưa thao tác DOM thật |
| T04 | Core race, hủy, deadline, chống lặp | AC-03/05/07 | Xong phần core, test mô phỏng đạt; chưa nghiệm thu tích hợp |
| T05 | App UI, config, safeStorage, khay hệ thống | AC-11/12 | Có mã, UI Electron headless đạt; Windows safeStorage/tray cần thử thật |
| T06 | Bridge xác thực và ghép nối MV3 | AC-01/09/12 | Có mã; test bridge loopback đạt, full MV3 skip do policy Cloud |
| T07 | DOM fixtures và adapter Kahoot từng loại | AC-01/02/08 | Selector từ asset công khai, fixture 5 dạng đạt, chưa thử phòng thật |
| T08 | API adapter và phép thử với key mới | FR-03, AC-04 | Adapter tạm thời + test mock xong; endpoint hiện trả 403 không key, chưa test xác thực |
| T09 | Google nền, trích xuất bằng chứng, dọn tab | FR-04, AC-10 | Có mã và test matcher; Google live/full tab lifecycle chưa nghiệm thu |
| T10 | Thông báo/manual, tự tiếp tục câu sau | AC-08 | Có mã; cần nghiệm thu tích hợp trên Brave |
| T11 | Tích hợp, installer, nghiệm thu Windows | AC-01…12 | Zip Windows/extension đã build và kiểm tra integrity; NSIS bị lỗi Wine/ntdll; chưa nghiệm thu Windows |

Hiện có 39 test cục bộ đạt, 2 browser/UI fixture đạt, 1 full MV3 skip theo policy. Nghiệm thu live vẫn là công việc mở, xem VERIFICATION.md.
