# Chạy thử — Manager và Viewer manager

Người thử: agent đóng vai **Manager Minh** (`u_mgr`, manager của `demo-a`, `demo-b`) và **người chỉ xem** (`u_new`, chưa có vai trò).
Môi trường: server thử `http://localhost:3101` (auth dev, dữ liệu mẫu), nhánh `feat/react-node`, ngày 16/12/2026.
Cách thử: gọi API thật bằng script Node (`fetch`, header `X-PPVC: 1`) tái hiện đúng các hàm trong `client/src/store.js`; quy tắc chỉ nằm trong giao diện thì đọc code. `demo-a` chỉ đọc. Mọi thứ đã tạo / sửa trên `demo-b` và dự án thử đã được khôi phục / xóa sau khi thử.

Ký hiệu kết quả: **PASS** làm được đúng mong đợi · **PARTIAL** làm được nhưng vướng · **FAIL** có chức năng nhưng sai / không an toàn · **GAP** chưa có chức năng.

## 1. Kết quả theo use case

### Manager

| ID | Kết quả | Cách kiểm | Ghi chú, bằng chứng ngắn |
|---|---|---|---|
| M-01 Tạo dự án | PASS | API (tái hiện `saveProject`) | `PUT projects/mgrtest-…` → 200; đọc lại `members = {u_mgr: {role:'manager', by:'u_mgr'}}`, `order = 3` (max + 1). Giao diện chỉ cho tạo nếu đã là manager ở ít nhất một dự án (`canAddProject`). Server không kiểm: `u_new` tạo dự án qua API cũng được 200 (xem V-03). |
| M-02 Tạo thẻ hàng loạt | PARTIAL | API (tái hiện `planCodes` + `batchNames` + `createModules`, 4 thẻ/lượt) | Lần 1: 0001–0040 mẫu `B1-L05-M{i}` → 40/40 thẻ, tên `B1-L05-M01 … M40`. Lần 2: 0001–0045 → chỉ tạo 5 thẻ mới (0041–0045), bỏ qua 40 mã đã có — đúng. Vướng: (1) bỏ qua mã trùng **chỉ ở trong trang**; `PUT` thẻ thứ hai có `castNo 0001` qua API → 200, server nhận trùng; (2) mẫu tên chỉ có `{n}` và `{i}`, không có biến tầng / block, nên tạo nhiều tầng một lần phải dán danh sách hoặc tạo từng tầng; (3) tên không kiểm trùng: `demo-b` có 3 thẻ cùng tên `A-L00-M01 · STUDIO` (0101, 0105, 0109). Giới hạn 200 thẻ/lần chỉ ở trang. |
| M-03 Phân quyền, duyệt người xin vào | PASS (trong trang) / FAIL (server) | API (tái hiện `requestJoin`, `setRole`, `removeMember`) + đọc `Dialogs.jsx` | `u_new` PATCH `members.u_new = {role:'pending', want:'designer'}` → 200; `u_mgr` duyệt thành engineer → `{role:'engineer', by:'u_mgr', byName:'Manager Minh'}`; Remove → `members.u_new = null` (để lại khóa rỗng, trang lọc bỏ). Trang chặn tự đổi vai trò của chính mình. **Nhưng** server cho bất kỳ ai sửa `members`: `u_new` tự đặt mình là manager của `demo-b` → 200, và hạ `u_mgr` xuống designer → 200 (đã khôi phục). |
| M-04 Xem tổng quan tiến độ | PASS | Đọc code (`Board.jsx`, `Shell.jsx` Sidebar) + dữ liệu | Mỗi cột có số thẻ `(n)` hoặc `(khớp/tổng)` khi lọc; danh sách dự án có thanh màu theo bước và số `hold`. Không có tổng hợp theo tầng / block, không có % hoàn thành, không có số ngày tồn trung bình. |
| M-05 Lọc việc tồn | PASS | Đọc code (`CHIPS`, `matcher`) | Chip HOLDING / Open issues / Mine / Sent back, tìm theo mã, tên, Firstcut by (không dấu, không phân biệt hoa thường). Không lọc được theo tầng / block (chỉ tìm chữ "L05" trong tên — cũng khớp nhầm "L050"), theo bước, theo người, theo "chờ quá N ngày". |
| M-06 Xuất báo cáo CSV | PASS | Chạy thật `boardCsv` của `client/src/lib/util.js` bằng Node trên dữ liệu `demo-a` | 28 cột: mã, tên, bước, Rev, HOLDING, Where it is stuck, open issues, số lần trả về, Firstcut by, rồi "by"/"date" của 9 bước, Last updated. Xuất theo bộ lọc đang bật. Thiếu: block, tầng, số ngày ở bước hiện tại, lý do HOLDING, ngày đúc. Mỗi bước chỉ giữ **lần gần nhất** (`stages[x]` bị ghi đè khi thẻ đi lại), lịch sử đầy đủ chỉ ở Activity, không xuất được. |
| M-07 Truy vết PPVC lỗi | PARTIAL | API (đọc `stages`, `/log`) + CSV | Có tên + ngày từng bước, số lần trả về, Activity. Nhưng tên là chữ tự gõ: trong `demo-a` chỉ **2/24** thẻ có `stages.*.by` (id tài khoản), còn lại tên như "Eng A", "Checker VN" không gắn tài khoản. Không xuất được Activity để lưu hồ sơ. |
| M-08 Thứ tự đúc | GAP | Đọc code | `cardCmp`: HOLDING trước, rồi mã đúc tự nhiên. Không có trường thứ tự đúc. Nếu quy ước mã đúc = thứ tự đúc thì gần đúng, nhưng thứ tự đúc thực tế thường đổi. |
| M-09 Đã đúc tới tầng nào | GAP | Script Node đọc `/api/list?col=modules` (mục 2) | Tách được block/tầng từ tên ở `demo-a` (24/24), **không** tách được ở `demo-b` (0/12, tên kiểu `A-L00-M01`). Biết bản vẽ tới đâu theo tầng, **không** biết đã đúc tới đâu: không thẻ nào có trường đúc. |
| M-10 Ngày đúc dự kiến, trễ hạn | GAP | Đọc code + dữ liệu | Không có trường ngày đúc dự kiến; chỉ có `stageSince` (số ngày ở bước hiện tại). |
| M-11 View as | PASS (chỉ Board owner) | Đọc code (`Shell.jsx`, `roleIn`) | Chỉ `isOwner` thấy ô "View as"; Manager thường không thử được góc nhìn designer / engineer / viewer. Chấp nhận được, ghi nhận. |
| M-12 Xóa thẻ, xóa dự án | PASS (trong trang) / FAIL (API thẳng) | API | Xóa thẻ: log 1 → 0 sau `DELETE modules/<id>` (server xóa log). Xóa dự án trong trang: `deleteProject` xóa thẻ trước rồi mới xóa dự án — đúng. Nhưng `DELETE projects/<id>` gọi thẳng → 200 và **45 thẻ mồ côi** còn lại (server không xóa theo); đã dọn tay. Nếu trang đóng giữa chừng khi đang xóa thì dự án còn với một phần thẻ (có thông báo làm lại). Không có thùng rác / khôi phục. |
| M-13 Khóa thẻ đã đúc | GAP | Đọc code | Không có trạng thái đúc; Finish vẫn kéo lùi được (`canMove` cho manager / designer mọi cột). |

