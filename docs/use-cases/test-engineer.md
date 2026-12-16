# Kết quả chạy thử — vai trò Engineer

- Người thử: Engineer Lan (`u_eng`, vai trò `engineer` ở `demo-a`, `demo-b`).
- Môi trường: server thử riêng `http://localhost:3101`, dữ liệu mẫu, nhánh `feat/react-node`, ngày 16/12/2026.
- Phạm vi dữ liệu đã sửa: dự án `demo-a`, mã đúc 0005 → 0012 (B1, L06–L07). Một thẻ tạm `eng-tmp-*` (mã 9905) được tạo rồi xóa ngay.
- Cách thử qua API: đăng nhập dev, gửi đúng các patch mà `moveTo`, `addNote`, `resolveNote`, `setEventDate` trong `client/src/store.js` gửi (patch thẻ + một tài liệu mới trong `modules/<id>/log`). Script nằm ngoài repo.

Trạng thái dữ liệu sau khi thử:

| Mã | Thay đổi còn lại |
|---|---|
| 0011 (`a-b1-l07-m03`) | Đã chuyển Sent to engineer check → Send out bởi Engineer Lan; ngày thực tế của lần chuyển đặt lùi 2 ngày (E-05) |
| 0012 (`a-b1-l07-m04`) | Bị trả về 2 lần, designer sửa 2 lần, cuối cùng Send out (dùng cho truy vết, mục 3). Vẫn còn HOLDING từ dữ liệu mẫu |
| 0010 (`a-b1-l07-m02`) | Đã kéo về Firstcut và sửa tên / mã để thử lỗ hổng, **đã khôi phục nguyên trạng** (PUT lại bản gốc, xóa log thử) |
| `projects/demo-a` | `members.u_eng.role` đổi sang `manager` rồi **đổi lại `engineer`** ngay |

## 1. Kết quả E-01 → E-10

| ID | Kết quả | Cách kiểm | Ghi chú, bằng chứng ngắn |
|---|---|---|---|
| E-01 Xem thẻ chờ check | PASS | API + đọc code | Cột `engcheck` của demo-a: `0012 hold=true 9 ngày`, `0011 5 ngày`. `cardCmp` (`lib/util.js`) xếp HOLDING lên đầu rồi theo mã; thẻ hiện tuổi bước (`daysIn`). Thiếu: không có lọc "chờ tôi check" (không có người được giao), không có thông báo khi thẻ vào cột này |
| E-02 Không đụng thẻ ở Firstcut | PASS (trong trang) / FAIL (API) | Đọc code + API | `canWork`, `canIdent` trả false với engineer ở Firstcut; ô bị `disabled`, `permNote` hiện "This card is at “Firstcut”…". Nhưng qua API engineer sửa được tên, mã đúc, Firstcut by của thẻ ở Firstcut (HTTP 200, xem mục 2) |
| E-03 Duyệt và gửi đi | PASS | API | 0011 → `sent0`: `stages.sent0 = {who:"Engineer Lan", by:"u_eng", t:…}`, log `move engcheck→sent0` có `by=u_eng` |
| E-04 Trả về kèm lỗi | PASS | API | 0012: ghi chú `open:true` → `open={lid:true}`; chuyển về `updated` → `stages.updated={who:"", by:"u_eng", back:true}`, `backs` có 1 khóa (↩ 1). Lưu ý: thẻ vẫn giữ HOLDING cũ, lý do "no reply yet" không còn đúng |
| E-05 Ngày thực tế | PASS (có giới hạn) | API + đọc code | Patch log `{at, atBy}` + `stages.sent0.t`, `stageSince` → đều lùi về 14/12. Giới hạn: trang chỉ cho sửa ngày của lần chuyển **mình làm** (hoặc manager); chặn ngày tương lai chỉ ở trang — API nhận `at` = +30 ngày (HTTP 200) |
| E-06 Ai làm từng bước của PPVC lỗi | PARTIAL | API | Xem mục 3: dựng lại được thứ tự chuyển / trả về từ log, nhưng tên tự gõ không thống nhất, `stages` chỉ giữ lần cuối, tên điền cho bước không vào log, `by` của bước bị trả về là người trả về chứ không phải người làm lại, log xóa / giả được qua API, dữ liệu cũ không có log |
| E-07 Góp ý nhanh không lưu | GAP | Đọc code | Ghi chú chỉ có một loại, vào `modules/<id>/log`. Bản nháp `S.drafts` chỉ nằm trong bộ nhớ trang. Xóa được ghi chú của mình (trang), nhưng xóa là mất hẳn, không có dấu vết |
| E-08 Lỗi sau khi đúc (NCR) | GAP | Đọc code | Không có trạng thái đúc, không có loại ghi chú NCR, không gắn Rev bản vẽ đã dùng. Chỉ ghi chú thường (có `stage`, `rev` tại thời điểm ghi, không phải Rev đã đúc) |
| E-09 Kéo về Firstcut | PASS (trong trang) / FAIL (API) | Đọc code + API | `canMove(m,'firstcut')` false → `onDragOver` không nhận thả, `moveTo` hiện "Engineers can only move cards from “Checked in VN” onward.", nút / danh sách đích lọc theo `canMove`. Qua API: 0010 `sent0 → firstcut` HTTP 200, thẻ nằm ở Firstcut, ↩ +1 |
| E-10 Tìm Teams | PARTIAL | Đọc code + API | `/api/me` trả `teams:false`; `config.teamsSearch` cần `TEAMS_SEARCH=1` và đăng nhập Microsoft. Mặc định chỉ có nút mở Teams + sao chép từ khóa. Đúng như tài liệu |

