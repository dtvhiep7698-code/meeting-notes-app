# API Contract v1

**Status:** Accepted (Hiep, 2026-12-24). Dành cho backend cloud của bản công khai. App trên PC dùng API riêng trong ADR-0007.

- Base path `/v1`, JSON, HTTPS.
- Mọi endpoint cần `Authorization: Bearer <Google ID token>`. Email phải nằm trong allowlist.
- User chỉ thấy job của mình. Job của người khác trả `404`.
- Thời gian lưu dạng ISO 8601 có offset. Mốc trong audio tính bằng mili giây (`Ms`) từ đầu meeting.
- Các block `ts` dưới đây ghép lại thành một module, sẽ chép sang `backend/src/contract.ts` ở Bước 3.

## 1. Endpoints

| Method | Path | Body | Thành công | Việc làm |
|---|---|---|---|---|
| POST | `/v1/jobs` | `CreateJobRequest` | `201` / `200` `CreateJobResponse` | Tạo job và upload session |
| POST | `/v1/jobs/{jobId}/start` | — | `202` `Job` | Kiểm tra file rồi chạy pipeline |
| GET | `/v1/jobs/{jobId}` | — | `200` `Job` | Xem tiến độ |
| GET | `/v1/jobs/{jobId}/result` | — | `200` `JobResult` | Lấy transcript và notes |
| POST | `/v1/jobs/{jobId}/retry` | — | `202` `Job` | Chạy lại từ bước lỗi |
| DELETE | `/v1/jobs/{jobId}` | — | `204` | Hủy và xóa mọi dữ liệu tạm |

Idempotency:
- `POST /v1/jobs` cùng `meetingId` và cùng nội dung: trả lại job cũ với `200`. Khác nội dung: `409 MEETING_CONFLICT`.
- `start` khi job đã chạy: trả trạng thái hiện tại, không chạy lần hai.
- `DELETE` job đã xóa: vẫn `204`.

## 2. Trạng thái

```ts
import { z } from "zod";

export const JobStatusSchema = z.enum([
  "awaiting_upload",
  "transcribing",
  "summarizing",
  "done",
  "failed",
]);
export type JobStatus = z.infer<typeof JobStatusSchema>;

export const jobTransitions: Record<JobStatus, readonly JobStatus[]> = {
  awaiting_upload: ["transcribing"],
  transcribing: ["summarizing", "failed"],
  summarizing: ["done", "failed"],
  done: [],
  failed: ["awaiting_upload", "transcribing", "summarizing"],
};

export type MeetingStatus =
  | "recording"
  | "recorded"
  | "uploading"
  | "transcribing"
  | "summarizing"
  | "done"
  | "failed";

export const meetingStatusByJobStatus: Record<JobStatus, MeetingStatus> = {
  awaiting_upload: "uploading",
  transcribing: "transcribing",
  summarizing: "summarizing",
  done: "done",
  failed: "failed",
};
```

`failed` khi `retry`:
- Lỗi summary → `summarizing`, không trả tiền STT lần hai.
- Lỗi STT, audio còn → `transcribing`.
- Audio đã bị xóa → `awaiting_upload`. App gọi lại `POST /v1/jobs` để lấy `uploadUrl` mới.

## 3. Tạo job

```ts
export const SourceLanguageSchema = z.enum(["en-US", "vi-VN"]);

export const AudioPartSchema = z.strictObject({
  index: z.number().int().nonnegative(),
  offsetMs: z.number().int().nonnegative(),
  durationMs: z.number().int().positive(),
  sizeBytes: z.number().int().positive(),
  mimeType: z.enum(["audio/aac", "audio/mp4", "audio/ogg"]),
});

export const maxMeetingMs = 120 * 60 * 1000;

export const CreateJobRequestSchema = z
  .strictObject({
    meetingId: z.uuid(),
    startedAt: z.iso.datetime({ offset: true }),
    sourceLanguage: SourceLanguageSchema,
    parts: z.array(AudioPartSchema).min(1).max(50),
  })
  .superRefine(({ parts }, ctx) => {
    let previousEndMs = 0;
    let totalMs = 0;
    parts.forEach((part, position) => {
      if (part.index !== position) {
        ctx.addIssue({ code: "custom", path: ["parts", position, "index"], message: "index must match position" });
      }
      if (part.offsetMs < previousEndMs) {
        ctx.addIssue({ code: "custom", path: ["parts", position, "offsetMs"], message: "parts must not overlap" });
      }
      previousEndMs = part.offsetMs + part.durationMs;
      totalMs += part.durationMs;
    });
    if (totalMs > maxMeetingMs) {
      ctx.addIssue({ code: "custom", path: ["parts"], message: "meeting is too long" });
    }
  });
export type CreateJobRequest = z.infer<typeof CreateJobRequestSchema>;
```

