# Dự án TA – Ứng dụng học tiếng Anh

> Tài liệu định hướng: mục tiêu, kiến trúc, quy trình, lộ trình và trạng thái.
> Cập nhật file này sau mỗi tính năng. Quy tắc làm việc nằm trong [../CLAUDE.md](../CLAUDE.md).

## 1. Mục tiêu
Công cụ học tiếng Anh cá nhân, gồm 2 phần:
- **Nghe**: tải MP3 lên, nghe và tua chính xác bằng phím tắt (bấm **Ctrl** để lùi 2 giây), lặp đoạn A-B, lời thoại (nhập từ PDF/phụ đề, khớp thời gian), nghe chép, shadowing, thống kê.
- **Từ vựng**: flashcard với ôn tập ngắt quãng (SM-2), lưu từ ngay lúc nghe kèm câu gốc, nhập/xuất CSV.

Ngoài phạm vi hiện tại: Nói, Đọc, Viết, Ngữ pháp (chỉ cân nhắc khi người dùng yêu cầu).

## 2. Kiến trúc

```
Trình duyệt ──► frontend (Next.js 16, cổng 3001)
                    │  fetch / XHR (REST, JSON + multipart)
                    ▼
               backend (NestJS 12, cổng 3000)
                 ├─► MySQL 8 (thông tin bài nghe, tiến độ)  ← DATABASE_URL trong backend/.env
                 └─► backend/uploads/  (file MP3, tên do server đặt: <uuid>.mp3)
```

- File MP3 được stream về trình duyệt qua `GET /tracks/:id/audio` có hỗ trợ **HTTP Range (206)**, nên tua tới bất kỳ đâu mà không phải tải cả file.
- Tài nguyên máy: MP3 khoảng 1 MB/phút; NestJS khoảng 50–100 MB RAM; MySQL chỉ lưu vài KB mỗi bài.