### Góc nhìn engineer — mục 7 (sau khi đúc) và mục 8

| ID | Kết quả | Cách kiểm | Ghi chú |
|---|---|---|---|
| C-01 Ghi nhận đã đúc | GAP | Đọc code | `STAGES` dừng ở `finish`. Ghi `stage:"cast"` qua API được nhận (HTTP 200) nhưng `normStage` biến giá trị lạ thành `firstcut` → thẻ "đúc" sẽ hiện ở cột Firstcut |
| C-02 Lỗi sau đúc | GAP | Đọc code | Như E-08. Engineer cần biết ai check bản Rev đã đúc: `stages.sent0/sent1` bị ghi đè mỗi lần đi qua, phải đọc log |
| C-03 Sửa khi một phần đã đúc | GAP | Đọc code | Rev tối đa 2 (`rev2` → `finish`); không có bước engineer check cho Rev 2 (xem E-14) |
| C-04 Chặn kéo lùi thẻ đã đúc | GAP | Đọc code + API | Không có khóa nào; engineer kéo lùi được mọi thẻ từ Checked in VN trở đi, kể cả Finish |
| C-05 Báo cáo đúc theo tầng | GAP | Đọc code | Tầng chỉ nằm trong tên (`B1-L07-M04`) |
| Mục 8 Trao đổi nội bộ | GAP | Đọc code | Không có phương án nào trong 3 phương án được làm. Engineer ghi chú thường là vào Activity vĩnh viễn (trừ khi tự xóa, mà xóa thì không còn dấu vết) |

Tổng E-01 → E-10: **PASS 4** (E-01, E-03, E-04, E-05), **PASS trong trang nhưng FAIL qua API 2** (E-02, E-09), **PARTIAL 2** (E-06, E-10), **GAP 2** (E-07, E-08). C-01 → C-05 và mục 8: GAP cả 6.

## 2. Lỗ hổng quyền khi gọi API trực tiếp

Server (`server/src/index.js`, `docs.js`) chỉ kiểm tra: đã đăng nhập, có header `X-PPVC: 1` (thiếu header → 403, đã thử), đường dẫn hợp lệ, kích thước ≤ 256 KB. Không kiểm tra vai trò, dự án, giá trị trường, hay ai được ghi `by`. Riêng xóa PDF (`DELETE /api/assets/:id`) có kiểm tra người tải lên.

