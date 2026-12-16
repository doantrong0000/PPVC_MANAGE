# PPVC_MANAGE — Bảng theo dõi PPVC

Bảng Kanban theo dõi từng module PPVC qua 9 bước:
Tạo firstcut → Đã check ở VN → Updated → Sent to engineer check → Send out → Updated Rev 1 → Sent out Rev 1 → Updated Rev 2 → Finish.

Frontend React (Vite), backend Node.js (Express) với SQLite, đăng nhập bằng Microsoft 365. Thay đổi của người khác hiện ngay trên bảng (Server-Sent Events).

## File

| Thư mục / file | Nội dung |
|---|---|
| `client/` | Frontend React. `src/store.js` giữ trạng thái và mọi thao tác (quyền, ghi, tự lưu, xung đột); `src/components/` là giao diện |
| `server/` | Backend Node. `src/docs.js` lưu document, `src/realtime.js` đẩy thay đổi, `src/auth.js` đăng nhập, `src/assets.js` file PDF, `src/teams.js` tìm trong Teams |
| `server/data/` | Database SQLite (`ppvc.db`) và PDF đã tải lên (`uploads/`). Không đưa vào git |
| `tools/make_seed.py`, `tools/seed/` | Sinh và chứa dữ liệu mẫu (2 dự án, 36 thẻ) |

## Cài đặt

Cần Node.js 22.13 trở lên (dùng module `node:sqlite` có sẵn).

```bash
npm install
```

```bash
npm run seed
```

`npm run seed` nạp dữ liệu mẫu và vai trò cho người dùng thử; chỉ chạy khi database chưa có dự án.

## Chạy khi phát triển

```bash
npm run dev
```

Mở http://localhost:5173. Server chạy ở cổng 3001, Vite chuyển `/api` và `/auth` sang đó.

Khi chưa cấu hình Microsoft 365, trang đăng nhập cho chọn người dùng thử: Doan Trong (chủ bảng), Manager Minh, Engineer Lan, BIM Huy, New User. Chế độ này bị chặn khi `NODE_ENV=production`.

## Chạy thật

1. Đăng ký app trong Microsoft Entra ID (Azure AD): loại Web, Redirect URI `<APP_URL>/auth/callback`, tạo client secret, quyền Microsoft Graph `User.Read` (delegated).
2. Chép `server/.env.example` thành `server/.env`, điền `APP_URL`, `AZURE_TENANT_ID`, `AZURE_CLIENT_ID`, `AZURE_CLIENT_SECRET`, `OWNER_EMAILS`.
3. Build và chạy:

```bash
npm run build
```

```bash
NODE_ENV=production npm start
```

Server phục vụ luôn bản React đã build ở cổng `PORT` (mặc định 3001). Đặt sau HTTPS (reverse proxy) để cookie đăng nhập có cờ `Secure`.

Tìm tin nhắn Teams trong thẻ: đặt `TEAMS_SEARCH=1` và cấp thêm quyền delegated `Chat.Read`, `ChannelMessage.Read.All` (cần admin duyệt). Khi tắt, thẻ chỉ hiện nút mở Teams và sao chép từ khóa.

## Hình nền và chuyển động

Mặc định là "Mặt nước": nước vẽ trực tiếp bằng WebGL (`client/src/lib/water.js`), không dùng ảnh, có sóng dài, vân sáng đáy biển, và mỗi lần thuyền đung đưa có một con sóng tỏa ra theo hình chữ nhật của thân thuyền; máy không có WebGL thì hiện nền chuyển màu. Ảnh mặt biển chụp từ trên xuống vẫn có trong bộ chọn ("Ảnh biển", `client/public/backgrounds/sea-above.jpg`, ảnh Pexels 12915553, dùng miễn phí, không cần ghi nguồn). Nút bảng màu trên thanh trên cùng mở bộ hình nền có sẵn (`client/src/lib/backgrounds.js`). Mỗi người chọn riêng, lưu theo tài khoản (`users.prefs`, `PUT /api/prefs`). Khi có hình nền, các bảng thành tấm kính nổi trên nền, sóng trôi dưới đáy trang; mỗi cột là một con thuyền chở thẻ: khi một thẻ chuyển cột (kể cả do người khác), thuyền cũ đứng yên, thuyền mới chìm xuống rồi dập dềnh, tỏa sóng, và thẻ rơi vào thuyền mới; mỗi lần bấm, thẻ, nút hoặc cột cũng dập dềnh (`client/src/lib/bob.js`).

Chuyển động mặc định là "Bật". "Theo máy" tắt hiệu ứng khi máy bật giảm chuyển động (Windows: Settings → Accessibility → Animation effects); "Tắt" luôn tắt.

## Vai trò theo dự án

