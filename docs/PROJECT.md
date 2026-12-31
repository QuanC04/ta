# Dự án TA – Ứng dụng học tiếng Anh

> Tài liệu định hướng: mục tiêu, kiến trúc, quy trình, lộ trình và trạng thái.
> Cập nhật file này sau mỗi tính năng. Quy tắc làm việc nằm trong [../CLAUDE.md](../CLAUDE.md).

## 1. Mục tiêu
Công cụ học tiếng Anh cá nhân, gồm 2 phần:
- **Nghe**: tải MP3 lên, nghe và tua chính xác bằng phím tắt (bấm **Ctrl** để lùi 3 giây), lặp đoạn A-B, lời thoại (nhập từ PDF/phụ đề, khớp thời gian), nghe chép, shadowing, thống kê.
- **Từ vựng**: flashcard với ôn tập ngắt quãng (SM-2), lưu từ ngay lúc nghe kèm câu gốc, nhập/xuất CSV.

Ngoài phạm vi hiện tại: Nói, Đọc, Viết, Ngữ pháp (chỉ cân nhắc khi người dùng yêu cầu).

## 2. Kiến trúc

### Cấu trúc thư mục

```text
apps/
├── server/                       NestJS, pnpm, cổng 3000
│   ├── src/
│   │   ├── common/               Tiện ích chung, HTTP client
│   │   ├── configs/              Cấu hình và kiểm tra biến môi trường
│   │   ├── database/             Kết nối MySQL, schema và lỗi Drizzle
│   │   ├── modules/              Mỗi tính năng một thư mục, gồm cả health cho GET /
│   │   ├── shared/storage/       Lưu trữ âm thanh dùng chung
│   │   ├── types/                Kiểu TypeScript dùng chung
│   │   ├── app.module.ts
│   │   ├── configure-application.ts
│   │   └── main.ts
│   ├── drizzle/                  Migration SQL
│   ├── scripts/
│   └── test/                     Kiểm thử đầu cuối
└── web/                          Next.js, npm, cổng 3001
    ├── app/
    ├── components/
    ├── hooks/
    ├── lib/
    ├── public/
    ├── scripts/
    └── tests/
```

### Luồng dữ liệu

```
Trình duyệt ──► frontend (Next.js 16, cổng 3001)
                    │  fetch / XHR (REST, JSON + multipart)
                    ▼
               backend (NestJS 12, cổng 3000)
                 ├─► MySQL 8 (thông tin bài nghe, tiến độ)  ← DATABASE_URL trong apps/server/.env
                 └─► file MP3 (tên do server đặt: <uuid>.mp3):
                       Cloudflare R2 (bucket, khi đặt R2_* trong apps/server/.env)
                       hoặc apps/server/uploads/ trên máy (khi không đặt)
```

- Trình duyệt phát MP3 qua `GET /tracks/:id/audio`. File trên R2: backend chuyển hướng (302) tới **link ký tạm** của bucket (hết hạn sau 12 giờ), trình duyệt tải thẳng từ R2. File trên máy: backend tự gửi file. Cả hai hỗ trợ **HTTP Range (206)**, nên tua tới bất kỳ đâu mà không phải tải cả file.
- DB không lưu link: cột `file_name` là khóa (tên file) trong bucket / thư mục, link được ký mới mỗi lần cần, nên đổi domain hay bật public sau này không phải sửa dữ liệu.
- Tài nguyên máy: MP3 khoảng 1 MB/phút; NestJS khoảng 50–100 MB RAM; MySQL chỉ lưu vài KB mỗi bài.
- File trên R2 mà máy này vẫn còn bản trong `UPLOAD_DIR` (bài tải lên trước khi có bucket, chưa chép lên): backend đọc và phát bản trên máy, không ký link R2 (`AudioStore.diskFor`, đĩa `LOCAL_AUDIO_COPY`). Trước đây những bài này báo 404.
- **Hai nơi chạy backend, hai DB riêng**: trên **Render** (dùng từ điện thoại; biến môi trường đặt trong dashboard Render, `DATABASE_URL` trỏ tới **TiDB Cloud**) và trên **máy này** (`apps/server/.env`, MySQL trên máy). Hai DB không chung dữ liệu (bài, lời thoại, thẻ, kết quả nghe chép, thống kê). Biến môi trường mới phải đặt ở cả hai nơi; mỗi nơi tự chạy migration khi backend khởi động.
- **Khóa bằng mật khẩu** (khi đặt `APP_PASSWORD` + `AUTH_SECRET`; module `auth`): mọi route cần `Authorization: Bearer <token>` (guard toàn cục của `@nestjs/authentication`), trừ `GET /`, `POST /auth/login` và link MP3 đã ký. Frontend gặp 401 thì mở màn "Nhập mật khẩu" (`components/auth/SignInGate.tsx`), giữ token trong `localStorage` của máy đó (`lib/auth.ts`, khoảng 180 ngày) rồi tải lại trang. MP3 phát bằng link ký `?exp=&sig=` (HMAC-SHA256 bằng `AUTH_SECRET`, hết hạn sau khoảng 7 ngày, tròn theo ngày) vì `<audio src>` không gửi được header; không dùng cookie vì Safari chặn cookie bên thứ ba (Vercel và onrender.com là hai site khác nhau). Đổi `AUTH_SECRET` thì mọi token và link cũ hết hiệu lực. Không đặt `APP_PASSWORD` thì API mở như cũ (backend ghi cảnh báo khi khởi động). Đăng nhập giới hạn 10 lần / 10 phút (sau proxy của Render mọi người dùng chung một IP, nên giới hạn gần như cho cả server).
- **Render ngủ** (gói miễn phí nghỉ sau 15 phút không dùng): khi mở ứng dụng, frontend gọi `GET /`. Chỉ hiện “Đang kết nối với máy chủ…” dưới thanh tab nếu sau 2,5 giây vẫn đang kiểm tra và chưa có API nào phản hồi ngoài lỗi 502/503/504. Ẩn khi có phản hồi, khi trình duyệt báo mất mạng hoặc sau tối đa 90 giây. Lời gọi đọc (GET) lỗi mạng hoặc 502/503/504 tự thử lại tới 90 giây (chờ 2, 4, 6 rồi mỗi 8 giây), lời gọi ghi không thử lại. Backend ở `localhost` không có banner, không thử lại (`lib/server-wake.ts`).

### API backend
| Method | Đường dẫn | Việc |
|---|---|---|
| GET | `/` | Kiểm tra sống, không cần mật khẩu; frontend gọi khi mở app để đánh thức backend trên Render |
| POST | `/auth/login` | Mở khóa `{ password }` → `{ accessToken, expiresIn }` (JWT ký bằng `AUTH_SECRET`, 180 ngày). Sai → 401; backend không đặt `APP_PASSWORD` → 400; quá 10 lần / 10 phút → 429 |
| GET | `/tracks` | Danh sách bài (mới nhất trước) |
| POST | `/tracks` | Upload MP3 (`multipart/form-data`: `file`, `title`, `folderId` tùy chọn). Giới hạn `MAX_UPLOAD_MB` (mặc định 200). Kiểm tra chữ ký MP3. Cùng một MP3 (cùng dung lượng và SHA-256) không lưu lần hai: trả 200 với bài đã có, `duplicate: true`; bài đó đang ở "Chưa xếp" mà tải vào một thư mục thì được chuyển vào thư mục ấy (`moved: true`). Bài mới: 201. |
| GET | `/tracks/:id` | Chi tiết một bài |
| PATCH | `/tracks/:id` | Đổi tên / chuyển thư mục (`{ title?, folderId? }`, `folderId: null` = bỏ khỏi thư mục) |
| PATCH | `/tracks/:id/progress` | Lưu `positionSec`, `playbackRate`, `durationSec` |
| DELETE | `/tracks/:id` | Xóa bài, file MP3 (trên R2 hoặc trên máy), bookmark và dạng sóng của bài |
| GET | `/tracks/:id/audio` | Phát MP3: 302 tới link ký tạm của R2 (`Cache-Control: private, max-age=3600`), hoặc gửi file trên máy (Range 206). Backend khóa: route cần `?exp=&sig=` (link ký lấy từ `audioUrl` của bài / thẻ), sai hoặc hết hạn → 401 |
| GET | `/tracks/:id/audio/link` | `{ url }` để `fetch()` bytes của MP3 (vẽ dạng sóng): link ký của R2, hoặc `/tracks/:id/audio` khi file ở trên máy. Cần vì `fetch` qua redirect tới R2 gửi `Origin: null`, CORS của bucket không cho |
| GET / POST | `/folders` | Danh sách thư mục (kèm số bài) / tạo thư mục `{ name, level? }` (trùng tên → 409) |
| PATCH / DELETE | `/folders/:id` | Sửa tên, cấp độ / xóa thư mục (các bài được giữ lại, thành "Chưa xếp") |
| GET / POST | `/tracks/:id/bookmarks` | Bookmark của bài (theo thời gian) / thêm `{ timeSec, note? }` |
| PATCH / DELETE | `/bookmarks/:id` | Sửa `{ timeSec?, note? }` / xóa |
| GET / PUT | `/tracks/:id/waveform` | Dạng sóng đã lưu (404 nếu chưa có) / lưu `{ pointsPerSec, peaks }` (base64, tối đa 2 MB JSON) |
| GET | `/transcripts` | Tóm tắt lời thoại của mọi bài: `{ trackId, label, lineCount, syncedCount }` |
| GET / PUT / DELETE | `/tracks/:id/transcript` | Lời thoại của bài (404 nếu chưa có) / lưu cả bài `{ label, lines: [{ speaker, text, startSec, endSec }] }` (tối đa 3000 dòng, thay toàn bộ) / xóa |
| GET | `/transcripts/search?q=` | Tìm câu chứa `q` (2–100 ký tự, không phân biệt hoa thường; `%` `_` hiểu đúng như chữ) trong lời thoại của mọi bài → `[{ trackId, title, position, speaker, text, startSec }]`, tối đa 50, xếp theo tên bài rồi thứ tự câu |
| GET / POST | `/tracks/:id/dictation` | Kết quả nghe chép theo câu của lời thoại hiện tại → `{ lines, done, weak: [position], results: [{ position, attempts, lastScore, bestScore }] }` / lưu một câu `{ position, score (0–100), day }` (204; bài không có câu đó → 404). Câu đã sửa chữ từ lần gõ trước thì tính lại từ đầu |
| GET | `/dictation/progress` | Mỗi bài đã nghe chép: `{ trackId, lines, done, weak }` (dấu trong thư viện) |
| GET | `/dictation/stats?today=` | Câu đã chép hôm nay / 7 ngày / tổng, điểm trung bình, 30 ngày gần đây, 5 bài còn nhiều câu hay sai nhất |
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
| POST | `/cards` | Tạo thẻ `{ deckId, word, phonetic?, meaning?, example?, note?, partOfSpeech?, synonyms?, trackId?, clipStartSec?, clipEndSec? }` (trùng từ trong bộ → 409; `synonyms` là chuỗi cách nhau bằng dấu phẩy) |
| PATCH / DELETE | `/cards/:id` | Sửa / xóa thẻ |
| POST | `/cards/:id/review` | Trả lời khi ôn `{ rating: again\|hard\|good\|easy, day }` → thẻ với lịch ôn mới |
| GET | `/review?today=&deckId=` | Hàng đợi ôn hôm nay: thẻ đến hạn trước, rồi thẻ mới (tối đa 20 thẻ mới/ngày); mỗi thẻ kèm `preview` số ngày cho 4 câu trả lời; `reviewedToday` = số thẻ đã trả lời hôm nay (vòng mục tiêu ở trang chủ) |
| GET | `/dictionary?word=&context=` | Tra từ (module `dictionary`) → `{ word, phonetic, partOfSpeech, meaning, example, synonyms[], source: vilao\|gemini\|dictionary }`. `context` là câu chứa từ (tối đa 500 ký tự) để chọn đúng nghĩa. Không có trong từ điển nào → 404; `word` rỗng / không có chữ cái / dài quá 100 → 400 |
| POST | `/dictionary/translate` | Dịch Anh–Việt `{ text }` (1–5000 ký tự) → `{ translation }` qua Vilao, dự phòng Gemini. Giữ tối đa 500 bản dịch thành công trong bộ nhớ máy chủ. Chưa đặt khóa AI nào → 503; các nhà cung cấp đã cấu hình đều lỗi → 502. |
| GET | `/alignment` | Whisper đã cài chưa (module `alignment`) → `{ installed, model, secondsPerAudioSecond }`. Dùng Workers AI thì luôn `installed: true`, `model` là id model trên Cloudflare (vd. `@cf/openai/whisper-large-v3-turbo`). `secondsPerAudioSecond`: số giây xử lý cho mỗi giây âm thanh (whisper.cpp 0,16; Workers AI 0,11), để trang ước "thường khoảng …" |
| POST | `/tracks/:id/align` | Tự khớp thời gian bằng Whisper: `{ lines: string[], force? }` (chữ từng dòng theo thứ tự trên màn hình, chưa lưu cũng được) → `{ lines: [{ startSec, endSec, confidence }], model, heardWords, elapsedSec, cached }`. Lần đầu Whisper nghe cả bài (khoảng 0,2 giây cho mỗi giây âm thanh), các từ nghe được lưu vào `track_words` nên lần sau trả ngay; `force: true` nghe lại. 503 chưa cài Whisper, 429 hết lượt Workers AI (theo phút hoặc phần miễn phí trong ngày), 409 đang nghe bài khác, 404 bài không có / mất file MP3; trình duyệt ngắt kết nối thì dừng Whisper |
| POST | `/tracks/:id/transcribe` | Whisper chép lời cho bài chưa có lời thoại: `{ force? }` → `{ words: [{ text, startSec, endSec }], model, elapsedSec, cached }` (từ giữ dấu câu, chữ hoa, ký hiệu `£`). Dùng chung kết quả nghe trong `track_words` và khóa một bài mỗi lúc với `/align`; frontend tự chia thành câu |
| GET | `/tracks/:id/word-times` | Thời gian từng từ của lời thoại đã lưu, để trang nghe tô từ đang đọc → `{ model, lines: [[[startSec, endSec] \| null, …], …] }`: mỗi dòng đã lưu một mảng, mỗi từ (chữ của dòng tách theo dấu cách, giữ dấu câu) một cặp giây, `null` nếu Whisper không nghe ra từ đó. Ghép chữ với các từ trong `track_words` bằng cùng cách so dãy như `/align` (`alignWords` trong `align.ts`), mốc lùi 0,2 giây như mốc câu. Không bao giờ chạy Whisper: bài chưa được nghe → `{ model: null, lines: [] }`; không có lời thoại → 404 |

