# ADR-0004: Backend và lưu trữ tạm

**Status:** Accepted (Hiep, 2026-12-24)
**Date:** 2026-12-24
**Deciders:** Hiep

## Context
Cloud Run + TypeScript đã chốt. Còn phải chọn đường upload, nơi giữ trạng thái, cách xác thực và cách xóa.
- Cloud Run giới hạn request HTTP/1 ở 32 MiB [1].
- Hiep yêu cầu audio chỉ giữ tối đa 24–48 giờ (2026-12-25).

## Decision
1. **Upload:** backend mở resumable session trên Cloud Storage, app `PUT` thẳng audio vào đó. Audio không đi qua Cloud Run.
2. **Trạng thái:** Firestore giữ metadata của job. Transcript và notes nằm trong bucket riêng tư, không nằm trong Firestore.
3. **Chạy nền:** Cloud Tasks gọi endpoint nội bộ để bắt đầu STT, poll, chạy summary và xóa đúng hạn. App chỉ poll `GET /v1/jobs/{jobId}`.
4. **Xác thực:** Google Sign-In, backend kiểm tra ID token và **allowlist email**. Chặn người lạ tiêu tiền STT/LLM.
5. **Xóa:** audio xóa ngay khi có transcript. App gọi `DELETE` sau khi lưu kết quả. Job hết hạn sau 48 giờ, do Cloud Tasks xóa đúng giờ. Backend cũng gọi xóa phía STT.

## Cấu hình bucket

```json
{
  "lifecycle": { "rule": [{ "action": { "type": "Delete" }, "condition": { "age": 2 } }] },
  "softDeletePolicy": { "retentionDurationSeconds": 0 }
}
```

Phải tắt soft delete: mặc định Cloud Storage giữ object đã xóa thêm 7 ngày [3]. Lifecycle chỉ là lưới an toàn vì có thể xóa muộn hơn hạn.

## Options Considered

| | Direct GCS + Tasks | Upload qua Cloud Run | App poll điều khiển pipeline |
|---|---|---|---|
| File > 32 MiB | Được | Cần HTTP/2 hoặc chia chunk | Không liên quan |
| Đóng app giữa chừng | Vẫn chạy | Vẫn chạy | Dừng |
| Độ phức tạp | Trung bình | Thấp | Thấp nhất |

| Xác thực | Ưu | Nhược |
|---|---|---|
| Google Sign-In + allowlist | Kiểm soát chi phí, cùng hệ Google với Drive | Phải đăng nhập |
| Anonymous | Không cần đăng nhập | Ai có APK cũng dùng được tiền của Hiep |
| API key trong app | Dễ | Vi phạm quy tắc secret |

## Consequences
- Dễ hơn: file lớn, mất mạng, retry không upload lại.
- Khó hơn: nhiều dịch vụ GCP phải cấu hình.
- Session URI hoạt động như token [4]: không log, chỉ gửi qua HTTPS.
- Lỗi khi xóa phía STT phải được thử lại và cảnh báo, vì Soniox chỉ tự xóa sau 30 ngày [2].

## Nguồn
1. https://docs.cloud.google.com/run/quotas
2. https://docs.soniox.com/security-and-privacy
3. https://docs.cloud.google.com/storage/docs/lifecycle
4. https://docs.cloud.google.com/storage/docs/resumable-uploads
