# Chạy thử — vai trò BIM Designer

- Người chạy: agent đóng vai **BIM Huy** (`u_bim`, role `designer` trong `demo-a`, `demo-b`).
- Môi trường: server thử `http://localhost:3101`, nhánh `feat/react-node`, ngày 16/12/2026.
- Dữ liệu đã sửa: chỉ các thẻ `demo-a` mã đúc 0013 → 0024 (khối B2). Không đụng thẻ khác, không đụng dự án.
- Cách kiểm:
  - **API**: gọi thẳng `/api/doc`, `/api/list`, `/api/assets` bằng script Node, tái hiện **đúng** các patch của `moveTo`, `undoMove`, `setHold`, `addNote`, `resolveNote`, `uploadFiles`, `saveWho`, `saveField` trong `client/src/store.js` (cùng khóa, cùng giá trị). Đăng nhập bằng `/auth/dev-login` với `u_bim`, `u_eng`, `u_mgr`, `u_new`.
  - **Đọc code**: quy tắc chỉ nằm trong giao diện (quyền, lọc "Mine", xung đột, hộp "unsaved texts") đọc trong `client/src/store.js`, `client/src/components/*.jsx`, `server/src/*.js`.

## 1. Kết quả D-01 → D-13

| ID | Kết quả | Cách kiểm | Ghi chú, bằng chứng ngắn |
|---|---|---|---|
| D-01 | PARTIAL | Đọc code + API (chạy lại `isMine` trên dữ liệu thật) | `isMine` (store.js:122-125) khớp theo tên hoặc id ở `creator`, `createdBy`, `lastNote`, `stages.*`. Thiếu: (1) **thẻ bị trả về rơi khỏi "Mine" của người làm bước đó**: khi engineer trả về, `stages.updated` bị ghi đè thành `{who:'', by:'u_eng', back:true}` (store.js:232). Thử trên 0013: trước đó bước Updated là "Eng B"; sau khi trả về, "Mine" của Eng B không còn 0013 (`eng b => …0011,0014,0015,…` — thiếu 0013). Đúng lúc cần thấy việc nhất thì mất. (2) Không tính HOLDING mình gắn (`holdBy`) và ô "Where it is stuck" mình sửa: 0016 do BIM Huy gắn HOLDING không nằm trong "Mine". (3) Khớp nhầm: điền tên người khác ở bước bị nhảy qua thì `by` là id của mình (store.js:337), 0014 thành "Mine" của BIM Huy dù tên bước là "Engineer Lan". |
| D-02 | PASS | API (thẻ 0019) | PATCH `name`, `creator` → 200. Upload `test.pdf` → 200, gắn vào `files` + log `type:file` → Activity có dòng "attached a file". File giả (`hello`, đuôi .pdf) → 415 `The file is not a PDF.` **Lệch dữ liệu**: đổi "Firstcut by" thành "BIM Huy" nhưng `stages.firstcut.who` vẫn là "Eng B" (hai chỗ lưu tên người firstcut, xem D-14). |
| D-03 | PASS | API (0020) | Patch `stage:'checkvn'`, `stages.checkvn={who:'BIM Huy',t,by:'u_bim'}`, Rev 0, log `move` → 200/200. Undo 8 giây: `toast(…, {label:'Undo'})`, `ms` mặc định 8000 khi có action (store.js:238, 671). |
| D-04 | PASS | API (0020) + đọc code | Undo: thẻ về `firstcut`, `stageSince` khôi phục đúng, log của lần chuyển bị xóa (logs 1 → 0). Chuyển tiếp lần nữa rồi undo lần cũ → bị chặn "moved again" đúng như `undoMove` (store.js:244). Ghi chú: undo xóa hẳn dòng log, không còn dấu vết đã chuyển nhầm (đúng thiết kế). |
| D-05 | PARTIAL | API (0013) | Đạt: `backs` = 1 rồi 2 (↩ n), `open` = 1, designer đọc log thấy `move(back)` + ghi chú lý do. Thiếu: (1) Chip "Sent back" = `countOn(m.backs) > 0` (store.js:120) nghĩa là **đã từng** bị trả về, không bao giờ tắt; thẻ đã sửa xong, đã qua Finish vẫn nằm trong lọc. Designer không lọc được "đang chờ mình sửa". (2) Trả về không bắt buộc lý do: kéo về là xong, ghi chú "issue" là tùy chọn. (3) Tên người làm vòng trước bị xóa khỏi bước Updated (xem D-01, D-15). |
| D-06 | PASS | API (0013) | Designer ghi chú "Fixed…", `resolveNote` → log `open:false, resolvedAt, resolvedBy:'BIM Huy'`, thẻ `open` 1 → 0, chuyển sang `engcheck` → 200. Lưu ý: designer tự đóng được vấn đề engineer mở, engineer không phải xác nhận (D-19). |
| D-07 | PASS | API (0016) + đọc code | `hold:true, holdBy:'BIM Huy'`, log `hold` có `reason` = nội dung "Where it is stuck". Lên đầu cột: `cardCmp` xếp `hold` trước (util.js `cardCmp`). Màu vàng: class `hold` (Board.jsx:83). |
| D-08 | PASS | API (0014) + đọc code | Chuyển Updated → Send out, rồi tạo `stages.engcheck={who, t: stages.sent0.t, skipped:true}` như `saveWho` (store.js:333-337): ngày bước bị nhảy = ngày lần chuyển (`t==sent0.t true`). Giao diện hiện "(skipped)" và ô nhập tên (IssueView.jsx:137-144). |
| D-09 | PARTIAL | Đọc code + API | Giao diện: `saveField` so `base` lúc bắt đầu gõ với giá trị đang lưu, khác thì hiện hộp "Keep mine / Take theirs" (store.js:314, IssueView.jsx:53-63) → đúng khi bản của người kia **đã về** trước lúc mình lưu. Nhưng server không có kiểm tra phiên bản (`docs.update` gộp thẳng, docs.js:59-67): gửi đồng thời hai PATCH `issue` (designer, manager) → cả hai 200, giữ bản sau ("MGR: …"), không ai được hỏi. Cửa sổ hở = thời gian chờ SSE + 800 ms tự lưu. Ô tên người làm từng bước (`saveWho`) **không có** kiểm tra xung đột (D-21). |
| D-10 | PARTIAL | Đọc code | Ô văn bản và tên bước: lần tự lưu kế tiếp thấy mất quyền → `lostToast` → hộp "n unsaved texts" có Copy (store.js:299-301, 328-330; Toasts.jsx). Thiếu: **bản nháp ghi chú** không vào hộp này; nếu bị gỡ hẳn vai trò thì ô ghi chú bị ẩn (`{can.note && (` IssueView.jsx:275), chữ vẫn nằm trong `S.drafts` (bộ nhớ trang) nhưng không thấy, không sao chép được; tải lại trang là mất (chỉ có cảnh báo `beforeunload`). |
| D-11 | GAP | Đọc code + API | Đúng như tài liệu: mọi ghi chú vào log. Thêm bằng chứng rủi ro: xóa ghi chú là **xóa hẳn** (`logDelete`), không để dấu vết; giao diện chỉ cho tác giả/manager xóa (IssueView.jsx:225) nhưng server cho phép: `u_bim` DELETE ghi chú của `u_eng` trên 0018 → 200, ghi chú biến mất, `lastNote` của thẻ vẫn trỏ vào ghi chú đã xóa. |
| D-12 | GAP | API (0015) | Đúng như tài liệu, và tệ hơn ghi chép: đưa 0015 tới Finish (Rev 2), kéo về Rev 2 để "sửa Rev 3" → vẫn Rev 2, bị tính là **trả về** (`backs` +1). Kéo về "Updated Rev 1" rồi Finish → **Rev giảm 2 → 1** (log `finish->rev1 r2>1`, `rev1->finish r1>1`). Mốc Finish cũ bị ghi đè tên/ngày. Không có trường đã đúc; server nhận mọi trường lạ (`castStatus` → 200) nhưng giao diện không hiển thị. |
| D-13 | GAP | Đọc code | Không có chọn nhiều thẻ (Board.jsx chỉ có kéo một thẻ). Tìm được cùng loại bằng ô tìm kiếm vì loại nằm trong tên (`3BR-B` khớp `name`), nhưng phải mở từng thẻ để sửa. |

