# ADR-0002: Speech-to-text có phân biệt người nói

**Status:** Hoãn. Bản cá nhân dùng PC của Hiep (ADR-0007). Tài liệu này chỉ còn dùng cho bản công khai nếu sau này chạy cloud
**Date:** 2026-12-25 (thay bản 2026-12-24 đề xuất Google `chirp_2`)
**Deciders:** Hiep

## Context
Hiep xác nhận 2026-12-25: cuộc họp **chủ yếu bằng tiếng Anh, tiếng Việt là phụ**. Xử lý trên máy chủ. Cần timestamp và phân biệt người nói cho file 60–120 phút.

## Decision
Benchmark hai ứng viên bằng tiếng Anh thật rồi chọn:
- **Soniox async**: rẻ nhất, không dùng dữ liệu để train.
- **AssemblyAI STT-3.7**: nhà cung cấp duy nhất trong các trang đã đọc có công bố số WER tiếng Anh.

Mặc định là Soniox nếu hai bên ngang nhau. ElevenLabs Scribe v3 là dự phòng.

Backend gọi STT qua một interface để đổi nhà cung cấp không ảnh hưởng app:

```ts
export interface Transcriber {
  start(audio: { uri: string; languageHints: string[] }): Promise<{ externalId: string }>;
  poll(externalId: string): Promise<"running" | "done" | "failed">;
  fetchTokens(externalId: string): Promise<TranscriptToken[]>;
  deleteAll(externalId: string): Promise<void>;
}
export type TranscriptToken = { text: string; startMs: number; endMs: number; speaker: string | null };
```

## Options Considered

| | Soniox async | AssemblyAI STT-3.7 | ElevenLabs Scribe v3 | Google STT V2 |
|---|---|---|---|---|
| WER tiếng Anh do hãng công bố | Không thấy | 4,7% trung bình [5] | Bản v2: nhóm ≤ 5% [9] | Không thấy |
| Phân biệt người nói tiếng Anh | Có, tối đa 15 [2] | Có [6] | Có, tối đa 32 [9] | Chỉ `chirp_3` [12] |
| File 60–120 phút | Được, tối đa 300 phút [3] | Được | Được, tối đa 15 giờ [9] | `chirp_3` có timestamp từng từ: khuyến nghị tới 20 phút [12] |
| Tiếng Việt | Có [1] | Có [7] | Có [9] | Có |
| Trộn Anh–Việt trong một file | Có, kể cả trong một câu [4] | Có, 32 ngôn ngữ [7] | Khai báo ngôn ngữ phụ [9] | Theo ngôn ngữ chiếm đa số [12] |
| Giá mỗi giờ, gồm phân biệt người nói | **$0.10** [10] | $0.23 [8] | $0.20 [11] | $0.96 |
| Dùng để train | Không [13] | Một số file; không áp dụng cho server EU hoặc đã opt-out [14] | Không thấy nêu | Không, trừ khi opt-in |
| Vùng xử lý | Mỹ, EU, Nhật, Ấn Độ [15] | Mỹ, EU | Singapore, EU, Ấn Độ chỉ cho Enterprise | Singapore có `chirp_2`, không có phân biệt người nói |

Số WER là của chính hãng, đo trên bộ dữ liệu công khai, không phải cuộc họp của Hiep. Không hãng nào công bố tỷ lệ gán sai người nói trong các trang đã đọc.

**Vì sao không dùng Google:** phải cắt file thành đoạn 20 phút. Nhãn "Người nói 1" ở đoạn này có thể là người khác ở đoạn sau, và phải tự ghép lại.

## Lựa chọn miễn phí (tra 2026-12-26, Hiep chọn chạy trên PC)

| | Miễn phí bao nhiêu | Tốc độ | Phân biệt người nói |
|---|---|---|---|
| AssemblyAI | $50 credit, không cần thẻ, không hết hạn, khoảng 215 giờ [16] | Chưa đo | Có |
| Groq `whisper-large-v3-turbo` | Trang giới hạn ghi 1.800 giây audio mỗi giờ, 7.200 giây mỗi ngày, không nói rõ gói nào [17] | 216 lần thời gian thực [18] | Không thấy nêu |
| WhisperX chạy trên PC của Hiep | Không giới hạn | Hãng ghi 70 lần với `large-v2`, chưa đo trên RTX 2060 [19] | Có, qua pyannote |

Groq không liệt kê `.aac` trong định dạng nhận, và giới hạn 25 MB mỗi file ở gói miễn phí.

## Benchmark để chốt
4 mẫu × 5 phút, có transcript chuẩn do người sửa:
1. Tiếng Anh, hai người, phòng yên tĩnh, máy đặt bàn.
2. Tiếng Anh, bốn người, có nói chen nhau, máy đặt bàn.
3. Tiếng Anh, hai người, máy trong túi áo.
4. Tiếng Anh có chen tiếng Việt.

Nên có người nói tiếng Anh giọng Việt nếu cuộc họp thật cũng vậy.

Đo: WER, tỷ lệ từ gán sai người nói, sai lệch timestamp, câu bị bịa. Chỉ dùng mẫu không nhạy cảm và mọi người đã đồng ý.

Chọn Soniox nếu WER ở mẫu 1–3 không kém AssemblyAI quá 2 điểm phần trăm và gán sai người nói dưới 10% ở mẫu 1. Mẫu 4 chỉ để tham khảo. Các ngưỡng này là đề xuất.

## Consequences
- Dễ hơn: rẻ hơn Google nhiều; không phải cắt file.
- Khó hơn: thêm một nhà cung cấp ngoài Google; phải tự gọi xóa sau mỗi job; audio xử lý ngoài Singapore.
- Nếu chọn AssemblyAI thì dùng server EU để dữ liệu không bị dùng để train.
- Nhãn chỉ là "Người nói 1, 2". App cho user đổi tên và sửa đoạn gán nhầm.

## Nguồn
1. https://docs.soniox.com/stt/concepts/supported-languages
2. https://docs.soniox.com/stt/concepts/speaker-diarization
3. https://docs.soniox.com/stt/async/limits-and-quotas
4. https://docs.soniox.com/stt/concepts/language-hints
5. https://www.assemblyai.com/docs/pre-recorded-audio/benchmarks
6. https://www.assemblyai.com/docs/pre-recorded-audio/label-speakers
7. https://www.assemblyai.com/docs/pre-recorded-audio/code-switching
8. https://www.assemblyai.com/pricing
9. https://elevenlabs.io/docs/overview/capabilities/speech-to-text
10. https://soniox.com/pricing
11. https://elevenlabs.io/pricing/api
12. https://docs.cloud.google.com/speech-to-text/docs/models/chirp-3
13. https://docs.soniox.com/security-and-privacy
14. https://www.assemblyai.com/docs/data-retention-and-model-training
15. https://docs.soniox.com/data-residency
16. https://www.assemblyai.com/docs/billing-and-pricing.md
17. https://console.groq.com/docs/rate-limits
18. https://console.groq.com/docs/speech-to-text
19. https://github.com/m-bain/whisperX
