# ADR-0003: LLM tạo ghi chú có cấu trúc

**Status:** Accepted (Hiep, 2026-12-24)
**Date:** 2026-12-24
**Deciders:** Hiep

## Context
Input là transcript đã chia segment. Output là JSON theo `NotesOutputSchema` trong `docs/api-contract.md`. Yêu cầu khó nhất là không bịa owner và deadline.

Lưu ý: tài liệu này do Claude viết và đề xuất một model Claude. Vì vậy quyết định cuối dựa trên so sánh mù, không dựa trên đề xuất.

## Decision
Bắt đầu với `claude-opus-5-6` làm mốc chất lượng, dùng structured outputs. Model là biến môi trường `SUMMARY_MODEL`. Sau khi có 5 transcript thật, so sánh mù và chọn model rẻ nhất mà Hiep thấy đạt.

```ts
const response = await client.messages.parse({
  model: process.env.SUMMARY_MODEL ?? "claude-opus-5-6",
  max_tokens: 16000,
  output_config: { effort: "medium", format: zodOutputFormat(NotesOutputSchema) },
  messages: [{ role: "user", content: buildSummaryPrompt(segments) }],
});
if (response.stop_reason !== "end_turn") throw new SummaryFailedError(response.stop_reason);
```

## Options Considered
Giá cho 30.000 input + 4.000 output token (giả định, xem `02-architecture.md`):

| Model | Input / output mỗi 1M token | Mỗi giờ họp |
|---|---|---|
| Claude Opus 5.6 | $4 / $20 | $0.200 |
| Claude Sonnet 5.6 | $2 / $10 | $0.100 |
| Claude Haiku 5.5 (prompt ≤100K) | $0.10 / $0.50 | $0.005 |
| Gemini 3.8 Flash (đến 2026-12-31) | $0.75 / $3.75 | $0.038 |
| Gemini 3.8 Flash (từ 2027-01-01) | $1.50 / $7.50 | $0.075 |
| OpenAI gpt-6.2-sol | $2 / $10 | $0.100 |

## Ngôn ngữ
Notes luôn viết bằng tiếng Anh (Hiep, 2026-12-25). Tên người và tên riêng giữ nguyên như transcript.

## Chống bịa
- `owner`, `dueDate`, `dueText` đều nullable. Prompt yêu cầu để null khi transcript không nói rõ.
- Mỗi action item phải có `sourceSegmentIds`. Backend loại ID không tồn tại; item không còn nguồn thì bị bỏ.
- `dueText` giữ nguyên câu nói ("thứ Sáu tuần sau"), `dueDate` chỉ điền khi suy ra được ngày cụ thể từ `startedAt`.
- User luôn sửa được.

## Riêng tư
- Anthropic: API data mặc định không dùng để train [2], thường xóa trong 30 ngày [3]. Opus 5.6 **bắt buộc** giữ 30 ngày [4].
- Gemini: free tier dùng dữ liệu để cải thiện sản phẩm, paid tier thì không [5]. Nếu dùng Gemini, chỉ dùng paid tier.

## Consequences
- Dễ hơn: đổi model không đổi app.
- Khó hơn: phải xử lý `refusal`, `max_tokens`, `schema_enforcement_failed`, tất cả đi về lỗi `SUMMARY_FAILED` có thể retry.

## Nguồn
1. https://platform.claude.com/docs/en/about-claude/pricing
2. https://privacy.claude.com/en/articles/7996868-is-my-data-used-for-model-training
3. https://privacy.claude.com/en/articles/7996866-how-long-do-you-store-my-organization-s-data
4. https://platform.claude.com/docs/en/manage-claude/api-and-data-retention
5. https://aistudio.google.com/docs/pricing
6. https://developers.openai.com/api/docs/pricing