```json CreateJobRequest
{
  "meetingId": "7b0c6c0e-3f5e-4c7e-9a55-2f1f8a9f6b10",
  "startedAt": "2026-12-24T09:00:00+07:00",
  "sourceLanguage": "en-US",
  "parts": [
    { "index": 0, "offsetMs": 0, "durationMs": 1800000, "sizeBytes": 10800000, "mimeType": "audio/aac" },
    { "index": 1, "offsetMs": 1860000, "durationMs": 1740000, "sizeBytes": 10440000, "mimeType": "audio/aac" }
  ]
}
```

Khoảng trống giữa hai part (ở đây 60 giây) là lúc ngừng ghi, ví dụ có cuộc gọi. App gửi không kèm tiêu đề cuộc họp.

## 4. Job

```ts
export const ErrorCodeSchema = z.enum([
  "INVALID_REQUEST",
  "UNAUTHENTICATED",
  "NOT_ALLOWED",
  "JOB_NOT_FOUND",
  "MEETING_CONFLICT",
  "INVALID_STATE",
  "UPLOAD_INCOMPLETE",
  "RATE_LIMITED",
  "INTERNAL",
  "AUDIO_UNREADABLE",
  "NO_SPEECH_DETECTED",
  "TRANSCRIPTION_FAILED",
  "SUMMARY_FAILED",
]);
export type ErrorCode = z.infer<typeof ErrorCodeSchema>;

export const ApiErrorSchema = z.strictObject({
  code: ErrorCodeSchema,
  message: z.string(),
  retryable: z.boolean(),
});

export const ErrorResponseSchema = z.strictObject({ error: ApiErrorSchema });

export const JobSchema = z
  .strictObject({
    jobId: z.uuid(),
    meetingId: z.uuid(),
    status: JobStatusSchema,
    error: ApiErrorSchema.nullable(),
    createdAt: z.iso.datetime({ offset: true }),
    updatedAt: z.iso.datetime({ offset: true }),
    expiresAt: z.iso.datetime({ offset: true }),
  })
  .refine((job) => (job.status === "failed") === (job.error !== null), {
    path: ["error"],
    message: "error must be set only when status is failed",
  });
export type Job = z.infer<typeof JobSchema>;

export const CreateJobResponseSchema = z.strictObject({
  job: JobSchema,
  uploads: z.array(
    z.strictObject({
      index: z.number().int().nonnegative(),
      uploadUrl: z.url(),
      expiresAt: z.iso.datetime({ offset: true }),
    }),
  ),
});
```

```json CreateJobResponse
{
  "job": {
    "jobId": "0d9f7f5e-8a43-4b1c-8f0a-6c1c8e2d9a11",
    "meetingId": "7b0c6c0e-3f5e-4c7e-9a55-2f1f8a9f6b10",
    "status": "awaiting_upload",
    "error": null,
    "createdAt": "2026-12-24T03:05:00Z",
    "updatedAt": "2026-12-24T03:05:00Z",
    "expiresAt": "2026-12-26T03:05:00Z"
  },
  "uploads": [
    { "index": 0, "uploadUrl": "https://storage.googleapis.com/upload/example-0", "expiresAt": "2026-12-26T03:05:00Z" },
    { "index": 1, "uploadUrl": "https://storage.googleapis.com/upload/example-1", "expiresAt": "2026-12-26T03:05:00Z" }
  ]
}
```