| # | Engineer (hoặc người khác) gọi API | Trang có cấm không | Kết quả thật | Bằng chứng |
|---|---|---|---|---|
| H-1 | Kéo thẻ 0010 từ Send out về Firstcut (patch `stage:"firstcut"` + log `move`) | Cấm (E-09) | **Làm được** | PATCH 200, log PUT 200, `stage=firstcut`, `backs` +1 |
| H-2 | Sửa tên, mã đúc, Firstcut by, "Where it is stuck" của thẻ đang ở Firstcut | Cấm (E-02, `canIdent`) | **Làm được** | PATCH 200, `name="… (edited by eng)"`, `creator="Engineer Lan"` |
| H-3 | Đổi mã đúc thành mã đã có (0010 → `0005`) | Trang chặn trùng mã | **Làm được**, server không kiểm trùng | `castNo=0005` tồn tại song song với thẻ 0005 thật |
| H-4 | Tự đổi vai trò mình trong `projects/demo-a.members` sang `manager` | Cấm (`setRole` chỉ cho manager, không cho tự đổi) | **Làm được** | PATCH 200, `members.u_eng.role = "manager"`; đã đổi lại `engineer` |
| H-5 | Tạo thẻ mới (PUT `modules/eng-tmp-*`) | Chỉ manager | **Làm được** | PUT 200, kèm `stage:"cast"`, `rev:"7"` (giá trị không hợp lệ vẫn nhận) |
| H-6 | Xóa thẻ (DELETE `modules/eng-tmp-*`) | Chỉ manager | **Làm được**, log của thẻ bị xóa theo | DELETE 200, `exists=false`. Áp dụng y hệt cho mọi thẻ thật |
| H-7 | PUT đè cả thẻ → mất `stages`, `files`, `backs`… | Trang không bao giờ PUT thẻ có sẵn | **Làm được** | Sau PUT, thẻ chỉ còn `{projectId, castNo, name}` |
| H-8 | Ghi log giả danh: `who:"Manager Minh", by:"u_mgr", text:"Approved by manager"` | Trang tự điền `by = S.me` | **Làm được** | PUT 200, đọc lại thấy `by:"u_mgr"` |
| H-9 | Xóa log của người khác: engineer xóa entry `move` của designer trên 0012; designer xóa ghi chú "của manager" | Trang: chỉ người viết / manager xóa ghi chú; entry `move` chỉ mất khi Undo 8 giây | **Làm được** | DELETE 200, `exists=false` (đã PUT lại entry của 0012) |
| H-10 | Người **chưa có vai trò** (`u_new`) sửa thẻ | Cấm (chỉ xem) | **Làm được** | PATCH 200, `name="written by user with no role"` |
| H-11 | Đặt ngày thực tế ở tương lai (+30 ngày) | Trang chặn | **Làm được** | PATCH log 200, `at=2027-01-15` (đã đặt lại) |

Hệ quả cho engineer: lịch sử (Activity) không phải bằng chứng tin được. Ai cũng có thể xóa lần mình bị trả về, sửa ngày, hoặc ghi tên người khác. Với một PPVC lỗi phải quy trách nhiệm, đây là điểm yếu lớn nhất.

## 3. Truy vết một PPVC lỗi (thẻ 0012)

Kịch bản đã chạy: engineer trả về 2 lần (mỗi lần kèm vấn đề mở), designer sửa và gửi lại 2 lần, engineer duyệt.

Activity (đọc `modules/a-b1-l07-m04/log`, xếp theo `t`):

| Thứ tự | Loại | `who` (tự gõ) | `by` (tài khoản) | Nội dung |
|---|---|---|---|---|
| 1 | note (open) | Engineer Lan | u_eng | "Lintel rebar at door D2 missing…" — resolvedBy "BIM Huy" (chỉ tên, không có id) |
| 2 | move ↩ | Engineer Lan | u_eng | engcheck → updated |
| 3 | move | BIM Huy | u_bim | updated → engcheck |
| 4 | note (open) | Engineer Lan | u_eng | "Still missing chair…" — resolvedBy "Huy" |
| 5 | move ↩ | Engineer Lan | u_eng | engcheck → updated |
| 6 | move | BIM Huy | u_bim | updated → engcheck |
| 7 | move | Lan | u_eng | engcheck → sent0 |

"Who updated each step" (`stages`) sau cùng: `updated = {who:"Huy", by:"u_eng", back:true}`, `engcheck = {who:"BIM Huy", by:"u_bim"}`, `sent0 = {who:"Lan", by:"u_eng"}`; firstcut / checkvn: `by:null` (dữ liệu cũ).

