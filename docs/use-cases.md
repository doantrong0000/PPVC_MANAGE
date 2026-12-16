# Use case — Bảng theo dõi PPVC

Tài liệu liệt kê mọi tình huống sử dụng bảng PPVC theo từng vai trò, gồm cả giai đoạn sau khi một số module đã đúc. Mỗi use case ghi **hiện trạng** của bản đang có (nhánh `feat/react-node`):

- **Có**: làm được đúng như mô tả.
- **Một phần**: làm được nhưng thiếu hoặc vướng (ghi rõ).
- **Chưa có**: chưa làm được, cần bổ sung.

Giao diện dùng tiếng Anh nên tên nút, cột viết đúng như trên màn hình.

Kết quả chạy thử của từng vai trò nằm trong `docs/use-cases/test-*.md`, tổng hợp ở mục 10; lộ trình đề xuất ở mục 11.

## 1. Vai trò

| Vai trò | Ai | Hiện có trong hệ thống |
|---|---|---|
| Board owner | Người quản trị bảng (email trong `OWNER_EMAILS`) | Có. Luôn là Manager ở mọi dự án, có "View as" để thử vai trò khác |
| Manager | Quản lý dự án, người điều phối | Có (role `manager`) |
| Viewer manager | Quản lý cấp trên, chủ đầu tư, nhà máy đúc: chỉ xem, không sửa | Có (role `viewer`, từ P0). Người chưa có vai trò không còn thấy thẻ |
| BIM Designer | Người dựng model, ra bản vẽ | Có (role `designer`) |
| Engineer | Kỹ sư kiểm tra, duyệt kết cấu | Có (role `engineer`) |
| Người mới | Mới đăng nhập, chưa được phân quyền | Có (role `pending` sau khi xin tham gia) |

Quy tắc quyền (kiểm tra trong trang và **ở server** từ P0, `server/src/rules.js`):

- Manager: tạo/xóa thẻ, kéo mọi cột, sửa/xóa dự án, phân quyền.
- Designer: sửa nội dung thẻ, kéo thẻ qua mọi cột; không tạo/xóa thẻ, không sửa dự án.
- Engineer: kéo và cập nhật thẻ khi thẻ đã ở "Checked in VN" trở đi; không kéo về "Firstcut"; ghi chú được ở mọi bước.
- Mọi người có vai trò (trừ Viewer): ghi chú ở mục Activity.
- Viewer: xem mọi thẻ, bước, lịch sử, xuất CSV; không sửa gì.

## 2. Quy trình và dữ liệu hiện có

Chín bước: Firstcut → Checked in VN → Updated → Sent to engineer check → Send out → Updated Rev 1 → Sent out Rev 1 → Updated Rev 2 → Finish.

Mỗi thẻ lưu: mã đúc (cast no.), tên (thường chứa block–tầng–module, ví dụ `B1-L05-M01`), bước hiện tại, Rev, người làm từng bước kèm ngày, HOLDING và lý do, "Where it is stuck", PDF, link, số lần bị trả về, vấn đề mở. Mỗi lần chuyển bước, HOLDING, PDF, ghi chú đều ghi vào Activity (chỉ thêm, không ghi đè).

**Chưa có trong dữ liệu:** trạng thái đã đúc / ngày đúc thực tế, ngày đúc dự kiến, thứ tự đúc, tầng / block tách riêng (chỉ nằm trong tên), lỗi phát hiện sau khi đúc, Rev 3 trở lên, ghi chú nội bộ không lưu lịch sử, vai trò chỉ xem.

