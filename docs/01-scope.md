# Bước 1 — Chốt phạm vi và kiến trúc MVP

**Ngày:** 15/12/2026  
**Mục tiêu:** tạo app iPhone đơn giản để ghi âm cuộc họp, chuyển âm thanh thành transcript và tạo ghi chú dễ theo dõi. Dịch trực tiếp là giai đoạn sau.

## 1. Quyết định sản phẩm cho MVP

### Luồng người dùng

1. Người dùng tạo phiên họp, đặt tiêu đề và chọn ngôn ngữ nói.
2. App xin quyền microphone và hiển thị thông báo rõ ràng trước khi ghi.
3. Người dùng bấm **Bắt đầu ghi**. App thu âm từ mic iPhone và lưu file cục bộ ngay trong lúc ghi.
4. Người dùng bấm **Kết thúc**. Bản ghi được giữ trên máy, kể cả khi mạng yếu hoặc mất kết nối.
5. App chuyển bản ghi thành transcript có mốc thời gian.
6. App tạo ghi chú theo cấu trúc: **Tóm tắt, Chủ đề chính, Quyết định, Việc cần làm, Câu hỏi còn mở**.
7. Người dùng xem/sửa ghi chú, rồi có thể chọn lưu bản ghi và/hoặc ghi chú lên Google Drive.

### Bao gồm

- Ghi âm một phiên họp tại một thời điểm.
- Lưu bản ghi cục bộ và danh sách phiên họp.
- Transcript sau khi kết thúc phiên, có trạng thái xử lý và lỗi có thể thử lại.
- Tạo ghi chú có cấu trúc từ transcript.
- Sửa, chia sẻ/xuất và xóa bản ghi, transcript, ghi chú.
- Kết nối Google Drive là tùy chọn; người dùng chọn lưu loại nội dung nào.
- Tiếng Anh và tiếng Việt là ngôn ngữ khởi điểm dự kiến; xác nhận bằng thử nghiệm nhận dạng ở bước kế tiếp.

### Chưa bao gồm

- Dịch trực tiếp, phụ đề trực tiếp, TTS.
- Ghi âm âm thanh nội bộ từ Zoom/Teams/cuộc gọi điện thoại.
- Nhận diện chính xác từng người nói hoặc gán tên người nói.
- Cộng tác nhiều người, lịch họp, web dashboard, tài khoản người dùng riêng của app.

## 2. Kiến trúc đề xuất

```text
Ứng dụng iPhone (SwiftUI)
  ├─ AVAudioSession / AVAudioEngine: thu mic
  ├─ Lưu file audio cục bộ và trạng thái phiên
  ├─ Gửi audio sau họp khi có mạng
  └─ Hiển thị transcript, ghi chú và tiến độ
            │ HTTPS + xác thực người dùng
            ▼
Backend tối giản (Cloud Run hoặc nền tảng tương đương)
  ├─ Nhận file, kiểm tra định dạng/kích thước
  ├─ Gửi audio tới Google Cloud Speech-to-Text batch
  ├─ Gửi transcript tới LLM để tạo ghi chú JSON có cấu trúc
  ├─ Trả kết quả và trạng thái xử lý cho app
  └─ Không ghi nội dung cuộc họp vào log; xóa bản sao tạm theo chính sách
            │
            ├── Google Cloud Speech-to-Text
            ├── Nhà cung cấp LLM (chưa chốt)
            └── Google Drive API (ủy quyền OAuth của người dùng)
```

### Lý do chọn xử lý sau cuộc họp

Ưu tiên hiện tại là ghi âm tin cậy và tạo note. Xử lý sau họp giúp tránh độ phức tạp của streaming/gRPC và reconnect, trong khi vẫn giữ được bản ghi đầy đủ nếu mạng rớt. Google Cloud Speech-to-Text hỗ trợ nhận dạng dài theo cơ chế batch; streaming có giới hạn mỗi luồng và cần cơ chế chia luồng nếu dùng cho cuộc họp dài. Dịch trực tiếp có thể thêm sau mà không cần thay đổi định dạng dữ liệu phiên.

**Phương án dự phòng cần đánh giá:** Apple Speech framework/on-device cho transcript không cần tải audio lên đám mây. Cần kiểm tra ngôn ngữ, chất lượng trên thiết bị mục tiêu, hỗ trợ thiết bị và khả năng chạy ngoại tuyến trước khi chọn thay Google STT.

### Quy tắc dữ liệu và bảo mật

- Ghi audio xuống máy trước; không phụ thuộc mạng để hoàn tất ghi âm.
- Chỉ tải audio lên sau khi người dùng kết thúc phiên và thấy rõ trạng thái tải/xử lý.
- Có tùy chọn xóa audio cục bộ sau khi transcript thành công, mặc định giữ cho tới khi người dùng chọn.
- Không đưa Google service account key, LLM key hoặc bí mật backend vào app iOS.
- Google Drive dùng OAuth người dùng và phạm vi quyền tối thiểu; lưu tệp bằng resumable upload.
- Thông báo rõ audio/transcript có thể được gửi tới Google và nhà cung cấp AI; cung cấp thao tác xóa dữ liệu.
- Xử lý từ chối quyền mic, cuộc gọi/ngắt audio, app bị đóng, hết dung lượng, mất mạng, lỗi API và thử lại.

## 3. Mô hình dữ liệu sơ bộ

