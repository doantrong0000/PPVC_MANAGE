# PPVC_MANAGE — Bảng theo dõi PPVC

Bảng Kanban theo dõi từng module PPVC qua 9 bước:
Tạo firstcut → Đã check ở VN → Updated → Sent to engineer check → Send out → Updated Rev 1 → Sent out Rev 1 → Updated Rev 2 → Finish.

Bản đang chạy (artifact trên claude.ai): https://claude.ai/artifact/Apz8YeZ5KaCRAjPLKvnmKw
Dữ liệu dự án và thẻ lưu trong database của artifact, không nằm trong repo này.

## File

| File | Nội dung |
|---|---|
| `ppvc-board.html` | Toàn bộ trang (HTML + CSS + JS). Đây là file được publish lên artifact |
| `tools/make_seed.py` | Sinh dữ liệu mẫu (2 dự án, 36 thẻ) vào `tools/seed/` |
| `tools/seed/` | JSON dữ liệu mẫu đã sinh |
| `tools/build_harness.py` | Tạo `tools/test.html`: trang + bản giả lập `window.claude` (db, user, assets) để chạy thử trên máy |

## Chạy thử trên máy

```bash
python tools/build_harness.py
python -m http.server 8765 --bind 127.0.0.1 --directory tools
```

Mở http://127.0.0.1:8765/test.html (chủ bảng). Thử vai trò khác bằng `?as=u_mgr` (Quản lý), `?as=u_eng` (Kỹ sư), `?as=u_bim` (BIM Designer), `?as=u_new` (người chưa có vai trò).

## Vai trò theo dự án

| Vai trò | Được làm |
|---|---|
| Quản lý | Tạo, xóa thẻ, kéo mọi cột, sửa/xóa dự án, duyệt và đổi vai trò thành viên |
| Kỹ sư | Kéo và cập nhật thẻ (HOLDING, vấn đề, PDF, người cập nhật) khi thẻ đã ở cột "Đã check ở VN" trở đi; không kéo về "Tạo firstcut" |
| BIM Designer | Sửa nội dung thẻ và kéo thẻ qua các cột; không tạo, xóa thẻ hay sửa dự án |

Chủ artifact luôn là Quản lý ở mọi dự án và có ô "Xem như" để thử các vai trò khác. Người mới mở bảng bấm "Xin tham gia", quản lý duyệt trong "Thành viên". Người tạo dự án thành Quản lý của dự án đó.
Quyền được kiểm tra trong trang, database không tự chặn theo vai trò.

## Cấu trúc dữ liệu

- `projects/<id>`: `{name, code, order, demo, createdAt, members: {<userId>: {role, want, name, t, by, byName}}}`; `role` là `manager` / `engineer` / `designer` / `pending`
- `modules/<id>`: `{projectId, castNo, name, creator, stage, rev, stages: {<stage>: {who, t, by, back?, skipped?}}, hold, holdSince, holdBy, issue, pdfLink, files: {<assetId>: {name, size, t, who, by}}, stageSince, createdAt, updatedAt, updatedBy}`

  - thêm `open: {<noteId>: true}` (vấn đề còn mở), `backs: {<logId>: true}` (số lần bị trả về), `lastNote: {text, who, by?, t, id, resolved?}` (hiện trên thẻ; `by` = id người viết, dùng cho lọc "Của tôi"; `resolved` = ghi chú đó đã xử lý, thẻ hiện dấu ✓)
  - `stages.<stage>.skipped: true`: bước thẻ đã nhảy qua, được điền tên sau; `t` lấy theo lần chuyển bước nhảy qua nó
  - Thẻ cũ không có các trường này vẫn đọc bình thường (thiếu = `false`)
- `modules/<id>/log/<eventId>`: nhật ký hoạt động, mỗi sự kiện một document, chỉ thêm không ghi đè:
  - `move`: `{from, to, back, rev, fromRev, who, by, t, at?}` (`at` = ngày nộp/trả thực tế nếu ghi lùi ngày)
  - `note`: `{text, open, stage, rev, resolvedAt, resolvedBy}`
  - `hold`: `{on, reason, since}`
  - `file`: `{action: add|remove, fid, name, size}` (gỡ PDF chỉ bỏ khỏi thẻ, file vẫn mở và gắn lại được từ nhật ký)

Ô tìm kiếm và bộ lọc trên bảng (HOLDING, Có vấn đề mở, Của tôi, Bị trả về) chỉ lưu trong trình duyệt của từng người (`localStorage`, khóa `ppvc.flt.<projectId>`), không ghi vào database. "Của tôi" khớp theo tên (người tạo, người ở một bước, người viết ghi chú trên thẻ) hoặc theo id tài khoản (`createdBy`, `stages.*.by`, `lastNote.by`).

"Xuất CSV" lưu các thẻ đang hiện (theo bộ lọc) qua quyền `downloads` của artifact; nút ẩn khi trang không có quyền này.

`stages` và `files` là object lồng nhau nên khi cập nhật chỉ ghi phần thay đổi, hai người sửa hai bước khác nhau không đè nhau.