## 3. Use case — BIM Designer

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| D-01 | Xem việc của mình | Bật lọc "Mine" | Chỉ còn thẻ mình tạo, mình ghi tên ở một bước, hoặc mình viết ghi chú mới nhất | Một phần: thẻ bị trả về rơi khỏi "Mine" của người làm vòng trước (tên bước bị xóa khi trả về); không tính HOLDING mình gắn |
| D-02 | Cập nhật firstcut | Mở thẻ ở cột Firstcut, sửa tên, ghi "Firstcut by", đính PDF | Lưu tự động, Activity ghi PDF | Có |
| D-03 | Chuyển thẻ sang Checked in VN | Kéo thẻ hoặc bấm "→ Checked in VN" | Thẻ sang cột mới, bước ghi tên + ngày, có "Undo" 8 giây | Có |
| D-04 | Chuyển nhầm và hoàn tác | Bấm "Undo" ngay sau khi chuyển | Thẻ về bước cũ, lần chuyển đó bị xóa khỏi Activity | Có |
| D-05 | Nhận thẻ bị engineer trả về | Thẻ quay về "Updated", tên bước để trống | Thấy số lần bị trả về (↩ n), lọc "Sent back", đọc lý do trong Activity | Một phần: "Sent back" là đã từng bị trả về, không bao giờ tắt; trả về không bắt buộc lý do |
| D-06 | Sửa theo comment và gửi lại | Sửa, ghi chú "đã sửa gì", "Mark resolved" vấn đề, chuyển sang "Sent to engineer check" | Vấn đề đóng, thẻ hết dấu "open" | Có |
| D-07 | Gắn HOLDING khi bị treo | Bấm "Flag HOLDING", ghi "Where it is stuck" | Thẻ vàng, lên đầu cột, Activity ghi lý do | Có |
| D-08 | Điền tên cho bước bị nhảy qua | Thẻ đi thẳng từ Updated sang Send out; điền tên ở bước bị bỏ qua | Bước bị bỏ qua có tên và ngày theo lần chuyển | Có |
| D-09 | Hai người cùng sửa một ô | Designer và manager cùng gõ "Where it is stuck" | Người lưu sau được hỏi giữ bản nào | Một phần: chỉ khi bản kia đã về tới trang; server không kiểm phiên bản; tên người ở từng bước bị ghi đè im lặng |
| D-10 | Mất quyền khi đang gõ | Manager đổi vai trò designer khi đang gõ | Chữ đang gõ không mất: hiện ở hộp "unsaved texts" để sao chép | Một phần: ô văn bản và tên bước có; bản nháp ghi chú thì không, tải lại trang là mất |
| D-11 | Trao đổi nội bộ với engineer, không muốn lưu lịch sử | Muốn ghi nháp / hỏi nhanh engineer mà không vào Activity | Có chỗ ghi nháp riêng hoặc ghi chú nội bộ chỉ designer + engineer thấy, có thể xóa hẳn | **Chưa có.** Mọi ghi chú vào Activity; chỉ người viết hoặc manager xóa được; bản nháp ghi chú chỉ nằm trong trình duyệt đang mở |
| D-12 | Sửa bản vẽ sau khi một số con đã đúc | Một loại module (ví dụ 3BR-B) cần sửa, vài con đã đúc | Biết con nào đã đúc (không sửa được nữa), con nào chưa đúc thì đưa về Rev mới | **Chưa có.** Không có trạng thái đã đúc; không có Rev 3+; thẻ ở Finish kéo về được nhưng mất mốc |
| D-13 | Sửa hàng loạt cùng loại | Đổi tên / ghi chú cho mọi module 3BR-B | Chọn nhiều thẻ, sửa một lần | **Chưa có** (phải mở từng thẻ) |

## 4. Use case — Engineer

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| E-01 | Xem thẻ chờ mình check | Xem cột "Sent to engineer check" | Thấy thẻ, số ngày chờ, HOLDING lên đầu | Có |
| E-02 | Không đụng thẻ ở Firstcut | Mở thẻ ở Firstcut | Chỉ xem và ghi chú; không kéo, không sửa | Có trong trang. **Qua API thì sửa được** (server không chặn) |
| E-03 | Duyệt và gửi đi | Kéo sang "Send out" | Bước ghi tên engineer + ngày | Có |
| E-04 | Trả về designer kèm lỗi | Ghi chú, tích "This is an issue to resolve", kéo về "Updated" | Thẻ đỏ ↩, vấn đề mở, designer thấy | Có |
| E-05 | Ghi ngày gửi/trả thực tế khi ghi muộn | Trong Activity, sửa "Actual date sent / returned" | Ngày bước và "in this step" chỉnh theo | Có |
| E-06 | Kiểm tra ai làm từng bước của một PPVC lỗi | Mở thẻ, xem "Who updated each step" và Activity → History | Thấy tên + ngày từng bước, mọi lần chuyển / trả về | Một phần: tên tự gõ không thống nhất; mỗi bước chỉ giữ lần đi qua cuối; lịch sử xóa / giả được qua API |
| E-07 | Góp ý nhanh cho designer không lưu lại | Muốn nhắn sửa nhỏ, không thành "vấn đề", không vào lịch sử | Kênh nội bộ không lưu hoặc tự xóa | **Chưa có** (xem D-11) |
| E-08 | Phát hiện lỗi sau khi module đã đúc | Ghi lỗi (NCR) cho con đã đúc, chỉ ra bản vẽ Rev nào gây lỗi | Thẻ có mục lỗi sau đúc, truy được Rev và người làm | **Chưa có** |
| E-09 | Kéo về Firstcut | Thử kéo thẻ về Firstcut | Bị chặn, có thông báo | Có trong trang. **Qua API thì kéo được** |
| E-10 | Tìm trao đổi trên Teams về thẻ | Mở "Search Microsoft Teams" | Kết quả tin nhắn | Một phần: cần bật `TEAMS_SEARCH` và quyền Azure; mặc định chỉ có nút mở Teams và sao chép từ khóa |