```json Job
{
  "jobId": "0d9f7f5e-8a43-4b1c-8f0a-6c1c8e2d9a11",
  "meetingId": "7b0c6c0e-3f5e-4c7e-9a55-2f1f8a9f6b10",
  "status": "failed",
  "error": { "code": "SUMMARY_FAILED", "message": "Summary could not be generated.", "retryable": true },
  "createdAt": "2026-12-24T03:05:00Z",
  "updatedAt": "2026-12-24T03:12:00Z",
  "expiresAt": "2026-12-26T03:05:00Z"
}
```

`uploads` rỗng khi job không còn chờ upload. Job hết hạn sau 48 giờ; audio bị xóa ngay khi có transcript. `uploadUrl` hoạt động như token: không log. App upload bằng `PUT` theo giao thức resumable của Cloud Storage, chunk là bội số của 256 KiB.

## 5. Kết quả

`NotesOutputSchema` là schema gửi cho LLM. Backend kiểm tra `sourceSegmentIds` rồi thêm metadata để thành `MeetingNotes`.

```ts
export const TranscriptSegmentSchema = z
  .strictObject({
    id: z.string().min(1),
    startMs: z.number().int().nonnegative(),
    endMs: z.number().int().positive(),
    text: z.string().min(1),
    speaker: z.string().min(1).nullable(),
    confidence: z.number().min(0).max(1).nullable(),
  })
  .refine((segment) => segment.endMs > segment.startMs, {
    path: ["endMs"],
    message: "endMs must be after startMs",
  });

export const ActionItemSchema = z.strictObject({
  text: z.string(),
  owner: z.string().nullable(),
  dueDate: z.iso.date().nullable(),
  dueText: z.string().nullable(),
  sourceSegmentIds: z.array(z.string()),
});

export const NotesOutputSchema = z.strictObject({
  summary: z.string(),
  keyPoints: z.array(z.string()),
  decisions: z.array(z.string()),
  actionItems: z.array(ActionItemSchema),
  openQuestions: z.array(z.string()),
});
export type NotesOutput = z.infer<typeof NotesOutputSchema>;

export const MeetingNotesSchema = NotesOutputSchema.extend({
  meetingId: z.uuid(),
  generatedAt: z.iso.datetime({ offset: true }),
  modelVersion: z.string(),
});

export const JobResultSchema = z
  .strictObject({
    jobId: z.uuid(),
    meetingId: z.uuid(),
    sourceLanguage: SourceLanguageSchema,
    segments: z.array(TranscriptSegmentSchema).min(1),
    notes: MeetingNotesSchema.nullable(),
  })
  .superRefine((result, ctx) => {
    const segmentIds = new Set(result.segments.map((segment) => segment.id));
    if (segmentIds.size !== result.segments.length) {
      ctx.addIssue({ code: "custom", path: ["segments"], message: "segment ids must be unique" });
    }
    result.segments.forEach((segment, position) => {
      const previous = result.segments[position - 1];
      if (previous && segment.startMs < previous.startMs) {
        ctx.addIssue({ code: "custom", path: ["segments", position, "startMs"], message: "segments must be ordered" });
      }
    });
    if (result.notes && result.notes.meetingId !== result.meetingId) {
      ctx.addIssue({ code: "custom", path: ["notes", "meetingId"], message: "meetingId must match" });
    }
    result.notes?.actionItems.forEach((item, position) => {
      const valid = item.sourceSegmentIds.length > 0 && item.sourceSegmentIds.every((id) => segmentIds.has(id));
      if (!valid) {
        ctx.addIssue({
          code: "custom",
          path: ["notes", "actionItems", position, "sourceSegmentIds"],
          message: "action item must cite existing segments",
        });
      }
    });
  });
export type JobResult = z.infer<typeof JobResultSchema>;
```