```text
Meeting
- id, title, startedAt, endedAt, sourceLanguage, status
- localAudioURL, remoteAudioRef (optional), duration
- transcriptStatus, summaryStatus, driveStatus

TranscriptSegment
- id, meetingId, startTime, endTime, text, confidence (optional)

MeetingNotes
- meetingId, summary, keyPoints[], decisions[], actionItems[], openQuestions[]
- generatedAt, modelVersion (optional)

ActionItem
- text, owner (nullable), dueDate (nullable), sourceSegmentIds[]
```

Không cho AI tự bịa người phụ trách/hạn: nếu transcript không nêu thì để trống/null. Cho phép người dùng sửa kết quả.

## 4. Quyết định đang để mở (Claude cần nghiên cứu, đề xuất mặc định)

1. **Nhận dạng giọng nói:** so sánh Google Cloud STT batch và Apple Speech cho tiếng Việt/Anh; đề xuất một lựa chọn MVP dựa trên độ chính xác, giá, riêng tư, thời gian triển khai và xử lý offline.
2. **LLM tạo note:** đề xuất nhà cung cấp, định dạng đầu ra JSON, giới hạn dữ liệu gửi đi, chi phí ước tính mỗi giờ họp.
3. **Backend và lưu trữ:** chọn stack triển khai tối giản; xác định audio có được lưu trên cloud tạm thời hay chỉ chuyển tiếp và xóa sau xử lý.
4. **Google Drive:** chọn quyền OAuth hẹp nhất, xác định lưu audio, note, transcript riêng biệt và cách xử lý token.
5. **Phạm vi ngôn ngữ đầu tiên:** xác nhận Anh, Việt hay một ngôn ngữ trước qua mẫu audio kiểm thử.
6. **Thời lượng mục tiêu:** đề xuất giới hạn MVP ban đầu, ví dụ 60 phút/phiên, rồi điều chỉnh sau khi xác nhận giới hạn dịch vụ và thiết bị.

## 5. Điều kiện nghiệm thu MVP

- Ghi âm liên tục trong thời lượng mục tiêu, có chỉ báo đang ghi và thời lượng.
- Mạng tắt trong khi ghi không làm mất audio; phiên có thể tiếp tục xử lý sau khi mạng trở lại.
- Người dùng xem được tiến độ transcript/note, lỗi rõ ràng và có thể thử lại mà không tạo bản ghi trùng.
- Transcript giữ thứ tự và mốc thời gian; note tách được tóm tắt, quyết định và việc cần làm.
- AI không tự gán chủ sở hữu hoặc hạn nếu cuộc họp không nói rõ.
- Drive là tùy chọn, chỉ chạy sau khi người dùng cấp quyền và chọn nội dung cần lưu.
- Người dùng xóa được phiên cùng audio và dữ liệu liên quan theo chính sách đã công bố.
- Thử nghiệm trên iPhone thật: quyền mic, màn hình khóa/nền, cuộc gọi đến, tai nghe, hết dung lượng và mất mạng.

## 6. Giao Claude thực hiện bước 1

> Bạn là technical lead cho MVP iPhone ghi âm cuộc họp và tạo ghi chú. Dịch thời gian thực KHÔNG nằm trong MVP; thiết kế dữ liệu sao cho có thể thêm sau.
>
> Đọc tài liệu yêu cầu này và nghiên cứu tài liệu chính thức mới nhất của Apple/Google cho các lựa chọn liên quan. Chưa viết app. Hãy trả lại:
> 1. Architecture Decision Record cho lựa chọn ghi âm, speech-to-text (Google batch so với Apple Speech), LLM summary, backend, lưu trữ và Drive OAuth.
> 2. Sơ đồ luồng dữ liệu, gồm dữ liệu rời khỏi iPhone, nơi xử lý/lưu tạm và cách xóa.
> 3. Bảng so sánh lựa chọn theo chất lượng tiếng Việt/Anh, offline, riêng tư, chi phí, độ phức tạp và rủi ro.
> 4. Danh sách rủi ro kỹ thuật và thử nghiệm spike tối thiểu trên iPhone thật, đặc biệt kiểm tra thu âm khi khóa màn hình và khi có cuộc gọi đến.
> 5. API contract/backend endpoints, mô hình dữ liệu hoàn chỉnh và trạng thái xử lý phiên.
> 6. Ước tính chi phí theo 1 giờ audio, nêu giả định và nguồn giá chính thức; không đoán giá nếu chưa xác minh.
> 7. Chỉ ra quyết định nào cần chủ sản phẩm xác nhận; với các mục khác, đề xuất mặc định và giải thích ngắn.
>
> Kết thúc bằng một kế hoạch triển khai theo milestone và tiêu chí hoàn thành từng milestone. Chưa tạo tính năng dịch trực tiếp. Giữ secrets phía server, lưu audio cục bộ trước, không log nội dung nhạy cảm, và yêu cầu đồng ý/hiển thị chỉ báo ghi âm. Không tự tạo chủ sở hữu hoặc deadline trong action item nếu transcript không nói rõ.

## Tài liệu nền tảng để đối chiếu

- [Apple AVAudioSession: tiếp tục ghi khi app vào nền](https://developer.apple.com/documentation/AVFAudio/AVAudioSession/Category-swift.struct/record)
- [Google Cloud Speech-to-Text streaming và giới hạn](https://docs.cloud.google.com/speech-to-text/docs/quotas)
- [Google Cloud Translation API overview](https://docs.cloud.google.com/translate/docs/api-overview) — chỉ cần cho giai đoạn dịch sau.
- [Google Drive resumable uploads](https://developers.google.com/workspace/drive/api/guides/manage-uploads)
- [Apple App Review Guidelines: đồng ý và chỉ báo khi ghi](https://developer.apple.com/app-store/review/guidelines/)