### Viewer manager (chỉ xem) — thử bằng `u_new`

| ID | Kết quả | Cách kiểm | Ghi chú, bằng chứng ngắn |
|---|---|---|---|
| V-01 Vai trò Viewer | GAP | Đọc code (`ROLES`, `Members`) | `ROLES` chỉ có manager / engineer / designer. Không có cách cho một người "chỉ xem" mà không bị coi là người lạ: thẻ vai trò hiện "View only" nhưng vẫn có banner + nút "Request to join". |
| V-02 Xem bảng, thẻ, lịch sử | PASS | API (`u_new`) | `u_new` đọc được cả 2 dự án, 36 thẻ, log thẻ. Lưu ý: **mọi người đăng nhập đều đọc được mọi dự án** — chủ đầu tư dự án A thấy luôn dự án B. |
| V-03 Không sửa được gì | FAIL | API (`u_new` trên `demo-b`) | Trang khóa đúng (`roleIn` = null → `canMove/canWork/canNote` false). Nhưng qua API: sửa `issue` thẻ 0112 → 200 (đọc lại thấy "VIEWER WROTE THIS"); thêm ghi chú Activity → 200; tự phong manager → 200; hạ manager thật → 200; kéo thẻ Finish về Firstcut → 200; xóa thẻ → 200; tạo dự án → 200. Chỉ chặn khi thiếu header `X-PPVC` (403) và khi chưa đăng nhập (401). Tất cả đã khôi phục. |
| V-04 Xuất CSV | PASS | Đọc code (`exportCsv`, `Board.jsx`) | Nút "Export CSV" không kiểm vai trò, chỉ tắt khi không có thẻ khớp lọc. |
| V-05 Tiến độ đúc theo tầng, ngày đúc | GAP | Như M-08 → M-10 | |