## 5. Use case — Manager

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| M-01 | Tạo dự án | "Add project" | Người tạo thành Manager của dự án | Có |
| M-02 | Tạo thẻ hàng loạt theo mã đúc | "＋ Create", khoảng mã 0001–0040, mẫu tên `B1-L05-M{i}` hoặc dán danh sách | Tạo đủ, bỏ qua mã đã có | Một phần: đúng trong trang (tối đa 200 thẻ/lần); server nhận mã trùng; mẫu tên không có biến block / tầng |
| M-03 | Phân quyền, duyệt người xin vào | "Members" → Approve / đổi vai trò / Remove | Người được duyệt làm được theo vai trò | Có trong trang. **Lỗi server:** ai đăng nhập cũng sửa được `members` (tự phong manager, hạ manager khác) |
| M-04 | Xem tổng quan tiến độ | Xem bảng 9 cột, thanh màu ở danh sách dự án | Biết bao nhiêu thẻ ở mỗi bước, bao nhiêu HOLDING | Có |
| M-05 | Lọc việc tồn | Lọc HOLDING / Open issues / Sent back, tìm theo mã | Danh sách đúng | Có |
| M-06 | Xuất báo cáo | "Export CSV" | File có người + ngày từng bước | Có |
| M-07 | Truy vết một PPVC lỗi: ai làm, bước nào, khi nào | Mở thẻ → Who updated each step, Activity → History; hoặc CSV | Đủ tên, ngày, số lần trả về, ghi chú | Một phần: 22/24 thẻ mẫu không gắn tên với tài khoản; không xuất được Activity (xem E-06) |
| M-08 | Xem thứ tự đúc | Xem module xếp theo thứ tự đúc dự kiến | Danh sách theo thứ tự, con nào trước con nào | **Chưa có.** Thẻ trong cột xếp theo HOLDING rồi mã đúc |
| M-09 | Đã đúc tới tầng nào | Xem theo block / tầng: bao nhiêu con đã đúc | Bảng tầng × trạng thái, "đã đúc tới L07" | **Chưa có.** Không có trạng thái đúc, tầng chỉ nằm trong tên |
| M-10 | Thời gian đúc dự kiến, trễ hạn | Đặt ngày đúc dự kiến, xem con nào bản vẽ chưa xong mà sắp tới ngày đúc | Cảnh báo trễ, lọc "sắp đúc" | **Chưa có** |
| M-11 | Xem như vai trò khác | "View as" Engineer / Designer | Thấy đúng như vai trò đó | Có (chỉ Board owner) |
| M-12 | Xóa thẻ, xóa dự án | "Delete PPVC card", "Delete project" | Xóa cả lịch sử và PDF | Có trong trang. Xóa dự án qua API để lại thẻ mồ côi; không có thùng rác |
| M-13 | Sau khi đúc: khóa thẻ | Module đã đúc thì không cho sửa bản vẽ / kéo lùi | Thẻ đã đúc chỉ xem | **Chưa có** |

## 6. Use case — Viewer manager (chỉ xem)