### API backend
| Method | Đường dẫn | Việc |
|---|---|---|
| GET | `/tracks` | Danh sách bài (mới nhất trước) |
| POST | `/tracks` | Upload MP3 (`multipart/form-data`: `file`, `title`, `folderId` tùy chọn). Giới hạn `MAX_UPLOAD_MB` (mặc định 200). Kiểm tra chữ ký MP3. |
| GET | `/tracks/:id` | Chi tiết một bài |
| PATCH | `/tracks/:id` | Đổi tên / chuyển thư mục (`{ title?, folderId? }`, `folderId: null` = bỏ khỏi thư mục) |
| PATCH | `/tracks/:id/progress` | Lưu `positionSec`, `playbackRate`, `durationSec` |
| DELETE | `/tracks/:id` | Xóa bài, file MP3, bookmark và dạng sóng của bài |
| GET | `/tracks/:id/audio` | Stream MP3 (Range 206) |
| GET / POST | `/folders` | Danh sách thư mục (kèm số bài) / tạo thư mục `{ name, level? }` (trùng tên → 409) |
| PATCH / DELETE | `/folders/:id` | Sửa tên, cấp độ / xóa thư mục (các bài được giữ lại, thành "Chưa xếp") |
| GET / POST | `/tracks/:id/bookmarks` | Bookmark của bài (theo thời gian) / thêm `{ timeSec, note? }` |
| PATCH / DELETE | `/bookmarks/:id` | Sửa `{ timeSec?, note? }` / xóa |
| GET / PUT | `/tracks/:id/waveform` | Dạng sóng đã lưu (404 nếu chưa có) / lưu `{ pointsPerSec, peaks }` (base64, tối đa 2 MB JSON) |
| GET | `/transcripts` | Tóm tắt lời thoại của mọi bài: `{ trackId, label, lineCount, syncedCount }` |
| GET / PUT / DELETE | `/tracks/:id/transcript` | Lời thoại của bài (404 nếu chưa có) / lưu cả bài `{ label, lines: [{ speaker, text, startSec, endSec }] }` (tối đa 3000 dòng, thay toàn bộ) / xóa |
| GET / POST | `/folders/:id/documents` | PDF đã đọc của thư mục (danh sách không kèm nội dung) / lưu kết quả đọc `{ fileName, content: { pages, segments } }` |
| GET / PUT / DELETE | `/documents/:id` | Một PDF đã đọc (kèm chữ từng trang và cách chia đoạn) / lưu lại / xóa |
| GET | `/stats?today=YYYY-MM-DD` | Thống kê: hôm nay, tổng, số ngày học, chuỗi ngày hiện tại / dài nhất, 30 ngày gần đây, 5 bài nghe nhiều nhất |
| POST | `/stats/listening` | Cộng thời gian nghe `{ trackId, day, seconds }` (1–3600 giây, trả 204) |
| GET | `/decks?today=YYYY-MM-DD` | Bộ thẻ kèm số thẻ, số thẻ mới, số thẻ đến hạn hôm nay |
| GET / PATCH / DELETE | `/decks/:id` | Một bộ thẻ (`?today=`) / sửa `{ name?, trackId? }` (204) / xóa cả thẻ trong đó |
| POST | `/decks` | Tạo bộ thẻ `{ name, trackId? }` (trùng tên → 409) |
| GET | `/decks/:id/cards` | Các thẻ của bộ (mới thêm trước) |
| GET | `/decks/:id/export` | Tải về file CSV (UTF-8 có BOM, mở được bằng Excel) |
| POST | `/decks/:id/import` | Nhập CSV `{ csv }` (≤ 1 MB chữ) → `{ added, duplicates, invalid }` |
| GET | `/cards?trackId=` | Thẻ đã lưu từ một bài nghe |
| POST | `/cards` | Tạo thẻ `{ deckId, word, phonetic?, meaning?, example?, note?, trackId?, clipStartSec?, clipEndSec? }` (trùng từ trong bộ → 409) |
| PATCH / DELETE | `/cards/:id` | Sửa / xóa thẻ |
| POST | `/cards/:id/review` | Trả lời khi ôn `{ rating: again\|hard\|good\|easy, day }` → thẻ với lịch ôn mới |
| GET | `/review?today=&deckId=` | Hàng đợi ôn hôm nay: thẻ đến hạn trước, rồi thẻ mới (tối đa 20 thẻ mới/ngày); mỗi thẻ kèm `preview` số ngày cho 4 câu trả lời |

### Bảng MySQL
- `tracks`: `id`, `title`, `original_name`, `file_name` (unique), `size_bytes`, `duration_sec`, `position_sec`, `playback_rate`, `folder_id` (→ `folders`, xóa thư mục thì đặt NULL), `created_at`, `last_played_at`.
- `folders`: `id`, `name` (unique), `level` (vd. A2, B1, IELTS 6.5), `created_at`.
- `bookmarks`: `id`, `track_id` (→ `tracks`, xóa bài thì xóa theo), `time_sec`, `note`, `created_at`.
- `waveforms`: `track_id` (khóa chính, → `tracks`), `points_per_sec`, `peaks` (base64, 1 byte/điểm).
- `transcripts`: `track_id` (khóa chính, → `tracks`, xóa bài thì xóa theo), `label` (nhãn trong sách, vd. `CD1 Track 3`), `updated_at`.
- `transcript_lines`: `id`, `track_id` (→ `transcripts`), `position` (unique cùng `track_id`), `speaker`, `text`, `start_sec`, `end_sec` (NULL khi chưa khớp thời gian).
- `folder_documents`: `id`, `folder_id` (→ `folders`, xóa thư mục thì xóa theo), `file_name`, `content` (JSON: chữ từng trang + nguồn "text"/"ocr" + cách chia đoạn và MP3 đã gán), `created_at`, `updated_at`. File PDF không được lưu, chỉ lưu chữ đã đọc.
- `decks`: `id`, `name` (unique), `track_id` (→ `tracks`, xóa bài thì đặt NULL), `created_at`.
- `cards`: `id`, `deck_id` (→ `decks`, xóa bộ thì xóa theo), `word` (unique cùng `deck_id`, không phân biệt hoa/thường), `phonetic`, `meaning`, `example`, `note`, `track_id` + `clip_start_sec` / `clip_end_sec` (câu gốc trong bài nghe), trạng thái SM-2: `ease`, `interval_days`, `repetitions`, `lapses`, `due_day` (ngày cần ôn theo giờ máy người dùng, NULL = thẻ mới), `created_at`.
- `reviews`: `id`, `card_id` (→ `cards`), `day`, `rating` (1 Quên … 4 Dễ), `interval_days`, `ease`, `reviewed_at` — lịch sử ôn, dùng để đếm thẻ mới đã học trong ngày.
- `listening_days`: `id`, `day` (ngày theo giờ máy người dùng), `track_id` (→ `tracks`, xóa bài thì đặt NULL nhưng vẫn tính vào tổng), `seconds`; unique (`day`, `track_id`).