Bị làm phiền (đọc `Shell.jsx`, `Dialogs.jsx`): mỗi lần mở dự án viewer thấy banner *"You have no role in this project, so you can only view it. Click “Request to join”…"*, nút chính màu xanh "Request to join" trên đầu dự án, và hộp "Send request" trong Members. Không có cách tắt. Nếu lỡ bấm thì thành `pending`, manager thấy "Members · 1 waiting" mãi cho tới khi Decline.

### Sau khi đã đúc một số module (góc nhìn quản lý)

| ID | Kết quả | Cách kiểm | Ghi chú, bằng chứng ngắn |
|---|---|---|---|
| C-01 Ghi nhận đã đúc | GAP | Đọc code + dữ liệu | Finish là bước cuối; không có trường ngày đúc / người xác nhận. Ghi bằng ghi chú thì không lọc / thống kê được. |
| C-02 Lỗi sau đúc | GAP | Đọc code | Chỉ có `open` (vấn đề mở) gắn với ghi chú, không gắn Rev đã đúc, không phân loại "lỗi sau đúc". |
| C-03 Sửa thiết kế khi một phần đã đúc | GAP | Đọc code | Không chọn được "các con chưa đúc cùng loại 3BR-B"; Rev tối đa 2 (`STAGES`). Loại module chỉ nằm trong tên ("· 3BR-B"). |
| C-04 Chặn kéo lùi thẻ đã đúc | GAP | API | Thẻ tạm ở Finish trong `demo-b`, `u_new` PATCH `stage: firstcut` → 200. Trong trang manager / designer cũng kéo lùi được. |
| C-05 Báo cáo đúc theo tầng | GAP | Script (mục 2) | Chỉ có báo cáo **bản vẽ** theo tầng khi tên đúng quy ước. |

### Mục 9 — Vấn đề chung

| Vấn đề | Kết quả | Bằng chứng |
|---|---|---|
| Server không kiểm vai trò | FAIL (xác nhận) | Xem V-03, M-03, M-12: người không có vai trò sửa / xóa / tự phong manager được. Activity "chỉ thêm" cũng chỉ là quy ước trong trang: server cho `PUT`/`PATCH`/`DELETE` vào `modules/<id>/log/<lid>` bất kỳ. |
| Tên người làm là chữ tự gõ | PARTIAL (xác nhận) | 2/24 thẻ `demo-a` có `by`; CSV xuất tên chữ. |
| Rev tối đa 2 | GAP (xác nhận) | `STAGES` cố định 9 bước, Rev 0/1/2. |
| Thêm: xóa dự án không xóa thẻ ở server | FAIL | 45 thẻ mồ côi sau `DELETE projects/<id>`. |
| Thêm: mã đúc trùng không bị chặn ở server | FAIL | `PUT` thẻ thứ 2 cùng `castNo 0001` → 200. |
| Thêm: mọi người đăng nhập đọc mọi dự án | GAP | `u_new` đọc `demo-a`, `demo-b`. Cần khi có chủ đầu tư / nhà máy đúc bên ngoài. |

