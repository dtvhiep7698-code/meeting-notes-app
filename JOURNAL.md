# Nhật ký Meeting Notes

Mục mới nhất ở trên. Mỗi pull request có một mục. Không sửa mục cũ; nếu sai thì thêm mục đính chính. Lý do chi tiết của các quyết định nằm trong [docs/adr](docs/adr/).

Không ghi nội dung cuộc họp, tên người tham gia hay khóa vào đây: repo này công khai.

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