Migration nằm trong `backend/drizzle/`, app tự áp dụng khi khởi động. **Sau khi kéo code có migration mới, khởi động lại backend.**

## 3. Cài đặt & chạy

1. Tạo database trong MySQL 8 (một lần):
   ```sql
   CREATE DATABASE ta CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Backend:
   ```powershell
   cd backend
   copy .env.example .env      # rồi điền DATABASE_URL=mysql://user:password@localhost:3306/ta
   pnpm install
   pnpm run start:dev          # http://localhost:3000
   ```
3. Frontend:
   ```powershell
   cd frontend
   npm install
   npm run dev                 # http://localhost:3001
   ```
   `npm run dev` / `npm run build` tự chạy `scripts/copy-vendor-assets.mjs` trước: chép worker của pdf.js, lõi Tesseract và dữ liệu tiếng Anh `eng.traineddata` (~24 MB) vào `frontend/public/vendor/` (không commit) để nhập PDF/OCR chạy offline.
   Nếu backend không chạy ở cổng 3000: tạo `frontend/.env.local` với `NEXT_PUBLIC_API_URL=http://localhost:<cổng>`.
4. Backend chạy thường trực trên máy (tự chạy khi đăng nhập Windows; frontend đặt trên Vercel):
   ```powershell
   cd backend
   .\scripts\update.ps1              # build bản production vào dist-prod/ (không đụng dist/ của start:dev)
   .\scripts\install-autostart.ps1   # đăng ký tác vụ "TA Backend" trong Task Scheduler và chạy ngay
   ```
   - `scripts/start.ps1` chạy `node dist-prod/main.js` ẩn, tự chạy lại sau 10 giây nếu backend dừng (vd. MySQL chưa sẵn sàng). Log ở `backend/logs/` (không commit).
   - Có code mới: chạy lại `.\scripts\update.ps1` (build xong mới thay bản đang chạy; build lỗi thì bản cũ giữ nguyên).
   - Bản thường trực và `pnpm run start:dev` cùng dùng cổng trong `.env`: khi code backend thì tạm dừng bản thường trực bằng `Stop-ScheduledTask -TaskName 'TA Backend'` rồi `.\scripts\stop-server.ps1`; dùng lại bằng `Start-ScheduledTask -TaskName 'TA Backend'`.
   - Gỡ: `Unregister-ScheduledTask -TaskName 'TA Backend' -Confirm:$false`.
   - Frontend trên Vercel, chỉ dùng trên chính máy chạy backend: không cần đặt `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:3000`, trình duyệt cho trang HTTPS gọi `localhost`); chỉ cần thêm địa chỉ Vercel vào `CORS_ORIGIN` trong `backend/.env`. Muốn dùng từ thiết bị khác thì backend cần địa chỉ HTTPS (Tailscale serve / Cloudflare Tunnel), đặt vào `NEXT_PUBLIC_API_URL` rồi Redeploy.