| ID | Use case | Các bước | Kết quả mong đợi | Hiện trạng |
|---|---|---|---|---|
| V-01 | Được thêm vào dự án với quyền chỉ xem | Manager chọn vai trò "Viewer" cho người này | Có vai trò rõ ràng, không bị mời "Request to join" | **Chưa có** vai trò Viewer |
| V-02 | Xem bảng, mở thẻ, xem lịch sử | Mở thẻ, Activity, Who updated each step | Xem được đầy đủ | Có (người chưa có vai trò xem được) |
| V-03 | Không sửa được gì | Thử kéo, gõ, ghi chú | Mọi ô khóa | **Lỗi:** khóa trong trang, nhưng qua API người chỉ xem sửa thẻ, ghi chú, tự phong manager, xóa thẻ, tạo dự án được |
| V-04 | Xuất CSV để báo cáo | "Export CSV" | Có file | Có |
| V-05 | Xem tiến độ đúc theo tầng, ngày đúc dự kiến | Như M-08 → M-10 | | **Chưa có** |

## 7. Sau khi đã đúc một số module

| ID | Tình huống | Mong đợi | Hiện trạng |
|---|---|---|---|
| C-01 | Ghi nhận module đã đúc | Bước / trạng thái "Cast" với ngày đúc thực tế, người xác nhận | **Chưa có** (Finish là bước cuối) |
| C-02 | Lỗi phát hiện sau khi đúc | Ghi lỗi sau đúc, gắn với Rev đã dùng, ai làm bản vẽ, ai check | **Chưa có** (chỉ ghi chú thường) |
| C-03 | Sửa thiết kế khi một phần đã đúc | Các con chưa đúc cùng loại sang Rev mới; con đã đúc giữ nguyên, ghi "đúc theo Rev x" | **Chưa có** |
| C-04 | Không được kéo lùi thẻ đã đúc | Bị chặn | **Chưa có** |
| C-05 | Báo cáo đúc theo tầng | Tầng nào xong, tầng nào đang đúc | **Chưa có** |

## 8. Trao đổi nội bộ không muốn lưu lại

Nhu cầu: designer và engineer đôi khi trao đổi sửa nhỏ, hỏi đáp nhanh, không muốn thành lịch sử chính thức (Activity hiện chỉ thêm, không sửa).

Các cách có thể làm (cần chốt):

1. **Ghi chú nháp riêng của mỗi người:** chỉ người viết thấy, không vào Activity.
2. **Kênh nội bộ designer–engineer trên thẻ:** chỉ hai vai trò này thấy, tự xóa khi thẻ sang bước tiếp hoặc sau N ngày; Viewer và manager không thấy.
3. **Giữ trao đổi ở Teams:** bảng chỉ lưu kết luận. Hiện có nút mở Teams và sao chép từ khóa.

Lưu ý: nếu PPVC lỗi sau này, phần trao đổi không lưu sẽ không truy vết được. Nên quy định rõ cái gì bắt buộc vào Activity (lý do trả về, quyết định sửa).

## 9. Vấn đề chung

- ~~**Server chưa kiểm tra vai trò**~~ — đã sửa ở P0: server kiểm quyền mọi lệnh đọc / ghi, tự ghi người thực hiện, lịch sử chỉ thêm, chặn ghi đè đồng thời.
- **Tên người làm là chữ tự gõ:** truy vết phụ thuộc người gõ đúng tên; nên gắn với tài khoản.
- **Rev tối đa là 2.**

## 10. Kết quả chạy thử (3 agent: Designer, Engineer, Manager kiêm Viewer)

Chạy trên một server thử riêng có dữ liệu mẫu, qua API và đọc code. Chi tiết, bằng chứng từng mục: [test-designer.md](use-cases/test-designer.md), [test-engineer.md](use-cases/test-engineer.md), [test-manager.md](use-cases/test-manager.md). Các cột "Hiện trạng" ở trên đã cập nhật theo kết quả này.

| Vai trò | Làm được | Một phần | Lỗi | Chưa có |
|---|---|---|---|---|
| Designer (D-01 → D-13) | 6 | 4 | 0 | 3 |
| Engineer (E-01 → E-10) | 4 (+2 chỉ đúng trong trang) | 2 | 2 (qua API) | 2 |
| Manager, Viewer, sau đúc (M, V, C) | 7 | 2 | 3 | 11 |