**Tổng (23 use case M/V/C):** PASS 7 (M-01, M-04, M-05, M-06, M-11, V-02, V-04) · PARTIAL 2 (M-02, M-07) · FAIL 3 (M-03 phía server, M-12 phía server, V-03) · GAP 11 (M-08, M-09, M-10, M-13, V-01, V-05, C-01 → C-05). M-03 và M-12 tính FAIL vì lỗ hổng server, phần trong trang vẫn chạy đúng.

## 2. Quản lý cần xem gì

Cột "Suy ra được bây giờ?" dựa trên dữ liệu thật của `demo-a` / `demo-b` tại lúc thử (dữ liệu `demo-a` đang được agent khác sửa nên con số có thể đổi).

| # | Quản lý cần xem | Suy ra được bây giờ? | Từ đâu / thiếu gì |
|---|---|---|---|
| 1 | Bao nhiêu module ở mỗi bước, bao nhiêu HOLDING | Có | Số đếm cột, thanh màu danh sách dự án |
| 2 | Tiến độ bản vẽ theo block × tầng (bao nhiêu Finish, đang Rev, chưa Send out) | Một phần | Chỉ khi tên đúng `B<n>-L<nn>-M<nn>`; phải tự viết script; không có trong giao diện |
| 3 | Bản vẽ đã xong liên tục tới tầng nào | Một phần | Như trên; `demo-a`: B1 và B2 chưa tầng nào Finish hết |
| 4 | Thứ tự đúc, con nào đúc tiếp theo | Không | Không có trường thứ tự; mã đúc chỉ gần đúng |
| 5 | Đã đúc tới tầng nào (theo block / tầng / module) | Không | Không có trạng thái / ngày đúc |
| 6 | Ngày đúc dự kiến; con nào sắp đúc mà bản vẽ chưa Send out / Finish | Không | Không có ngày dự kiến |
| 7 | Trễ hạn: số ngày module kẹt ở một bước | Một phần | `stageSince` → "n days" trên thẻ; không lọc / sắp theo, không xuất CSV |
| 8 | Con đã đúc theo Rev nào | Không | `rev` hiện tại có, nhưng không chốt lại lúc đúc |
| 9 | PPVC lỗi: ai firstcut, ai check VN, ai update, engineer nào check, ai gửi đi, mỗi lần trả về | Một phần | `stages.*.who/t` (lần cuối mỗi bước) + Activity; tên tự gõ, 22/24 thẻ không gắn tài khoản; không xuất Activity |
| 10 | Việc tồn theo người (ai đang giữ bao nhiêu thẻ, ai bị trả về nhiều) | Một phần | Chỉ "Mine" cho chính mình; muốn xem người khác phải lọc CSV |
| 11 | Loại module (2BR-A, 3BR-B…) để sửa hàng loạt / thống kê | Một phần | Chỉ nằm sau dấu "·" trong tên |
| 12 | Báo cáo tuần: thẻ nào chuyển bước trong tuần, bao nhiêu trả về, HOLDING mới | Không | Dữ liệu có trong Activity từng thẻ, không có màn hình gom |

Script chứng minh (đọc `/api/list?col=modules`, nhóm theo block-tầng từ tên):

```js
const RE = /\bB(\d+)-L(\d+)-M(\d+)\b/i;   // tên kiểu B1-L05-M01
// nhóm theo 'B1-L05', đếm finish / rev1-sent1-rev2 / trước sent0 / hold / open; tìm tầng Finish liên tục
```

