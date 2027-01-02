# ADR-0013: Ghi chú AI viết ngay trên điện thoại cho bản public

**Status:** Accepted (Hiep, 2027-01-01). Thay phần gói, quảng cáo và summary của ADR-0010 cho tới khi bản mẫu có người dùng
**Date:** 2027-01-01
**Deciders:** Hiep

## Context
Hiep muốn biết có người dùng hay không trước khi làm gói trả phí. Bản mẫu phải có summary nhưng không được tốn tiền máy chủ. Điện thoại thử là Moto G Play 2024: RAM 4 GB, Snapdragon 680.

## Decision
1. **Model LFM3 1.7B Q4_0 của Liquid AI**, chạy bằng `llama.rn` ngay trên máy. Người dùng bấm tải một lần 1,05 GB từ Hugging Face, chỉ qua Wi-Fi. App kiểm tra SHA-256 trước khi dùng.
2. **Kiểm tra máy trước khi tải:** Android 11, chip 64-bit, RAM 4 GB, trống khoảng 2 GB. Thiếu hoặc không đọc được thì không tải. Ngưỡng ở `app/src/summary/model.ts`.
3. **Ghi âm và transcript luôn được ưu tiên.** Khi một trong hai chạy, summary dừng và trả RAM, rồi tự viết tiếp.
4. **Không bịa người làm và hạn chót.** Tên hoặc thời hạn chỉ được giữ khi có trong lời nói cách câu về việc đó tối đa hai đoạn. Không thì để trống.
5. **Cuộc họp dài được chia đoạn** khoảng 6.000 ký tự, rồi gộp thành một summary.
6. **Bỏ màn hình giá và quảng cáo.** Bỏ luôn SDK quảng cáo.
7. **Vá `llama.rn`:** bỏ dòng log in mã của transcript, vì từ đó đọc lại được nội dung cuộc họp. Chỉ build bốn biến thể thư viện CPU, bỏ phần Hexagon và OpenCL.

## Đo chọn model
Ba cuộc họp tiếng Anh, chạy trên PC.

| Model | Dung lượng | Kết quả |
|---|---|---|
| **LFM3 1.7B** | 1,05 GB | Đúng nhất về số liệu và hạn chót |
| Qwen3.5 2B | 1,28 GB | Bỏ sót việc và quyết định |
| Qwen3.5 0.8B | 0,53 GB | Bịa tên và ngày |
| LFM2.5 1.2B | 0,70 GB | Ghi "Me" làm người nhận việc |
| LFM2 2.6B Transcript | 1,48 GB | Đổi 3.500 thành 35.000 |

## Đo trong app
Android 12 ảo, x86_64, 4 nhân, RAM 3,7 GB. Thư viện của bản thử được build có AVX2, nên **tốc độ này không đại diện cho điện thoại**.

| Việc | Kết quả |
|---|---|
| Cuộc họp ngắn, khoảng 4 phút, màn hình tắt | 104 giây |
| Cuộc họp 48 phút, màn hình tắt | 557 giây |
| RAM cao nhất khi viết | 1,25 GB, trong đó khoảng 1 GB là file model mà Android thu hồi được |
| RAM cao nhất khi transcript vừa bắt đầu lúc đang viết | 1,53 GB, trong khoảng 6 giây |
| RAM sau khi viết xong | 105–122 MB |

## Consequences
- Không tốn tiền AI hay máy chủ. Nội dung cuộc họp không rời điện thoại.
- Chưa biết tốc độ, độ nóng và pin trên Moto G Play. Chip này không có lệnh tăng tốc AI, nên sẽ chậm hơn máy ảo.
- Model nhỏ vẫn bỏ sót việc, và đôi khi để trống tên đúng. Transcript sai nhiều thì ghi chú cũng kém.
- Giấy phép LFM cho dùng thương mại miễn phí khi doanh thu dưới 10 triệu USD mỗi năm, và phải kèm bản giấy phép trong app.
- Nâng cấp `llama.rn` thì phải kiểm tra lại bản vá log.
