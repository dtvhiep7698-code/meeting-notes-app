# ADR-0007: Transcript trên PC của Hiep, tách bản cá nhân và bản khóa

**Status:** Accepted (Hiep, 2026-12-26). Thay phần chọn nhà cung cấp cloud của ADR-0002 cho bản cá nhân. Một phần được thay bằng ADR-0011 (2026-12-30).
**Deciders:** Hiep

## Context
Hiep muốn transcript miễn phí, audio không rời khỏi máy của mình, app tự gửi file sang PC, và một bản riêng khóa transcript để có thể thu phí sau này.

## Decision

### Hai bản từ một source
`EXPO_PUBLIC_EDITION` chọn bản lúc build.

| | `personal` | `public` |
|---|---|---|
| Tên, package | Meeting Notes, `com.meetingnotes.spike` | Meeting Notes Public, `com.meetingnotes.app` |
| Transcript | Mở, chạy trên PC của Hiep | Khóa, chạm vào chỉ hiện thông báo |
| Code gửi file | Có | Không có trong bundle |

Bản `public` không chứa code transcript, nên không có gì để bẻ khóa trong app. Khi bán, quyền dùng phải do máy chủ kiểm tra, app chỉ hiển thị kết quả.

### App trên PC (`pc/`)
- Python, chạy bằng `MeetingNotesPC.vbs`. Mọi thứ tải về nằm trong `%USERPROFILE%\.meeting-notes-pc`.
- Chữ và timestamp: `faster-whisper` với `large-v3-turbo` trên GPU. Tự lùi về CPU nếu GPU lỗi lúc mở model.
- Người nói: pyannote `speaker-diarization-community-1` bản ONNX ([scriba-models](https://huggingface.co/daniel-g-c/scriba-models), CC BY 4.0, bên thứ ba chuyển đổi), chạy GPU qua DirectML, lùi về CPU nếu GPU lỗi. Các bước gom cụm (AHC, PLDA, VBx) viết trong `speakers.py`, `clustering.py`, `voices.py`, giữ nguyên tham số gốc. `setup.ps1` khóa phiên bản và kiểm SHA-256.
- Số người tự đếm. Nếu sai, nút Làm lại trong app cho chọn 2 đến 6 người.
- Mỗi file chạy trong một tiến trình riêng, để server luôn trả lời nhanh và hủy là dừng ngay.
- Ngôn ngữ tự nhận, chỉ giữa tiếng Anh và tiếng Việt. Một file chỉ có một ngôn ngữ chính.

### Gửi qua Wi-Fi, không dùng cáp
Cáp cần bật USB debugging và cài `adb`. Wi-Fi chỉ cần chung mạng.

### API trên PC, cổng 47865

| Method | Path | Việc làm |
|---|---|---|
| GET | `/v1/hello` | Nhận diện app PC khi tìm trong mạng |
| POST | `/v1/pair` | Đổi mã 8 số lấy token |
| GET | `/v1/session` | Kiểm tra token |
| PUT | `/v1/jobs/{id}?speakers=3` | Gửi audio, `speakers` (1 đến 10) không bắt buộc |
| GET | `/v1/jobs/{id}` | `queued`, `transcribing`, `done`, `failed` |
| GET | `/v1/jobs/{id}/result` | Lấy transcript |
| DELETE | `/v1/jobs/{id}` | Xóa mọi dữ liệu của job |

### Bảo mật
- HTTPS. Khóa CA tạo trên PC và không rời PC. App `personal` chỉ tin CA đó, nên không kết nối được máy chủ nào khác. Khi làm Google Drive phải thêm CA của hệ thống.
- Ghép nối chỉ mở 2 phút sau khi bấm nút trên PC, và PC báo khi có điện thoại mới (2026-12-28).
- APK ký bằng khóa riêng trong `%USERPROFILE%\.meeting-notes-signing`, qua `app/scripts/sign-apk.ps1`. Từ Android 9, cài đè lên bản ký khóa debug vẫn giữ bản ghi và ghép nối; bản ký khóa debug không cài đè ngược lại được (thử trên Android 12 ảo, 2026-12-28).
- Mã ghép nối đổi sau mỗi lần dùng và sau 5 lần sai, rồi khóa ghép nối 60 giây (HTTP 429). Trước đó không có khóa, nên máy trong cùng mạng có thể thử mã liên tục.
- Chỉ nhận kết nối từ địa chỉ mạng nội bộ, tối đa 32 kết nối cùng lúc. Header không lộ phiên bản Python.
- PC chỉ lưu hash của token, điện thoại giữ token trong Android Keystore.
- Audio trên PC bị xóa ngay khi có transcript. Transcript trên PC bị xóa khi điện thoại lưu xong. Phần còn sót bị xóa sau 48 giờ.
- File lỗi giữ lại tối đa 48 giờ, chỉ ghi tên loại lỗi, không ghi nội dung họp.

## Consequences
- Không tốn phí theo giờ, không có bên thứ ba nhận audio.
- PC phải bật, mở app và chung Wi-Fi. Không dùng được ở nơi khác nếu chưa có VPN.
- APK `personal` gắn với CA của một PC. Đổi PC hoặc xóa `.meeting-notes-pc\data` thì phải build lại APK.
- Mạng Wi-Fi có chặn thiết bị nói chuyện với nhau (Wi-Fi khách) thì không gửi được.

## Đo tách người nói (RTX 2060, 2026-12-26)
Dữ liệu: 7 cuộc họp tiếng Anh thật của [AMI Corpus](https://groups.inf.ed.ac.uk/ami/corpus/) (CC BY 4.0), ghi bằng một mic đặt trên bàn. Số đo là tỉ lệ từ bị gán sai người, chỉ tính lúc có một người nói. "Cũ" là `sherpa-onnx` của bản 0.5.0.

| Dữ liệu | Cũ | Mới, tự đếm | Mới, biết số người |
|---|---|---|---|
| ES2004a, 17 phút, 4 người | 65,6%, báo 48 người | 0,5%, báo 4 | 0,8% |
| IS1009a, 14 phút, 4 người | 65,0%, báo 41 người | 3,1%, báo 4 | 2,9% |
| IS1008a, 16 phút, 4 người | 42,2%, báo 36 người | 0,7%, báo 4 | 0,7% |
| 7 đoạn 2 phút, 1 đến 3 người | 21,6% | 1,3% | 1,4% |

Bản mới trên 4 cuộc họp không dùng để chỉnh: đoạn 2 phút sai 3,2% và đếm đúng 37/47, đoạn 5 phút sai 1,8% và đếm đúng 19/19. Trên 3 cuộc họp dùng để chỉnh kém hơn: 5,2% (14/26) và 3,8% (7/10). Đoạn ngắn thường thiếu một người chỉ nói vài từ.

Tốc độ cả hai bước: 17,5 phút audio mất 72 giây. Gom cụm cho 2 giờ mất 30 giây.

Chưa đo với giọng thật của Hiep, tiếng Việt, và lúc nhiều người nói chen nhau (mỗi từ chỉ gán cho một người).