## 4. Quy trình làm một tính năng
1. Thống nhất yêu cầu → ghi vào mục **Lộ trình** bên dưới.
2. Tạo nhánh `feature/<ten-ngan>` từ `main`.
3. Viết code + test (unit test cạnh code, e2e trong `backend/test/`).
4. Chạy lint, test, build (xem `CLAUDE.md`), chạy thử trên trình duyệt.
5. Commit (Conventional Commits) → push → merge vào `main`.
6. Cập nhật **Trạng thái** và **Nhật ký** trong file này.

## 5. Bảng phím tắt (trang nghe)

| Phím | Chức năng |
|---|---|
| **Ctrl** (nhấn rồi thả, không kèm phím khác) | Lùi 2 giây — dùng được cả khi đang gõ chữ |
| Space | Phát / Dừng |
| ← / → | Lùi / Tiến 5 giây |
| Shift + ← / → | Lùi / Tiến 2 giây |
| `[` / `]` | Giảm / Tăng tốc độ 0.1x (0.5x – 2x, giữ nguyên cao độ giọng) |
| `\` | Về tốc độ 1x |
| M | Tắt / Bật tiếng |
| 0 – 9 | Nhảy tới 0% – 90% bài |
| A / B | Đặt điểm đầu / cuối đoạn lặp |
| L | Bật / Tắt lặp A-B |
| C | Xóa đoạn A-B |
| N | Đánh dấu (bookmark) vị trí hiện tại, con trỏ nhảy vào ô ghi chú — Enter để xong |
| `,` / `.` | Nhảy tới bookmark trước / sau |
| Z | Đổi mức phóng dạng sóng: toàn bài → 30 giây → 10 giây |
| P | Nghe lại câu lời thoại đang phát (hoặc câu vừa hết) |
| T | Bật / Tắt tự dừng sau mỗi câu lời thoại |
| V | Lưu từ mới: lấy chữ đang bôi đen làm từ, câu lời thoại chứa nó làm ví dụ và đoạn câu gốc (không có lời thoại thì lấy 4 giây trước – 1 giây sau); dừng phát để gõ nghĩa, Esc để đóng |
| ? | Hiện / Ẩn bảng phím tắt |

**Màn hình khớp thời gian** (`/listen/:id/transcript`, tab "2. Khớp thời gian"):

| Phím | Chức năng |
|---|---|
| Enter | Câu đang chọn bắt đầu từ đây (lùi sẵn 0.25 giây cho kịp tay) rồi sang câu sau; ở câu cuối thì đặt mốc kết thúc |
| Backspace | Bỏ mốc vừa đặt, quay lại câu trước và tua lùi để nghe lại |
| Space / Ctrl / ← → | Phát–dừng / lùi 2 giây / lùi–tiến 2 giây |
| ↑ / ↓ | Chọn câu trước / sau |
| `,` / `.` | Dời mốc câu đang chọn sớm / muộn 0.1 giây |
| P | Nghe lại câu đang chọn |
| `[` / `]` | Giảm / Tăng tốc độ 0.1x |

**Ôn thẻ từ vựng** (`/vocab/review`, `/vocab/:id/review`):

| Phím | Chức năng |
|---|---|
| Space / Enter | Lật thẻ (xem nghĩa) |
| 1 / 2 / 3 / 4 | Quên / Khó / Được / Dễ (sau khi lật) |
| S | Nghe phát âm từ (text-to-speech của trình duyệt) |
| E | Đọc câu ví dụ |
| C | Nghe câu gốc trong bài nghe (thẻ lưu khi đang nghe) |

**Nghe chép**: Enter = kiểm tra (bấm lần nữa để sang câu sau), Shift + Enter = nghe lại câu; Ctrl vẫn lùi 2 giây khi đang gõ.

Ghi chú:
- Ctrl chỉ kích hoạt khi **thả** phím mà không bấm phím/chuột nào khác trong lúc giữ, nên Ctrl+C, Ctrl+V, Ctrl+R, Ctrl+click, Ctrl+lăn chuột vẫn hoạt động bình thường.
- Các phím khác bị bỏ qua khi đang gõ trong ô nhập liệu.
- Số giây tua, giới hạn tốc độ, thời gian lùi khi khớp (`SYNC_REACTION_SEC`) và bước chỉnh (`SYNC_NUDGE_SEC`) nằm trong `frontend/lib/shortcuts.ts`.

## 6. Lộ trình

### Giai đoạn 1 – MVP phần Nghe
- [x] Upload MP3 (kéo thả hoặc chọn file, có thanh tiến trình), danh sách bài, xóa bài
- [x] Trình phát: thanh tiến trình bấm/kéo để tua, ±2s/±5s, tốc độ 0.5–2x, âm lượng
- [x] Phím tắt đầy đủ (bảng trên), Ctrl lùi 2 giây
- [x] Nhớ vị trí nghe dở + tốc độ (lưu mỗi 5 giây khi phát, khi dừng và khi rời trang)
- [x] Lặp đoạn A-B, chọn số lần lặp 1 / 3 / 5 / ∞
- [x] Chạy với MySQL thật

### Giai đoạn 2
- [x] Bookmark mốc thời gian + ghi chú: phím N, `,` / `.`; danh sách bấm để nghe lại, sửa ghi chú tại chỗ; dấu đỏ trên thanh tiến trình và dạng sóng
- [x] Dạng sóng âm: tính một lần trên trình duyệt (Web Audio API, giải mã ở 8 kHz, 20 điểm/giây, bỏ qua file > 80 MB), lưu vào MySQL; xem toàn bài / 30s / 10s, khung nhìn chạy theo vị trí phát; bấm/kéo để tua
- [x] Thư mục có cấp độ: tạo / sửa / xóa, lọc thư viện theo thư mục, upload thẳng vào thư mục đang chọn, chuyển bài giữa các thư mục
- [x] Playlist: trong thư mục bài xếp theo tên ("Unit 2" trước "Unit 10"); trang nghe có "bài trước / bài tiếp"
- [x] Đổi tên bài trên giao diện
- [x] Chạy thử trên trình duyệt với MySQL thật

### Giai đoạn 3 – Lời thoại
Mục tiêu: mỗi bài nghe có lời thoại chia theo câu, mỗi câu có mốc thời gian (giống phụ đề `.srt`).

**3a. Nguồn lời thoại**
- [x] Tải lên transcript `.srt` / `.vtt` (đã có mốc thời gian) hoặc `.txt` (chưa có mốc) kèm MP3
- [x] **Nhập từ PDF** (kể cả PDF scan chỉ có ảnh, hoặc lẫn cả ảnh và chữ):
  - Chọn khoảng trang cần lấy (vd. phần audioscript ở cuối sách)
  - Mỗi trang tự nhận loại: trang có chữ thật → đọc thẳng bằng **pdf.js** (nhanh, chính xác); trang ảnh scan → **OCR bằng Tesseract.js** ngay trên trình duyệt (miễn phí, không cần API key, không gửi file đi đâu)
  - Gắn nhãn mỗi trang "chữ gốc" / "OCR" để biết trang nào cần soát kỹ
  - Thư viện chỉ tải khi mở chức năng nhập PDF (dynamic import), chạy trong Web Worker để giao diện không đứng; dữ liệu tiếng Anh `eng.traineddata` để sẵn trong `frontend/public/` để chạy offline
  - Làm sạch ảnh trước khi OCR (chuyển xám, tăng tương phản, lọc nét mờ) vì ảnh scan sách thường in hằn chữ mờ của mặt sau trang
- [x] **Một PDF cho cả thư mục**: sách thường gộp đáp án + lời thoại của nhiều bài vào một file, nên PDF được nhập ở cấp thư mục và chỉ đọc/OCR một lần (lưu kết quả để chia lại không phải OCR lại)
- [x] **Màn hình chia bài**:
  - Tự đặt đường chia tại các dòng tiêu đề kiểu `CD1 Track 3`, `Track 1.05`, `Audio 2`…; nội dung sau tiêu đề (kể cả sang trang khác) thuộc bài đó tới tiêu đề kế tiếp
  - Bấm một dòng → "Bài mới bắt đầu từ đây" để thêm đường chia; bấm × để bỏ đường chia sai
  - Mỗi đoạn chọn MP3 tương ứng bằng tay (tên file MP3 và tiêu đề trong sách thường không có quy luật chung); hỗ trợ chọn: nút nghe thử ~10 giây đầu của từng MP3 đặt cạnh dòng đầu của đoạn, gợi ý theo độ dài (số từ ÷ ~150 từ/phút so với thời lượng MP3); MP3 đã được gán thì mờ đi trong danh sách
  - Đoạn không phải lời thoại (đáp án, hướng dẫn) đánh dấu "bỏ qua"; MP3 không có lời thoại thì để trống
  - Nhớ nhãn gốc (vd. `CD1 Track 3`) cho bài để tra lại với sách
- [x] **Màn hình sửa chữ**: xem lại, sửa lỗi OCR, xóa dòng thừa (chữ trong hình minh họa, số trang); mỗi **lượt nói** một dòng: tự nhận tên người nói ở đầu dòng (`Amanda`, `A`, `L:`) và ghép các dòng bị xuống hàng vào cùng lượt; lượt dài có thể tách thành nhiều câu
- [x] Lưu lời thoại vào MySQL (module `transcripts`: bảng `transcript_lines` gồm `track_id`, thứ tự, người nói, nội dung, `start_sec`, `end_sec`)

**3b. Khớp thời gian thủ công** (cho `.txt` và chữ lấy từ PDF)
- [x] Phát MP3, mỗi khi câu mới bắt đầu thì bấm **Enter** để ghi mốc; có phím lùi/sửa mốc của câu trước
- [x] Chỉnh tinh mốc thời gian từng câu (±0.1s) và nghe thử câu đó

**3c. Học với lời thoại**
- [x] Tô sáng câu đang phát, bấm câu để nhảy tới
- [x] Chế độ tự dừng sau mỗi câu (phím T), nghe lại câu (phím P)
- [x] Nghe chép (dictation): ẩn lời thoại, gõ lại câu nghe được (Ctrl vẫn lùi 2s khi đang gõ), so sánh và chấm điểm, đánh dấu từ sai / thiếu

Thư viện mới cần thêm (đã được người dùng đồng ý): `pdfjs-dist`, `tesseract.js` (frontend).
Tài nguyên máy khi OCR: ~1 nhân CPU, 100–300 MB RAM, 2–6 giây/trang (PDF mẫu 7 trang đọc xong trong ~25 giây); tài nguyên OCR nằm sẵn trong `public/vendor/` nên không tải từ mạng.
Đã làm thêm: OCR sửa lỗi hay gặp (`|` → `I`, ký tự rác cuối dòng); đọc lại một trang bằng OCR; tải lên/dán chữ ở màn hình lời thoại; huy hiệu "Lời thoại · khớp x/y" trong thư viện; liên kết "Lời thoại từ PDF" khi chọn thư mục.

### Giai đoạn 4
- [x] Shadowing: ghi âm giọng mình bằng micro (MediaRecorder), nghe so sánh với bản gốc (mẫu rồi mình); đoạn là một câu lời thoại hoặc đoạn A-B; bản ghi chỉ giữ trong tab, không lưu lên máy chủ
- [x] Thống kê thời gian nghe, chuỗi ngày học: chỉ đếm lúc đang phát và tab đang mở, gửi mỗi 30 giây / khi dừng / khi rời trang; trang `/stats` (biểu đồ 30 ngày, có dạng bảng), huy hiệu trên trang chủ

### Giai đoạn 5 – Phần Từ vựng (flashcard)
- [x] Lưu từ mới ngay lúc đang nghe (phím V: kèm bài nghe + đoạn câu gốc, bộ thẻ của bài được tạo tự động) hoặc thêm tay trong trang bộ thẻ; trang nghe có mục "Từ vựng của bài" (bấm từ để nghe lại câu gốc)
- [x] Thẻ: từ, phiên âm, nghĩa tiếng Việt, câu ví dụ, ghi chú, phát âm bằng text-to-speech của trình duyệt (Web Speech API, giọng tiếng Anh có sẵn của máy)
- [x] Ôn tập ngắt quãng (SM-2 kiểu Anki: Quên / Khó / Được / Dễ), màn hình "Ôn tập hôm nay · N cần ôn · M mới"; mỗi nút hiện trước số ngày đến lần ôn sau; thẻ "Quên" quay lại cuối buổi; tối đa 20 thẻ mới/ngày
  - Lịch: thẻ mới Khó/Được 1 ngày, Dễ 4 ngày; lần 2 Được 6 ngày; sau đó khoảng cách × độ dễ (ease, bắt đầu 2.5, tối thiểu 1.3); Khó ×1.2 và ease −0.15; Dễ ×1.3 và ease +0.15; Quên: học lại từ đầu, ease −0.2. Thuật toán ở `backend/src/vocab/sm2.ts` (có unit test)
- [x] Bộ thẻ (deck) theo chủ đề / bài nghe; nhập / xuất CSV (đọc dấu phẩy / chấm phẩy / tab, có hoặc không có dòng tiêu đề tiếng Anh/Việt; không tiêu đề thì cột theo thứ tự từ, nghĩa, phiên âm, ví dụ, ghi chú; bỏ qua từ đã có)
- [x] Backend: module `vocab` (bảng `decks`, `cards`, `reviews`) trong cùng MySQL
- [x] Chạy thử trên trình duyệt với MySQL thật

### Tùy chọn (nặng máy, để sau cùng)
- [ ] AI tự tạo transcript bằng Whisper

## 7. Trạng thái hiện tại
- **Đã xong**: Giai đoạn 1–5 (phần Nghe và phần Từ vựng), đã chạy thử trên trình duyệt với MySQL thật (riêng ghi âm shadowing và tiếng đọc text-to-speech chưa nghe thử được trong trình duyệt của app). Backend: 59 unit test, 13 e2e test đều đạt (2 e2e cần MySQL được bỏ qua khi chạy test). Frontend: lint + build đạt.
- **Đang chờ**: chưa commit code Giai đoạn 1–5 (chờ người dùng yêu cầu).
- **Tiếp theo**: hết lộ trình hiện tại. Whisper vẫn là tùy chọn, chưa làm; các kỹ năng Nói/Đọc/Viết/Ngữ pháp chỉ làm khi người dùng yêu cầu.

## 8. Nhật ký
- 2026-12-13: Khởi tạo tài liệu; bỏ `frontend/.git` lồng bên trong để `frontend/` được theo dõi như thư mục thường trong repo gốc; hoàn thành Giai đoạn 1 phần Nghe.
- 2026-12-13: Bổ sung Giai đoạn 3: nhập lời thoại từ PDF (pdf.js cho trang có chữ, OCR Tesseract.js cho trang ảnh), màn hình sửa chữ, khớp thời gian thủ công bằng phím Enter.
- 2026-12-13: Code Giai đoạn 2: thư mục + cấp độ, playlist, đổi tên bài, bookmark + ghi chú, dạng sóng âm có phóng to. Thêm `backend/src/app.setup.ts` (pipe + giới hạn body 2 MB dùng chung cho app và e2e test).
- 2026-12-13: Chạy thử Giai đoạn 2 với MySQL thật: thư mục, upload vào thư mục, đổi tên, playlist, bookmark (N, `,` `.`), dạng sóng (Z, bấm để tua) đều chạy đúng. Sửa lệch giờ: phiên MySQL giờ luôn dùng UTC (`SET time_zone = '+00:00'`), trước đó `created_at` bị lệch 7 tiếng so với múi giờ của máy chủ MySQL.
- 2026-12-13: Bổ sung Giai đoạn 3a sau khi xem file PDF mẫu (trang 1 đáp án dạng chữ, các trang sau là ảnh scan lời thoại có tiêu đề `CD1 Track N`): nhập PDF ở cấp thư mục, màn hình chia bài và gán đoạn cho MP3 bằng tay, chia lời thoại theo lượt nói, làm sạch ảnh trước OCR.
- 2026-12-13: Code Giai đoạn 3 và 4. Backend: module `transcripts`, `documents` (PDF đã đọc của thư mục), `stats`; migration `transcripts_documents_stats`. Frontend: nhập PDF (pdf.js + Tesseract.js, làm sạch ảnh bằng ngưỡng Otsu), màn hình chia bài và gán MP3, sửa chữ theo lượt nói, khớp thời gian bằng Enter, tô sáng câu / tự dừng / nghe chép / shadowing trên trang nghe, trang thống kê.
- 2026-12-13: Chạy thử Giai đoạn 3–4 với PDF mẫu: chia đúng 2 bài tại `CD1 Track 3` / `CD1 Track 11` (OCR đọc nhầm thành `Track 1`, sửa tay nhãn), nhận đúng người nói Amanda/Leo và Clive/Debbie. Sửa các lỗi tìm thấy: OCR đọc `I` thành `|` và bỏ dòng có nhiều chữ số; chọn MP3 cho đoạn sau làm đoạn trước bị đổi theo; tự dừng/lặp A-B không chạy khi tab ở nền (giờ kiểm tra cả trong `timeupdate`); phím P sau khi tự dừng phát nhầm câu kế tiếp; màn hình khớp thời gian lưu độ dài bài nếu chưa có.
- 2026-12-13: Code Giai đoạn 5 – Từ vựng. Backend: module `vocab` (bộ thẻ, thẻ, ôn tập SM-2, nhập/xuất CSV), migration `vocab_decks_cards_reviews`. Frontend: trang `/vocab` (bộ thẻ), `/vocab/:id` (thẻ: thêm/sửa/xóa, tìm, nhập/xuất CSV), `/vocab/review` (ôn tập, phím Space/1–4/S/E/C), phím V trên trang nghe để lưu từ kèm câu gốc, huy hiệu "Từ vựng" trên trang chủ. Test bắt được lỗi: hàm lịch ôn trả cả hàng thẻ làm UPDATE ghi lại mọi cột — đã sửa để chỉ trả 4 trường lịch.
- 2026-12-13: Chạy thử Giai đoạn 5: lưu từ bằng V (lấy đúng chữ bôi đen, câu và mốc 0:04–0:09, tự tạo bộ thẻ của bài), nhập CSV tiêu đề tiếng Việt (3 thẻ, giữ ô có dấu phẩy), ôn 4 thẻ bằng phím (thẻ Quên quay lại cuối buổi, lịch lưu đúng), trùng từ báo lỗi, sửa/xóa thẻ, nghe câu gốc tự dừng. Lưu ý: dev server Next đang chạy từ trước không nhận class Tailwind của file mới tạo (giao diện trang mới bị vỡ cho tới khi khởi động lại `npm run dev`); bản build có đủ CSS. Phiên âm IPA chuyển sang font thường vì font mono thiếu ký tự IPA.
- 2026-12-13: Thêm script chạy backend thường trực (`backend/scripts/`: update, start, stop-server, install-autostart) qua Task Scheduler, build riêng vào `dist-prod/`; đã thử chạy ở cổng phụ và tự khởi động lại khi backend bị dừng. Thêm địa chỉ frontend Vercel vào `CORS_ORIGIN`.