Dựng lại được: trả về **2 lần** (`backs` = 2, khớp 2 entry `back:true`), ai trả về, khi nào, lý do (ghi chú mở ngay trước), ai gửi lại, ai duyệt cuối.

Không đủ để quy trách nhiệm vì:

1. **Tên tự gõ không thống nhất**: cùng một người xuất hiện là "Engineer Lan" / "Lan", "BIM Huy" / "Huy". Lọc "Mine" và CSV theo tên sẽ tách thành người khác nhau.
2. **`by` của bước bị trả về sai nghĩa**: `stages.updated.by = u_eng` (người trả về), còn `who = "Huy"` (người làm lại). Cùng một dòng nói hai người khác nhau.
3. **Tên điền cho bước không vào Activity**: `saveWho` chỉ patch `stages.<id>.who`, không ghi log, không đổi `by`. Lần 1 designer điền "BIM Huy", lần 2 điền "Huy" → tên lần 1 mất hẳn.
4. **`stages` chỉ giữ lần cuối**: mỗi lần đi qua một bước thì ghi đè. CSV xuất từ `stages` nên CSV cũng chỉ có lần cuối; muốn đủ phải mở Activity từng thẻ.
5. **`resolvedBy` chỉ là tên**, không có id tài khoản; không biết ai thật sự đóng vấn đề.
6. **Giao diện không hiện `by`**: Activity chỉ hiện `who` + avatar theo tên; muốn thấy id phải đọc DB.
7. **Log xóa / giả được qua API** (H-8, H-9) và thẻ dữ liệu cũ (trước khi có Activity) không có log, `by:null`.
8. Không ghi được **Rev / file PDF nào** engineer đã duyệt ở mỗi lần (log `move` có `rev` nhưng không gắn file).

Kết luận: đủ để biết **thứ tự sự việc và số lần trả về** khi không ai sửa log; **chưa đủ để quy trách nhiệm** chính thức.

## 4. Use case mới phát hiện

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| E-11 | Ghi NCR cho module đã đúc | Mở thẻ đã đúc, "Add NCR": mô tả lỗi, ảnh / PDF, mức độ, Rev đã đúc | NCR riêng, không đóng thẻ, có trạng thái (open / closed), gắn Rev + file đã duyệt + người duyệt bản đó | **Chưa có.** Chỉ ghi chú thường; không có trạng thái đúc (C-01) |
| E-12 | Từ NCR lan sang các con cùng loại chưa đúc | Từ NCR của 3BR-B, chọn các thẻ 3BR-B chưa đúc → đưa về Rev mới / HOLDING | Các thẻ chưa đúc bị giữ lại, thẻ đã đúc ghi "ảnh hưởng bởi NCR x" | **Chưa có** (không có loại module tách riêng, không sửa hàng loạt) |
| E-13 | Nhiều engineer cùng check: nhận việc | Engineer bấm "Take" trên thẻ ở "Sent to engineer check" | Thẻ ghi người đang check, người khác thấy, lọc "assigned to me" | **Chưa có.** Không có người được giao; hai engineer có thể check trùng; "Mine" không bắt được thẻ chờ mình |
| E-14 | Check lại bản Rev 1 / Rev 2 | Designer gửi Rev 2 cho engineer check | Có bước engineer check cho Rev 1/Rev 2, lưu người check từng Rev | **Chưa có.** Bước engineer check chỉ có ở Rev 0; `rev1/sent1/rev2` không có bước check, `rev2` đi thẳng `finish`; trả về từ Rev 2 về `rev1` đổi Rev về 1 |
| E-15 | Ai duyệt bản nào: gắn file PDF với lần duyệt | Khi kéo sang Send out, ghi lại file / Rev đang đính | Lần duyệt trỏ tới đúng file đã duyệt | **Chưa có.** Log `move` chỉ có `rev`, không có `fid` |
| E-16 | Gỡ HOLDING khi duyệt | Thẻ HOLDING "chờ engineer" được engineer duyệt / trả về | Gợi ý gỡ HOLDING hoặc tự gỡ khi lý do là "chờ check" | **Một phần.** Engineer gỡ tay được; chuyển bước không đụng HOLDING (0012 vẫn HOLDING sau khi Send out) |
| E-17 | Sửa ngày thực tế của lần chuyển do người khác ghi | Designer quên ghi ngày nhận lại, engineer biết ngày thật | Engineer (hoặc manager) sửa được, có ghi ai sửa | **Một phần.** Chỉ người chuyển hoặc manager sửa được; `atBy` có lưu nhưng không hiện |
| E-18 | Góp ý nhanh tự hết hạn | Engineer ghi "sửa nhỏ" loại "draft", tự xóa khi thẻ sang bước sau | Không vào lịch sử chính thức; lý do trả về vẫn bắt buộc vào Activity | **Chưa có** (mục 8) |
| E-19 | Trả về mà không ghi lý do | Engineer kéo về Updated không ghi chú | Trang buộc nhập lý do (hoặc hỏi) | **Chưa có.** Trả về được mà không có ghi chú; truy vết mất lý do |
| E-20 | Tin vào lịch sử khi có tranh chấp | Mở Activity của PPVC lỗi | Lịch sử không sửa / xóa được (trừ manager, có dấu vết) | **Chưa có.** Mọi người xóa / giả được qua API (H-8, H-9) |

