# ADR-0010: Bản public: transcript offline, các gói và quảng cáo

**Status:** Accepted (Hiep, 2026-12-29). Từ 0.12.0, ADR-0013 thay phần gói, quảng cáo và summary (Hiep, 2027-01-01)
**Date:** 2026-12-29
**Deciders:** Hiep

## Context
Hiep chốt ngày 2026-12-29:
- Mở bán đầu tiên ở **Mỹ**.
- Gói miễn phí: ghi âm và transcript offline, không tách người nói. Không dùng AI cloud.
- Transcript cloud có tách người nói và summary chỉ có ở gói trả phí.
- Quảng cáo hiện lúc chờ ở **mọi gói**, kể cả gói trả phí.
- Người dùng bản public tự chọn ngôn ngữ của summary: tiếng Anh hoặc tiếng Việt. Bản `personal` vẫn luôn tiếng Anh.
- Chưa có tài khoản Play Console, Google Cloud, Groq và AdMob.

## Decision
1. **Model offline:** NVIDIA Parakeet TDT CTC 110M bản int8, chạy bằng sherpa-onnx 2.0.4 trong module Expo `modules/phone-transcriber`. Silero VAD cắt đoạn, tối đa 20 giây mỗi đoạn.
2. **Model nằm sẵn trong APK**, không tải sau. Không cần máy chủ và dùng được ngay khi không có mạng.
3. **Chạy nền** bằng foreground service loại `dataSync`. Nếu tiến trình bị kill giữa chừng thì job báo lỗi và chờ người dùng thử lại, không tự chạy lại, để tránh lặp crash trên máy thiếu RAM.
4. **Dùng lại hàng đợi của bản `personal`** (`createTranscriber`), chỉ thay phần gửi tới PC bằng module trên máy.
5. **Quảng cáo** là một ô 300x250 trên màn hình chờ, không cá nhân hóa. Không đặt ở màn hình ghi âm. Không có mạng thì ô này không hiện.
6. **Gợi ý gói** theo số giờ đã ghi trong 30 ngày, tính ngay trên máy.
7. Bản `personal` không chứa SDK quảng cáo (`react-native.config.js`). Từ 0.10.0 nó có cùng model offline (ADR-0011).

## Đo chọn model
Hai đoạn 5 phút của cuộc họp AMI EN2002a và EN2002c: mic đặt xa, nhiều người nói chồng nhau, tức là trường hợp khó. WER là tỷ lệ từ sai, càng thấp càng tốt. Đo trên PC với 2 luồng CPU.

| Model | WER hai đoạn | Thời gian so với audio | Kích thước |
|---|---|---|---|
| **Parakeet 110M CTC int8** | 40,9% / 35,4% | 0,05 | 132 MB |
| Parakeet 110M TDT int8 | 41,6% / 36,7% | 0,08 | 136 MB |
| Parakeet 0.6B Redux int4 | 36,2% / 31,1% | 0,32 | 388 MB |
| Moonshine base | 54,5% / 50,8% | 0,20 | 141 MB |

Đo trong app trên Android 12 ảo (x86_64, 4 nhân, 2 GB RAM, chạy chung PC với việc khác):

| Bản ghi | Thời gian xử lý | WER | RAM app |
|---|---|---|---|
| 5 phút, micro xa | 78 giây | 41,1% | - |
| 48 phút, micro xa, tắt màn hình | 6 phút 55 giây | 41,7% | khoảng 800 MB |

Bản arm64 cũng ra cùng kết quả (giống 96% số từ) khi chạy qua lớp dịch của máy ảo x86. Phải che `/sys/devices/system/cpu/cpu*/cache` trước, vì `cpuinfo` trong onnxruntime crash khi đọc thông tin chip x86. APK chỉ có arm64 không mở được trên máy ảo x86 vì SoLoader tìm `lib/x86_64`.

R8 phải giữ constructor của các lớp `RoomDatabase` (`consumer-rules.pro`), nếu không SDK quảng cáo làm app crash ngay khi mở.

Chưa đo trên điện thoại thật. Phần lớn lỗi ở bản 48 phút là từ bị bỏ sót (1.703 trên 6.575 từ), do người nói chồng nhau và ngồi xa micro.

## Yêu cầu máy
- Android 7.0 (API 24) trở lên, chip 64-bit (`arm64-v8a`), có micro. Mới test trên Android 12.
- Transcript offline dùng khoảng 800 MB RAM. Đã chạy được trên máy ảo 2 GB RAM, khuyên dùng từ 4 GB.
- Ghi âm tốn khoảng 22 MB mỗi giờ.

## Consequences
- Tên Red Memo Note (Hiep, 2026-12-30) thay cho Summary-Rednotes. Tên này gần giống "Redmi Note" của Xiaomi, phải tra thương hiệu ở Mỹ (USPTO) trước khi lên Play.
- Package `com.meetingnotes.app` không đổi được sau khi phát hành trên Play.
- App public nặng hơn khoảng 135 MB (APK arm64 157 MB) so với bản personal.
- Chỉ nhận tiếng Anh. Tiếng Việt cần model khác.
- Tách người nói ở gói trả phí nghĩa là Whisper trên Groq chưa đủ. Phải chọn lại STT hoặc thêm bước tách người nói, và tính lại giá trước khi mở bán.
- Play Console phải khai báo foreground service `dataSync` và mục "Contains ads".

## Còn phải làm trước khi mở bán
1. [ ] Hiep tạo tài khoản Play Console, AdMob, Google Cloud, Groq
2. [ ] Backend, đăng nhập Google, giới hạn giờ theo gói
3. [ ] Google Play Billing cho hai gói, thay nút "Not on sale yet"
4. [ ] ID quảng cáo thật (`ADMOB_APP_ID`, `EXPO_PUBLIC_AD_UNIT`), thông báo quyền riêng tư theo bang ở Mỹ và nút mở lại lựa chọn đó
5. [ ] Chính sách quyền riêng tư, xóa tài khoản, tên và hình trên store
6. [ ] Test kín 12 người trong 14 ngày