**Tổng: 6 PASS, 4 PARTIAL, 3 GAP, 0 FAIL** trong D-01 → D-13 (không mục nào tài liệu ghi "Có" mà hỏng hoàn toàn; 4 mục "Có" thực tế chỉ đạt một phần). Các FAIL thật nằm ở tình huống mới (D-17, D-20, D-21, D-24) và ở server.

### Góc nhìn designer cho C-01 → C-05

| ID | Kết quả | Cách kiểm | Ghi chú |
|---|---|---|---|
| C-01 | GAP | Đọc code + API | Không có trạng thái/ngày đúc. Designer không biết con nào "đã đóng băng". Finish chỉ nghĩa là bản vẽ xong. |
| C-02 | GAP | Đọc code | Lỗi sau đúc chỉ ghi được như ghi chú thường; ghi chú có `stage` + `rev` của lúc viết, không phải Rev đã dùng để đúc. |
| C-03 | GAP | API (0015) | Như D-12: đưa con chưa đúc sang Rev mới là không được vì Rev tối đa 2 và còn giảm khi kéo về Rev 1. |
| C-04 | GAP | API | Designer kéo lùi được mọi thẻ, kể cả ở Finish (`canMove` designer → luôn true, store.js:54). Server cũng không chặn. |
| C-05 | GAP | Đọc code | Tầng/block chỉ nằm trong tên. Designer không lọc được "tầng L06 khối B2 đã đúc chưa" trước khi sửa bản vẽ loại đó. |

