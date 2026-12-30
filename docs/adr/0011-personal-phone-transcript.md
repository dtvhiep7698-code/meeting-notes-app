# ADR-0011: Bản personal tạo transcript trên điện thoại, PC chỉ viết ghi chú

**Status:** Accepted (Hiep, 2026-12-30). Thay phần transcript trên PC của ADR-0007 và cách xử lý `GEMMA_IN_USE` của ADR-0009.
**Date:** 2026-12-30
**Deciders:** Hiep

## Context
- Hiep thử cả hai bản trên máy thật: thích transcript ngay trên máy của Red Memo Note, còn transcript từ PC "không đúng lắm".
- Card đồ họa 6 GB chỉ chứa được một bản Gemma. Jarvis giữ Gemma trong LM Studio, nên ghi chú luôn báo `GEMMA_IN_USE`.

## Decision
1. Bản `personal` dùng chung module `phone-transcriber` với bản `public`. Audio không rời điện thoại. Chỉ văn bản transcript sang PC, khi user bấm tạo ghi chú.
2. Bản `personal` vẫn không có SDK quảng cáo. Màn hình chờ dùng chung, ô quảng cáo chỉ có ở bản `public`.
3. Bản ghi mới tự chạy transcript khi ghi xong, nếu app đang mở trên màn hình. Android không cho mở foreground service từ nền, nên dừng ghi từ bên ngoài app thì user tự bấm.
4. **Mượn rồi trả** (`pc/meeting_notes_pc/lm_studio.py`): khi có model đang mở, app PC chờ nó rảnh (tối đa 10 phút), gỡ bằng `lms unload`, viết ghi chú bằng server riêng, rồi `lms load` lại với cùng tên, context, parallel, TTL và `--gpu max` (giống lệnh của Jarvis). Luôn trả lại, kể cả khi lỗi hoặc bị hủy.
5. Nếu app PC bị tắt giữa chừng, model không được nạp lại ngay. LM Studio tự nạp khi có yêu cầu mới, vì `justInTimeModelLoading` đang bật.

## Phương án đã loại
Dùng chung model đang mở qua API của LM Studio. Jarvis không bị ngắt, nhưng LM Studio ghi nguyên văn prompt vào `~/.lmstudio/server-logs` (`logSensitiveData`, đã kiểm tra bằng một câu giả ngày 2026-12-30), trái quy tắc "Không log nội dung cuộc họp".

## Consequences
- Không còn tách người nói, chỉ nhận tiếng Anh. Người làm của mỗi việc chỉ có khi tên được nói ra. Transcript cũ có người nói vẫn mở được, làm lại thì mất tên người nói.
- Hỏi Jarvis trong lúc viết ghi chú thì LM Studio tự nạp thêm một bản, phần lớn vào RAM. Đo được 52 giây cho một câu ngắn. Viết xong, app PC thay bản đó bằng bản đúng cấu hình.
- APK personal nặng thêm khoảng 135 MB.
- Code transcript trên PC (Whisper, tách người nói) vẫn còn trong `pc/`, app mới không gọi nữa. Giữ cho app cũ tới khi Hiep quyết định gỡ.

## Đo ngày 2026-12-30
PC RTX 2060 6 GB, RAM 16 GB, đang chạy build hoặc máy ảo cùng lúc nên thời gian chậm hơn bình thường.

| Trường hợp | Kết quả |
|---|---|
| Cuộc họp giả 13 câu, không tên người nói | 4 việc đúng. Maria và Tom được nhận ra vì tên được nói, việc không ai nhận thì để trống |
| Hỏi Jarvis khi đang viết | Trả lời sau 52 và 93 giây. Ghi chú vẫn xong sau 186 giây, model trả lại đúng cấu hình cũ |
| Điện thoại ảo gửi transcript 2 phút 48 giây | Ghi chú xong sau 182 giây, model được trả lại |
| Hủy khi đang viết | Model được trả lại |
| App PC bị tắt đột ngột | Server của app tự tắt, LM Studio tự nạp model khi Jarvis cần |
