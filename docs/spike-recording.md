# Spike ghi âm Android — cách test

## Cách đọc kết quả
Sau mỗi kịch bản, bấm **Kiểm tra** ở bản ghi:
- **Audio thật**: đo từ nội dung file.
- **Đồng hồ**: thời gian từ lúc bắt đầu tới lúc dừng (hoặc tới log cuối nếu app bị kill).
- **Lệch**: số quan trọng nhất. Âm nhiều nghĩa là mất audio.
- **Âm to nhất**: mức âm lớn nhất trong lúc ghi. Gần 0 dB là to, dưới khoảng -40 dB là rất nhỏ.
- **Mic im lặng**: số giây mic trả về 0, thường do cuộc gọi hoặc app khác chiếm mic.
- **Khoảng mất mẫu dài nhất**: chỉ cho biết JavaScript bị tạm dừng ở nền. Lớn không có nghĩa là mất audio.

File đủ dài vẫn có thể là im lặng, nên luôn bấm **Nghe** và nghe thử đầu, giữa, cuối.

## Trước khi test
- Sạc đầy, tắt chế độ tiết kiệm pin.
- Bật nhạc hoặc podcast gần điện thoại để dễ nghe chỗ bị mất.
- Từ APK 0.4.0 app chỉ ghi AAC. Nút S8, tab Cài đặt và lựa chọn M4A đã bỏ theo yêu cầu của Hiep (2026-12-26), nên không còn S5b.
- Làm bài ngắn trước. S1 để cuối.

## Kịch bản và kết quả

| ID | Cách làm | Đạt khi | Máy / Android | Kết quả |
|---|---|---|---|---|
| S1 | Ghi, khóa màn hình 60 phút, dừng | Lệch dưới 2 giây, nghe đủ | Máy tính bảng Android 12, chưa rõ tên máy | Đạt khi ghi ngắn (2026-12-26, APK 0.3.0). **Chưa đủ 60 phút** |
| S2 | Ghi, dùng app khác 30 phút, dừng | Như S1 | Máy tính bảng Android 12, chưa rõ tên máy | Đạt khi ghi ngắn (2026-12-26, APK 0.3.0). **Chưa đủ 30 phút** |
| S3 | Ghi 2 phút, nhờ người gọi tới, nghe máy 1 phút, ghi thêm 2 phút | Không crash, nghe được đoạn trước và sau cuộc gọi | Máy tính bảng Android 12, chưa rõ tên máy | **Chưa test**: máy của Hiep không gọi được (2026-12-26) |
| S4 | Ghi với tai nghe, rút ra giữa chừng. Lặp lại với Bluetooth | Ghi tiếp hoặc báo rõ, đoạn đã ghi còn nguyên | | |
| S5a | Ghi AAC 10 phút, Settings → Apps → Force stop, mở lại app | Đọc được, lệch dưới 5 giây, có dòng "Dừng bởi: app bị kill" | Máy tính bảng Android 12, chưa rõ tên máy | **Đạt**: lệch dưới 5 giây, có dòng "app bị kill" (2026-12-26, APK 0.3.0) |
| S5b | Như S5a với M4A | Chỉ để so sánh | | |
| S6 | Ghi, bấm Stop trên notification | App hiện "đã dừng từ bên ngoài app", không crash | | |
| S7 | Cài mới, từ chối quyền thông báo, ghi và khóa màn hình 5 phút | Như S1 | Android 12 | Không áp dụng: quyền này chỉ có từ Android 13 |
| S8 | Bấm nút "Start/Stop 20 lần" | Lỗi 0 | Máy tính bảng Android 12, chưa rõ tên máy | **Đạt**, lỗi 0 (2026-12-25, APK 0.1.0) |
| S9 | Bật chế độ máy bay, ghi 2 phút | Như S1 | | |
| S10 | Máy gần đầy bộ nhớ, ghi tới khi hết chỗ | Dừng an toàn, file cũ còn, có báo lỗi | | |
| S11 | Ghi 1 phút và dừng; không đóng app, ghi lần 2, khóa màn hình 5 phút | Như S1 | Máy tính bảng Android 12, chưa rõ tên máy | **Đạt** theo Hiep: lệch dưới 2 giây, nghe đủ, mic im lặng 0 giây (2026-12-25) |