### Mục 8 — trao đổi nội bộ (góc nhìn designer)

- Hiện tại designer có ba cách "không lưu": (a) không ghi gì; (b) ghi chú rồi tự xóa (xóa hẳn, không dấu vết — nguy hiểm cho truy vết); (c) Teams. Cách (b) là lỗ hổng: ghi chú chính thức cũng xóa được như vậy, và qua API thì xóa được cả ghi chú người khác.
- Đề xuất cho designer: phương án 1 + 2 của mục 8 kết hợp: **nháp riêng lưu theo tài khoản** (không mất khi tải lại) và **luồng designer–engineer trên thẻ**, có nút "Đưa vào Activity" để chốt kết luận. Bắt buộc vào Activity: lý do trả về, quyết định đổi thiết kế, đổi Rev, đánh dấu đã sửa.

## 2. Use case mới phát hiện

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| D-14 | Sửa tên người làm firstcut | Mở thẻ, đổi "Firstcut by" ở Details | Một nguồn duy nhất: Details, "Who updated each step" và CSV khớp nhau | **Lỗi dữ liệu.** Hai trường riêng: `creator` và `stages.firstcut.who`. Thử 0019: `creator`="BIM Huy", bước Firstcut vẫn "Eng B"; CSV xuất cả hai cột "Firstcut by" và "Firstcut – by" khác nhau |
| D-15 | Thẻ bị trả về nhiều lần: biết vòng nào ai sửa, lý do gì | Engineer trả về 2 lần (0013) | Thẻ có danh sách vòng: vòng n, ai trả, lý do (ghi chú), ai sửa, ngày | **Một phần.** Chỉ có `backs` đếm số; bước Updated chỉ giữ vòng mới nhất (`who:''` mỗi lần trả về), người sửa vòng trước chỉ còn trong History; lý do và lần trả về không gắn với nhau |
| D-16 | Lọc thẻ "đang chờ mình sửa" | Bật lọc | Chỉ thẻ đang ở bước bị trả về (`stages[stage].back === true`) mà mình làm vòng trước | **Chưa có.** "Sent back" là đã từng bị trả về, không bao giờ tắt |
| D-17 | Tự đổi thiết kế sau Finish | Kéo thẻ Finish về Rev 2 / Rev 1 để ra bản mới | Rev tăng (Rev 3…), không tính là "bị trả về" | **Lỗi.** Bị đếm ↩ như engineer trả về; kéo về Rev 1 làm Rev **giảm** từ 2 xuống 1 (API, 0015) |
| D-18 | Designer bỏ qua engineer check | Designer kéo thẳng Updated → Send out / Finish | Bước cần engineer duyệt chỉ engineer (hoặc manager) được chuyển tới | **Chưa có.** `canMove` cho designer mọi cột; API: `rev1 → finish` bởi BIM Huy → 200 |
| D-19 | Đóng vấn đề do engineer mở | Designer bấm "Mark resolved" | Designer đánh dấu "đã sửa", engineer xác nhận mới đóng | **Một phần.** Ai có vai trò đều đóng được (IssueView.jsx:221-223); không có bước xác nhận |
| D-20 | Designer và engineer cùng kéo một thẻ | Cùng lúc: designer kéo 0018 sang Updated, engineer kéo sang Sent to engineer check | Người sau bị báo "thẻ vừa đổi", không ghi | **Lỗi.** Cả hai 200; thẻ ở `engcheck` nhưng `stages.updated` cũng có tên + ngày; History có hai dòng cùng xuất phát `checkvn->engcheck` và `checkvn->updated` (mâu thuẫn) |
| D-21 | Hai người cùng sửa tên người làm một bước | Designer và manager cùng gõ ô tên ở bước Checked in VN (0017) | Hỏi giữ bản nào như D-09 | **Lỗi.** Ghi đè im lặng, bản sau thắng (`saveWho` không có `base`) |
| D-22 | Thay bản vẽ PDF bằng bản mới | Đính PDF bản sửa cho vòng 2 / Rev mới | Biết PDF nào là bản hiện hành, mỗi PDF thuộc Rev / vòng nào | **Chưa có.** `files` cộng dồn, mục file không có `rev`; chỉ dòng log có `stage` + `rev` |
| D-23 | Nháp ghi chú an toàn | Gõ ghi chú dài, tải lại trang / mất vai trò | Nháp còn, hoặc vào hộp "unsaved texts" | **Một phần.** Nháp chỉ nằm trong bộ nhớ trang; mất vai trò thì ô ghi chú bị ẩn, nháp không lấy ra được |
| D-24 | Xóa ghi chú | Designer xóa ghi chú | Chỉ tác giả/manager; để lại dấu "đã xóa bởi X" | **Lỗi (server).** Server cho designer xóa ghi chú của engineer (API → 200); xóa là xóa hẳn; `lastNote` của thẻ trỏ vào ghi chú không còn |
| D-25 | Sửa một loại module khi một số con đã đúc | Tìm mọi 3BR-B, xem con nào đã đúc theo Rev nào, đưa con chưa đúc sang Rev mới | Lọc theo loại + trạng thái đúc, thao tác hàng loạt chỉ trên con chưa đúc | **Chưa có.** Loại chỉ tìm được bằng chữ trong tên; không có trạng thái đúc, không có thao tác hàng loạt |
| D-26 | Người chưa có vai trò ghi dữ liệu | `u_new` (không có vai trò) PATCH tên 0021; engineer kéo thẻ Firstcut 0021 | Bị chặn | **Lỗi (server, đã biết ở mục 9).** Cả hai → 200; đã khôi phục 0021 sau khi thử |

