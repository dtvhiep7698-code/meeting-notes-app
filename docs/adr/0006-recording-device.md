# ADR-0006: Thiết bị ghi âm riêng

**Status:** Proposed
**Date:** 2026-12-25
**Deciders:** Hiep

## Context
Hiep muốn một thiết bị bấm nút để ghi, đeo người hoặc đặt bàn. Thiết bị lưu file, điện thoại nhận file rồi tải lên máy chủ. Đây là thêm firmware, phần cứng, pin, vỏ và Bluetooth vào một dự án chưa có transcript đầu tiên.

## Decision
Đi theo 3 chặng, chỉ sang chặng sau khi chặng trước đạt:

| Chặng | Ghi bằng | Trả lời câu hỏi | Đạt khi |
|---|---|---|---|
| A | Điện thoại (app spike hiện có) | Transcript, người nói và ghi chú có dùng được không? | Hiep dùng thật 5 cuộc họp và thấy hữu ích |
| B | Thiết bị có sẵn hoặc dev board | Đeo hay đặt bàn? Bluetooth và pin có đủ không? | File qua Bluetooth không lỗi; pin đủ một ngày họp |
| C | Thiết bị riêng | Vỏ, nút, đèn, rung, sản xuất | Quyết định sau B |

Toàn bộ máy chủ và phần lớn app dùng lại được vì file từ thiết bị vào cùng API: `parts[]` với `audio/ogg`.

## Vì sao chưa làm thiết bị ngay
- Nếu transcript nhiều người nói không đủ tốt thì thiết bị nào cũng vô ích. Chặng A kiểm tra điều này không tốn tiền phần cứng.
- Thử vị trí micro không cần thiết bị: đặt điện thoại lên bàn hoặc cài trong túi áo ngực.

## Options cho chặng B

| | Omi CV1 | XIAO nRF52840 Sense |
|---|---|---|
| Có sẵn | Thành phẩm, $129 [1] | Board trần, phải tự thêm bộ nhớ, pin, nút, vỏ |
| Micro | 2 [2] | 1 [4] |
| Bộ nhớ | 512 MB [2] | 2 MB onboard [4] |
| Mở | Thiết kế phần cứng MIT [2] | Tự viết firmware |
| Chưa rõ | Nút bấm, rung, mã hóa trên máy, giao thức lấy file offline không có trong docs đã đọc [2][3] | Mọi thứ phải tự làm |

Nghiêng về Omi CV1 để thử, nhưng **chưa nên mua** trước khi chặng A đạt.

## Yêu cầu cho thiết bị

| Mục | Yêu cầu |
|---|---|
| Ghi | Bấm để bắt đầu, bấm để dừng. Không tự ghi |
| Báo hiệu | Đèn sáng suốt lúc ghi; rung khi bắt đầu, dừng, lỗi, sắp đầy |
| Audio | Opus mono 16 kHz khoảng 24 kbps, 10,8 MB mỗi giờ |
| Truyền | Bluetooth, tiếp tục được từ chỗ đứt, kiểm tra SHA-256 |
| Xóa trên thiết bị | Chỉ sau khi điện thoại xác nhận đủ file |
| Mã hóa | Mã hóa file trên thiết bị, khóa trao đổi lúc ghép đôi |
| Đầy bộ nhớ | Dừng ghi và báo. Không ghi đè file chưa đồng bộ |
| Hết pin | Phần đã ghi vẫn đọc được |

Truyền 1 giờ audio qua Bluetooth: khoảng 1 phút ở tốc độ phòng lab 1.363 kbps giữa hai board Nordic [5], khoảng 3,6 phút nếu chỉ đạt 400 kbps. Con số 400 là giả định, tốc độ với điện thoại thật chưa đo. Kết luận: không cần Wi-Fi trên thiết bị.

## Consequences
- Ghi bằng thiết bị giúp tránh các rủi ro ghi nền của điện thoại, kể cả trên iPhone.
- Trong chặng A chỉ cần S8, S11, S1, S3 đạt. Các mục spike khác không chặn tiến độ.
- Chặng C cần người làm phần cứng, và cần kiểm tra chứng nhận vô tuyến ở nơi bán.

## Nguồn
1. https://www.omi.me
2. https://docs.omi.me/doc/hardware/consumer
3. https://docs.omi.me/doc/developer/Protocol
4. https://wiki.seeedstudio.com/XIAO_BLE/
5. https://devzone.nordicsemi.com/f/nordic-q-a/124806/maximum-ble-throughput-on-nrf5340-for-1m-phy-and-2m-phy
