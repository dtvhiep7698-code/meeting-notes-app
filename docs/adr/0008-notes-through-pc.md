# ADR-0008: Ghi chú AI cho bản cá nhân, gọi Claude từ PC

**Status:** Accepted (Hiep chọn Claude API, 2026-12-26). Bổ sung ADR-0003 cho bản `personal`. Từ 0.8.0 Claude là tùy chọn, mặc định là Gemma (ADR-0009).
**Deciders:** Hiep

## Context
ADR-0003 đã chọn `claude-opus-5-6` và quy tắc chống bịa, nhưng dự tính chạy trên backend cloud. Bản `personal` không có backend cloud, chỉ có app PC (ADR-0007).

## Decision
- Điện thoại gửi văn bản transcript sang PC, PC gọi Claude API, điện thoại nhận kết quả rồi báo PC xóa.
- API key nhập trong app PC, mã hóa bằng Windows DPAPI theo tài khoản Windows, lưu ở `data/claude-key`. Key không bao giờ sang điện thoại.
- Chỉ gửi khi user bấm nút. Màn hình nói rõ gửi gì, gửi cho ai, giữ bao lâu, tốn bao nhiêu.
- Tên thật của người nói không rời điện thoại. PC chỉ nhận `Speaker 1`; app ghép tên lúc hiển thị, nên đổi tên sau khi có ghi chú vẫn đúng.
- PC chỉ giữ transcript và ghi chú trong bộ nhớ, không ghi ra đĩa.
- Làm lại transcript thì ghi chú cũ bị xóa, vì số thứ tự người nói có thể đổi.
- Bản `public` không chứa code này.

## Gọi API
- `claude-opus-5-6`, effort `medium`, structured outputs, streaming, `max_tokens` 32000.
- `fallbacks: "default"` (beta `server-side-fallback-2026-07-01`): nếu bộ lọc an toàn từ chối nhầm, API tự chạy lại bằng model khác do Anthropic chọn. Model đã trả lời được lưu trong `modelVersion`.
- Opus 5.6 bắt buộc Anthropic giữ dữ liệu 30 ngày.

## Chống bịa, kiểm bằng code sau khi Claude trả lời
- Việc cần làm không trỏ về câu nào có thật thì bị bỏ.
- `owner` phải là người nói có trong transcript hoặc cái tên có người nhắc tới, nếu không thành `null`.
- `dueText` phải có nguyên văn trong transcript, nếu không cả `dueText` và `dueDate` thành `null`.
- `dueDate` phải là ngày hợp lệ và không trước ngày họp.
- Tóm tắt, ý chính và quyết định không kiểm được bằng code. App nhắc user nghe lại điểm quan trọng.

## API trên PC

| Method | Path | Việc làm |
|---|---|---|
| PUT | `/v1/notes/{id}` | Gửi `{ startedAt, segments: [{ speaker, startMs, text }] }`. `409 NO_KEY` nếu PC chưa có key |
| GET | `/v1/notes/{id}` | `writing`, `done` kèm `notes`, `failed` kèm `error` |
| DELETE | `/v1/notes/{id}` | Hủy và xóa |

`error`: `BAD_KEY`, `NO_CREDIT`, `BUSY`, `OFFLINE`, `REFUSED`, `TOO_LONG`, `FAILED`. Không lỗi nào chứa nội dung cuộc họp.

## Consequences
- App PC tắt giữa chừng thì điện thoại gửi lại, có thể tốn tiền hai lần cho một cuộc họp.
- User chưa sửa được ghi chú trong app, để Bước 4b.
