# ADR-0012: Transcript tiếng Việt trên điện thoại cho bản personal

**Status:** Accepted (Hiep yêu cầu, 2027-01-01). Bổ sung ADR-0011
**Date:** 2027-01-01
**Deciders:** Hiep

## Context
Model Parakeet 110M chỉ biết tiếng Anh, nên cuộc họp tiếng Việt ra chữ vô nghĩa.

## Decision
1. Thêm model **Zipformer tiếng Việt int8** (`sherpa-onnx-zipformer-vi-int8-2025-04-20`, 77 MB, [Apache 2.0](https://huggingface.co/zzasdf/viet_iter3_pseudo_label)).
2. **Tự nhận ngôn ngữ từng đoạn**, không cần chọn trong app. Mỗi đoạn được cả hai model nghe. Nếu từ 60% số chữ của model tiếng Việt có dấu thì đoạn đó là tiếng Việt. Đoạn dưới 6 chữ theo ngôn ngữ của đoạn dài gần nhất phía trước. Phần chọn nằm ở `spokenLanguage.ts`.
3. **Chạy lần lượt từng model**, giải phóng model thứ nhất rồi mới nạp model thứ hai.
4. **Chỉ có ở bản `personal`.** Bản `public` bán ở Mỹ không chứa model này, nên không nặng và không chậm thêm.

## Đo chọn model
120 đoạn tiếng Việt công khai, tổng 12 phút: 60 đoạn hội thoại y tế (VietMed) và 60 đoạn VLSP 2020. Đo trên PC, 4 luồng CPU.

| Model | Từ sai: VietMed / VLSP | Kích thước | Giấy phép |
|---|---|---|---|
| **Zipformer 2025-04-20** | 14,4% / 12,8% | 77 MB | Apache 2.0 |
| Gipformer 1.5 68M | 13,1% / 12,1% | 73 MB | CC BY-NC 4.0, cấm dùng thương mại |
| Zipformer 30M | 15,9% / 13,4% | 34 MB | CC BY-NC-ND 4.0, cấm dùng thương mại |
| Parakeet 0.6B tiếng Việt | 21,9% / 16,1% | 654 MB | NVIDIA Open Model License |
| Moonshine base | 33,9% / 24,8% | 141 MB | Cấm dùng thương mại, tự bịa câu ở đoạn khó |

## Đo trong app
Android 12 ảo, x86_64, 2 GB RAM.

| Bản ghi | Kết quả |
|---|---|
| Tiếng Việt, 4 phút 46 giây | 66 giây, sai 14,4% số từ |
| Tiếng Anh, 5 phút | Giống bản 0.10.0 từng chữ |
| Anh, Việt, Anh, 4 phút | Đúng ngôn ngữ, trừ 3 đoạn rất ngắn ngay lúc đổi tiếng |
| RAM cao nhất | 825 MB. Giữ cả hai model cùng lúc thì tới 1,26 GB |

## Consequences
- Mỗi bản ghi chạy lâu khoảng gấp đôi, vì audio được nghe hai lần.
- APK personal nặng thêm khoảng 75 MB.
- Đoạn tiếng Việt không có dấu câu, và số viết bằng chữ. `deadlines.py` trên PC đã hiểu ngày viết bằng chữ.
- Từ tiếng Anh chen trong câu tiếng Việt hay bị viết sai.
- Chưa đo trên điện thoại thật và chưa đo với cuộc họp tiếng Việt thật nhiều người nói.