### Bảng MySQL
- `tracks`: `id`, `title`, `original_name`, `file_name` (unique; khóa của MP3 trên R2 / trong `uploads/`), `size_bytes`, `sha256` (SHA-256 của MP3 để chặn tải trùng; NULL với bài cũ cho tới lần đầu được tính), `duration_sec`, `position_sec`, `playback_rate`, `folder_id` (→ `folders`, xóa thư mục thì đặt NULL), `created_at`, `last_played_at`.
- `folders`: `id`, `name` (unique), `level` (vd. A2, B1, IELTS 6.5), `created_at`.
- `bookmarks`: `id`, `track_id` (→ `tracks`, xóa bài thì xóa theo), `time_sec`, `note`, `created_at`.
- `waveforms`: `track_id` (khóa chính, → `tracks`), `points_per_sec`, `peaks` (base64, 1 byte/điểm).
- `track_words`: `track_id` (khóa chính, → `tracks`, xóa bài thì xóa theo), `model` (vd. `ggml-base.en`), `words` (JSON `[[chữ, ms bắt đầu, ms kết thúc], …]`: các từ Whisper nghe được), `created_at`.
- `transcripts`: `track_id` (khóa chính, → `tracks`, xóa bài thì xóa theo), `label` (nhãn trong sách, vd. `CD1 Track 3`), `updated_at`.
- `transcript_lines`: `id`, `track_id` (→ `transcripts`), `position` (unique cùng `track_id`), `speaker`, `text`, `start_sec`, `end_sec` (NULL khi chưa khớp thời gian).
- `folder_documents`: `id`, `folder_id` (→ `folders`, xóa thư mục thì xóa theo), `file_name`, `content` (JSON: chữ từng trang + nguồn "text"/"ocr" + cách chia đoạn và MP3 đã gán), `created_at`, `updated_at`. File PDF không được lưu, chỉ lưu chữ đã đọc.
- `decks`: `id`, `name` (unique), `track_id` (→ `tracks`, xóa bài thì đặt NULL), `created_at`.
- `cards`: `id`, `deck_id` (→ `decks`, xóa bộ thì xóa theo), `word` (unique cùng `deck_id`, không phân biệt hoa/thường), `phonetic`, `meaning`, `example`, `note`, `part_of_speech` (từ loại, vd. `phrasal verb`), `synonyms` (từ đồng nghĩa, cách nhau bằng dấu phẩy), `track_id` + `clip_start_sec` / `clip_end_sec` (câu gốc trong bài nghe), trạng thái SM-2: `ease`, `interval_days`, `repetitions`, `lapses`, `due_day` (ngày cần ôn theo giờ máy người dùng, NULL = thẻ mới), `created_at`.
- `reviews`: `id`, `card_id` (→ `cards`), `day`, `rating` (1 Quên … 4 Dễ), `interval_days`, `ease`, `reviewed_at` — lịch sử ôn, dùng để đếm thẻ mới đã học trong ngày.
- `listening_days`: `id`, `day` (ngày theo giờ máy người dùng), `track_id` (→ `tracks`, xóa bài thì đặt NULL nhưng vẫn tính vào tổng), `seconds`; unique (`day`, `track_id`).
- `dictation_attempts`: `id`, `track_id` (→ `tracks`, xóa bài thì xóa theo), `position` (câu thứ mấy trong lời thoại, từ 0), `line_text` (chữ của câu lúc gõ: câu sửa sau đó thì tính lại), `score` (phần trăm số từ tự gõ đúng, không cần gợi ý / đáp án), `day` (ngày theo giờ máy người dùng), `created_at`. Lần gõ cuối của câu dưới 100 thì câu là "hay sai".

Migration nằm trong `apps/server/drizzle/`, app tự áp dụng khi khởi động. **Sau khi kéo code có migration mới, khởi động lại backend.**

### Giao diện (frontend)
- Phong cách: nền kem/giấy ấm, chữ nâu, card bo tròn với bóng mềm, lớp vân giấy rất nhẹ; chế độ tối nâu cacao theo cài đặt máy (`prefers-color-scheme`). Font: Fraunces (tiêu đề), Nunito (nội dung), Geist Mono (giờ, phím).
- **Mọi màu, bo góc, bóng, thời lượng chuyển động là token** trong `apps/web/app/globals.css` (`:root` + bản tối); component chỉ dùng utility theo tên nghĩa (`bg-surface`, `text-ink-muted`, `bg-accent`, `rounded-card`, `shadow-soft`…), không dùng màu Tailwind mặc định hay `dark:`. Dạng sóng (canvas) đọc màu `--wave-*` qua `hooks/useThemeColors.ts`.
- Phần dùng chung ở `apps/web/components/ui/`: `Card`, `Button`/`ButtonLink`, `Chip`, `SegmentedControl`, `Badge`, `Kbd`, `Notice`, `Page`, `BackLink`, class ô nhập (`field-styles.ts`), link (`link-styles.ts`).
- **Thanh tab** ở đầu mọi trang (`apps/web/components/nav/`): **Nghe** (`/`, cả `/listen/*` và `/folders/*`) · **Từ vựng** (`/vocab/*`) · **Thống kê** (`/stats`). Tab đang mở lấy từ đoạn đầu của đường dẫn (`useSelectedLayoutSegment`, bọc `Suspense` vì dự án bật `cacheComponents`). Tab Từ vựng có số màu đào = thẻ cần ôn + thẻ mới hôm nay (đọc lại mỗi lần đổi trang). Thanh tab không dính khi cuộn, vì trang lời thoại đã có thanh `sticky` riêng.
- **Toast** báo kết quả sau mỗi thao tác sửa dữ liệu do người dùng bấm (`apps/web/components/toast/`, gọi bằng `useToast()` trong `hooks/useToast.ts`: `toast.success(…)`, `toast.error(…)`, `toast.info(…)`; `ToastProvider` đặt trong `app/layout.tsx`). Góc dưới bên phải (màn hẹp: hết bề ngang ở đáy), xa trình phát ở đầu trang nghe và thanh khớp thời gian dính ở trên; tối đa 4 cái xếp chồng; tự đóng sau 3,5 giây (lỗi 6 giây), dừng đếm khi rê chuột hoặc focus vào, có nút ×. Thời gian và số toast tối đa ở `apps/web/lib/toast.ts`. Trình đọc màn hình: kết quả đọc lịch sự (`role="status"`), lỗi đọc ngay (`aria-live="assertive"`).
  - Có toast: tải MP3 lên (bài mới), đổi tên / chuyển thư mục / xóa bài, tạo / sửa / xóa thư mục, lưu từ bằng phím V, lưu / xóa lời thoại, lưu / xóa kết quả đọc PDF và tạo lời thoại từ PDF, tạo / sửa / xóa bộ thẻ, thêm / sửa / xóa thẻ, nhập CSV.
  - Không toast: bookmark (thấy ngay trong danh sách), việc tự động (lưu vị trí nghe, thời gian nghe, dạng sóng, cách chia PDF), chấm thẻ khi ôn, "Điền từ điển" (có dòng kết quả riêng), sửa lời thoại khi chưa bấm Lưu. Tải trùng giữ dòng báo chi tiết trong ô tải lên.
  - Lỗi của các thao tác trên cũng thành toast (thay `window.alert` và dòng lỗi đầu trang); lỗi khi điền form (tên trùng, từ đã có…) và lỗi của từng file đang tải lên vẫn hiện tại chỗ.
- **Quy ước màu — nền trung tính, màu chỉ để báo hiệu**, mỗi màu một nghĩa:

| Màu | Nghĩa | Ví dụ |
|---|---|---|
| Đào (`accent`) | đang diễn ra / hành động chính | nút Phát, câu đang phát, thanh tiến độ, "Ôn tập hôm nay", nút chính, "Được" |
| Xanh lá dịu (`success`) | đã xong / tốt | chuỗi ngày, "Có lời thoại", từ nghe chép đúng, "Dễ", ôn xong |
| Mật ong (`honey`) | chú ý / đang lặp | đoạn A-B đang lặp, đang tắt tiếng, lời thoại chưa khớp đủ, "Khó", nhắc giữ chuỗi |
| Đất nung (`danger`) | lỗi / xóa | thông báo lỗi, nút xóa khi trỏ chuột, từ sai khi nghe chép, "Quên" |
| Hồng mận (`mark`) | bookmark | dấu trên thanh tiến độ / dạng sóng, bookmark đang nghe |

  Link thường màu nâu đậm có gạch chân (không dùng màu đào). Chữ đạt WCAG AA ở cả hai chế độ; vòng focus 3px rõ.
- **Màn cảm ứng** (điện thoại, máy tính bảng: `pointer: coarse`, biến thể Tailwind `pointer-coarse:`): nút `xs`/`sm` cao 36/40px, chip 38px, nút nhỏ trong dòng (bookmark, −/+/▶/× khi khớp thời gian, sửa lời thoại, chia bài PDF, thẻ từ vựng) to ra bằng `touchTarget`; nút chỉ hiện / rõ khi rê chuột thì luôn hiện (`touchShown`), cả hai ở `components/ui/touch-styles.ts`. Dùng chuột thì không đổi gì. Mọi việc của phím tắt đều có nút bấm (lưu từ trên điện thoại: bấm "+ Lưu từ" rồi gõ từ, câu ví dụ lấy câu đang phát). Màn hẹp (< 640px) khi khớp thời gian: hàng nút ở trên, câu xuống dòng dưới.
- Bàn phím ảo thu nhỏ trang thay vì che ô gõ (`interactive-widget=resizes-content`); ô nghe chép tắt tự sửa chính tả / gợi ý từ của bàn phím, nút Enter của bàn phím là "xong", kiểm tra xong thì cuộn tới kết quả.
- Chuyển động chỉ dùng `transform`/`opacity` và đọc thời lượng từ token; khi máy bật giảm chuyển động (`prefers-reduced-motion`) mọi hiệu ứng nâng/trượt tắt, chỉ còn hiện/mờ dần để vẫn thấy thông tin.
- **Trang nghe** (`/listen/[id]`, `Page width="split"`): màn từ 1024px (`lg`) chia hai cột, trái là trình phát và các ô công cụ, phải là thẻ lời thoại dính ở đầu màn hình (`sticky`, cao tối đa bằng màn hình, danh sách câu cuộn bên trong) nên luôn thấy lời thoại khi cuộn xuống. Màn hẹp hơn xếp dọc như cũ: trình phát, lời thoại, rồi công cụ.

