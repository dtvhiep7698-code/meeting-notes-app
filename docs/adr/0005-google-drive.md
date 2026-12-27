# ADR-0005: Google Drive OAuth và upload

**Status:** Accepted (Hiep, 2026-12-24)
**Date:** 2026-12-24
**Deciders:** Hiep

## Context
Lưu Drive là tùy chọn. User chọn lưu audio, transcript hay notes.

## Decision
- App upload **thẳng từ điện thoại** lên Drive. Backend không bao giờ nhận token Drive.
- Scope duy nhất: `https://www.googleapis.com/auth/drive.file`. Đây là scope non-sensitive, chỉ truy cập file do app tạo hoặc user mở bằng app [1].
- Xin quyền khi user bấm "Lưu lên Drive", tách khỏi đăng nhập [2].
- Android dùng `AuthorizationClient`: token sống khoảng 1 giờ, hết hạn thì xin lại [2].
- Resumable upload, chunk là bội số của 256 KB [3].

| Phản hồi Drive | App làm gì |
|---|---|
| `200` / `201` | Xong, lưu `driveFileId` |
| `308` | Đọc header `Range`, gửi tiếp |
| `503` hoặc mất mạng | Hỏi trạng thái session rồi gửi tiếp |
| `404` | Session hết hạn, mở session mới |

## Options Considered

| | Upload từ app | Upload từ backend |
|---|---|---|
| Token | Ngắn hạn, trên máy | Refresh token phải giữ trên server |
| Audio | Không cần giữ trên cloud | Phải giữ tới khi upload xong |
| App bị đóng | Tạm dừng, mở lại thì tiếp tục | Vẫn chạy |

## Consequences
- Dễ hơn: ít dữ liệu nhạy cảm trên server.
- Khó hơn: cần native module cho `AuthorizationClient`, chọn thư viện ở Bước 5.
- Tạo file trùng: lưu `driveFileId` và session URI cục bộ trước khi retry.

## Nguồn
1. https://developers.google.com/workspace/drive/api/guides/api-specific-auth
2. https://developer.android.com/identity/authorization
3. https://developers.google.com/workspace/drive/api/guides/manage-uploads