## 3. Đề xuất (theo ưu tiên)

**P0 — trước khi dùng thật**

1. **Server kiểm tra vai trò** cho mọi ghi (`PUT/PATCH/DELETE /api/doc`, `/api/assets`): áp đúng `canMove`, `canWork`, `canIdent`, `canNote`, `isMgr` ở server; người chưa có vai trò chỉ đọc; log chỉ được thêm (PUT mới), sửa giới hạn ở `open/resolvedAt/at`, xóa chỉ tác giả hoặc manager. Sửa D-24, D-26, mục 9.
2. **Kiểm tra phiên bản khi ghi** (optimistic concurrency): PATCH kèm điều kiện, ví dụ `If-Match: updatedAt` hoặc `expect: { stage, stageSince }` cho chuyển bước, `expect: { issue: <base> }` cho ô văn bản; sai thì trả 409 và giao diện hiện hộp chọn bản. Sửa D-09 (race), D-20, D-21.
3. **Rev là số tăng dần, không giảm**: tách "Rev" khỏi cột (`rev` chỉ tăng qua thao tác "New revision"); bỏ giới hạn Rev 2; phân biệt `backs` (engineer trả về) với `revisions` (đổi thiết kế). Sửa D-17, một phần D-12/C-03.

**P1 — cần cho giai đoạn đã đúc và vòng trả về**