## 3. Cài đặt & chạy

Các lệnh `cd apps/...` bên dưới bắt đầu từ thư mục gốc của repo. Mỗi ứng dụng có bộ phụ thuộc và lệnh chạy riêng.

**Khi chuyển từ cấu trúc cũ:**
- Trên Render, đặt **Root Directory** thành `apps/server`; trên Vercel, đặt **Root Directory** thành `apps/web`. Kiểm tra cả bộ lọc đường dẫn và lệnh build tùy chỉnh nếu có. Triển khai lại từ phiên bản chứa cấu trúc mới.
- Khi kéo thay đổi bằng Git trên máy khác, chuyển các tệp cục bộ không được Git quản lý sang vị trí tương ứng: `backend/.env`, `uploads/`, `whisper/`, `logs/` sang `apps/server/`, và `frontend/.env.local` sang `apps/web/` nếu có. Không ghi đè dữ liệu đã có. Cài lại phụ thuộc ở mỗi ứng dụng.
- Máy Windows có tác vụ `TA Backend`: đổi đường dẫn của `start.ps1` trong Task Scheduler sang `apps\server\scripts\start.ps1`. Nếu cần cài lại bản chạy thường trực, xem bước 4.

1. Tạo database trong MySQL 8 (một lần):
   ```sql
   CREATE DATABASE ta CHARACTER SET utf8mb4 COLLATE utf8mb4_unicode_ci;
   ```
2. Backend:
   ```powershell
   cd apps/server
   copy .env.example .env      # rồi điền DATABASE_URL=mysql://user:password@localhost:3306/ta
   pnpm install
   pnpm run start:dev          # http://localhost:3000
   ```
