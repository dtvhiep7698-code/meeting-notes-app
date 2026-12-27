# Bước 1 — Kiến trúc, chi phí và spike plan

Cập nhật 2026-12-25: tiếng Anh là chính, phân biệt người nói, hạn giữ audio 48 giờ, hướng làm thiết bị. Giá kiểm tra ngày 2026-12-24 và 2026-12-25. Lý do chọn nằm trong `docs/adr/`.

## 1. Data flow

```mermaid
sequenceDiagram
  participant App as App Android
  participant API as Cloud Run
  participant GCS as Cloud Storage
  participant STT as STT
  participant LLM as LLM
  participant Drive as Google Drive
  App->>App: Ghi audio vào document storage
  App->>API: POST /v1/jobs
  API->>GCS: Mở resumable session
  API-->>App: uploadUrl
  App->>GCS: PUT audio
  App->>API: POST /v1/jobs/{jobId}/start
  API->>STT: Gửi audio
  STT-->>API: Từ, timestamp, người nói
  API->>STT: Xóa audio và transcript
  API->>GCS: Xóa audio
  API->>LLM: Transcript
  LLM-->>API: Notes JSON
  App->>API: GET /v1/jobs/{jobId}/result
  App->>App: Lưu kết quả cục bộ
  App->>API: DELETE /v1/jobs/{jobId}
  App->>App: Xóa audio sau 48 giờ
  opt User bật Drive
    App->>Drive: Resumable upload
  end
```

Ở chặng B, thiết bị ghi âm thay phần "Ghi audio" và chuyển file cho app qua Bluetooth. Phần còn lại không đổi (ADR-0006).

## 2. Dữ liệu ở đâu, bao lâu

| Dữ liệu | Nơi | Xóa khi |
|---|---|---|
| Audio gốc | Điện thoại | 48 giờ sau khi có transcript, hoặc user xóa ngay |
| Audio tạm | Cloud Storage | Ngay khi có transcript; tối đa 48 giờ |
| Audio và transcript phía STT | Nhà cung cấp STT | Backend gọi xóa ngay sau khi lấy kết quả |
| Transcript, notes tạm | Cloud Storage | App `DELETE` sau khi lưu; tối đa 48 giờ |
| Transcript, notes | Điện thoại | User xóa |
| Trạng thái job | Firestore | Cùng lúc với job, không chứa nội dung họp |
| Transcript phía LLM | Nhà cung cấp LLM | Anthropic: thường trong 30 ngày |
| File Drive | Drive của user | User tự xóa |

Quy tắc xóa:
- Audio **chưa có transcript thì không bao giờ tự xóa** khỏi điện thoại hoặc thiết bị. App báo "chưa xử lý" để user quyết định.
- Đồng hồ 48 giờ trên điện thoại bắt đầu khi app đã lưu transcript.
- Mỗi bản ghi hiển thị trạng thái và thời điểm audio sẽ bị xóa. Có nút "Xóa audio ngay" và "Xóa tất cả".
- Audio user tự lưu lên Drive không bị xóa theo hạn 48 giờ.
- Mã hóa khi truyền bằng HTTPS, khi lưu trên cloud bằng mã hóa mặc định của Google Cloud. Trên điện thoại dùng vùng lưu riêng của app; mã hóa thêm ở mức file quyết định ở Bước 6.

Tiêu đề cuộc họp không gửi lên backend.

## 3. Chi phí cho 1 giờ audio

Giả định:
- Mono, 48 kbps → 21,6 MB mỗi giờ. STT đã gồm phân biệt người nói.
- Transcript 30.000 input token, notes 4.000 output token (gồm thinking). **Là ước lượng**, đo lại ở Bước 4.
- Cloud Run 300 giây active, 1 vCPU, 0,5 GiB, giá Tier 2 (Singapore), chưa trừ free tier.
- Không tính thuế và phí mạng. Cloud Storage dưới $0.001.

| Hạng mục | Đơn giá | 1 giờ |
|---|---|---|
| STT Soniox async | $0.10/giờ | $0.100 |
| STT AssemblyAI STT-3.7 | $0.23/giờ | $0.230 |
| Summary Opus 5.6 | $4 / $20 mỗi 1M token | $0.200 |
| Cloud Run | $0.0000336/vCPU-s, $0.0000035/GiB-s | $0.011 |

| Phương án | 1 giờ | 20 giờ/tháng |
|---|---|---|
| Soniox + Opus 5.6 | $0.311 | $6.21 |
| Soniox + Sonnet 5.6 | $0.211 | $4.21 |
| AssemblyAI + Opus 5.6 | $0.441 | $8.81 |
| AssemblyAI + Sonnet 5.6 | $0.341 | $6.81 |

Phương án Google standard + Opus 5.6 đã duyệt trước đó là $1.171 mỗi giờ và không có phân biệt người nói.

Nguồn giá:
- Soniox: https://soniox.com/pricing
- AssemblyAI: https://www.assemblyai.com/pricing
- Google STT: https://cloud.google.com/speech-to-text/pricing
- Cloud Run: https://cloud.google.com/run/pricing (giá Tier 2 lấy từ bản cache của trang này, kiểm tra lại bằng calculator trước khi deploy)
- Cloud Storage: https://cloud.google.com/storage/pricing
- Claude: https://platform.claude.com/docs/en/about-claude/pricing

## 4. Rủi ro

