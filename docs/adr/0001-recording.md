# ADR-0001: Ghi âm bằng expo-audio

**Status:** Proposed, chốt sau spike Bước 2
**Date:** 2026-12-24
**Deciders:** Hiep

## Context
Yêu cầu quan trọng nhất là không mất bản ghi: khóa màn hình, app ở nền, có cuộc gọi đến hoặc app bị kill. Test Android trước.

Dữ kiện từ tài liệu chính thức:
- `expo-audio` (SDK 58) ghi nền trên Android bằng foreground service, có notification kèm nút stop. Cần `enableBackgroundRecording` và `allowsBackgroundRecording` [1].
- File mặc định nằm trong **cache**, hệ điều hành có thể xóa. Phải đặt `directory: 'document'` [1].
- Android 14+ không cho tạo microphone foreground service khi app đang ở nền [2].
- Khi có cuộc gọi, app thường không nhận được audio từ mic. App vẫn chạy nhưng nhận silence [3].
- Issue #52981 đang mở: `prepareToRecordAsync` có thể timeout, bấm Stop trên notification có thể crash khi có từ 2 recorder [4].

## Decision
Dùng `expo-audio`, **một recorder, một file liên tục** cho mỗi lần ghi:

```ts
const recordingOptions = {
  directory: "document",
  extension: ".aac",
  sampleRate: 16000,
  numberOfChannels: 1,
  bitRate: 48000,
  isMeteringEnabled: true,
  android: { outputFormat: "aac_adts", audioEncoder: "aac" },
} as const;
```

Đoạn trên chỉ dành cho Android. Cấu hình iOS quyết định khi làm iOS.

Một meeting có thể gồm nhiều `part` (ghi tiếp sau cuộc gọi hoặc sau crash). Mỗi part có `offsetMs` để ghép timestamp.

## Options Considered

| | A. ADTS liên tục | B. M4A cắt mỗi 5–15 phút | C. Một file M4A |
|---|---|---|---|
| App bị kill | Kỳ vọng đọc được tới frame cuối | Mất part đang ghi | Kỳ vọng mất cả file vì index MP4 ghi lúc stop |
| Ghi nền | Tạo service một lần | Có thể phải prepare lại ở nền, dễ dính [2] và [4] | Tạo service một lần |
| Khoảng hở audio | Không | Có thể có ở mỗi lần cắt | Không |
| Backend | Có thể phải đổi container sang M4A, tùy STT có nhận ADTS | Gửi thẳng | Gửi thẳng |

Hai ô "kỳ vọng" là suy luận từ cấu trúc container, **chưa test**. Spike S5 kiểm tra.

Nếu `expo-audio` không đạt: viết Expo Module nhỏ bằng Kotlin gọi `MediaRecorder`, giữ nguyên interface JS.

## Consequences
- Dễ hơn: không mất cả cuộc họp khi crash; STT nhận một file.
- Khó hơn: backend có thể cần remux bằng `ffmpeg -c copy`. Thử với STT ở bước benchmark.
- Không dùng Expo Go cho spike vì cần foreground service từ config plugin. Dùng APK `preview` chạy độc lập, không cần PC.
- `durationMillis` của `expo-audio` là đồng hồ, không phải độ dài audio. App phải tự đo từ file (`app/src/adts.ts`).
- Sau lần ghi đầu, recorder giữ nguyên kết nối tới service. Vì vậy phải test riêng lần ghi thứ hai khi khóa màn hình (S11).
- Tắt `allowBackup` để Android không tự sao lưu bản ghi lên cloud.
- Xem lại: `interruptionMode`, hành vi trên iOS.

## Nguồn
1. https://docs.expo.dev/versions/latest/sdk/audio/
2. https://developer.android.com/develop/background-work/services/fgs/restrictions-bg-start
3. https://developer.android.com/media/platform/sharing-audio-input
4. https://github.com/expo/expo/issues/52981