3. Frontend:
   ```powershell
   cd apps/web
   npm install
   npm run dev                 # http://localhost:3001
   ```
   `npm run dev` / `npm run build` tự chạy `scripts/copy-vendor-assets.mjs` trước: chép worker của pdf.js, lõi Tesseract và dữ liệu tiếng Anh `eng.traineddata` (~24 MB) vào `apps/web/public/vendor/` (không commit) để nhập PDF/OCR chạy offline.
   Nếu backend không chạy ở cổng 3000: tạo `apps/web/.env.local` với `NEXT_PUBLIC_API_URL=http://localhost:<cổng>`.
   Lưu MP3 trên Cloudflare R2 (tùy chọn; không đặt thì MP3 nằm trong `apps/server/uploads/`):
   - Trên Cloudflare: tạo bucket (vd. `ta-audio`, location hint APAC, Standard, **không** bật public); **Manage API Tokens → Create Account API token**, quyền **Object Read & Write**, chỉ cho bucket đó; vào bucket → **Settings → CORS Policy** cho phép `GET`, `HEAD` từ `http://localhost:3001` và địa chỉ Vercel, header `Range`, expose `Content-Length`, `Content-Range`, `Accept-Ranges`.
   - Trong `apps/server/.env`: `R2_ACCOUNT_ID`, `R2_ACCESS_KEY_ID`, `R2_SECRET_ACCESS_KEY` (chỉ hiện một lần khi tạo token), `R2_BUCKET`. Chỉ điền một phần thì backend không khởi động và báo thiếu biến nào. Token value không cần.
   - MP3 đã có trên máy: `.\scripts\update.ps1` tự chép lên R2 trước khi thay bản đang chạy (bỏ qua file đã có trên R2, file trên máy được giữ lại; xóa tay sau khi đã chắc chắn). Chạy riêng: `node dist-prod/modules/tracks/copy-audio-to-r2.js` trong `apps/server/`.
   - Dùng `@nestjs/storage` (`S3Disk` cho R2, `LocalDisk` cho thư mục): `src/shared/storage/audio-disk.ts` chọn đĩa, `src/shared/storage/audio-store.ts` lưu / xóa / băm / ký link / tải về file tạm cho Whisper.
   Tra từ và dịch Anh–Việt (tùy chọn): đặt khóa trong `apps/server/.env` trên máy và **Render → Environment** trên mạng, rồi khởi động lại backend. Không đặt khóa AI ở frontend.
   - Chính: tại [Vilao API Keys](https://vilao.ai/console/keys), cấp quyền cho [vgpt/gpt-5.6-luna](https://vilao.ai/model/vgpt/gpt-5.6-luna). Sao chép endpoint HTTPS vào `VILAO_BASE_URL` (có hoặc không có `/v1` cuối), khóa vào `VILAO_API_KEY`. `VILAO_MODEL` mặc định `vgpt/gpt-5.6-luna`; nếu key dùng bí danh, điền đúng tên gọi trên key.
   - Dự phòng: `GEMINI_API_KEY` từ [Google AI Studio](https://aistudio.google.com/apikey), `GEMINI_MODEL` mặc định `gemini-3.5-flash-lite`. Backend chờ Vilao tối đa 45 giây khi dịch câu, 15 giây khi tra từ. Khi Vilao chưa bật, hết lượt, lỗi, hết thời gian chờ hoặc trả dữ liệu không hợp lệ, backend gửi cùng từ và ngữ cảnh hoặc câu cần dịch sang Gemini nếu có khóa và chờ tối đa 15 giây. Gói miễn phí của Gemini dùng dữ liệu gửi lên để cải thiện sản phẩm Google.
   Tự khớp thời gian và chép lời bằng Whisper (tùy chọn): `cd apps/server; .\scripts\install-whisper.ps1` tải whisper.cpp bản CPU (`whisper-bin-x64.zip`, 8,7 MB, GitHub `ggml-org/whisper.cpp` bản `b5907` = v1.9.6) và model `ggml-base.en.bin` (148 MB, Hugging Face `ggerganov/whisper.cpp`) vào `apps/server/whisper/` (không commit), kiểm tra SHA-256 trước khi dùng; `-Model tiny.en` cho bản nhẹ hơn (77,7 MB, đặt thêm `WHISPER_MODEL=whisper/ggml-tiny.en.bin`). Biến `WHISPER_CLI`, `WHISPER_MODEL`, `WHISPER_THREADS` (mặc định 4) trong `apps/server/.env`, đường dẫn tính từ `apps/server/`. Lúc chạy tốn khoảng 400 MB RAM và 4 luồng CPU; bài 4:30 mất khoảng 40 giây.
   Whisper trên Cloudflare Workers AI (tùy chọn, thay cho whisper.cpp; chạy được cả trên Render): tạo token ở **AI → Workers AI → Use REST API → Create a Workers AI API Token** (quyền Workers AI Read + Edit), đặt `WORKERS_AI_TOKEN` trong `apps/server/.env` (tài khoản lấy theo `R2_ACCOUNT_ID`, hoặc đặt `WORKERS_AI_ACCOUNT_ID`; model `WORKERS_AI_MODEL` mặc định `@cf/openai/whisper-large-v3-turbo`) rồi khởi động lại backend. Có token thì backend gửi MP3 (base64) lên Cloudflare, không chạy whisper.cpp; không có thì như cũ. Bài 4:19 nghe mất 20–28 giây (whisper.cpp trên máy khoảng 40 giây) và tốn khoảng 200 neuron; gói miễn phí 10.000 neuron/ngày (khoảng 200 phút âm thanh, tức chừng 50 bài 4 phút), hết thì báo 429 tới 00:00 UTC (7 giờ sáng giờ Việt Nam). `track_words` giữ một kết quả cho mỗi bài kèm tên model, nên đổi giữa whisper.cpp và Workers AI thì bài được nghe lại (kết quả cũ bị thay).
   Khóa backend bằng mật khẩu (nên bật cho bản trên Render): đặt `APP_PASSWORD` (ít nhất 10 ký tự) và `AUTH_SECRET` (ít nhất 32 byte ngẫu nhiên, tạo bằng `node -e "console.log(crypto.randomBytes(32).toString('base64'))"`) trong **dashboard Render → Environment** rồi deploy lại; trên máy thì trong `apps/server/.env` nếu muốn (máy chỉ mình dùng có thể để trống). Đặt mật khẩu mà thiếu / ngắn `AUTH_SECRET`, hoặc mật khẩu ngắn hơn 10 ký tự, thì backend không khởi động và báo lý do. Mỗi thiết bị nhập mật khẩu một lần.
4. Backend chạy thường trực trên máy (tự chạy khi đăng nhập Windows; frontend đặt trên Vercel):
   ```powershell
   cd apps/server
   .\scripts\update.ps1              # build bản production vào dist-prod/ (không đụng dist/ của start:dev)
   .\scripts\install-autostart.ps1   # đăng ký tác vụ "TA Backend" trong Task Scheduler và chạy ngay
   ```
   - `scripts/start.ps1` chạy `node dist-prod/main.js` ẩn, tự chạy lại sau 10 giây nếu backend dừng (vd. MySQL chưa sẵn sàng). Log ở `apps/server/logs/` (không commit).
   - Có code mới: chạy lại `.\scripts\update.ps1` (build xong mới thay bản đang chạy; build lỗi thì bản cũ giữ nguyên).
   - Bản thường trực và `pnpm run start:dev` cùng dùng cổng trong `.env`: khi code backend thì tạm dừng bản thường trực bằng `Stop-ScheduledTask -TaskName 'TA Backend'` rồi `.\scripts\stop-server.ps1`; dùng lại bằng `Start-ScheduledTask -TaskName 'TA Backend'`.
   - Gỡ: `Unregister-ScheduledTask -TaskName 'TA Backend' -Confirm:$false`.
   - Frontend trên Vercel, chỉ dùng trên chính máy chạy backend: không cần đặt `NEXT_PUBLIC_API_URL` (mặc định `http://localhost:3000`, trình duyệt cho trang HTTPS gọi `localhost`); chỉ cần thêm địa chỉ Vercel vào `CORS_ORIGIN` trong `apps/server/.env`. Muốn dùng từ thiết bị khác thì backend cần địa chỉ HTTPS (Tailscale serve / Cloudflare Tunnel), đặt vào `NEXT_PUBLIC_API_URL` rồi Redeploy.

## 4. Quy trình làm một tính năng
1. Thống nhất yêu cầu → ghi vào mục **Lộ trình** bên dưới.
2. Tạo nhánh `feature/<ten-ngan>` từ `main`.
3. Viết code + test (unit test cạnh code, e2e trong `apps/server/test/`).
4. Chạy lint, test, build (xem `CLAUDE.md`), chạy thử trên trình duyệt.
5. Commit (Conventional Commits) → push → merge vào `main`.
6. Cập nhật **Trạng thái** và **Nhật ký** trong file này.

## 5. Bảng phím tắt (trang nghe)

| Phím | Chức năng |
|---|---|
| **Ctrl** (nhấn rồi thả, không kèm phím khác) | Nghe chép: phát lại từ đầu đoạn đang chép. Các chế độ khác: lùi 3 giây. Dùng được cả khi đang gõ chữ |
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
| P | Nghe lại câu lời thoại đang phát (hoặc câu vừa hết); trong Nghe chép, nghe lại đoạn đang chép |
| T | Bật / Tắt tự dừng sau mỗi câu lời thoại |
| V | Lưu từ mới: lấy chữ đang bôi đen làm từ, câu lời thoại chứa nó làm ví dụ và đoạn câu gốc (không có lời thoại thì lấy 4 giây trước – 1 giây sau); dừng phát để gõ nghĩa, Esc để đóng |
| ? | Hiện / Ẩn bảng phím tắt |

**Màn hình khớp thời gian** (`/listen/:id?edit=transcript`, tab "2. Khớp thời gian"):

| Phím | Chức năng |
|---|---|
| Enter | Câu đang chọn bắt đầu từ đây (lùi sẵn 0.25 giây cho kịp tay) rồi sang câu sau; ở câu cuối thì đặt mốc kết thúc |
| Backspace | Bỏ mốc vừa đặt, quay lại câu trước và tua lùi để nghe lại |
| Space / Ctrl / ← → | Phát–dừng / lùi 3 giây / lùi–tiến 2 giây |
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
| Enter (khi gõ, kiểu "Nghe & gõ") | Kiểm tra từ vừa gõ |
| Shift + Enter (khi gõ, kiểu "Nghe & gõ") | Nghe lại câu gốc (thẻ không có câu gốc: máy đọc từ) |

**Ô nghe chép** (tab "Nghe chép" trên trang nghe, khi đang gõ trong ô):

| Phím | Chức năng |
|---|---|
| Enter | Kiểm tra đoạn đang gõ: hiện từ đúng, che từ sai hoặc thiếu bằng dấu sao. Đúng hết thì hiện bản dịch. Nhấn Enter lần nữa để đi tiếp, kể cả khi đang chờ dịch |
| Shift + Enter | Nghe lại từ đầu đoạn đang chép |
| Tab | Gợi ý 1 từ tiếp theo (Shift + Tab vẫn rời khỏi ô gõ) |
| Ctrl (nhấn rồi thả) | Nghe lại từ đầu đoạn đang chép, dù đang phát, đã dừng hay đã hết đoạn. Dừng ở cuối đoạn. Đoạn chưa có mốc thời gian thì không tua |

Danh sách phím này nằm ở `DICTATION_SHORTCUTS` (`apps/web/lib/shortcuts.ts`). Mặc định dừng để đọc bản dịch. Nếu bật “Tự sang câu khi đúng hết”, thời gian chờ là `DICTATION_AUTO_NEXT_MS` (0,9 giây) kể từ lúc chấm đúng.

Ghi chú:
- Ctrl chỉ kích hoạt khi **thả** phím mà không bấm phím/chuột nào khác trong lúc giữ, nên Ctrl+C, Ctrl+V, Ctrl+R, Ctrl+click, Ctrl+lăn chuột vẫn hoạt động bình thường.
- Các phím khác bị bỏ qua khi đang gõ trong ô nhập liệu.
- Số giây tua, giới hạn tốc độ, thời gian lùi khi khớp (`SYNC_REACTION_SEC`) và bước chỉnh (`SYNC_NUDGE_SEC`) nằm trong `apps/web/lib/shortcuts.ts`.

## 6. Lộ trình

### Giai đoạn 1 – MVP phần Nghe
- [x] Upload MP3 (kéo thả hoặc chọn file, có thanh tiến trình), danh sách bài, xóa bài
- [x] Trình phát: thanh tiến trình bấm/kéo để tua, nút −5s/−3s/+2s/+5s, tốc độ 0.5–2x, âm lượng
- [x] Phím tắt đầy đủ (bảng trên), Ctrl lùi 3 giây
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
  - Thư viện chỉ tải khi mở chức năng nhập PDF (dynamic import), chạy trong Web Worker để giao diện không đứng; dữ liệu tiếng Anh `eng.traineddata` để sẵn trong `apps/web/public/` để chạy offline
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
- [x] Tô sáng từng từ trong câu đang phát (từ đã nghe chữ đậm, từ đang nghe nền đào, phần còn lại mờ), theo thời gian từng từ Whisper nghe được (`GET /tracks/:id/word-times`). Bài chưa được Whisper nghe (lời thoại từ `.srt`, khớp tay) thì chỉ tô cả câu như trước
- [x] Màn rộng: lời thoại nằm cạnh trình phát và luôn hiện khi cuộn
- [x] **Đóng lời thoại / Mở lời thoại** ngay trong tab Lời thoại, nhớ lựa chọn trên thiết bị. Khi đóng, vẫn nghe bình thường và có thể chuyển thẳng sang Nghe chép hoặc Shadowing.
- [x] **Dịch / Ẩn dịch**: Lời thoại chỉ gửi câu khi bấm Dịch. Nghe chép tự gửi lời thoại gốc của đoạn hiện tại để dịch khi bắt đầu luyện đoạn đó, kể cả khi sau đó bỏ qua. Không gửi nội dung người học gõ. Bản dịch hiện khi chấm đúng hoặc bấm Dịch và ẩn khi sang đoạn khác. Nếu dịch lỗi, có nút thử lại và liên kết Google Dịch.
- [x] Chế độ tự dừng sau mỗi câu (phím T), nghe lại câu (phím P)
- [x] Nghe chép (dictation): ẩn lời thoại, gõ lại câu nghe được (Ctrl nghe lại từ đầu đoạn), so sánh và chấm điểm, đánh dấu từ sai / thiếu
- [x] Nghe chép kiểu dailydictation.com:
  - **Phát từng đoạn độc lập**: với bài tối đa 10 phút và 20 MiB, khi mở Nghe chép, Web Audio API giải mã âm thanh ở 24 kHz và trộn về mono. Trình duyệt cắt theo mẫu âm thanh, chỉ phát WAV tạm của đoạn hiện tại bằng thẻ audio để giữ cao độ khi chỉnh tốc độ. Phát lại không cần gọi Whisper hay tải thêm file. Bài quá giới hạn, chưa rõ thời lượng, trình duyệt không hỗ trợ hoặc giải mã thất bại thì phát theo mốc trên MP3 gốc.
  - **Giữ MP3 trên thiết bị** (tùy chọn từng bài, mặc định tắt): lưu MP3 gốc trong Cache Storage của trình duyệt nếu được hỗ trợ. Bỏ chọn để xóa bản lưu; khi xóa bài, ứng dụng cũng thử xóa bản lưu trên trình duyệt đang dùng. Chỉ bật trên thiết bị riêng vì bản lưu không mã hóa. Trình duyệt có thể thu hồi dung lượng. Lần mở sau vẫn cần kết nối để đọc bài, lời thoại và tiến độ từ máy chủ.
  - Khi gõ chưa hiện số từ hay dấu sao. **Kiểm tra / Enter** hiện kết quả dưới ô gõ, kể cả khi để trống: từ đúng màu xanh, từ sai hoặc thiếu che bằng dấu sao, chữ gõ sai hoặc thừa bị gạch. Gõ tiếp thì ẩn kết quả.
  - Số đếm từ 0 đến 99 có thể gõ bằng chữ số hoặc chữ tiếng Anh, ví dụ `4` và `four`, `24` và `twenty-four` hoặc `twenty four`. Đáp án, gợi ý và điểm vẫn theo từng từ của lời thoại gốc.
  - Chấp nhận dạng rút gọn và dạng đầy đủ theo cả hai chiều, ví dụ `we're` ↔ `we are`, `won't` ↔ `will not`, `can't` ↔ `cannot` hoặc `can not`. Chấp nhận cả dấu nháy thẳng và cong. Với `'s` và `'d`, dùng từ đi sau và danh sách phân từ phổ biến để phân biệt một số cách dùng; không tự suy diễn sở hữu cách của tên riêng.
  - Kiểm tra không tính là gợi ý. **Tab** mở 1 từ tiếp theo (màu mật ong), bỏ qua tên đã hiện. **Hiện đáp án** mở cả đoạn.
  - Tự gợi ý tên người trong đoạn. Bấm từ gạch ngang để sửa hoặc xóa từ thừa, bấm dấu sao hay gợi ý để điền từ đúng. Nhấn Enter để chấm lại.
  - Kiểm tra đúng hết thì báo "Chính xác!" và hiện bản dịch. Mặc định nhấn Enter lần nữa để tiếp tục; có thể bật tự sang câu hoặc bấm nút chuyển tiếp để bỏ qua.
- [x] **Tách câu vừa để nghe chép** (`splitForDictation` trong `apps/web/lib/transcript.ts`), áp dụng khi nhập PDF, dán chữ, `.txt` (`.srt`/`.vtt` giữ nguyên dòng):
  - Mỗi câu một dòng, kể cả trong cùng một lượt nói (tên người nói giữ ở mọi mảnh, trang nghe chỉ hiện tên ở dòng đầu mỗi lượt).
  - Giữ câu trọn nghĩa, kể cả câu trả lời chỉ 2 từ. Khi có mốc từ, câu đến 20 từ và 7 giây thường được giữ nguyên; nếu quá 5 giây và có khoảng nghỉ ở ranh giới mệnh đề thì cân nhắc tách. Với câu cần chia, nhắm khoảng 4 giây/đoạn, ưu tiên dấu câu, khoảng lặng và đầu mệnh đề. Khi chưa có mốc, chỉ chia nhỏ câu trên 20 từ, nhắm khoảng 10 từ/đoạn.
  - Trong Nghe chép, câu đã lưu có mốc từng từ phù hợp tự chia thành các đoạn liên tiếp (vd. "Câu 1/24 · đoạn 1/2"). Mỗi đoạn nghe và kiểm tra riêng; điểm tính theo tổng số từ tự gõ đúng trên cả câu gốc. Thiếu mốc phù hợp thì nghe nguyên câu.
  - Lời thoại đã lưu: nút **"Tách câu"** ở trang lời thoại tách mọi dòng dài; mảnh đầu giữ mốc bắt đầu, các mảnh sau cần khớp thời gian lại.
- [x] **Nhập PDF ngay ở trang lời thoại của từng bài** (nút "Nhập từ PDF", không cần bài nằm trong thư mục): PDF có nhiều tiêu đề `CD1 Track N` thì chọn đoạn (đoạn trùng "Nhãn trong sách" được chọn sẵn, phần trước tiêu đề đầu tiên bị bỏ); ô nhãn trống thì điền nhãn của đoạn.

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
  - Lịch: thẻ mới Khó/Được 1 ngày, Dễ 4 ngày; lần 2 Được 6 ngày; sau đó khoảng cách × độ dễ (ease, bắt đầu 2.5, tối thiểu 1.3); Khó ×1.2 và ease −0.15; Dễ ×1.3 và ease +0.15; Quên: học lại từ đầu, ease −0.2. Thuật toán ở `apps/server/src/modules/vocab/sm2.ts` (có unit test)
- [x] Bộ thẻ (deck) theo chủ đề / bài nghe; nhập / xuất CSV (đọc dấu phẩy / chấm phẩy / tab, có hoặc không có dòng tiêu đề tiếng Anh/Việt; không tiêu đề thì cột theo thứ tự từ, nghĩa, phiên âm, ví dụ, ghi chú; bỏ qua từ đã có)
- [x] Backend: module `vocab` (bảng `decks`, `cards`, `reviews`) trong cùng MySQL
- [x] Chạy thử trên trình duyệt với MySQL thật
- [x] **Tự tra từ khi thêm thẻ**: thẻ có thêm ô **Từ loại** và **Từ đồng nghĩa** (cột riêng trong MySQL, có trong CSV: tiêu đề `partOfSpeech`/`từ loại`/`pos`, `synonyms`/`đồng nghĩa`; file không tiêu đề thêm 2 cột này ở cuối)
  - Gõ xong từ (dừng 0,7 giây) thì tự tra; lưu từ bằng phím V thì tra ngay, dùng câu trong lời thoại làm ngữ cảnh. Chỉ điền ô **còn trống** hoặc ô do lần tra trước điền, không bao giờ ghi đè chữ người dùng gõ (câu gốc lấy từ lời thoại được giữ). Sửa thẻ cũ: không tự tra, có nút "Tra từ điển".
  - **Phiên âm chỉ lấy từ từ điển**, không bao giờ từ AI: Free Dictionary (giọng Anh – Anh, file audio `-uk`; không có thì Anh – Mỹ `-us`; không có nữa thì cách viết gặp nhiều nhất; giọng khác như `-au` chỉ dùng khi không còn gì) → cụm từ không có trong từ điển thì tra từng từ rồi ghép (`fix up` → `/ˈfɪks ʌp/`) → không có thì IPA giọng Mỹ của Datamuse → không có thì để trống.
  - Từ loại, nghĩa tiếng Việt, câu ví dụ, tối đa 5 từ đồng nghĩa: ưu tiên Vilao, dự phòng Gemini. Không có key hoặc cả hai đều lỗi → lấy từ loại, ví dụ, đồng nghĩa từ Free Dictionary + Datamuse (không có nghĩa tiếng Việt). Dòng trạng thái dưới ô từ ghi rõ nguồn.
  - Trang bộ thẻ có nút "Điền từ điển cho N thẻ thiếu": tra lần lượt, cách nhau 4 giây (để không hết lượt miễn phí của Gemini), chỉ PATCH ô trống, có tiến độ và nút Dừng.
  - Thẻ và màn hình ôn tập hiện từ loại (nhãn nhỏ cạnh phiên âm) và dòng "≈ từ đồng nghĩa".

### Giai đoạn 6 – Khóa backend và học sâu hơn
- [x] Khóa backend trên Render bằng một mật khẩu (xem mục 2); sửa MP3 404 khi file chưa lên R2 nhưng còn trên máy; banner “Đang kết nối với máy chủ…” + tự thử lại khi Render ngủ
- [x] **Lưu kết quả nghe chép** theo câu (bảng `dictation_attempts`): điểm của câu = phần trăm số từ tự gõ đúng (từ mở bằng gợi ý không tính; bấm "Hiện đáp án" trước khi xong thì chỉ tính các từ đã gõ đúng trước đó trong đoạn). Lưu khi kiểm tra đúng đoạn cuối hoặc khi rời câu đã gõ dở. Trong tab Nghe chép: "Đã chép x/y câu", điểm lần trước của câu, nút **"Luyện lại N câu hay sai"** (đi lần lượt các câu có lần gõ cuối dưới 100%). Thư viện: dấu "Chép x/y" / "✓ Đã chép xong" / "· N câu sai". `/stats`: thẻ "Nghe chép"
- [x] **Ôn thẻ bằng tai** (kiểu "Nghe & gõ" khi ôn): nghe câu gốc của thẻ (thẻ không có câu gốc: máy đọc từ), thấy câu ví dụ có chỗ trống nếu có, gõ từ; kiểm tra không phân biệt hoa thường / dấu nháy, rồi lật thẻ và gợi ý nên chọn Được (đúng) hay Quên (sai / "Không nghe ra")
- [x] **Tìm kiếm**: ô tìm trong thư viện lọc tên bài ở mọi thư mục (bỏ dấu tiếng Việt), và tìm câu trong lời thoại của mọi bài; bấm một câu thì mở `/listen/:id?t=<giây>` và phát từ câu đó
- [x] **Mục tiêu hằng ngày** ở trang chủ: vòng tiến độ = trung bình của số phút nghe (chọn 10–60 phút, mặc định 20, lưu trên từng thiết bị) và phần thẻ đến hạn hôm nay đã ôn (không có thẻ đến hạn thì phần này tính là xong)

### Tùy chọn (nặng máy, để sau cùng)
- [x] **Tự khớp thời gian bằng Whisper** (màn "2. Khớp thời gian", nút "Tự khớp bằng Whisper")
  - Backend chạy whisper.cpp (`whisper-cli`, model `base.en`) trên MP3 của bài, lấy mốc từng từ bằng DTW (`--dtw base.en`, phải kèm `--no-flash-attn`), rồi so dãy từ nghe được với lời thoại (Needleman–Wunsch: trùng / gần giống / khác / bỏ qua; từ thừa ở đầu và cuối như "Track 11. Unit 2…" không tính) để tìm từ đầu tiên của mỗi câu. Mốc câu = thời điểm từ đó lùi 0,2 giây; câu cuối có thêm mốc kết thúc.
  - Câu không có mốc hoặc có ít hơn một nửa số từ nghe trùng thì có dấu ⚠; dấu mất khi chỉnh mốc câu đó. Đã có câu khớp tay thì hỏi trước khi thay. Kết quả chưa lưu cho tới khi bấm Lưu.
  - Từ nghe được lưu trong `track_words`: sửa lời thoại / "Tách câu" rồi tự khớp lại chỉ mất vài giây; "Cho Whisper nghe lại" để nghe lại cả bài. Mỗi lúc một bài, có nút Hủy (dừng luôn `whisper-cli`), giới hạn 20 phút.
  - Đo trên bài thật 4:30 (58 câu): 49–54 giây; cả 58 câu có mốc, không câu ⚠; với 33 câu bắt đầu sau khoảng lặng, lệch trung vị 0,06 giây so với dạng sóng (26 câu ≤ 0,15 giây, 31 câu ≤ 0,3 giây). Câu đầu sớm khoảng 1 giây vì Whisper nghe lẫn tiếng chuông điện thoại ngay trước đó.
- [x] **Whisper chép lời** cho bài không có lời thoại (nút "Whisper chép lời" trên trang lời thoại, và trong ô "Chưa có dòng nào")
  - Backend `POST /tracks/:id/transcribe` trả các từ Whisper nghe được (dùng lại `track_words` nếu đã nghe). Frontend `wordsToTranscript` (`lib/transcript.ts`) chia thành câu ngắn để nghe chép theo cùng quy tắc như khi dán chữ / nhập PDF, không ghép câu qua chỗ lặng ≥ 0,8 giây; mốc câu = từ đầu tiên lùi 0,2 giây. Câu giới thiệu đọc đầu bài ("Track 11. Unit 2.", "Unit one track four") bị bỏ và điền vào ô "Nhãn trong sách" nếu đang trống.
  - Không có tên người nói (Whisper không phân biệt giọng). Kết quả chưa lưu cho tới khi bấm Lưu; đã có dòng thì hỏi trước khi thay; có Hủy.
  - Whisper chạy với `--max-context 0` (mỗi đoạn 30 giây nghe riêng): khi lấy chữ vừa chép làm ngữ cảnh, bài 4:18 chỉ 12/64 đoạn kết thúc bằng dấu câu (câu dài tới 40 từ); bỏ ngữ cảnh: 27/41, câu dài nhất 22 từ. Bài 1 vẫn đúng 98,3% từ, mốc tự khớp như cũ, nhanh hơn (39 giây thay vì 54).
  - Đo trên bài 1 (có sách để so): 583/593 từ đúng y hệt; sai tên riêng (Dubashi → Dabashi), "our age" → "R-H", "Mm" → "Hmm", "OK" → "okay". Bài 4:18 không có sách: 54 câu sau 35 giây. Độ tin cậy từng từ của Whisper không chỉ ra từ sai nên không tô từ nghi sai: cần soát tên riêng và số.

### Hạ tầng
- [x] **Lưu MP3 trên Cloudflare R2** (khi đặt `R2_*` trong `apps/server/.env`; không đặt thì vẫn lưu trên máy như cũ)
  - Upload: file chờ kiểm tra ở `uploads/.incoming/` (đúng MP3, chưa có bài trùng) rồi mới đẩy lên R2, xong thì xóa bản trên máy. Thêm DB lỗi thì xóa file vừa đẩy.
  - Nghe: `/tracks/:id/audio` chuyển hướng tới link ký tạm 12 giờ; dạng sóng lấy link qua `/tracks/:id/audio/link`. Whisper tải MP3 về file tạm rồi xóa sau khi nghe.
  - Chặn tải trùng dùng cột `sha256` thay vì đọc lại file; bài cũ được tính một lần khi cần (hoặc lúc chép lên R2) rồi lưu lại.

- [x] **Cài như app (PWA cơ bản)**: cài được lên màn hình chính điện thoại hoặc thành app trên Windows, mở cửa sổ riêng không có thanh địa chỉ. Không có service worker (không chạy offline).
  - `app/manifest.ts` (`/manifest.webmanifest`: tên "TA", `display: standalone`, màu nền kem), icon vẽ bằng `ImageResponse` của Next (`lib/app-icon.tsx`: 5 vạch sóng âm nâu trên nền đào của nút Phát), tạo sẵn lúc build: `app/icon.tsx` bo góc (`/icon/32` cho tab, `/icon/192`, `/icon/512`), `app/apple-icon.tsx` vuông (`/apple-icon/180` cho iPhone, `/apple-icon/512` là icon "maskable" để Android cắt theo hình của máy). Tên, màu, cỡ icon ở `lib/pwa.ts` (màu chép từ token trong `globals.css`, đổi token thì sửa cả ở đây). Bỏ `favicon.ico` mặc định của Next.
  - Thanh trình duyệt / thanh tiêu đề app theo màu nền, sáng hoặc tối theo máy (`theme-color`); iPhone không tự biến số trong lời thoại thành link gọi điện.
  - Cài: Android (Chrome) menu ⋮ → "Cài đặt ứng dụng" / "Thêm vào màn hình chính"; iPhone (Safari) nút Chia sẻ → "Thêm vào MH chính"; Windows (Chrome / Edge) biểu tượng cài đặt ở cuối thanh địa chỉ. Bản trên Vercel cần deploy lại mới có.
- [x] **Whisper trên Cloudflare Workers AI** (khi đặt `WORKERS_AI_TOKEN`; để backend trên Render tự khớp / chép lời được)
  - `SpeechRecognizer` (lớp trừu tượng) có hai bản: `WhisperRunner` (whisper.cpp trên máy) và `WorkersAiRecognizer` (`POST /accounts/:id/ai/run/<model>`, MP3 base64, `language: en`, `initial_prompt` là một câu mẫu có dấu câu, `condition_on_previous_text: true`). `AlignmentModule` chọn theo token.
  - Vì sao có câu mẫu: thử trên bài 11, không có nó thì 16/30 đoạn ra chữ thường, không dấu câu ("hello good moves accommodation agency ben speaking"); nghe từng cửa sổ riêng (như `--max-context 0`) vẫn còn 15/47 đoạn; có câu mẫu + ngữ cảnh thì 0 đoạn, 93 chỗ kết câu.
  - Mốc từ so với điểm âm thanh bắt đầu thật (đo năng lượng sau khoảng lặng, 18 từ): Workers AI trung vị −0,06 giây (dao động khoảng ±0,4), whisper.cpp DTW trễ +0,34 giây. Giữ nguyên `ALIGN_LEAD_SEC` 0,2 giây: câu bắt đầu sớm hơn tiếng nói một chút.
  - Từ lấy từ `segments[].words[]`; từ không có dấu cách đứng trước ghép vào từ trước trong cùng đoạn (" C" + "-L" + "-A" = "C-L-A", " Uh" + "-huh."); dấu câu đứng riêng ghép vào từ trước; đoạn kết thúc không có dấu câu mà sau khoảng lặng ≥ 0,3 giây là đoạn viết hoa thì thêm dấu chấm (cùng quy tắc với whisper.cpp).

## 7. Trạng thái hiện tại
- **Nghe chép**: dịch ngầm đoạn đang luyện, tự hiện khi chấm đúng và dừng để đọc. Bấm Dịch trong lúc chờ dùng chung yêu cầu. Chấm được dạng viết tắt và đầy đủ, giữ vị trí gợi ý và điểm theo lời thoại gốc.
- **Cấu trúc dự án**: `apps/server` và `apps/web` dùng riêng pnpm và npm. CI, cấu hình chạy trên máy, Drizzle và script PowerShell đã dùng đường dẫn mới. Khi triển khai, cập nhật thư mục gốc theo mục 3.
- **Gõ số trong Nghe chép**: chấp nhận hai cách viết số đếm 0–99 theo cả hai chiều. Đã thử trên Chrome ở 1366px và 375px với API giả lập: `4 tickets for 24 dollars` được 100% khi lời thoại là `Four tickets for twenty four dollars.`, gõ `5` thay `4` bị báo sai.
- **Âm thanh Nghe chép**: trình phát thường vẫn dùng MP3. Với bài đủ điều kiện, Nghe chép phát từng đoạn độc lập để tránh lẫn âm do dừng trễ. Dạng sóng và Nghe chép dùng chung lần tải toàn bộ MP3 với file tối đa 20 MiB; thẻ audio gốc có thể tải thêm dữ liệu khi đọc thời lượng hoặc phát thông thường. Bộ nhớ âm thanh mono tối đa khoảng 58 MB, chưa tính MP3, dữ liệu tạm và đoạn WAV. Đổi bài sẽ giải phóng các URL tạm và bộ đệm trong RAM. Tiến độ, bookmark và tua dùng thời gian của cả bài.
- **Ghép câu khi Nghe chép**: ghép các mảnh đang nói dở hoặc một số lời dẫn một từ của cùng người nói, tối đa 20 từ và 7 giây cho mỗi nhóm ghép. Giữ riêng khi đổi người, có khoảng nghỉ từ 0,35 giây hoặc mốc cách nhau. Nếu thiếu nhãn người nói, chỉ ghép khi câu còn dang dở. Hiện phạm vi câu gốc, ví dụ “Câu 1–2/61”; điểm và luyện lại vẫn theo từng câu.
- **Điểm ngắt Nghe chép**: dùng thời gian kết thúc từ trước và bắt đầu từ sau, bù 0,2 giây tô sáng sớm. Khi khoảng nghỉ từ 0,35 giây, chừa 0,12 giây mỗi bên và bỏ qua phần lặng giữa hai đoạn. Nếu dạng sóng có sẵn cho thấy phần giữa vẫn có tiếng thì dùng chung một điểm ngắt. Giữ nguyên mốc chỉnh tay khác mốc tự động, khoảng nghỉ đặt riêng và lời thoại đã lưu. Thiếu mốc từ đáng tin cậy để tách thì nghe cả câu.
- **Nghe chép**: tên người được gợi ý dựa vào nhãn người nói, cách chào/giới thiệu và một số tên phổ biến. Tự gõ tên vẫn được điểm; bấm điền tính là dùng gợi ý.
- **Tra từ và dịch câu**: ưu tiên Vilao GPT-5.6 Luna (tối đa 15 giây khi tra từ, 45 giây khi dịch Nghe chép và Lời thoại), dùng Gemini khi cần. Mỗi yêu cầu chưa có trong bộ nhớ đệm thử từng nhà cung cấp đã cấu hình tối đa một lần, theo thứ tự này.
- **Thông báo kết nối**: chỉ hiện khi kiểm tra kết nối ban đầu. Dịch câu, tra từ và chạy Whisper chậm không làm hiện lại thông báo.
- **Nghe chép**: Ctrl luôn phát lại từ đầu đoạn đang chép, kể cả khi đang phát. Nút −3s vẫn tua trong đoạn. Nếu đang chờ tự chuyển sau khi gõ đúng, thao tác nghe lại hủy lần chuyển đó; nhấn Enter để đi tiếp.
- **Mở lời thoại ngay trong trang nghe**: Thêm/Sửa lời thoại và Khớp thời gian dùng lại dữ liệu của trình phát. Riêng hai yêu cầu tải bài và lời thoại có giới hạn 15 giây mỗi lần, kể cả thời gian chờ Render; khi lỗi có nút Thử lại. Trình sửa chỉ mở sau khi có dữ liệu hoặc máy chủ báo chưa có lời thoại. Đã thử trên Chrome với bài 120001 từ Render (mở và tải lại, không sửa bài thật) và bản build với API giả lập ở 1366px và 375px (chặn chuyển trang, lưu, xóa, liên kết cũ, thử lại khi lỗi hoặc hết thời gian). Chưa triển khai bản sửa lên Vercel.
- **Build frontend bằng pnpm** (21/12): đã sửa lỗi thiếu `tesseract.js-core/package.json` ở bước `prebuild`. Trên máy, `pnpm run build`, `npm run build` và `npm run lint` đều đạt. Cần xác nhận trên lần triển khai Vercel tiếp theo.
- **Dịch Anh–Việt và Ctrl lùi 3 giây** (21/12): đã kiểm tra trên Chrome ở 1366px và 375px với âm thanh và API giả lập. Đã thử ẩn/hiện bản dịch, chuyển đoạn, trường hợp thiếu cấu hình và Ctrl trong ô gõ. Chưa gọi Gemini thật. Frontend và backend lint + build đạt; 198 unit test, 33 e2e đạt, 2 e2e cần MySQL bỏ qua.
- **Đã xong**: Giai đoạn 1–5 (phần Nghe và phần Từ vựng), đã chạy thử trên trình duyệt với MySQL thật (riêng ghi âm shadowing và tiếng đọc text-to-speech chưa nghe thử được trong trình duyệt của app). Backend: 59 unit test, 13 e2e test đều đạt (2 e2e cần MySQL được bỏ qua khi chạy test). Frontend: lint + build đạt.
- **Giao diện "dịu mắt"**: xong 4 bước (token + thành phần dùng chung, trang nghe, trang chủ / thống kê / từ vựng / ôn tập, rà chế độ tối và màn hẹp). Lint + build đạt, đã xem trên trình duyệt ở chế độ sáng, tối và màn 375px; giảm chuyển động mới kiểm tra bằng cách đọc CSS (trình duyệt của app không giả lập được).
- **Thanh tab Nghe · Từ vựng · Thống kê**: xong. Trang chủ bỏ tiêu đề lớn và card Từ vựng. Lint + build đạt, đã xem trên trình duyệt (sáng, tối, 375px).
- **Nghe chép kiểu dailydictation.com**: xong (chỉ frontend, không đổi API/DB). Lint + tsc + build đạt; hàm tách câu/che chữ/chấm kiểm bằng script node; đã chạy thử trên bản build với dữ liệu giả (không ghi vào backend).
- **Tự tra từ khi thêm thẻ** (phiên âm từ từ điển; từ loại, nghĩa, ví dụ, đồng nghĩa từ Gemini hoặc từ điển miễn phí): xong. Backend: 85 unit test, 15 e2e test đạt (2 e2e cần MySQL bỏ qua), lint + build đạt; migration `card_pos_synonyms` đã chạy trên MySQL thật (backend thường trực đã cập nhật). Đã tra thật qua backend thường trực: Gemini `gemini-3.5-flash-lite` trả lời dưới 1 giây, chọn đúng nghĩa theo câu (`book` trong "book a table" → verb "đặt chỗ", trong "reading a book" → noun "cuốn sách"); Gemini thỉnh thoảng trả 503 thì tự dùng từ điển miễn phí. Frontend: lint + build đạt, đã thử trên bản build cổng 3002 với API giả (tự tra khi gõ, không ghi đè ô đã gõ, lưu thẻ, điền cả bộ thẻ, sửa thẻ, từ không có, màn 375px); phím V trên trang nghe dùng cùng form nhưng chưa bấm thử.
- **Tự khớp thời gian bằng Whisper**: xong. Backend: 126 unit test, 20 e2e test đạt (2 e2e cần MySQL bỏ qua), lint + build đạt; migration `track_words` đã chạy trên MySQL thật (backend thường trực đã cập nhật); whisper.cpp + `base.en` đã cài vào `apps/server/whisper/`. Đã chạy thật bài 1 qua backend thường trực và trên trình duyệt (dev server cổng 3001 + backend thật): tự khớp, dùng lại kết quả, nút ▶, Hủy (dừng `whisper-cli`), dấu ⚠ và bỏ dấu khi chỉnh, hỏi trước khi thay mốc, màn 375px. Không bấm Lưu: lời thoại bài 1 trong MySQL vẫn chưa có mốc. Frontend: lint + build đạt.
- **Whisper chép lời**: xong. Backend: 131 unit test, 21 e2e test đạt (2 e2e cần MySQL bỏ qua), lint + build đạt, backend thường trực đã cập nhật. Đã chạy thật trên trình duyệt (dev server cổng 3001 + backend thật) với bài "Homework Listening 1 - 3" (chép 54 câu có mốc, nhãn tự điền, hỏi trước khi thay, tự khớp lại dùng kết quả cũ, nút ▶) và "Homework Listening 1 - 1" (Hủy dừng `whisper-cli`, màn 375px). Không bấm Lưu: hai bài vẫn chưa có lời thoại trong MySQL (kết quả nghe của bài 11 đã lưu trong `track_words`, bấm lại có ngay). Frontend: lint + build đạt.
- **Không tải trùng bài nghe**: xong. Backend 134 unit test, 22 e2e test đạt, lint + build đạt, backend thường trực đã cập nhật; frontend lint + build đạt. Đã thử trên trình duyệt: tải lại "Homework Listening 1 - 3" ở "Tất cả" thì báo bài đã có trong "Homework day 1", không thêm bài, không thêm file. Hai cặp bài trùng tạo trước khi sửa (12/14, 13/15) chưa dọn.
- **Lưu MP3 trên Cloudflare R2**: xong. Backend: 150 unit test, 24 e2e test đạt (2 e2e cần MySQL bỏ qua), lint + build đạt; migration `track_sha256` đã chạy trên MySQL thật. Đã chép 6 MP3 cũ lên bucket (chạy lại: 0 chép, 6 đã có), file trên máy giữ nguyên. Đã thử thật với bucket (backend dev cổng 3002 + frontend dev cổng 3001, không đụng bản thường trực): upload một MP3 mới (lên R2, không còn file trên máy), phát, tua tới 1:00, dạng sóng tự tạo từ file trên R2 (CORS đúng), phát bài cũ đã chép, xóa bài thì file trên R2 mất. Frontend: lint + build đạt. Bản thường trực đã cập nhật bằng `update.ps1` (cổng 3000 chuyển hướng tới R2; CORS của bucket cho cả địa chỉ Vercel). Frontend trên Vercel còn bản cũ: phát nhạc vẫn được, nhưng bài mới tải lên không vẽ được dạng sóng cho tới khi frontend mới được deploy.
- **Whisper trên Cloudflare Workers AI**: xong, đã thử thật với token trên backend dev cổng 3000 + frontend dev cổng 3001. Workers AI nhận MP3 trực tiếp (bài 4,1 MB). Bài 11 (4:19): chép lời 515 từ, 93 chỗ kết câu, từ đánh vần ghép đúng ("C-L-A-R-I-C-E"), 20 giây; trên giao diện "Whisper chép lời" ra 55 câu, không bấm Lưu. Bài 15 (3:41, 51 dòng đã lưu): tự khớp 26 giây, 51/51 dòng tin cậy cao, sớm hơn mốc đang lưu trung bình 0,3 giây; dòng 40 lệch 4,2 giây vì người nói đọc nhầm số rồi sửa ("It's 0722… No, hang on. It's 0772…") mà lời in sẵn bỏ phần nhầm. Kết quả whisper.cpp đã lưu của bài 11 và 15 bị thay bằng kết quả Workers AI. Thử nghiệm tốn khoảng 1.400 neuron. Chưa biết giới hạn dung lượng một lần gửi (tài liệu không ghi). Thời gian ước tính giờ theo bộ nhận dạng đang dùng (xem `GET /alignment`). Backend thường trực (cổng 3000) đang tắt từ 22:49 ngày 14/12 và vẫn chạy bản cũ (chưa có Workers AI).
- **Toast báo kết quả thao tác**: xong (chỉ frontend). Lint + build đạt. Đã thử trên trình duyệt (backend dev cổng 3000 + frontend dev cổng 3001, MySQL + R2 thật): tải lên, đổi tên, xóa một MP3 thử (3 lần, không còn bài thử nào; thư viện giữ nguyên 6 bài), toast lỗi khi chọn CSV quá 1 MB (chặn trên trình duyệt, không gọi API), xếp chồng, nút ×, chế độ tối (desktop) và sáng (375px). Các toast khác (thư mục, lời thoại, PDF, bộ thẻ, thẻ, phím V) chưa bấm thử vì sẽ sửa dữ liệu thật; giảm chuyển động kiểm tra bằng cách đọc CSS. Màn 375px: hàng "Tốc độ" của trình phát nằm sát đáy lúc mới mở trang nghe nên toast (nếu có) che nó tối đa 3,5 giây.
- **Nghe chép theo đoạn và đóng/mở lời thoại** (21/12): xong. Chỉ hiện dấu sao sau khi kiểm tra, không tự mở từ sai. Đã thử trên Chrome với API và âm thanh giả lập ở 1366px và 375px: đóng/mở lúc phát, nhớ lựa chọn sau tải lại, kiểm tra, gợi ý, hiện đáp án, phát từng đoạn, lưu một điểm cho câu gốc. Frontend lint + build đạt. Backend lint + build, 198 unit test và 31 e2e đạt, bỏ qua 2 e2e cần MySQL.
- **PWA cơ bản + rà giao diện cho màn cảm ứng**: xong (chỉ frontend). Lint + tsc + build đạt (icon và manifest được tạo tĩnh lúc build). Đã thử trên trình duyệt (backend dev cổng 3000 + frontend dev cổng 3001, không ghi gì vào DB): thẻ `<head>` (manifest, icon, `theme-color` sáng/tối, `interactive-widget`), manifest, 5 icon đúng cỡ (xem cả khi cắt tròn); giả lập điện thoại 375px: chip / nút to ra, không tràn ngang, nghe chép bấm nút Kiểm tra và cuộn tới kết quả, màn khớp thời gian nút 36px và câu xuống dòng, nút Sửa/Xóa thẻ rõ hẳn; chế độ máy tính giữ nguyên cỡ cũ. Chưa thử: cài thật lên điện thoại / Windows, bàn phím ảo (trình duyệt của app không giả lập được), iPhone. Lúc thử, cả 6 bài trong MySQL trên máy đều không phát được: R2 trả 404 cho file MP3 (link ký của backend trên máy trỏ tới file không có trong bucket), chưa rõ vì sao.
- **Git**: mọi phần ở trên đã commit và push lên `main` trên GitHub (tới `4367c0e`, 16/12, gồm cả dọn dẹp kỹ thuật và tô sáng từng từ). Các nhánh `feature/cozy-ui`, `feature/pwa`, `feature/r2-storage` đã merge nên đã xóa (chỉ có ở máy, chưa từng push).
- **Dọn dẹp kỹ thuật** (nhánh `fix/tech-cleanup`): CI GitHub Actions (`.github/workflows/ci.yml`), ước thời gian Whisper theo bộ nhận dạng đang dùng, tách nhỏ `AudioPlayer.tsx`. Đã commit trong `4367c0e`.
- **Tô sáng từng từ + lời thoại cạnh trình phát**: xong. Backend: 174 unit test, 26 e2e test đạt (2 e2e cần MySQL bỏ qua), lint + build đạt. Frontend: lint + tsc + build đạt. Đã thử trên trình duyệt (backend dev cổng 3000 + frontend dev cổng 3001): bài 15 có đủ thời gian cho 428/428 từ; MP3 lấy tạm từ `apps/server/uploads` vì R2 vẫn 404, phát tắt tiếng: từ đang nghe chạy đúng theo tiếng ("You" → "know," → "who" → "have" → "something"), 1024px và 1440px hai cột, lời thoại vẫn hiện khi cuộn xuống ô Tốc độ / Bookmark, tab Nghe chép vừa trong cột phải, 375px xếp dọc như cũ và không tràn ngang, chế độ tối và sáng. Lúc thử, thống kê hôm nay có thêm vài giây nghe; vị trí nghe bài 15 đã trả về 0:00. Chưa commit, nằm chung cây làm việc với phần dọn dẹp kỹ thuật (nhánh `fix/tech-cleanup`).
- **Khóa backend + R2 404 + Render ngủ + 4 tính năng học (giai đoạn 6)**: xong trên nhánh `feature/lock-and-study`, **chưa commit**. Backend: 198 unit test, 31 e2e test đạt (2 e2e cần MySQL bỏ qua), lint + build đạt; migration `dictation_attempts` đã chạy trên MySQL của máy này (TiDB trên Render chạy khi deploy). Frontend: lint + tsc + build đạt. Đã thử trên trình duyệt (backend dev cổng 3000 khóa bằng mật khẩu thử chỉ có trong biến môi trường của tiến trình, không ghi vào `apps/server/.env`; frontend dev cổng 3001 gọi API qua `127.0.0.2` để bật banner và thử lại như với Render): 401 mở màn mật khẩu, sai mật khẩu báo "Sai mật khẩu.", đúng thì tải lại và dùng bình thường; bài 15 (file chưa có trên R2) phát được qua link ký; tìm "you" ra 16 câu, bấm câu thì mở `?t=13.4` và tự phát; nghe chép lưu 83% (1 gợi ý / 6 từ), luyện lại câu sai thành 100%, thư viện hiện "Chép 2/51", `/stats` hiện 3 câu / 94%; "Nghe & gõ" với bộ thẻ thử (câu gốc tự phát, chỗ trống, gõ sai thì báo đáp án và gợi ý Quên; không chấm); tắt backend thì banner hiện dưới thanh tab, bật lại thì trang tự gọi được; xuất CSV có token và đọc được tên file. Đã xóa dữ liệu thử (bộ thẻ thử, 3 dòng nghe chép), đặt lại vị trí nghe bài 15 về 0:00; còn lại khoảng 30 giây nghe bài 15 trong thống kê hôm nay và giờ "nghe gần nhất" của bài 15.
- **Tiếp theo**: người dùng đặt `APP_PASSWORD` + `AUTH_SECRET` trong dashboard Render, deploy lại Render và Vercel, nhập mật khẩu một lần trên điện thoại; thử nghe chép, "Luyện lại câu hay sai", ôn "Nghe & gõ", tìm kiếm và mục tiêu hằng ngày. Các kỹ năng Nói/Đọc/Viết/Ngữ pháp chỉ làm khi người dùng yêu cầu.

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
- 2026-12-13: Làm lại giao diện frontend kiểu ấm, dịu mắt (nhánh `feature/cozy-ui`), chỉ đổi giao diện, không đổi logic/API/phím tắt. Token màu/bo góc/bóng/chuyển động trong `globals.css` (sáng + tối nâu cacao), bỏ toàn bộ màu Tailwind mặc định và `dark:`; thành phần dùng chung `components/ui/`; font Fraunces + Nunito. Làm nổi chỗ quan trọng theo quy ước màu (mục 2): nút Phát tròn màu đào, câu đang phát có nền + vạch đào, A-B đang lặp màu mật ong, bookmark hồng mận, tốc độ khác 1x có nhãn. Trang chủ có 3 card tóm tắt (Đang nghe dở + nút Nghe tiếp, Hôm nay + chuỗi ngày, Từ vựng cần ôn) thay hai huy hiệu cũ; `/stats` ô số nổi + cột hôm nay đậm; `/vocab` card "Ôn tập hôm nay"; ôn tập: từ lớn, nghĩa hiện dần, từ trong câu ví dụ tô nền, 4 nút theo màu. Dạng sóng chỉ đổi màu theo token, cách vẽ giữ nguyên. Lưu ý khi thử: giả `window.fetch` trong trang phải xử lý cả `URL` object (router Next gọi fetch bằng `URL`), nếu không mỗi lần chuyển trang thành tải lại toàn trang.
- 2026-12-13: Thêm thanh tab Nghe · Từ vựng · Thống kê ở đầu mọi trang (`components/nav/`), tab Từ vựng có số thẻ chờ ôn; trang chủ bỏ tiêu đề lớn "Luyện nghe tiếng Anh" và card Từ vựng (việc nhắc ôn chuyển lên tab và card "Ôn tập hôm nay" ở `/vocab`); bỏ link "← Thư viện bài nghe" thừa ở `/vocab`, `/stats`. Lưu ý: dev server cổng 3001 chạy lâu ngày có lúc không sinh CSS cho class Tailwind mới (kể cả trong file đã có) dù bản build có đủ — khởi động lại `npm run dev` nếu giao diện thiếu khoảng cách/kiểu.
- 2026-12-13: Nâng cấp Nghe chép cho giống dailydictation.com (chỉ frontend). Câu che dạng `*** ****`, từ gõ đúng lộ ra ngay, Tab gợi ý 1 từ, tự sang câu khi đúng hết (tắt được), câu cuối báo điểm trung bình (`components/player/dictation/`). Tách lời thoại thành câu ngắn vừa nghe chép (`splitForDictation`) khi nhập chữ, nút "Tách câu" cho lời thoại đã lưu. Nút "Nhập từ PDF" ngay ở trang lời thoại của từng bài, có chọn đoạn theo tiêu đề (`TrackPdfImport`). Thử trên bản build cổng 3002 với `window.fetch` giả và một PDF chữ tự tạo (không bấm Lưu).
- 2026-12-13: Tự tra từ khi thêm thẻ. Backend: module `dictionary` (`GET /dictionary`; `phonetic.ts` chọn phiên âm Anh–Anh → Anh–Mỹ, ghép từng từ cho cụm từ; `free-dictionary.client.ts` gọi Free Dictionary + Datamuse; `gemini.client.ts` gọi Gemini Interactions API, schema không có ô phiên âm; cache 500 từ trong bộ nhớ; `fetch` tiêm qua token `FETCH` để test), biến `GEMINI_API_KEY` / `GEMINI_MODEL`, cột `part_of_speech` / `synonyms` (migration `card_pos_synonyms`), CSV thêm 2 cột ở cuối. Frontend: `hooks/useWordLookup.ts`, form thẻ thêm 2 ô và dòng trạng thái tra từ, `DeckAutoFill`, hiển thị từ loại / đồng nghĩa ở thẻ và màn ôn tập. Thử thật từ điển miễn phí: `look forward to` lúc đầu ra IPA dính liền của Datamuse — sửa để tra từng từ trước; bỏ đồng nghĩa chỉ là dạng khác của cùng từ (`enquiry`, `inquiring`).
- 2026-12-14: Chạy tra từ thật với Gemini. `gemini-3.8-flash` trả lời đúng nhưng mất 25–85 giây mỗi từ (cả Interactions API lẫn `generateContent`; mạng bình thường), nên backend hết giờ chờ 15 giây và luôn dùng từ điển miễn phí. Đo các model Flash khác: `gemini-3.7-flash` 17 giây, `gemini-3.5-flash` 39 giây, `gemini-3.5-flash-lite` và `gemini-flash-lite-latest` khoảng 1 giây, nghĩa vẫn đúng ngữ cảnh. Đổi mặc định `GEMINI_MODEL` sang `gemini-3.5-flash-lite`.
- 2026-12-14: Tự khớp thời gian bằng Whisper. Backend: module `alignment` (`GET /alignment`, `POST /tracks/:id/align`; `align.ts` chuẩn hóa chữ, so dãy từ kiểu Needleman–Wunsch, tính mốc và độ tin cậy từng câu; `whisper-json.ts` đọc JSON `--output-json-full`; `whisper.runner.ts` gọi `whisper-cli` bằng `execFile` có hủy và giới hạn thời gian), bảng `track_words` (migration `track_words`), `scripts/install-whisper.ps1`, biến `WHISPER_*`. Frontend: `hooks/useAutoAlign.ts`, `AutoAlignBar`, dấu ⚠ trong `SyncPanel`, `lib/align.ts`. Thử nhanh trước khi code: bản dựng sẵn đọc thẳng MP3 (miniaudio, không cần ffmpeg); `--dtw` chỉ có tác dụng khi thêm `--no-flash-attn` (không thì `t_dtw` = -1); so với chỗ bắt đầu nói trên dạng sóng, mốc DTW lùi 0,2 giây sát nhất (trung vị 0,06 giây) nên dùng DTW thay `offsets` (trung vị 0,18 giây). `update.ps1` thêm thử lại khi đổi tên `dist-prod.next`: một lần Windows khóa thư mục làm bước này lỗi, backend thường trực không có bản build cho tới khi đổi tên tay.
- 2026-12-14: Whisper chép lời cho bài không có PDF. Backend: `POST /tracks/:id/transcribe`, phần nghe/lưu/khóa của `AlignmentService` tách thành `heardWords()` dùng chung với tự khớp. `whisper-json.ts`: ký hiệu đứng trước từ (" £" + "950") ghép vào từ sau thay vì bị bỏ (trước đó ra "It's950"); đoạn kết thúc không có dấu câu, sau ≥ 0,3 giây lặng là đoạn bắt đầu bằng chữ hoa thì thêm dấu chấm. `whisper-cli` thêm `--max-context 0`. Frontend: `wordsToTranscript`, hook chung `useWhisperJob` (thay `useAutoAlign`), `WhisperProgress`, nút "Whisper chép lời"; ước lượng thời gian hạ từ 0,2 xuống 0,16 giây mỗi giây âm thanh.
- 2026-12-14: Không tải trùng bài nghe. Trước đó mỗi lần tải là một bài mới, nên tải cùng MP3 ở thư mục Homework rồi ở "Tất cả" ra hai bài (thư viện có 12/14 và 13/15 giống hệt nhau). `TracksService.create` so file mới với các bài cùng dung lượng (`findBySize`, rồi SHA-256 trong `file-hash.ts`), không cần thêm cột hay migration; trùng thì xóa file vừa nhận, trả bài đã có (200, `duplicate`, `moved`). Frontend `UploadZone` giữ dòng thông báo cho file đó.
- 2026-12-14: Lưu MP3 trên Cloudflare R2. Dùng `@nestjs/storage` (package chính chủ của Nest, có sẵn `S3Disk` cho R2 và `LocalDisk`, không cần AWS SDK) thay cho `aws4fetch` như dự tính ban đầu. Backend: module `src/storage/` (`AudioStoreModule`, `AudioStore`, `createAudioDisk`), biến `R2_*` (kiểm tra đủ cả bốn), cột `tracks.sha256` (migration `track_sha256`), `GET /tracks/:id/audio` chuyển hướng tới link ký khi dùng R2, thêm `GET /tracks/:id/audio/link`, Whisper chạy trên file tạm (`TracksService.withAudioFile`), lệnh `tracks/copy-audio-to-r2` (được `update.ps1` gọi trước khi thay bản chạy). Frontend: `audioFetchUrl` trong `lib/api.ts`, `useWaveform` lấy MP3 qua link (fetch qua redirect của API tới R2 sẽ gửi `Origin: null` và bị CORS chặn). `<audio>` vẫn dùng `/tracks/:id/audio` nên `src` không đổi khi tải lại thông tin bài (không bị phát lại từ đầu). `LocalDisk` từ chối ghi khi thư mục gốc là đường dẫn ngắn 8.3 của Windows (`C:\Users\ADMINI~1\...`, `os.tmpdir()` trả về dạng này): `createAudioDisk` dùng `realpathSync.native`.
- 2026-12-14: Whisper trên Cloudflare Workers AI, để backend trên Render (0,1 CPU, 512 MB, Linux; `install-whisper.ps1` chỉ cho Windows) tự khớp / chép lời được. Thêm `SpeechRecognizer`, `WorkersAiRecognizer`, biến `WORKERS_AI_TOKEN` / `WORKERS_AI_ACCOUNT_ID` / `WORKERS_AI_MODEL`; chuyển token `FETCH` từ `src/dictionary/fetch.ts` sang `src/common/fetch.ts` để hai module dùng chung. Hết lượt Workers AI trả 429 (không dùng 503, vì frontend hiểu 503 là chưa cài Whisper) với câu báo tiếng Việt riêng; câu "Whisper chưa được cài" nhắc thêm cách dùng `WORKERS_AI_TOKEN`. Thử thật: lần gọi đầu (mỗi cửa sổ nghe riêng) ra một nửa số đoạn chữ thường, không dấu câu, và tách từ đánh vần thành " C", "-L"…; sửa bằng `initial_prompt` có dấu câu + `condition_on_previous_text: true`, và ghép từ không có dấu cách đứng trước.
- 2026-12-14: Toast báo kết quả sau mỗi thao tác sửa dữ liệu (tự viết bằng React context, không thêm thư viện). `components/toast/` (`ToastProvider`, `ToastViewport` với hai vùng `aria-live` luôn có trong DOM, `ToastItem` tự đóng và dừng đếm khi rê chuột / focus), `hooks/useToast.ts`, hằng số trong `lib/toast.ts`. Người dùng chọn: không toast cho bookmark; tải trùng giữ dòng báo trong ô tải lên; lỗi thành toast trừ lỗi trong form. Bỏ `window.alert` ở thư viện, hộp báo xanh khi lưu từ bằng V, dòng "Đã lưu / Đã xóa" ở trang lời thoại và hộp báo nhập CSV (chuyển thành toast, không báo hai lần); khung kết quả "tạo lời thoại từ PDF" giữ link từng bài, bỏ câu đếm số bài. Thư viện: lỗi đọc lại danh sách sau khi sửa không còn bị báo thành "Đổi tên / Xóa thất bại". Trình duyệt của app trả lời Cancel cho `window.confirm`, nên khi thử xóa phải thay tạm `confirm` trong trang (chỉ cho tên bài thử).
- 2026-12-15: Nghe chép: Enter kiểm tra giờ dừng ở từ sai đầu tiên thay vì hiện cả câu đáp án (người dùng yêu cầu). `firstMistake` trong `lib/dictation.ts`; `CheckResult` chỉ hiện các từ đúng tới chỗ sai, từ đúng ở đó tô mật ong, phần sau thành `…`, kèm một dòng nói rõ sai / thiếu / thừa từ nào; `DictationPanel.check` mở luôn từ đó ở dòng `*** ****` (cộng vào số gợi ý, trừ khi là từ thừa). Từ gõ đúng ở phía sau chỗ sai vẫn hiện ở dòng `*** ****` khi đang gõ như trước.
- 2026-12-15: PWA cơ bản (người dùng chọn: chỉ cài được, không offline, không thông báo; backend dùng bản trên Render nên điện thoại gọi được) và rà giao diện cho màn cảm ứng. Không thêm thư viện: manifest và icon dùng file convention của Next (`manifest.ts`, `icon.tsx`, `apple-icon.tsx` với `generateImageMetadata`), icon vẽ bằng `ImageResponse` (không cần font). Chrome/Edge cho cài mà không cần service worker. Màn cảm ứng nhận bằng `pointer: coarse` thay vì bề ngang, nên máy tính màn nhỏ vẫn giữ nút nhỏ và điện thoại xoay ngang vẫn có nút to. Chỗ thật sự không dùng được bằng chạm trước đó: nút "Bài mới bắt đầu từ đây" ở màn chia bài PDF (chỉ hiện khi rê chuột); các nút −/+/▶/× khi khớp thời gian chỉ khoảng 16px.
- 2026-12-15: Dọn dẹp kỹ thuật (nhánh `fix/tech-cleanup`). Xóa 3 nhánh đã merge trên máy. Thêm CI GitHub Actions (`.github/workflows/ci.yml`): mỗi lần push chạy lint + unit test + e2e + build của backend (Node 24, pnpm 11.18) và lint + build của frontend; không cần secret, e2e cần MySQL tự bỏ qua. Test `dtwPreset` dùng đường dẫn Windows (`D:\TA\...`) sẽ sai trên Linux vì `path.basename` ở đó không tách dấu `\`: đổi sang đường dẫn của máy chạy test. Ước thời gian Whisper: `SpeechRecognizer` có thêm `secondsPerAudioSecond` (whisper.cpp 0,16; Workers AI 0,11, từ các lần đo bài 4:19 và 3:41), `GET /alignment` trả số này, `useWhisperJob` dùng nó (backend cũ không trả thì vẫn 0,16). Tách `AudioPlayer.tsx` (593 → 372 dòng, không đổi giao diện / phím tắt): `hooks/usePlaybackSave.ts` (lưu vị trí nghe), `hooks/usePlayerFlash.ts` + `PlayerFlash`, `TransportControls`, `WaveformSection`, `SpeedPanel`, `VolumePanel`, `LoopPanel`, `PlayerPanel` trong `components/player/`; `RATE_PRESETS`, `PLAYER_FLASH_MS`, `waveformZoomLabel` chuyển vào `lib/shortcuts.ts`.
- 2026-12-16: Tô sáng từng từ và lời thoại cạnh trình phát. Backend: `GET /tracks/:id/word-times` (`WordTimesService` trong module `alignment`, đọc lời thoại qua `TranscriptsService` nay được export); `alignWords` + `splitWords` trong `align.ts` ghép từng từ của dòng (tách theo dấu cách) với từ Whisper nghe được bằng `alignSequences`, từ gồm nhiều phần ("S-A-M,") chạy từ phần đầu tới phần cuối, mốc lùi 0,2 giây, mốc đi lùi so với từ trước thì bỏ. Frontend: `lib/word-times.ts` (`wordStarts` chia đều thời gian cho các từ Whisper không nghe ra giữa hai từ có mốc, tối đa 0,3 giây mỗi từ ở cuối câu; `wordAt`), `hooks/useWordTimes.ts`, `components/player/LineWords.tsx` (chỉ câu đang phát tách thành từng từ; từ đang nghe dùng `ring` thay padding nên dòng không nhảy). Bố cục: `Page width="split"` (`max-w-3xl`, từ `lg` là `max-w-6xl`), `AudioPlayer` dùng grid hai cột, `TranscriptPanel` nhận `className` để dính bên phải; Nghe chép và Shadowing cuộn bên trong thẻ khi thẻ cao bằng màn hình.
- 2026-12-16: Giai đoạn 6 (nhánh `feature/lock-and-study`). Người dùng nhắc: backend trên Render có biến môi trường riêng, kết nối TiDB, khác `backend/.env` (MySQL trên máy) — hai DB riêng. Backend: module `auth` (`@nestjs/authentication` 1.0 + `@nestjs/throttler` 6.8; mật khẩu so bằng SHA-256 + `timingSafeEqual`; link MP3 ký HMAC cho `<audio>`), `AudioStore` đọc bản trên máy trước khi tìm trên R2 (nguyên nhân 404: 6 bài trên máy chưa được chép lên bucket), module `dictation` + migration `dictation_attempts`, `GET /transcripts/search`, `reviewedToday` trong `/review`. Frontend: màn mật khẩu, token trong `request()` / upload XHR / xuất CSV (tải bằng `fetch` thay vì link), banner đánh thức + thử lại GET, lưu kết quả nghe chép + luyện lại câu hay sai + dấu trong thư viện + thẻ trên `/stats`, ôn "Nghe & gõ", ô tìm kiếm + link `?t=`, thẻ mục tiêu hằng ngày có vòng tiến độ. Phím tắt mới (khi ôn kiểu Nghe & gõ): Enter kiểm tra, Shift+Enter nghe lại.
- 2026-12-21: `feature/dictation-practice` — ẩn dấu sao trước khi kiểm tra, gợi ý riêng bằng Tab. Tách câu dài theo cụm ý, dùng mốc từ cho đoạn nghe của bài đã lưu, gộp điểm theo câu gốc. Thêm nút đóng/mở lời thoại và lưu lựa chọn trên thiết bị.
- 2026-12-21: Thêm `POST /dictionary/translate` và nút Dịch cho Lời thoại, Nghe chép. Tách `CTRL_REWIND_SEC` khỏi bước tua bằng phím mũi tên: Ctrl lùi 3 giây khi nghe, gõ và khớp thời gian.
- 2026-12-21: Sửa `frontend/scripts/copy-vendor-assets.mjs` để tìm `tesseract.js-core` từ thư mục của `tesseract.js`. Cách này hoạt động cả khi pnpm cài riêng các phụ thuộc gián tiếp như trên Vercel.
- 2026-12-21: Nhánh `fix/open-transcript-in-player` — dùng `?edit=transcript` và lịch sử trình duyệt để mở trình sửa ngay trên trang nghe. `useListenData` chia sẻ bài và lời thoại, hủy lượt đọc quá hạn, cho phép thử lại yêu cầu bị lỗi. Lưu/xóa cập nhật ngay lời thoại khi quay về trình phát; liên kết `/listen/:id/transcript` cũ chuyển hướng 307. Frontend và backend lint + build đạt, 198 unit test và 33 e2e đạt, 2 e2e cần MySQL bỏ qua.
- 2026-12-22: Sửa Ctrl trong Nghe chép: lùi 3 giây trong đoạn khi phát, nghe lại khi dừng. Tách mốc dừng của đoạn khỏi mốc dừng một lần, ưu tiên đoạn đang chép hơn lặp A-B và không áp dụng mốc cũ khi đổi câu hoặc rời tab.
- 2026-12-29: Sửa thông báo chờ máy chủ. Chỉ theo dõi `GET /` khi mở ứng dụng, dừng kiểm tra ngay khi API khác xác nhận máy chủ đã phản hồi. Thông báo nằm dưới thanh tab, không che nội dung khi cuộn.
- 2026-12-29: Thêm Vilao làm nguồn tra từ và dịch chính, Gemini dự phòng. Thêm `VILAO_BASE_URL`, `VILAO_API_KEY`, `VILAO_MODEL` vào `backend/.env.example` và hiển thị nguồn tra từ tương ứng.
- 2026-12-30: Thêm gợi ý tên người và thao tác bấm để sửa, điền hoặc xóa từng từ trong ô Nghe chép.
- 2026-12-30: Tách mốc phát Nghe chép khỏi mốc tô sáng từ, dùng chung điểm ngắt cho hai đoạn liền nhau để giảm lẫn âm cuối câu trước vào đầu câu sau.
- 2026-12-30: Ghép các đoạn nói liền mạch trong Nghe chép, tìm cả khoảng lặng ngắn khi nói nhanh và giữ điểm theo từng câu gốc. Không cần chép lời lại.
- 2026-12-30: Điều chỉnh cách chia đoạn theo các bài mẫu DailyDictation: giữ câu trọn nghĩa, cân nhắc thời lượng nói, dấu câu, khoảng nghỉ khi chia lời Whisper mới và khi luyện bài đã lưu. Không thay đổi dữ liệu gốc.
- 2026-12-30: Dùng Web Audio API chuẩn bị đoạn nghe riêng trong RAM, thêm tùy chọn giữ MP3 trên thiết bị để nghe tiếp hôm sau, tự dùng trình phát gốc cho bài dài hoặc khi không giải mã được.
- 2026-12-30: Tăng thời gian chờ Vilao khi dịch từ 15 lên 45 giây để tránh ngắt kết nối sớm (`CLIENT_DISCONNECT`). Backend ghi riêng lỗi hết thời gian chờ, không ghi nội dung câu hay khóa API. Xóa khóa Vilao khỏi file cấu hình mẫu.
- 2026-12-30: Cho phép gõ số đếm 0–99 bằng chữ số hoặc chữ tiếng Anh trong Nghe chép, giữ vị trí sửa từ khi số từ gõ vào khác số từ trong lời thoại.
- 2026-12-31: Chuyển `backend` sang `apps/server`, `frontend` sang `apps/web`. Gom các tính năng NestJS vào `src/modules`, tách cấu hình, kết nối DB, lưu trữ và kiểu dùng chung. Giữ nguyên API, schema và các migration.
- 2027-01-01: Dịch trước đoạn Nghe chép đang luyện, hiện khi chấm đúng, mặc định nhấn Enter để sang đoạn sau. Chấp nhận các dạng rút gọn tiếng Anh thông dụng và cách viết đầy đủ tương ứng.
- 2027-01-01: Đổi Ctrl trong Nghe chép thành nghe lại từ đầu đoạn ở mọi trạng thái phát. Giữ Ctrl lùi 3 giây ở các chế độ khác.
