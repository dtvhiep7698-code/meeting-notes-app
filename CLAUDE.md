# Meeting Notes — Project Context

## Mục tiêu MVP
Ghi âm cuộc họp (điện thoại trước, thiết bị riêng sau) → lưu cục bộ → sau họp upload → transcript có timestamp và người nói → AI tạo ghi chú có cấu trúc → tùy chọn lưu Google Drive.

## Quyết định đã chốt (2026-12-15)
- App: Expo (React Native, TypeScript). Dev trên Windows, build iOS bằng EAS Build. Test Android trước.
- Backend: TypeScript/Node, deploy Google Cloud Run.
- Dịch realtime: phase 2. Data model chừa chỗ cho translation, không build trong MVP.

## Hiep đã duyệt (2026-12-24)
Chi tiết và lý do trong `docs/adr/`. ADR-0001 và ADR-0002 còn chờ kết quả thực tế.
- Ghi âm: `expo-audio`, một file AAC ADTS liên tục trong thư mục document (ADR-0001, chờ spike).
- **Ngôn ngữ: tiếng Anh là chính, tiếng Việt là phụ** (Hiep, 2026-12-25). Áp dụng cho STT, benchmark, dữ liệu mẫu. Notes luôn viết bằng tiếng Anh.
- **Hai bản app** (Hiep, 2026-12-26): `personal` tạo transcript trên điện thoại và gửi văn bản sang PC của Hiep qua Wi-Fi để viết ghi chú (ADR-0011, Hiep, 2026-12-30), nhận tiếng Anh và tiếng Việt (ADR-0012, 2027-01-01); `public` có transcript tiếng Anh offline và ghi chú AI viết ngay trên máy (ADR-0010, ADR-0013).
- **Bản public** (Hiep, 2026-12-29): tên app là **Red Memo Note** (Hiep, 2026-12-30), bản `personal` vẫn là Meeting Notes. Chỉ mở ở Mỹ trước. **Hiện là bản mẫu miễn phí** (Hiep, 2027-01-01): không có máy chủ, đăng nhập, thanh toán, tách người nói hay quảng cáo, màn hình giá đã gỡ. Chỉ làm gói trả phí khi bản mẫu có người dùng. Có nút ủng hộ tự nguyện mở trang Ko-fi trong trình duyệt (Hiep, 2027-01-02), không mở khóa gì. Nút ẩn khi `supportLink` trong `app/src/support/supportLink.ts` còn trống. Giá dự kiến (Hiep, 2026-12-31): Basic $5.99/tháng hoặc $59.99/năm, Pro $14.99/tháng hoặc $149.99/năm.
- Ngôn ngữ app theo ngôn ngữ máy: tiếng Việt nếu máy đặt tiếng Việt, còn lại là tiếng Anh. Mọi chữ hiển thị nằm trong `app/src/i18n/strings.ts`.
- LLM summary: `claude-opus-5-6` làm mốc, so sánh mù với model rẻ hơn (ADR-0003). Bản `personal`: app PC viết ghi chú bằng Gemma 4 E4B chạy ngay trên PC (mặc định, ADR-0009), hoặc bằng Claude API với key chỉ nằm trên PC (ADR-0008). Không gọi API của LM Studio vì nó ghi nội dung cuộc họp vào log. PC chỉ chứa một model: app PC gỡ model của LM Studio (Jarvis đang dùng), viết xong thì nạp lại (`lm_studio.py`, ADR-0011).
- Đổi tên bản ghi (Hiep, 2026-12-26): tên mới lưu riêng trong `titles.json`, không đổi tên file. Transcript, ghi chú và hàng đợi đều khóa theo tên file gốc. Đổi nhiều bản thì thêm `_1`, `_2`... từ cũ đến mới.
- Nút trong app chỉ có icon, không có chữ (Hiep, 2026-12-26). Tên nút vẫn phải có trong `accessibilityLabel`.
- Backend tạm: Cloud Storage + Firestore + Cloud Tasks, xóa audio ngay sau STT, tối đa 48 giờ (ADR-0004).
- Drive: upload thẳng từ điện thoại, scope `drive.file` (ADR-0005).
- Thiết bị ghi âm riêng: đề xuất làm sau khi app chứng minh hữu ích (ADR-0006, chờ Hiep).

## Quy tắc bắt buộc
- Ghi audio xuống máy trước, không phụ thuộc mạng.
- Mọi secret (Google service account, LLM key) chỉ ở backend, không bao giờ trong app.
- Không log nội dung cuộc họp.
- Audio tự xóa 48 giờ sau khi có transcript. Audio chưa có transcript không bao giờ tự xóa khỏi máy.
- Sau mỗi job phải gọi xóa dữ liệu phía STT.
- Khóa `ca.key` chỉ nằm trong `%USERPROFILE%\.meeting-notes-pc\data`, không đưa vào repo hay APK.
- Khóa ký APK chỉ nằm trong `%USERPROFILE%\.meeting-notes-signing`, không đưa vào repo. Mọi APK giao cho Hiep phải ký lại bằng `app/scripts/sign-apk.ps1`, nếu không sẽ không cài đè được.
- Dữ liệu user sửa lưu tách khỏi transcript gốc.
- Xin quyền mic, chỉ báo đang ghi rõ ràng, thông báo dữ liệu gửi đi đâu.
- Action item: không bịa owner/deadline nếu transcript không nói rõ → null.
- Drive chỉ chạy sau khi user bật và cấp quyền OAuth, scope hẹp nhất, resumable upload.
- Ghi file bằng `writeSync` hoặc `writeSafely`. `File.write()` của `expo-file-system` chạy nền, dùng chung với `moveSync` từng làm file 0 byte.
- Code: tên tiếng Anh, không tự thêm comment.