Kết quả với `demo-a` (24 thẻ, đọc được 24):

| Block-Tầng | Module | Finish | Đang Rev1/Rev2 | Chưa Send out | HOLDING | Bước chậm nhất |
|---|---|---|---|---|---|---|
| B1-L05 | 4 | 2 | 2 | 0 | 1 | rev2 (0003) |
| B1-L06 | 4 | 0 | 4 | 0 | 1 | rev1 (0007) |
| B1-L07 | 4 | 0 | 0 | 2 | 1 | engcheck (0011) |
| B2-L05 | 4 | 0 | 0 | 4 | 0 | checkvn (0016) |
| B2-L06 | 4 | 0 | 0 | 4 | 0 | firstcut (0019) |
| B2-L07 | 4 | 0 | 0 | 4 | 0 | firstcut (0021) |

`B1`, `B2`: bản vẽ chưa có tầng nào Finish hết. **Đã đúc tới đâu: không suy ra được.** `demo-b`: 0/12 thẻ đọc được (tên `A-L00-M01 · STUDIO`, block là chữ, tầng 00, 3 thẻ trùng tên) → quy ước đặt tên không ổn định, không thể dựa vào tên để làm báo cáo tầng.

## 3. Use case mới phát hiện

### Manager

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| M-14 | Báo cáo tuần | Chọn khoảng ngày (tuần trước) | Số thẻ chuyển bước, số lần trả về, HOLDING mới / đã gỡ, thẻ Finish, thẻ đã đúc trong tuần; xuất được | **Chưa có** (phải mở Activity từng thẻ) |
| M-15 | Tổng quan nhiều dự án | Mở trang tổng | Mỗi dự án: % Finish, số HOLDING, số trễ, tầng đúc hiện tại | **Một phần**: thanh màu + số hold trong danh sách dự án |
| M-16 | Chuyển giao người (nghỉ việc, đổi người) | Chọn người cũ → người mới | Thẻ đang chờ người cũ chuyển sang người mới, ghi Activity | **Chưa có**; tên tự gõ nên không biết chắc thẻ nào của ai |
| M-17 | Audit: ai đổi gì, khi nào | Xem nhật ký thay đổi dự án / vai trò / thẻ | Có nhật ký đổi vai trò, xóa thẻ, xóa dự án, đổi tên, đổi mã đúc | **Chưa có**: đổi vai trò chỉ lưu `by` lần cuối; xóa thẻ xóa luôn lịch sử; sửa tên / mã đúc không vào Activity |
| M-18 | Tạo thẻ hàng loạt nhiều tầng / block | Khai báo block B1, tầng 05–12, 4 module/tầng | Tạo đủ, tên và trường block / tầng / thứ tự điền sẵn | **Một phần**: chỉ `{n}`, `{i}` hoặc dán danh sách |
| M-19 | Lọc theo tầng / block / loại / người | Chọn B1, L07 | Chỉ còn thẻ tầng đó | **Một phần**: tìm chữ trong tên, khớp nhầm |
| M-20 | Cảnh báo thẻ kẹt quá N ngày | Đặt ngưỡng (vd 5 ngày ở "Sent to engineer check") | Thẻ đỏ, lọc "Overdue" | **Chưa có** (chỉ hiện "n days") |
| M-21 | Khôi phục thẻ / dự án xóa nhầm | Mở thùng rác | Khôi phục cả lịch sử | **Chưa có** (xóa hẳn) |
| M-22 | Chặn mã đúc trùng, tên trùng | Tạo / sửa mã trùng | Bị chặn ở server | **Một phần**: chỉ kiểm khi tạo trong trang; tên trùng không kiểm |
| M-23 | Xuất Activity / hồ sơ truy vết một PPVC | Trên thẻ: "Export history" | File có mọi lần chuyển, trả về, ghi chú, PDF | **Chưa có** |