S10 có thể bỏ qua nếu khó làm đầy bộ nhớ.

## Kiểm tra trên Android 12 ảo (APK 0.1.1, 2026-12-26 UTC)
Bản x86 chỉ để test, phần JavaScript giống từng byte với APK gửi Hiep. Máy ảo không có loa và mic thật.
- Đạt: cài đè 0.1.0 giữ bản ghi, nghe và kéo tua AAC và M4A, kéo tới cuối, chế độ rung, S8, ghi khi khóa màn hình 22 giây, bấm ghi khi đang phát, xóa.
- Bản 0.1.0 cũng phát được nhưng màn hình không báo gì. Lỗi nút Nghe trên máy Hiep chưa tái hiện được, nguyên nhân gốc chưa rõ.
- Hiep xác nhận nghe được trên máy thật với APK 0.1.1 (2026-12-25).

## Kiểm tra trên Android 12 ảo (APK 0.2.0, 2026-12-26 UTC)
Giao diện đỏ đen. Phần JavaScript của bản x86 giống từng byte với APK gửi Hiep.
- Đạt trên bản cuối: cài đè, mở app ngay sau khi máy khởi động, ghi và nghe lại AAC, kéo tua AAC, hộp xóa.
- Đạt trên bản build ngay trước (chỉ khác bố cục lúc đang ghi và chữ trong hộp xóa): khởi động lại máy 2 lần, S5a (161 frame, "app bị kill", nghe được), ghi M4A khi khóa màn hình 15 giây, kéo tua M4A, xóa, S8 lỗi 0.
- Bản build đầu crash 1 lần khi mở ngay sau khi máy khởi động: `The current activity is no longer available`. `StartupGate` chờ app active và thử lại. Chưa tái hiện lại được crash gốc, phần thử lại được kiểm bằng test giả lập.
- Chưa kiểm được: đồng hồ mức âm với tiếng thật, vì mic máy ảo chỉ trả về -72 dB.

## Kiểm tra trên Android 12 ảo (APK 0.3.0, 2026-12-26 UTC)
Logo mới (`src/ui/logoShapes.ts`, icon PNG tạo bằng `node scripts/render-icons.mts`) và màn hình loading.
- `StartupGate` chỉ mở giao diện khi app active, màn hình chính đã mount và đủ 2 giây. Lỗi khi mount thì thử lại tối đa 10 lần rồi báo lỗi.
- Đạt: cài đè, mở ngay sau khi khởi động lại máy, bấm icon 2 lần, ghi AAC khi khóa màn hình, nghe, kéo tua, Force stop khi đang ghi.
- Mở app bằng `adb am start` thì splash của Android 12 không hiện logo. Phải bấm icon để kiểm tra splash.

## Lỗi không ghi được trên máy thật (APK 0.3.0, sửa ở 0.3.1, 2026-12-26)
- Hiep bấm ghi và gặp: `The recording service connection has failed to connect with the recording service within 5000ms`.
- Nguyên nhân: `expo-audio` gọi `bindService` trước khi lưu `bindingContinuation`. Máy chậm hoặc bận thì `onServiceConnected` chạy trước và câu trả lời bị mất. Bản 59.0.4 vẫn còn lỗi.
- Tái hiện trên Android 12 ảo với 0.3.0: máy rảnh lỗi 0/6, máy quá tải lỗi 5/12.
- Sửa: `app/patches/expo-audio+58.0.12.patch`. `package.json` khóa `expo-audio` 58.0.12 và đặt `buildFromSource`, vì bản build sẵn không nhận patch. Nâng `expo-audio` thì phải xem lại patch.
- Sau khi sửa, cùng mức quá tải: lỗi 0/18.

## Kiểm tra trên Android 12 ảo (APK 0.3.1, 2026-12-26 UTC)
Nút ghi dùng chấm tròn đỏ, vòng tròn mức âm sáng theo tiếng (`src/ui/GaugeGlow.tsx`).
- Đạt: cài đè 0.3.0, ghi AAC khi khóa màn hình, nghe, kéo tua, Force stop khi đang ghi, S8 lỗi 0.
- Vòng sáng chỉ kiểm bằng bản test có mức âm giả lập, chưa kiểm với tiếng thật.
- Cuộc gọi giả lập (chạy trên 0.3.0): không crash, file 29 giây lệch -0.1 giây, mic im lặng 10 giây trong lúc gọi. Không thay cho S3 trên máy thật.