| Vai trò | Được làm |
|---|---|
| Quản lý | Tạo, xóa thẻ, kéo mọi cột, sửa/xóa dự án, duyệt và đổi vai trò thành viên |
| Kỹ sư | Kéo và cập nhật thẻ (HOLDING, vấn đề, PDF, người cập nhật) khi thẻ đã ở cột "Đã check ở VN" trở đi; không kéo về "Tạo firstcut" |
| BIM Designer | Sửa nội dung thẻ và kéo thẻ qua các cột; không tạo, xóa thẻ hay sửa dự án |
| Viewer | Xem mọi thẻ, các bước, lịch sử, xuất CSV; không sửa gì (cho quản lý cấp trên, chủ đầu tư, nhà máy đúc) |

Chủ bảng (email trong `OWNER_EMAILS`) luôn là Quản lý ở mọi dự án và có ô "Xem như" để thử các vai trò khác. Người mới đăng nhập, chọn dự án và bấm "Xin tham gia", quản lý duyệt trong "Thành viên". Người tạo dự án thành Quản lý của dự án đó.

Server kiểm tra quyền cho mọi lệnh đọc và ghi (`server/src/rules.js`), giống hệt quy tắc trong trang, nên gọi API trực tiếp cũng không làm được hơn:

- Chỉ thành viên dự án (kể cả Viewer) thấy thẻ và lịch sử; người ngoài chỉ thấy tên dự án để xin tham gia.
- Không ai tự đổi vai trò của mình; chỉ tự xin tham gia (`pending`) hoặc rút yêu cầu.
- Server tự ghi người thực hiện (`by`, `updatedBy`) theo tài khoản đang đăng nhập, không tin giá trị trang gửi lên.
- Lịch sử chỉ thêm: không sửa nội dung, không xóa lần chuyển bước; ghi chú chỉ tác giả hoặc manager xóa được và để lại dòng "Deleted by …". Hoàn tác chuyển bước chỉ cho chính người vừa chuyển, trong 5 phút.
- Trang gửi kèm giá trị đã thấy (`_expect`); nếu người khác vừa đổi (cùng kéo một thẻ, cùng sửa một ô), server từ chối (409) thay vì ghi đè.
- Chặn mã đúc trùng trong dự án; xóa dự án thì xóa luôn thẻ.

Kiểm tra: `npm.cmd test -w server` (tạo database tạm với dữ liệu mẫu, chạy `server/test/permissions.test.mjs`, rồi dọn).

## Cấu trúc dữ liệu

Mỗi document lưu trong bảng `docs` của SQLite (`col`, `id`, `data` JSON). API: `GET /api/list?col=`, `GET|PUT|PATCH|DELETE /api/doc?path=`, `GET /api/watch?col=` (SSE). `PATCH` gộp object lồng nhau theo từng khóa.

- `projects/<id>`: `{name, code, order, demo, createdAt, members: {<userId>: {role, want, name, t, by, byName}}}`; `role` là `manager` / `engineer` / `designer` / `pending`
- `modules/<id>`: `{projectId, castNo, name, creator, stage, rev, stages: {<stage>: {who, t, by, back?, skipped?}}, hold, holdSince, holdBy, issue, pdfLink, files: {<assetId>: {name, size, t, who, by}}, stageSince, createdAt, updatedAt, updatedBy}`

  - thêm `open: {<noteId>: true}` (vấn đề còn mở), `backs: {<logId>: true}` (số lần bị trả về), `lastNote: {text, who, by?, t, id, resolved?}` (hiện trên thẻ; `by` = id người viết, dùng cho lọc "Của tôi"; `resolved` = ghi chú đó đã xử lý, thẻ hiện dấu ✓)
  - `stages.<stage>.skipped: true`: bước thẻ đã nhảy qua, được điền tên sau; `t` lấy theo lần chuyển bước nhảy qua nó
  - Thẻ cũ không có các trường này vẫn đọc bình thường (thiếu = `false`)
- `modules/<id>/log/<eventId>`: nhật ký hoạt động, mỗi sự kiện một document, chỉ thêm không ghi đè (xóa thẻ thì xóa luôn nhật ký):
  - `move`: `{from, to, back, rev, fromRev, who, by, t, at?}` (`at` = ngày nộp/trả thực tế nếu ghi lùi ngày)
  - `note`: `{text, open, stage, rev, resolvedAt, resolvedBy}`
  - `hold`: `{on, reason, since}`
  - `file`: `{action: add|remove, fid, name, size}` (gỡ PDF chỉ bỏ khỏi thẻ, file vẫn mở và gắn lại được từ nhật ký)

File PDF: `POST /api/assets` (tối đa 32 MB, chỉ PDF), mở tại `/api/assets/<id>`; chỉ người tải lên hoặc chủ bảng xóa hẳn được.

Ô tìm kiếm và bộ lọc trên bảng (HOLDING, Có vấn đề mở, Của tôi, Bị trả về) chỉ lưu trong trình duyệt của từng người (`localStorage`, khóa `ppvc.flt.<projectId>`). "Xuất CSV" tải về các thẻ đang hiện theo bộ lọc.
