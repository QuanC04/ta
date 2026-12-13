# Quy tắc làm việc – Dự án TA (học tiếng Anh)

Đọc file này và [docs/PROJECT.md](docs/PROJECT.md) trước khi bắt đầu bất kỳ việc gì.
`docs/PROJECT.md` là nguồn chuẩn về mục tiêu, lộ trình, bảng phím tắt và trạng thái dự án.

## Ngôn ngữ
- Trả lời người dùng và viết tài liệu (`docs/`, file này) bằng **tiếng Việt**.
- Code, tên biến, comment trong code, thông điệp lỗi của API và commit message bằng **tiếng Anh**.
- Chữ hiển thị trên giao diện (frontend) bằng tiếng Việt.

## Cấu trúc
- Một repo git duy nhất ở `D:\TA` (GitHub: `QuanC04/ta`), gồm:
  - `frontend/` – Next.js 16 (App Router, React 19, Tailwind 4), chạy cổng **3001**, dùng `npm`.
  - `backend/` – NestJS 12 (ESM, Vitest, oxlint), chạy cổng **3000**, dùng `pnpm`.
- Mỗi thư mục có quy tắc riêng, **phải tuân theo**:
  - `frontend/CLAUDE.md`: Next.js bản mới – đọc tài liệu trong `frontend/node_modules/next/dist/docs/` trước khi viết code. Dự án bật `cacheComponents`: đọc `params` bên trong `<Suspense>`.
  - `backend/AGENTS.md` + skills trong `backend/.claude/skills/`: import tương đối kết thúc bằng `.js`, test dùng `vi.fn()`.
- Không tạo lại thư mục `.git` lồng trong `frontend/` hay `backend/`.

## Quy ước code
- TypeScript strict; component nhỏ, mỗi file một việc.
- Frontend: logic phát nhạc nằm trong `hooks/useAudioPlayer.ts`, phím tắt trong `hooks/useKeyboardShortcuts.ts`, hằng số (số giây tua, tốc độ) trong `lib/shortcuts.ts`, gọi API trong `lib/api.ts`. Không đặt số cứng rải rác trong component.
- Backend: một module cho mỗi tính năng (`src/<feature>/`): controller chỉ lo HTTP, service chứa quy tắc, repository chứa SQL (Drizzle). Không trả thẳng row DB ra API mà map sang kiểu response.
- Validate request bằng Zod (`@Body({ schema })`, `@Param('id', { schema })`).
- Thay đổi schema DB: sửa `backend/src/db/schema.ts` rồi `npx drizzle-kit generate --name=<thay-doi>`, đọc lại file SQL sinh ra và commit cùng code. App tự chạy migration khi khởi động.
- Ưu tiên package first-party (Nest `@nestjs/*`, API có sẵn của trình duyệt) trước khi thêm thư viện mới; hỏi người dùng trước khi thêm thư viện lớn.

## Cấu hình & bí mật
- `backend/.env` (copy từ `backend/.env.example`) chứa `DATABASE_URL` của MySQL. Người dùng tự điền; **không bao giờ** tự ghi giá trị thật, không đọc ra, không commit.
- `frontend/.env.local` (tùy chọn) chứa `NEXT_PUBLIC_API_URL`.
- Không commit: `.env*` (trừ `.env.example`), `node_modules/`, `backend/uploads/`, `dist/`, `.next/`.

## Kiểm tra trước khi báo xong
- Backend (`cd backend`): `pnpm run lint`, `pnpm test`, `pnpm run test:e2e`, `pnpm run build`.
- Frontend (`cd frontend`): `npm run lint`, `npm run build`.
- Tính năng có giao diện: chạy thử trên trình duyệt (cấu hình sẵn trong `.claude/launch.json`).
- Báo đúng kết quả: test nào chưa chạy được (vd. thiếu MySQL) thì nói rõ.

## Git / GitHub
- `main` luôn chạy được. Mỗi tính năng làm trên nhánh `feature/<ten-ngan>`, sửa lỗi trên `fix/<ten>`.
- Commit nhỏ, theo Conventional Commits: `feat(frontend): ...`, `feat(backend): ...`, `fix: ...`, `docs: ...`, `chore: ...`.
- Chỉ commit / push / merge khi người dùng yêu cầu. Chạy lint + test trước khi push.

## Cách làm việc
- Hỏi lại khi yêu cầu mơ hồ; không tự mở rộng phạm vi ngoài lộ trình trong `docs/PROJECT.md`.
- Sau mỗi tính năng: cập nhật mục **Trạng thái** và **Nhật ký** trong `docs/PROJECT.md`.
- Khi thêm/đổi phím tắt: sửa `frontend/lib/shortcuts.ts` **và** bảng phím tắt trong `docs/PROJECT.md`.