### Viewer manager

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| V-06 | Chỉ thấy dự án được mời | Chủ đầu tư dự án A đăng nhập | Không thấy dự án B | **Chưa có**: ai đăng nhập cũng đọc mọi dự án |
| V-07 | Viewer không bị mời join | Viewer mở dự án | Không banner, không nút "Request to join" | **Chưa có** |
| V-08 | Link chỉ xem cho người ngoài (nhà máy đúc) | Manager tạo link chỉ đọc có hạn | Mở không cần tài khoản công ty, chỉ đọc màn hình tiến độ đúc | **Chưa có** |
| V-09 | Viewer nhận báo cáo định kỳ | Đăng ký nhận báo cáo tuần | Email / Teams tự gửi | **Chưa có** |

## 4. Đề xuất thiết kế (xếp ưu tiên)

### P0 — Chặn quyền ở server (làm trước khi dùng thật)

- Thêm middleware trong `server/src/index.js` trước `docs.set/update/remove`: lấy `projectId` (từ doc thẻ cũ / mới, hoặc từ `projects/<id>`), tra `members[req.user.id].role` (owner = manager), rồi áp bảng quyền giống `store.js`:
  - `projects/<id>`: tạo — người đã là manager ở ≥1 dự án hoặc owner; sửa `name/code/order` và xóa — manager; sửa `members` — manager, trừ một ngoại lệ: người dùng chỉ được ghi `members[<chính mình>] = {role:'pending', want}` hoặc `null` (xin / hủy xin), không bao giờ tự đặt role khác; manager không tự đổi vai trò của mình.
  - `modules/<id>`: tạo / xóa — manager; sửa `castNo/name/creator` — manager, designer; sửa `stage` — theo `canMove` (engineer chỉ từ `checkvn`, không về `firstcut`); trường khác — theo `canWork`; viewer / không vai trò — không gì cả; không đổi `projectId`.
  - `modules/<id>/log/<lid>`: tạo — người có vai trò; sửa / xóa — chỉ người viết (`by`) hoặc manager; `by` phải bằng `req.user.id` (server tự gán, không tin client).
  - Đọc: chỉ thành viên (mọi vai trò kể cả viewer / pending) và owner — giải quyết V-06.
- Server tự xóa thẻ + log khi xóa dự án (một transaction), kiểm `castNo` không trùng trong dự án.
- Viết test API: mỗi vai trò × mỗi thao tác (dùng lại script thử ở tài liệu này).

### P1 — Vai trò Viewer

- `ROLES.viewer = { name: 'Viewer', cat: 'grey', desc: 'Views cards, history and reports; exports CSV. Cannot change anything.' }`, thêm vào `ROLE_ORDER` (cuối).
- `canMove/canWork/canNote/canIdent` trả false cho viewer; `bannerText` và nút "Request to join" chỉ hiện khi **không có vai trò nào** (viewer không thấy). Ô "View as" thêm "Viewer".
- Manager mời trực tiếp bằng email (tạo sẵn `members[<id>] = {role:'viewer'}`) thay vì đợi người đó xin vào.
- Server: viewer chỉ GET (P0).

### P1 — Dữ liệu đúc trên thẻ

Thêm vào `modules/<id>` (gộp được bằng PATCH như các trường khác):

```js
block: 'B1',            // tách riêng, không suy từ tên
level: 5,               // số, để sắp và so "tới tầng nào"
pos: 'M01',             // vị trí trong tầng
type: '3BR-B',          // loại module, để chọn hàng loạt (C-03, D-13)
castSeq: 37,            // thứ tự đúc dự kiến, manager sắp lại được
castPlan: 1797000000000,   // ngày đúc dự kiến
cast: { t: 1797100000000, by: 'u_mgr', who: 'Manager Minh', rev: '1', pdf: '<fid>' } | null,  // đã đúc: ngày thực tế, người xác nhận, Rev và bản vẽ đã dùng
ncr: { <id>: { t, by, text, rev, stageWho: {...}, open: true } }   // lỗi sau đúc, chụp lại người làm từng bước lúc đó
```