## Kiểm tra trên Android 12 ảo (APK 0.4.0, 2026-12-26 UTC)
Khung tactical theo hình mẫu của Hiep. Chỉ hai viền bên của đồng hồ sáng theo tiếng (`src/ui/SideGlow.tsx`).
- Mức âm tách ra `src/meter.ts`, nên lúc ghi chỉ đồng hồ và vòng sóng được vẽ lại. Danh sách bản ghi dùng `FlatList`.
- `plugins/withSlimAndroid.js` bỏ thư viện GIF, WebP và tài nguyên thừa. APK 23,8 MB xuống 22,6 MB.
- So với 0.3.1 trên cùng máy ảo: CPU lúc ghi 13% xuống 6% một nhân. RAM lúc chờ 91 xuống 84 MB, lúc ghi 99 lên 105 MB.
- Đạt: cài đè 0.3.1, ghi khi khóa màn hình, Kiểm tra, nghe, kéo tua, xóa, Force stop khi đang ghi, bấm ghi khi máy quá tải 8/8.
- Đạt trên bản build ngay trước (chỉ khác cách vẽ khung và sóng): nghe và kéo tua M4A cũ, bố cục cỡ máy tính bảng 800 dp.
- Vòng sóng chỉ kiểm bằng mức âm giả lập, chưa kiểm với tiếng thật.

## Kiểm tra trên Android 12 ảo (APK 0.5.0, 2026-12-26 UTC)
Hai bản `personal` và `public` (ADR-0007). Ngôn ngữ app theo máy. PC thử là PC của Hiep, giọng thử là giọng máy.
- Đạt, bản `personal`: cài đè giữ bản ghi, tìm PC, ghép nối, mã sai bị từ chối, tự gửi sau khi ghi, xem, đổi tên người nói, nghe từ một câu, gửi văn bản, làm lại, hủy giữa chừng, xóa.
- Đạt khi có lỗi: PC tắt thì chờ và thử lại, app bị tắt giữa chừng thì chạy tiếp, bản ghi im lặng báo "Không tìm thấy tiếng nói".
- Đạt, bản `public`: ghi, nghe, nút transcript khóa, không có tab PC, cài song song với bản `personal`.
- Đổi ngôn ngữ máy khi đang ghi: vẫn ghi tiếp, chữ đổi ngay. Bản build đầu của 0.5.0 bị tạo lại màn hình và nhảy về tab đầu, sửa bằng `plugins/withStableActivity.js`.
- Chưa kiểm: máy thật, Wi-Fi thật qua Windows Firewall, giọng người thật.

## Kiểm tra trên Android 12 ảo (APK 0.6.0, 2026-12-26 UTC)
Tách người nói mới, nút Copy, chọn số người khi Làm lại, báo khi ghép nối bị khóa.
- Đạt, bản `personal`: cài đè 0.5.0, 5 mã sai rồi bị khóa, ghép lại sau 60 giây, đoạn 2 phút có 3 người thật ra đúng 3 người, làm lại với 2 người, copy rồi dán, gửi văn bản, tắt mở app vẫn còn ghép nối, tự gửi sau khi ghi.
- Đạt, bản `public`: không có tab PC, nút transcript khóa.
- Hiep xác nhận trên máy thật (2026-12-26): nhận đúng người nói.
- Chưa kiểm: tiếng Việt, cuộc họp dài trên máy thật.

## Kiểm tra trên Android 12 ảo (APK 0.7.0, 2026-12-27 UTC)
Ghi chú AI, đổi tên, chọn nhiều, nút chỉ có icon, thời gian tạo trong mục thông tin.
- Claude giả lập trên PC thử, chưa gọi Claude thật vì cần API key của Hiep.
- Đạt, ghi chú AI: báo khi PC chưa có key, tạo, làm lại, tắt app giữa chừng rồi mở lại vẫn nhận kết quả, mất kết nối thì chờ và thử lại, hết credit thì báo và giữ bản cũ, đổi tên người nói hiện đúng trong ghi chú, nghe từ một việc cần làm, gửi văn bản. Người làm và hạn do Claude giả lập bịa ra bị loại bỏ.
- Đạt, danh sách: đổi tên một bản và nhiều bản, để trống thì về ngày giờ, chọn tất cả, chạm giữ để chọn, nút Back thoát chế độ chọn, xóa 3 bản cùng transcript, ghi chú và tên, gửi file theo tên mới, tên còn nguyên sau khi mở lại app.
- Đạt: làm lại transcript thì xóa ghi chú cũ, nút khóa khi đang ghi, bản ghi mới đọc và nghe được.
- Đạt, bản `public`: không có tab PC, nút transcript khóa, bundle không chứa code gọi PC. Bản `personal` hiển thị đúng khi máy đặt tiếng Anh.
- Phần JavaScript của bản x86 giống từng byte với APK gửi Hiep.
- Chưa kiểm: Claude thật, máy thật.