**Phát hiện nghiêm trọng nhất (cả 3 agent cùng thấy):** server không kiểm vai trò. Qua API, người chưa có vai trò hoặc engineer tự phong mình làm manager, hạ quyền manager khác, kéo thẻ về Firstcut, sửa thẻ ở Firstcut, tạo / xóa thẻ, xóa ghi chú của người khác, ghi lịch sử giả danh người khác (`by` do trang gửi lên), đặt ngày thực tế ở tương lai. Xóa dự án qua API để lại thẻ mồ côi; server nhận mã đúc trùng; ai đăng nhập cũng đọc được mọi dự án.

**Lỗi quy trình phát hiện thêm:**

- Kéo thẻ Finish về Rev 1 làm **Rev giảm** từ 2 xuống 1; tự đổi thiết kế sau Finish bị đếm là "bị trả về" (D-17).
- Hai người cùng kéo một thẻ: cả hai được ghi, lịch sử mâu thuẫn (D-20).
- "Firstcut by" và tên ở bước Firstcut là hai chỗ lưu riêng, lệch nhau (D-14).
- Engineer check chỉ có ở Rev 0; Rev 1 / Rev 2 không có bước check (E-14).
- Chuyển bước không đụng HOLDING: thẻ đã duyệt vẫn HOLDING "chờ engineer" (E-16).
- Tên mẫu `demo-b` (`A-L00-M01`) không đúng quy ước, 3 thẻ trùng tên: không dựa được vào tên để báo cáo theo tầng.

### Use case mới phát hiện

Đầy đủ bước và hiện trạng trong từng file kết quả.

| ID | Use case | Hiện trạng |
|---|---|---|
| D-14 | Sửa "Firstcut by" khớp với bước Firstcut | Lỗi dữ liệu |
| D-15 | Thẻ bị trả về nhiều lần: vòng nào ai trả, lý do, ai sửa | Một phần |
| D-16 | Lọc "đang chờ mình sửa" | Chưa có |
| D-17 | Đổi thiết kế sau Finish (Rev 3…) | Lỗi |
| D-18 | Designer bỏ qua engineer check | Chưa có chặn |
| D-19 | Designer đóng vấn đề engineer mở, cần engineer xác nhận | Một phần |
| D-20 | Hai người cùng kéo một thẻ | Lỗi |
| D-21 | Hai người cùng sửa tên người làm một bước | Lỗi |
| D-22 | PDF thuộc Rev / vòng nào, bản nào hiện hành | Chưa có |
| D-23 | Nháp ghi chú an toàn khi tải lại / mất quyền | Một phần |
| D-24 | Xóa ghi chú để lại dấu, chỉ tác giả / manager | Lỗi (server) |
| D-25 | Sửa một loại module khi một số con đã đúc | Chưa có |
| D-26 | Người chưa có vai trò ghi dữ liệu | Lỗi (server) |
| E-11 | Ghi NCR (lỗi sau đúc) cho module đã đúc | Chưa có |
| E-12 | Từ NCR lan sang các con cùng loại chưa đúc | Chưa có |
| E-13 | Nhiều engineer: nhận việc, "assigned to me" | Chưa có |
| E-14 | Engineer check lại Rev 1 / Rev 2 | Chưa có |
| E-15 | Lần duyệt gắn với đúng file PDF đã duyệt | Chưa có |
| E-16 | Gỡ HOLDING khi duyệt / trả về | Một phần |
| E-17 | Sửa ngày thực tế của lần chuyển người khác ghi | Một phần |
| E-18 | Góp ý nhanh tự hết hạn | Chưa có |
| E-19 | Bắt buộc lý do khi trả về | Chưa có |
| E-20 | Lịch sử không sửa / xóa được khi có tranh chấp | Chưa có |
| M-14 | Báo cáo tuần | Chưa có |
| M-15 | Tổng quan nhiều dự án | Một phần |
| M-16 | Chuyển giao người (nghỉ việc, đổi người) | Chưa có |
| M-17 | Audit: ai đổi gì, khi nào | Chưa có |
| M-18 | Tạo thẻ hàng loạt nhiều block / tầng | Một phần |
| M-19 | Lọc theo tầng / block / loại / người | Một phần |
| M-20 | Cảnh báo thẻ kẹt quá N ngày | Chưa có |
| M-21 | Thùng rác: khôi phục thẻ / dự án xóa nhầm | Chưa có |
| M-22 | Chặn mã đúc trùng, tên trùng ở server | Một phần |
| M-23 | Xuất hồ sơ truy vết một PPVC | Chưa có |
| V-06 | Viewer chỉ thấy dự án được mời | Chưa có |
| V-07 | Viewer không bị mời "Request to join" | Chưa có |
| V-08 | Link chỉ xem cho người ngoài (nhà máy đúc) | Chưa có |
| V-09 | Viewer nhận báo cáo định kỳ | Chưa có |