- `cast` khác null ⇒ thẻ khóa (M-13, C-04): không kéo lùi, không sửa bản vẽ; chỉ manager "Uncast" có lý do, ghi Activity (`type:'cast'`/`'uncast'`).
- Tạo thẻ hàng loạt (M-18): form có Block, tầng từ–đến, số module mỗi tầng, mẫu tên `{B}-L{L}-M{M}`; điền sẵn `block/level/pos/castSeq` theo thứ tự tầng. Có nút "Tách block/tầng từ tên" để chuyển dữ liệu cũ (regex như mục 2, báo thẻ không đọc được).
- Rev: bỏ giới hạn 2 bằng cách cho bước "Updated Rev n / Sent out Rev n" lặp với `rev` là số (hoặc giữ 9 cột, thêm nút "New revision" tăng `rev`).
- CSV thêm cột Block, Level, Type, Cast seq, Planned cast, Cast date, Cast rev, Days in step.

### P1 — Màn hình "Casting" (tiến độ đúc theo tầng)

- Tab mới cạnh bảng 9 cột. Lưới **tầng (hàng, cao → thấp) × vị trí module (cột)** cho từng block; mỗi ô là một module tô màu: xám = bản vẽ chưa Send out, xanh dương = đã gửi / đang Rev, xanh lá = Finish (sẵn sàng đúc), đậm = **đã đúc**, viền đỏ = trễ / HOLDING, chấm cam = có NCR.
- Đầu mỗi block: "Đã đúc tới L07 (28/48)", "Bản vẽ sẵn sàng tới L09", "Tiếp theo: 0041, 0042…" (theo `castSeq`).
- Danh sách "Sắp đúc" sắp theo `castPlan`: cảnh báo **đỏ** nếu `castPlan` ≤ hôm nay + N ngày mà thẻ chưa Finish; lọc "Overdue", "Next 7 days".
- Bấm ô → mở thẻ (đã có `openIssue`). Viewer xem được, xuất CSV / in được.

### P2 — Truy vết và audit

- Tên người làm từng bước chọn từ danh sách thành viên (lưu `by` = id), vẫn cho gõ tên người ngoài nhưng đánh dấu "không gắn tài khoản".
- Nhật ký dự án `projects/<id>/log`: đổi vai trò, mời / xóa thành viên, xóa thẻ (giữ bản chụp thẻ), đổi tên / mã đúc (M-17). Xóa mềm thẻ / dự án 30 ngày (M-21).
- Nút "Export history" trên thẻ và "Export activity" theo khoảng ngày (M-14, M-23); báo cáo tuần tự tổng hợp từ log.

### P3

- Tổng quan nhiều dự án (M-15), chuyển giao người (M-16), cảnh báo kẹt N ngày (M-20), link chỉ xem cho người ngoài (V-08), báo cáo định kỳ qua email / Teams (V-09).

## 5. Ghi chú về cách thử

- Script thử (không thuộc repo) đặt ở thư mục scratchpad của phiên: `mtest.mjs` (M-01/02/03/12 trên dự án thử `mgrtest-…`, đã xóa), `vtest.mjs` (V-02/03, C-04 trên `demo-b`, đã khôi phục bằng `PUT projects/demo-b` bản gốc và xóa thẻ tạm `0199`), `floors.mjs` (mục 2), `csv.mjs` (chạy `boardCsv` thật).
- Không ghi gì vào `demo-a`; không đụng cổng 3001 / 5173, `server/data`, browser pane.
- Phát hiện phụ: `removeMember` để lại `members[uid] = null` trong dữ liệu (trang lọc bỏ, vô hại); thẻ tạo qua API thiếu trường vẫn được server nhận (không có schema).