### Lỗi ghi file rỗng (có từ 0.5.0, sửa ở 0.7.0)
- Triệu chứng: `titles.json` và `pending.json` còn 0 byte, nội dung nằm trong file `.part`. Tái hiện 3/22 lần lưu trên máy ảo.
- Nguyên nhân: `File.write()` chạy nền, `moveSync()` đổi tên file trước khi nội dung được ghi. Transcript và hàng đợi cũng dùng cách ghi này.
- Sửa: `src/safeFile.ts` dùng `writeSync`. Khi mở app, `recoverPartials` lấy lại nội dung từ file `.part` nếu file chính rỗng.
- Sau khi sửa: 40/40 lần lưu đúng. Transcript bị làm hỏng cố ý theo đúng triệu chứng được khôi phục nguyên vẹn khi mở app.

## Ghi chú bằng Gemma 4 E4B trên PC (0.8.0, 2026-12-27)
Transcript do Claude soạn, có đáp án và có bẫy (đổi hạn, đổi người làm, đề xuất bị bác, lời mời rút lại). Không phải cuộc họp thật.

| Bài thử | Bắt đúng việc | Việc thừa | Thời gian |
|---|---|---|---|
| Họp dự án, khoảng 6 phút | 6/6 | 1 (xem ngân sách) | 60 giây |
| Họp kho hàng, khoảng 5 phút | 5/5 | 0 | 51 giây |
| Họp trộn Anh Việt | 3/3 | 0 | 47 giây |
| Họp đào tạo, có lỗi nhận dạng | 4/4 | 1 (việc đã có người đặt lịch) | 61 giây |
| Trò chuyện không có việc | 0 | 0 | 41 giây |
| Ghép bốn cuộc, hạn đổi ở cuối | 14/14 | 1 | 3 phút 48 giây |
| Khoảng 69 phút, ghép từ bản đổi tên của các cuộc trên | Chạy hết, không chấm vì nội dung quá giống nhau | có một đề xuất bị bác lọt vào | 21 phút 39 giây |

- Mọi ngày hạn trong sáu bài đầu đều đúng.
- Điểm yếu: thỉnh thoảng thêm việc không cần, tóm tắt có thể sai chi tiết (một lần viết hạn mới là "sớm hơn" dù muộn hơn).
- Không có tên người làm hay hạn nào không có trong transcript.

### Kiểm tra app 0.8.0 trên Android 12 ảo, với Gemma thật
- Đạt: cài đè 0.7.0, tạo ghi chú từ điện thoại, tên người nói trên điện thoại hiện đúng, cuộc họp 13 phút có hiện phần trăm, tắt app giữa chừng rồi mở lại vẫn nhận kết quả.
- Đạt: PC đổi sang Claude giữa chừng thì không gửi và hiện lại nội dung cần đồng ý, thiếu key, mất kết nối rồi thử lại, hủy thì Gemma tắt ngay.
- Đạt trên PC: Whisper chờ Gemma xong mới chạy, app PC bị tắt đột ngột không để sót `llama-server`, báo `GEMMA_IN_USE` khi LM Studio đang mở model.
- Lần chạy qua app đủ 14/14 việc, nhưng một việc thiếu hạn và một việc thiếu người làm.
- Chưa kiểm: máy thật, cuộc họp thật, Claude thật, cửa sổ PC mới do Hiep bấm.

## Quyết định sau spike
- S1, S2, S3, S5a, S11 đều đạt → ADR-0001 chuyển `Accepted`.
- Một trong các mục trên không đạt sau khi đổi cấu hình → viết Expo Module bằng Kotlin.