### Quản lý cần xem gì, suy ra được tới đâu

| Cần xem | Bây giờ |
|---|---|
| Số module mỗi bước, số HOLDING | Có |
| Tiến độ bản vẽ theo block × tầng | Một phần: chỉ khi tên đúng `B<n>-L<nn>-M<nn>`, chưa có màn hình |
| Thứ tự đúc, con nào đúc tiếp | Không |
| Đã đúc tới tầng nào | Không |
| Ngày đúc dự kiến, con sắp đúc mà bản vẽ chưa xong | Không |
| Con đã đúc theo Rev nào | Không |
| PPVC lỗi: ai làm từng giai đoạn, mỗi lần trả về | Một phần (tên tự gõ, mỗi bước chỉ giữ lần cuối) |
| Việc tồn theo người, báo cáo tuần | Không (chỉ "Mine" cho chính mình) |

## 11. Lộ trình đề xuất (gộp từ 3 agent)

**P0 — trước khi dùng thật** (đã làm: 1–4 và vai trò Viewer ở mục 5; kiểm tra tự động trong `server/test/permissions.test.mjs`)

1. Server kiểm vai trò cho mọi lệnh ghi, theo đúng bảng quyền của trang: chỉ manager sửa `members`, tạo / xóa thẻ, sửa dự án; người dùng chỉ tự ghi mình là `pending`; chặn PUT đè thẻ có sẵn; chỉ thành viên mới đọc được dự án.
2. Server tự ghi `by` từ tài khoản đang đăng nhập; Activity chỉ thêm, không sửa / xóa lần chuyển bước; xóa ghi chú chỉ tác giả / manager và để lại dấu.
3. Mỗi lệnh ghi kèm phiên bản hoặc bước hiện tại; lệch thì server trả 409, trang hỏi giữ bản nào (chặn hai người cùng kéo một thẻ).
4. Xóa dự án ở server xóa luôn thẻ; chặn mã đúc trùng ở server.

**P1 — theo nhu cầu quản lý và sau khi đúc**

5. Vai trò **Viewer**: không banner, không "Request to join", server chỉ cho đọc.
6. Dữ liệu đúc trên thẻ: block, tầng, vị trí, loại module, thứ tự đúc, ngày đúc dự kiến; mục "đã đúc" (ngày, người xác nhận, Rev đã đúc). Thẻ đã đúc bị khóa, có **NCR** (lỗi sau đúc) gắn Rev đã đúc.
7. Màn hình **Casting**: lưới tầng × module, "đã đúc tới L07", danh sách sắp đúc, cảnh báo bản vẽ chưa xong mà sắp tới ngày đúc.
8. Rev là số chỉ tăng (bỏ giới hạn Rev 2), tách "đổi thiết kế" khỏi "bị trả về"; mỗi Rev có bước engineer check.
9. Truy vết bằng tài khoản: chọn người từ danh sách thành viên, ghi Activity khi điền tên cho bước, lưu từng vòng trả về (ai trả, lý do bắt buộc, ai sửa).
10. Tạo thẻ hàng loạt theo block / tầng; lọc theo tầng / block / loại / người.

**P2 — trao đổi nội bộ và báo cáo**

11. Nháp ghi chú lưu theo tài khoản; luồng trao đổi designer–engineer trên thẻ, không vào Activity, có nút "đưa vào Activity" để chốt kết luận (mục 8).
12. Nhận việc cho engineer ("assigned to me"), cảnh báo thẻ kẹt quá N ngày, báo cáo tuần, xuất hồ sơ truy vết một PPVC, nhật ký audit, thùng rác.