4. **Trạng thái đúc** trên thẻ: `cast: { at, by, rev, confirmedBy }`; thẻ đã đúc khóa kéo lùi/sửa bản vẽ, chỉ ghi được "lỗi sau đúc" (`ncr`) gắn Rev đã đúc. Sửa C-01, C-02, C-04, D-12.
5. **Lịch sử vòng trả về** `rounds: [{ n, backBy, backAt, reasonNoteId, fixedBy, fixedAt }]`; bắt buộc ghi lý do khi trả về; "Mark resolved" của designer → "Fixed, waiting for engineer", engineer mới đóng. Sửa D-05, D-15, D-19.
6. **"Mine" và lọc "Waiting on me"** dựa trên tài khoản: người làm từng bước lưu `by` = tài khoản của người được ghi tên (chọn từ thành viên dự án, không gõ tự do); "Mine" tính cả các vòng trước, `holdBy`, người sửa "Where it is stuck"; chip mới "Waiting on me" = bước hiện tại `back:true` và mình làm vòng trước. Gộp `creator` với `stages.firstcut.who`. Sửa D-01, D-14, D-16.

**P2 — tiện ích cho designer**

7. **Kênh nội bộ** (mục 8): nháp riêng lưu theo tài khoản (server hoặc localStorage theo thẻ) + luồng designer–engineer tự xóa khi thẻ sang bước sau hoặc sau N ngày, có nút "Đưa vào Activity". Xóa ghi chú chính thức thành xóa mềm (để dấu "deleted by"). Nháp ghi chú khi mất quyền đưa vào hộp "unsaved texts". Sửa D-11, D-23.
8. **Trường loại / block / tầng tách riêng** (`type`, `block`, `level`, tách từ tên khi tạo) + **chọn nhiều thẻ**: đổi tên, thêm ghi chú, đưa sang Rev mới, chỉ áp cho thẻ chưa đúc. Sửa D-13, D-25, C-05.
9. **Quyền chuyển bước theo vai trò** (cần chốt với dự án): chỉ engineer/manager chuyển vào "Send out", "Sent out Rev 1", "Finish". Sửa D-18.
10. **PDF gắn Rev/vòng**, đánh dấu bản hiện hành, bản cũ "superseded". Sửa D-22.

## 4. Dữ liệu thử để lại trên server 3101

0013 (trả về 2 lần, 1 vấn đề mở), 0014 (ở Send out, bước Sent to engineer check skipped có tên), 0015 (đi hết rồi kéo lùi, đang Finish Rev 1, ↩ 2), 0016 (HOLDING), 0017 (ô "Where it is stuck" = bản manager), 0018 (ở Sent to engineer check, lịch sử mâu thuẫn do chuyển song song), 0019 (đổi tên, "Firstcut by", có 1 PDF), 0020 (đã undo, về Firstcut), 0021 (đã khôi phục như cũ). 0022–0024 không đổi.