```json JobResult
{
  "jobId": "0d9f7f5e-8a43-4b1c-8f0a-6c1c8e2d9a11",
  "meetingId": "7b0c6c0e-3f5e-4c7e-9a55-2f1f8a9f6b10",
  "sourceLanguage": "en-US",
  "segments": [
    { "id": "s1", "startMs": 1200, "endMs": 6400, "text": "Lan, please send the quote this Friday.", "speaker": "1", "confidence": 0.91 },
    { "id": "s2", "startMs": 1861000, "endMs": 1865500, "text": "Someone needs to review the contract.", "speaker": "2", "confidence": null }
  ],
  "notes": {
    "summary": "The team agreed to send the quote and review the contract.",
    "keyPoints": ["Quote", "Contract"],
    "decisions": [],
    "actionItems": [
      { "text": "Send the quote", "owner": "Lan", "dueDate": "2026-12-25", "dueText": "this Friday", "sourceSegmentIds": ["s1"] },
      { "text": "Review the contract", "owner": null, "dueDate": null, "dueText": null, "sourceSegmentIds": ["s2"] }
    ],
    "openQuestions": ["Who will review the contract?"],
    "meetingId": "7b0c6c0e-3f5e-4c7e-9a55-2f1f8a9f6b10",
    "generatedAt": "2026-12-24T03:12:00Z",
    "modelVersion": "claude-opus-5-6"
  }
}
```

`sourceLanguage` là ngôn ngữ chính của cuộc họp, app mặc định `en-US`. Backend luôn gợi ý cả tiếng Anh và tiếng Việt cho STT để tăng khả năng nhận đúng câu chen tiếng Việt. Notes luôn viết bằng tiếng Anh, kể cả khi có đoạn nói tiếng Việt. Riêng `dueText` giữ nguyên câu nói gốc.

`speaker` là nhãn ẩn danh theo từng job, `null` khi không xác định. Tên thật chỉ lưu trên điện thoại.

Dữ liệu user sửa cũng chỉ nằm trên điện thoại, tách khỏi bản gốc:

```ts
export type SpeakerName = { meetingId: string; speaker: string; displayName: string };

export type SegmentEdit = {
  segmentId: string;
  editedText: string | null;
  editedSpeaker: string | null;
  isStarred: boolean;
};
```

`GET /result`:
- `done`: transcript và notes.
- `failed` với `SUMMARY_FAILED`: vẫn trả transcript, `notes` là `null`.
- Còn lại: `409 INVALID_STATE`.

## 6. Lỗi

```json ErrorResponse
{ "error": { "code": "UPLOAD_INCOMPLETE", "message": "Part 1 is missing.", "retryable": true } }
```

| Code | HTTP | Retryable | App làm gì |
|---|---|---|---|
| `INVALID_REQUEST` | 400 | Không | Báo lỗi |
| `UNAUTHENTICATED` | 401 | Có | Lấy ID token mới rồi gọi lại |
| `NOT_ALLOWED` | 403 | Không | Báo tài khoản chưa được cấp quyền |
| `JOB_NOT_FOUND` | 404 | Không | Tạo job mới từ audio cục bộ |
| `MEETING_CONFLICT` | 409 | Không | Xóa job cũ rồi tạo lại |
| `INVALID_STATE` | 409 | Không | Đọc lại trạng thái job |
| `UPLOAD_INCOMPLETE` | 409 | Có | Upload tiếp phần thiếu |
| `RATE_LIMITED` | 429 | Có | Chờ theo `Retry-After` |
| `INTERNAL` | 500 | Có | Thử lại, giãn cách tăng dần |
| `AUDIO_UNREADABLE` | trong `Job.error` | Không | Báo lỗi, giữ audio |
| `NO_SPEECH_DETECTED` | trong `Job.error` | Không | Báo không có giọng nói |
| `TRANSCRIPTION_FAILED` | trong `Job.error` | Có | Nút thử lại |
| `SUMMARY_FAILED` | trong `Job.error` | Có | Hiện transcript, nút thử lại |

`message` không bao giờ chứa nội dung cuộc họp.

## 7. Khác với data model trong `01-scope.md`

| Trường | Thay đổi | Lý do |
|---|---|---|
| `localAudioURL` | Thành danh sách `parts` | Ghi tiếp sau cuộc gọi hoặc crash |
| `startTime`, `endTime` | `startMs`, `endMs` | Rõ đơn vị |
| `TranscriptSegment.speaker` | Thêm mới | Phân biệt người nói |
| `ActionItem.dueText` | Thêm mới | Giữ nguyên lời nói khi không suy ra được ngày |

Dịch ở phase 2 sẽ là bảng riêng `(segmentId, targetLanguage, text)`, không đổi các type trên.