## 5. Đề xuất (xếp theo ưu tiên)

| Ưu tiên | Đề xuất | Giải quyết |
|---|---|---|
| P0 | **Kiểm tra vai trò ở server** cho mọi PUT / PATCH / DELETE: đọc `projects/<pid>.members[req.user.id].role` (owner = manager); áp đúng `canMove`, `canWork`, `canIdent`, `isMgr`; chỉ manager sửa `members`, không ai tự đổi vai trò mình; chỉ manager tạo / xóa thẻ; chặn PUT đè thẻ có sẵn | H-1 → H-7, H-10, E-02, E-09, V-03 |
| P0 | **Server tự ghi `by` = `req.user.id`** (và `who` = tên tài khoản) cho thẻ và log; bỏ nhận `by` từ client. Log chỉ thêm: không ai PATCH / DELETE entry `move`, `hold`, `file`; ghi chú chỉ người viết xóa trong N phút, manager xóa thì để lại dấu "deleted by" | H-8, H-9, E-20 |
| P1 | **Kiểm tra giá trị ở server**: `stage` thuộc 9 bước, `rev` hợp lệ, `castNo` không trùng trong dự án, `at` không ở tương lai | H-3, H-5, H-11, C-01 |
| P1 | **Truy vết bằng tài khoản**: bước dùng tên tài khoản mặc định (chọn từ danh sách thành viên thay vì gõ tự do); `saveWho` ghi log "named step X: A → B"; `resolveNote` lưu `resolvedById`; sửa nghĩa `by` của bước bị trả về (để `null` hoặc tách `sentBackBy`); hiện id / tên tài khoản trong Activity | E-06, mục 3 |
| P1 | **Bắt buộc lý do khi trả về**: kéo lùi mở hộp ghi chú (mặc định "This is an issue to resolve") | E-19 |
| P2 | **Trạng thái đúc + NCR**: thêm `cast: {t, by, rev, fid}` (khóa kéo lùi khi đã đúc), loại log `ncr` có trạng thái, gắn Rev + file đã duyệt | C-01, C-02, C-04, E-08, E-11, E-15 |
| P2 | **Bước engineer check cho mọi Rev** (hoặc mô hình "vòng Rev" thay vì cột cố định), cho phép Rev 3+; lưu lịch sử từng Rev thay vì ghi đè `stages` | E-14, C-03, D-12 |
| P2 | **Nhận việc check**: trường `checker` (id), nút "Take", lọc "Assigned to me" | E-13 |
| P3 | **Ghi chú nháp nội bộ** (phương án 2 mục 8): loại `draft`, chỉ designer + engineer thấy, tự xóa khi chuyển bước; lý do trả về vẫn phải vào Activity chính thức | E-07, E-18, D-11 |
| P3 | Gợi ý gỡ HOLDING khi chuyển bước; cho engineer sửa ngày thực tế các lần chuyển ở bước mình phụ trách (có ghi ai sửa) | E-16, E-17 |
