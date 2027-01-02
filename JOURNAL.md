# Nhật ký Meeting Notes

Mục mới nhất ở trên. Mỗi pull request có một mục. Không sửa mục cũ; nếu sai thì thêm mục đính chính. Lý do chi tiết của các quyết định nằm trong [docs/adr](docs/adr/).

Không ghi nội dung cuộc họp, tên người tham gia hay khóa vào đây: repo này công khai.

## 2027-01-02: Nút ủng hộ tự nguyện trong Red Memo Note

- **Đã làm:** thêm mục ủng hộ ở tab AI notes của bản `public`. Nút mở trang Ko-fi trong trình duyệt. App không xử lý tiền và không mở thêm tính năng nào cho người ủng hộ.
- **Quyết định:** Hiep chọn Ko-fi. Nút ẩn cho tới khi có link thật, nên app chưa đổi gì với người dùng.
- **Chưa rõ:** chính sách Google Play miễn dùng hệ thống thanh toán của họ cho tiền tip gửi "creator" nếu nhận đủ 100%, nhưng không nói người làm app có được tính không. Cần hỏi Google trước khi đưa bản có nút lên Play.
- **Kiểm tra:** kiểm tra kiểu và 102 test app đạt. Trên Android 12 ảo, với link thử: nút mở đúng trang Ko-fi trong Chrome, máy không có trình duyệt thì app hiện địa chỉ trang, chữ tiếng Anh và tiếng Việt đúng, app không sập. Chưa thử trên điện thoại thật.
- **Tiếp theo:** Hiep tạo trang Ko-fi và gửi link.

## 2027-01-01: Bản mẫu miễn phí của Red Memo Note có ghi chú AI trên máy (0.12.0)

- **Đã làm:** bản `public` viết tóm tắt, quyết định và việc cần làm ngay trên điện thoại. Người dùng tải model một lần, 1,05 GB, sau khi app kiểm tra máy. Bỏ màn hình giá và quảng cáo.
- **Quyết định:** dùng LFM3 1.7B vì đúng nhất trong năm model đã đo. RAM tối thiểu 4 GB để chạy được trên Moto G Play 2024 ([ADR-0013](docs/adr/0013-notes-on-phone.md)).
- **Sửa trong lúc thử:** bật ghi âm khi đang viết ghi chú từng làm sập màn hình và mất lần ghi. Cố định 4 luồng CPU làm máy 4 nhân chậm đi nhiều lần. `llama.rn` in mã của transcript ra log, đã vá. App từng ghi một người nói ở đoạn khác làm người nhận việc.
- **Kiểm tra:** 100 test app đạt. Trên Android 12 ảo, RAM 3,7 GB: cuộc họp 48 phút viết xong trong 557 giây, RAM cao nhất 1,25 GB, log không có nội dung cuộc họp, app không sập. Đã thử mất Wi-Fi, hết dung lượng, file hỏng, hủy, tắt app giữa chừng, tắt màn hình và máy 2 GB RAM. Chưa thử trên điện thoại thật, nên chưa biết tốc độ, độ nóng và pin.
- **Tiếp theo:** Hiep thử trên Moto G Play 2024 và đo thời gian viết một ghi chú.

## 2027-01-01: Transcript tiếng Việt cho Meeting Notes (0.11.0)

- **Đã làm:** bản `personal` tạo transcript tiếng Việt ngay trên điện thoại và tự nhận từng đoạn là tiếng Anh hay tiếng Việt. Phần PC hiểu ngày hạn viết bằng chữ, như "ngày mười lăm tháng một".
- **Quyết định:** dùng Zipformer vì sai ít và giấy phép cho phép dùng thương mại. Chạy lần lượt từng model để máy ít RAM không bị tắt app. Bản `public` không đổi ([ADR-0012](docs/adr/0012-vietnamese-on-phone.md)).
- **Kiểm tra:** 84 test app và 69 test PC đạt. Trên Android 12 ảo: tiếng Việt sai 14,4% số từ, tiếng Anh giống bản cũ từng chữ, không crash. Gemma viết đúng ghi chú từ một cuộc họp giả bằng tiếng Việt. Chưa thử trên điện thoại thật.
- **Tiếp theo:** Hiep thử APK 0.11.0 với một cuộc họp tiếng Việt thật.

## 2026-12-31: Giá mới cho Red Memo Note

- **Đã làm:** màn hình gói hiện giá mới: Basic $5.99/tháng hoặc $59.99/năm, Pro $14.99/tháng hoặc $149.99/năm. Số giờ giữ nguyên 20 và 60.
- **Quyết định:** Hiep chốt giá mới vì giá cũ chưa tính chi phí tách người nói.
- **Kiểm tra:** kiểm tra kiểu và 78 test app đạt. Bốn mức giá hiện đúng trên Android 12 ảo, app không crash. Chưa thử trên điện thoại thật.
- **Tiếp theo:** các gói vẫn chưa bán được. Cần backend, đăng nhập và Google Play Billing trước.

## 2026-12-31: Kiểm tra cấu hình trước khi cài phần PC

- **Đã làm:** `pc/setup.ps1` kiểm tra Windows, loại chip, RAM và dung lượng trống trước khi tải. Không đạt hoặc không đọc được thì báo rõ và không tải gì. Tải lỗi giữa chừng thì xóa phần tải dở.
- **Quyết định:** ngưỡng là 16 GB RAM vì mới thử trên máy 16 GB, và 10 GB trống vì bản cài chiếm khoảng 6,5 GB. Card NVIDIA không bắt buộc, vì app chạy được bằng CPU.
- **Sửa lỗi:** mất mạng sau một lần tải dở thì `setup.ps1` từng báo "Ready" dù chưa có model. Giờ nó báo lỗi.
- **Kiểm tra:** test cho máy đạt, thiếu từng mục và không đọc được thông số. Cài thật vào một thư mục trống: đạt, khoảng 2,5 phút. Thử mất kết nối: báo lỗi và không để lại phần tải dở.

## 2026-12-30: Nhật ký

- **Đã làm:** thêm nhật ký này. Các mục bên dưới được viết lại từ lịch sử git và các pull request.
- **Kiểm tra:** chỉ thêm tài liệu, không đổi code.

## 2026-12-30: CI ([PR 2](https://github.com/dtvhiep7698-code/meeting-notes-app/pull/2))

- **Đã làm:** GitHub chạy kiểm tra kiểu và test của app trên Ubuntu, test phần PC trên Windows mỗi khi push.
- **Quyết định:** không build APK trên GitHub, nên không cần đưa khóa ký lên đó.
- **Kiểm tra:** cả hai phần đạt.

## 2026-12-30: Bản 0.10.0 ([PR 1](https://github.com/dtvhiep7698-code/meeting-notes-app/pull/1))

- **Đã làm:** tạo transcript tiếng Anh offline trên điện thoại, PC chỉ viết ghi chú, thêm bản `public` và script ký APK.
- **Quyết định:** bản `personal` chỉ gửi văn bản sang PC ([ADR-0011](docs/adr/0011-personal-phone-transcript.md)). Bản `public` theo [ADR-0010](docs/adr/0010-public-edition.md).
- **Kiểm tra:** 78 test app và 66 test PC đạt trong một bản clone sạch.
- **Tiếp theo:** thử trên điện thoại Android thật trước khi gộp.

## 2026-12-27: Bản 0.8.0 (f633e9b)

- **Đã làm:** đưa code lên GitHub: ghi âm trên Android, transcript và ghi chú AI trên PC.
