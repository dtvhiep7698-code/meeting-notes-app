# ADR-0009: Gemma 4 trên PC viết ghi chú, Claude là tùy chọn

**Status:** Accepted (Hiep chọn "Thêm Gemma", 2026-12-26). Bổ sung ADR-0008 cho bản `personal`. Một phần được thay bằng ADR-0011 (2026-12-30).
**Deciders:** Hiep

## Context
Claude API tốn tiền và gửi transcript ra ngoài. Hiep đã có `gemma-4-E4B-it-Q4_K_M.gguf` trong LM Studio. PC có RTX 2060 6 GB, RAM 16 GB.

## Decision
- Mặc định là Gemma. User đổi sang Claude trong cửa sổ Meeting Notes PC, lựa chọn lưu ở `data/notes-engine`.
- App PC tự chạy `llama-server.exe` có sẵn trong thư mục LM Studio, đọc file model của LM Studio, xong việc thì tắt. Không cần mở LM Studio.
- Không gọi API của LM Studio, vì nó ghi nguyên văn prompt và câu trả lời vào `~/.lmstudio/server-logs` (`logSensitiveData`). Server của app chạy với `--log-disable`, chỉ nghe ở `127.0.0.1`, có khóa ngẫu nhiên mỗi lần chạy.
- Whisper và Gemma chạy lần lượt (khóa `graphics_card`), vì GPU không đủ chỗ cho cả hai.
- Nếu đã có `llama-server.exe` khác đang chạy (model đang mở trong LM Studio) thì báo `GEMMA_IN_USE`, app không tự gỡ model của user.
- Điện thoại hỏi PC đang dùng AI nào (`notesEngine` trong `GET /v1/session`), hiện đúng văn bản đi đâu, rồi gửi kèm `engine`. PC đổi AI giữa chừng thì trả `412`, nên văn bản không bao giờ sang Claude khi user đã đồng ý với Gemma.

## Cách viết ghi chú (`pc/meeting_notes_pc/gemma.py`)
1. Chia transcript thành đoạn khoảng 6.000 ký tự, gối nhau vài dòng. Đoạn dài hơn thì Gemma sót nhiều việc hơn.
2. Mỗi đoạn hỏi hai lượt: viết ghi chú, rồi rà lại tìm việc còn thiếu.
3. Nếu có nhiều đoạn: Gemma chỉ ra những việc trùng nhau, code gộp lại và lấy hạn nói sau cùng. Sau đó Gemma gộp tóm tắt, ý chính, quyết định, câu hỏi.
4. `deadlines.py` tự tính ngày từ chữ được nói. Chỗ mơ hồ ("next Friday" nói vào thứ Hai) thì để `null`. Gemma không được tính ngày, vì khi thử nó từng tính sai.
5. Kiểm tra chống bịa giống ADR-0008.

## Mã lỗi thêm
`NO_GEMMA`, `GEMMA_IN_USE`, `GEMMA_FAILED`. `409 NO_KEY` khi PC chọn Claude mà chưa có key, `412 ENGINE_CHANGED` khi AI đã đổi.

## Consequences
- Miễn phí, transcript không rời PC.
- Phụ thuộc thư mục LM Studio. Gỡ LM Studio hoặc xóa model thì báo `NO_GEMMA`. Bản cho khách phải tự kèm `llama-server` (giấy phép MIT) và model (Apache 2.0).
- Kết quả đo nằm trong `docs/spike-recording.md`, mục 0.8.0.