## Lệnh
- Trong `app/`: `npm test`, `npm run typecheck`, `npx expo-doctor`.
- Chọn bản khi build: `EXPO_PUBLIC_EDITION=personal` hoặc `public`, rồi `npx expo prebuild --clean`. Không đặt thì ra `public`. Cả hai bản cần `npm run speech-model` trước (tải model, không đưa vào repo).
- Trong `pc/`: `setup.ps1` cài mọi thứ và chép chứng chỉ sang `app/certs/`, `MeetingNotesPC.vbs` mở app. Sau khi sửa code PC phải đóng và mở lại app PC, vì tiến trình con nạp code mới từ đĩa. Test: `& "$HOME\.meeting-notes-pc\venv\Scripts\python.exe" -m unittest discover -s tests -t .`
- `npm ci` cần `RNLLAMA_SKIP_POSTINSTALL=1`. `llama.rn` được biên dịch từ mã nguồn, nên không cần bản dựng sẵn mà nó tải về. Trong Git Bash bước đó còn bị lỗi giải nén.
- Máy ảo x86_64 nhận cả ABI arm64, nên `llama.rn` dùng thư viện dự phòng rất chậm. Đừng lấy tốc độ trên máy ảo để nói về điện thoại.
- Bundle local cần đường dẫn thư mục ngắn: Windows giới hạn 260 ký tự, nếu quá sẽ báo `hermesc.exe ENOENT`.

## Tài liệu
- `docs/01-scope.md`: bản gốc của ChatGPT, không sửa. Chỗ nào nói SwiftUI/iPhone trước thì theo file này.
- `docs/02-architecture.md`: data flow, so sánh, chi phí, rủi ro, spike plan, milestone.
- `docs/spike-recording.md`: cách test S1–S11 và bảng kết quả.
- `docs/api-contract.md`: endpoint, type, trạng thái, mã lỗi.

## Trạng thái
- [x] Bước 1: ADR, data flow, so sánh STT/LLM, chi phí/giờ audio, spike plan
- [ ] Bước 2: Spike ghi âm Expo trên máy thật, S8 và S11 đạt trên Android 12. APK 0.1.1 viết lại nút Nghe và có thanh trượt, Hiep xác nhận nghe được trên máy thật. APK 0.3.0 có giao diện đỏ đen, logo dao găm và màn hình loading, đạt trên Android 12 ảo. APK 0.3.1 vá lỗi `expo-audio` không kết nối được dịch vụ ghi âm (xem `docs/spike-recording.md`), chờ Hiep xác nhận. APK 0.4.0 có khung tactical, chỉ ghi AAC, bỏ tab Cài đặt. S5a đạt, S1, S2 mới thử ngắn, S3 chưa test được vì máy không gọi được, còn S4, S6, S9, S10
- [x] Bước 2b: Đo tách người nói với cuộc họp tiếng Anh thật, 3 đến 4 người (AMI). Bản cũ sai 42 đến 66% số từ, bản mới dưới 4%. Số đo trong ADR-0007
- [x] Bước 3: Transcript trên PC (ADR-0007). Hiep đã ghép nối và transcript được trên máy thật với 0.5.0. APK 0.6.0 (tách người nói mới, chọn số người khi làm lại, nút Copy, khóa ghép nối) đạt trên Android 12 ảo, Hiep xác nhận nhận đúng người nói trên máy thật (2026-12-26). Backend cloud cho bản `public` để sau
- [ ] Bước 4: Ghi chú AI bằng Gemma trên PC (0.8.0, ADR-0009), Claude là tùy chọn (ADR-0008). Còn chờ Hiep thử với cuộc họp thật. Claude thật chưa thử vì chưa có API key
- [x] Bước 4a: Bản personal tạo transcript trên máy, PC chỉ viết ghi chú và mượn rồi trả model của Jarvis (0.10.0, ADR-0011). Đạt trên Android 12 ảo với PC thật, chờ Hiep thử trên máy thật
- [x] Bước 4a2: Transcript tiếng Việt trên máy cho bản personal (0.11.0, ADR-0012). Đạt trên Android 12 ảo, chờ Hiep thử trên máy thật
- [ ] Bước 4b: Đã có đổi tên, chọn nhiều để đổi tên hoặc xóa (0.7.0). Còn xem theo ngày, tìm kiếm, sửa, đánh dấu, tự xóa audio
- [ ] Bước 4c: Bản public. Đã có transcript offline (0.9.0, ADR-0010) và ghi chú AI trên máy (0.12.0, ADR-0013). Còn chờ Hiep thử trên Moto G Play 2024, rồi chính sách riêng tư và test kín trên Play
- [ ] Bước 5: Google Drive OAuth + resumable upload
- [ ] Bước 6: Privacy, xóa dữ liệu, đóng gói (TestFlight / Play internal testing)