| Rủi ro | Ảnh hưởng | Cách xử lý |
|---|---|---|
| Ghi nền dừng khi khóa màn hình | Mất nội dung | Spike S1, S2. Dự phòng: Expo Module Kotlin |
| Cuộc gọi làm mic im lặng | Đoạn trống trong bản ghi | Spike S3, dùng metering để cảnh báo |
| File hỏng khi app bị kill | Mất cả cuộc họp | ADTS, spike S5 |
| STT kém với giọng nói hoặc phòng họp thật | Notes sai | Benchmark trước khi viết backend |
| Gán nhầm người nói | Sai người chịu trách nhiệm | Benchmark; user sửa nhãn; ghi chú trích dẫn đoạn gốc |
| Tự xóa audio khi chưa xử lý xong | Mất cuộc họp | Chỉ đếm 48 giờ sau khi có transcript |
| Làm thiết bị quá sớm | Tốn tiền trước khi biết có dùng được không | 3 chặng trong ADR-0006 |
| LLM bịa owner/deadline | Mất tin cậy | Null + kiểm tra `sourceSegmentIds` |
| Ghi âm khi người khác chưa đồng ý | Pháp lý | Màn hình nhắc xin đồng ý trước khi ghi |

## 5. Spike plan cho Bước 2 (Android thật)

App spike nằm trong `app/`. Cách test và bảng kết quả: `docs/spike-recording.md`.

| ID | Kịch bản | Đạt khi |
|---|---|---|
| S1 | Khóa màn hình 60 phút | Độ dài file lệch dưới 2 giây, nghe được toàn bộ |
| S2 | Chuyển app khác 30 phút | Như S1 |
| S3 | Cuộc gọi đến, nghe máy 1 phút | Không crash; phần trước và sau cuộc gọi còn nguyên |
| S4 | Rút tai nghe hoặc tắt Bluetooth | Ghi tiếp hoặc báo rõ, phần đã ghi còn nguyên |
| S5 | Force stop sau 10 phút | File ADTS mở được, mất dưới 5 giây cuối. So với M4A |
| S6 | Bấm Stop trên notification | App cập nhật đúng trạng thái, không crash |
| S7 | Từ chối quyền notification | Vẫn ghi được |
| S8 | Start/Stop 20 lần | Không treo ở `prepareToRecordAsync` |
| S9 | Airplane mode | Ghi bình thường |
| S10 | Gần hết dung lượng | Dừng an toàn, giữ file, báo lỗi |
| S11 | Ghi lần 2 (không mở lại app), khóa màn hình 5 phút | Như S1 |

Nếu S1, S2, S3 hoặc S5 không đạt sau khi thử cấu hình: chuyển sang Expo Module Kotlin.

## 6. Milestone

| Bước | Xong khi |
|---|---|
| 2. Spike ghi âm | S1–S11 có kết quả trên máy thật, ADR-0001 thành Accepted |
| 2b. Benchmark STT | 4 mẫu có điểm WER và người nói; ADR-0002 thành Accepted |
| 3. Upload + STT | Bản ghi 60 phút ra transcript đúng thứ tự; tắt mạng giữa upload vẫn hoàn tất; retry không tạo job trùng |
| 4. Summary | 5 transcript thật; 0 owner/deadline bịa; chọn xong model |
| 4b. App hằng ngày | Nhóm theo ngày; tìm kiếm; sửa transcript và người nói; đánh dấu đoạn; pin và dung lượng; tự xóa audio 48 giờ |
| 5. Drive | Upload tiếp tục sau khi mất mạng; không tạo file trùng |
| 6. Privacy + đóng gói | Xóa meeting xóa hết dữ liệu; bản Play internal testing cài được |
| 7. Thiết bị (chặng B) | Theo ADR-0006, sau khi 5 cuộc họp thật cho kết quả hữu ích |

## 7. Quyết định Hiep đã duyệt (2026-12-24)

| # | Câu hỏi | Đã duyệt |
|---|---|---|
| 1 | Android trước, iPhone sau? | Có |
| 2 | STT standard hay dynamic batch của Google? | Standard. **Được thay bằng mục 8** |
| 3 | Đăng nhập Google + allowlist email? | Có |
| 4 | Chấp nhận dữ liệu lưu tạm ở Google và nhà cung cấp LLM như mục 2? | Có, kèm thông báo trong app |
| 5 | LLM mốc là Opus 5.6, sau đó so sánh mù? | Có |
| 6 | Region Singapore? | Có, nếu user chủ yếu ở Đông Nam Á |
| 7 | Giới hạn mỗi cuộc họp? | 120 phút; mục tiêu test 60 phút |

## 8. Thay đổi 2026-12-25

| # | Nội dung | Trạng thái |
|---|---|---|
| 8 | Transcript xử lý trên máy chủ | Hiep đã chốt |
| 9 | Phân biệt người nói, audio giữ tối đa 48 giờ, xóa sớm | Hiep yêu cầu, đã đưa vào thiết kế |
| 10 | Đổi STT từ Google sang Soniox (vùng Nhật) hoặc AssemblyAI (EU) | Đề xuất, chờ benchmark |
| 11 | Thiết bị riêng sau khi app chứng minh hữu ích | Đề xuất, chờ Hiep |
| 12 | Tiếng Anh là chính, tiếng Việt là phụ | Hiep đã xác nhận |
