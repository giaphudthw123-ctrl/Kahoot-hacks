# 0.1.8 — AI Overview có nhãn đánh dấu trước đáp án

Ảnh người dùng: app đọc đầy đủ AI Overview nhưng vẫn “chưa khớp đáp án”. Trước dòng `A. Do, drink` có một dòng check mark và `[Bắt đầu phần được đánh dấu]`, sau đó có `[Kết thúc phần được đánh dấu]`.

Đã tái hiện bằng nguyên cấu trúc text: matcher 0.1.7 trả null dù đáp án A hợp lệ. Nguyên nhân: chọn dòng đầu sau heading, gặp metadata thay vì dòng trả lời.

Hành vi:
- Bỏ dòng chỉ có ký hiệu, khoảng trống và đúng các nhãn truy cập highlight tiếng Việt/Anh đã biết.
- Sau metadata, lấy nhãn ở đầu dòng trả lời (A/B/C/D theo options của câu) và kiểm tra nội dung cùng lựa chọn.
- Không lấy tùy ý chữ hoa trong “Bắt đầu”, heading hay giải thích. Metadata đơn lẻ không phải đáp án; nhãn/nội dung mâu thuẫn vẫn unknown.
- Giữ AI-only evidence, deadline hiện tại và API tối đa 15 giây.

Nghiệm thu: regression thất bại trước sửa; pass sau sửa. Browser reader DOM → worker/bridge → content/trusted CDP chọn control A chứa Do, drink khi thứ tự DOM [D,C,A,B]. Các kiểm thử live Google/Kahoot vẫn cần phân biệt với fixture.

Bổ sung theo yêu cầu người dùng: query kết thúc “Chọn đáp án đúng. Chỉ trả về A, B, C, D.” Nhận được nhãn đơn lẻ trong phần trả lời, gồm trường hợp B của câu 8. Nếu AI thêm nội dung, nhãn/nội dung vẫn phải khớp. Prompt không bảo đảm Google luôn tuân thủ.
