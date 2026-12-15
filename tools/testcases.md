# PPVC board: test cases

Chạy thử: `npm run seed` rồi `npm run dev`, mở http://localhost:5173 và chọn người dùng thử (Doan Trong = chủ bảng, Quản lý Minh, Kỹ sư Lan, BIM Huy, Người mới). Các vòng test bên dưới chạy trên bản HTML cũ (harness test.html, đã bỏ).
Status: PASS / FAIL / BLOCKED / NOT RUN / NOTE (UX or a11y suggestion, not a bug). "R1→R2" shows a change between rounds.
Round 1: 2026-12-12. Round 2: 2026-12-12, after the developer's fixes (re-ran all fails, regression on every group, risks a–f).
Round 7: 2026-12-12, phone ⋯ menu, collapsed toolbar, section nav, new issue-view order (section 16).
Round 6: 2026-12-12, after the fifth fix round + CSV export and phone strips (section 15).
Round 5: 2026-12-12, after the fourth fix round + new features (section 14).
Round 4: 2026-12-12, after the third fix round (re-runs, risks k–n, regression, exploratory manager week in section 13).
Round 3: 2026-12-12, after the second fix round (re-ran fails, risks g–j, regression, deeper coverage in section 12).

Notes for re-runs:
- The browser pane does not fire `focus` events while the document is unfocused. Call `el.dispatchEvent(new FocusEvent('focus'))` after `el.focus()`, or the conflict base is never recorded. Real users re-focusing a field reset `base` (correct behaviour), so dispatch focus only once per "user focus".
- To test without the assets capability without editing files: `t=await (await fetch('/test.html')).text(); document.open(); document.write(t.replace("n==='assets'?assets:","")); document.close();`
- `form.requestSubmit()` ignores a disabled submit button, so it can start a second create; a real user cannot (implicit submission is blocked when the default button is disabled).

## 1. Roles and permissions

| ID | Steps | Expected | Status |
|---|---|---|---|
| R-01 | As u_test (owner) open the board | "Xem như" visible, role Quản lý, ＋ Tạo, Sửa dự án, Thêm dự án visible | PASS |
| R-02 | Owner: Xem như = Kỹ sư, then back | Preview banner, Kỹ sư rules; back restores Quản lý | PASS |
| R-03 | As u_eng, look at the board | Role Kỹ sư; no Tạo / Sửa dự án / Thêm dự án; firstcut cards not draggable | PASS (R2 regression PASS) |
| R-04 | u_eng drags checkvn → firstcut | Rejected | PASS (R2 PASS) |
| R-05 | u_eng drags checkvn → Updated | Moves | PASS (R2 PASS) |
| R-06 | u_eng opens a firstcut card | Perm note; HOLDING, issue, step names disabled; upload hidden; note form visible | PASS (R2 PASS) |
| R-07 | u_eng adds a note on a firstcut card | Saved | PASS |
| R-08 | u_eng opens an Updated card | Issue and checkvn step editable; name, cast no, firstcut step disabled | PASS (R2 PASS) |
| R-09 | As u_bim | No Tạo / Sửa dự án / Thêm dự án / Xóa thẻ; can edit name and cast no; can move | PASS (R2 PASS) |
| R-10 | As u_new | Banner, Xin tham gia, read-only card | PASS (R2 PASS) |
| R-11 | u_eng has a card open and the manager removes them | Fields disable live, banner and Xin tham gia update | PASS |
| R-12 | Same as R-11 with unsaved text in "Đang treo ở đâu" | User told the text was not saved | R1 FAIL → R2 PASS (20 s toast with the text and Sao chép) |
| R-13 | Same as R-12: the "Đã lưu" label (risk f) | Label does not claim the field is saved | R2 FAIL → R3 PASS (field reset to stored, label cleared). New in R3: a step name lost at the same moment gets its toast replaced by the issue toast (low) |
| R-14 | Role changed while dragging | Drop re-checks canMove | PASS (code: moveTo checks canMove) |

## 2. Board drag and drop

| ID | Steps | Expected | Status |
|---|---|---|---|
| D-01 | Drag checkvn → Updated | stage, step who, move log, toast with Hoàn tác | PASS (R2 PASS) |
| D-02 | Hoàn tác | Back to checkvn, log removed | PASS (R2 PASS) |
| D-03 | Drag back to firstcut | back=true, ↩ 1 pill, step who empty | PASS (R2 PASS) |
| D-04 | firstcut → Finish | Allowed, Rev unchanged (by design) | PASS (R2 PASS) |
| D-05 | Finish → Updated Rev 2 | Rev 2 | PASS (R2 PASS) |
| D-06 | Drag again within 700 ms | Not draggable while busy | PASS |
| D-07 | Drop on own column | No-op | PASS (code) |
| D-08 | Column and holding counts | Correct | PASS |
| D-09 | Board with 415 cards: render time | Under 50 ms | PASS (32 ms) |

## 3. Issue view fields, autosave, conflict

| ID | Steps | Expected | Status |
|---|---|---|---|
| F-01 | Type in "Đang treo ở đâu" | Chưa lưu…, then Đã lưu | PASS |
| F-02 | Remote save while I type | Notice, my field kept, conflict box on save | PASS |
| F-03 | Conflict shown, click ✕ | Stays open, toast | PASS (R2 PASS) |
| F-04 | Conflict: Lưu bản của tôi | Mine saved | PASS (R2 PASS) |
| F-05 | Conflict: Lấy bản mới | Field shows theirs | PASS (R2 PASS) |
| F-06 | Blur, remote change, re-focus, edit | No conflict | R1 FAIL → R2 PASS |
| F-07 | Autosave in flight, type one more char and blur | No conflict with my own save | R1 FAIL → R2 PASS |
| F-08 | Remote change, I type and press Escape before the autosave | Conflict box, card stays open | R1 FAIL → R2 PASS |
| F-09 | Cast no duplicate | Toast, reverted | PASS |
| F-10 | Cast no blank | Toast, reverted | PASS |
| F-11 | Cast no "a20b" / "A-7" | Saved upper-cased | PASS (R2 PASS) |
| F-12 | Cast no 00001 or 1 when 0001 exists | Duplicate | R1 FAIL → R2 PASS |
| F-13 | Step name: type, pause | Saved, focus and caret kept | R1 FAIL → R2 PASS |
| F-14 | pdfLink https / non-https | "Mở link" only for https | PASS (code) |
| F-15 | Card deleted remotely while open | Closes, toast | PASS |
| F-16 | Card deleted remotely while the conflict box is open and a note draft exists | Closes, 20 s toast with the unsaved text and Sao chép | R1 FAIL → R2 PASS (the Sao chép fallback toast works when the clipboard is refused) |
| F-17 | Risk (a): I save "A", then "AB"; a remote user sets "A"; I type "ABC" | Conflict (their edit happens to equal an old value of mine) | R2 FAIL → R3 PASS (conflict shown) |
| F-18 | Risk (b): I type in a step name; a remote user saves a different name for the same step | Conflict or at least no silent overwrite | FAIL (low: my value overwrites theirs; only the "vừa cập nhật" notice shows) |
| F-19 | Remote change to another step while I type in one | My input keeps value and focus, other step updates | PASS |
| F-20 | Risk (e): field 1 conflicts (box shown); I tab to field 2, which also conflicts; resolve the box; close | Both conflicts kept or the first is reported | R2 FAIL → R3 PASS (one section per field, close toast "Có 2 ô…", my text kept while remote keeps changing) |
| F-21 | Re-focus after a remote change (base resets) | Typing over a value I can see is not a conflict | PASS |

## 4. Activity

| ID | Steps | Expected | Status |
|---|---|---|---|
| A-01 | Empty or whitespace note | Nothing saved | PASS |
| A-02 | Note as an open issue | open flag, "1 mở", lastNote | PASS |
| A-03 | Ctrl+Enter three times quickly | One note | R1 FAIL → R2 PASS |
| A-04 | Double-click Lưu ghi chú | One note | PASS |
| A-05 | Resolve / reopen | Counts and labels | PASS |
| A-06 | Delete note, quick double click | Not confirmed | PASS |
| A-07 | Delete the note shown on the card | Card falls back to the newest remaining note | R1 FAIL → R2 PASS |
| A-08 | Move log content | from → to, Rev, back | PASS |
| A-09 | Edit the real date (past) | Log `at`, step time, stageSince, "ở bước này 7 ngày" | PASS (R2 PASS) |
| A-10 | Date beyond now (2030) | Rejected with toast, value restored | R1 FAIL → R2 PASS |
| A-11 | Clear the date | Restored | R1 FAIL → R2 PASS |
| A-12 | Date 3 minutes ahead (clock slack) | Accepted | PASS |
| A-13 | 35 items: "Xem thêm 5 mục cũ hơn" | 30 shown, then 35, link hidden; changing the tab resets to 30 | PASS |
| A-14 | Filter tabs use aria-pressed | aria-pressed true/false | PASS |
| A-15 | Lịch sử tab on a card that only has notes | Says there is no history | R3 PASS ("Chưa có lịch sử chuyển bước, HOLDING hay PDF.") |
| A-16 | Draft kept per card | Restored | PASS (code) |

## 5. HOLDING

| ID | Steps | Expected | Status |
|---|---|---|---|
| H-01 | Flag | Flag bar, card yellow and first, log, toast | PASS |
| H-02 | Double click | One toggle | PASS (R2 PASS) |
| H-03 | Unflag | Log "bỏ HOLDING sau …" | PASS (R2 PASS) |
| H-04 | Type the issue, click HOLDING right away | Reason = typed text; toast does not ask for the issue | R1 FAIL → R2 PASS |
| H-05 | Flag first, then type the issue | Reason filled in; toast asks for the issue, focus in the issue box | R1 FAIL → R2 PASS |
| H-06 | Risk (c): flag-then-type, then edit the issue again | Reason stays the first text | R3: frozen at first fill. See H-08 |
| H-07 | u_eng on a firstcut card | HOLDING disabled | PASS (R2 PASS) |

## 6. PDFs

| ID | Steps | Expected | Status |
|---|---|---|---|
| P-01 | Upload a mix of PDF and non-PDF | 2 attached, 2 skipped and listed | PASS |
| P-02 | Gỡ | Unlinked, Gắn lại in history | PASS (R2 PASS) |
| P-03 | Gắn lại | Re-attached | PASS (R2 PASS) |
| P-04 | Triple-click Gắn lại | One add log | R1 FAIL → R2 PASS |
| P-05 | Card deleted remotely while 3 PDFs upload | Upload stops, one clear message, status recovers | R2 FAIL → R3 PASS (only "Thẻ này vừa bị xóa", sync back to Đã đồng bộ, orphaned upload deleted, F3 not uploaded) |
| P-06 | No assets capability | Upload row hidden, existing files listed, link row available | R1 NOT RUN → R2 PASS |
| P-07 | #iUpload not a tab stop | tabindex -1 | R2 PASS |

## 7. Members and join

| ID | Steps | Expected | Status |
|---|---|---|---|
| M-01 | u_mgr opens Thành viên | Own row read-only | PASS (R2 PASS) |
| M-02 | Approve u_req | Role set | PASS (R2 PASS) |
| M-03 | Change u_bim's role | Saved | PASS (R2 PASS) |
| M-04 | Gỡ u_eng | Removed | PASS (R2 PASS) |
| M-05 | u_new: request, then Hủy yêu cầu | Pending, then cancelled with toast | PASS (R2 PASS) |
| M-06 | Non-managers see others' pending requests | Hidden | R3 PASS (hidden, including their own pending entry) |

## 8. Create cards and projects

| ID | Steps | Expected | Status |
|---|---|---|---|
| C-01 | ＋ Tạo opens with the next cast no and focus on Tên | Correct | PASS (R2 PASS) |
| C-02 | Empty / letters / 201 cards | Tạo disabled with a message | PASS (R2 PASS) |
| C-03 | Range preview | "0026 … 0030"; with existing codes, the real first and last new codes | R1 FAIL → R2 PASS |
| C-04 | All codes exist / "00001" | "Mã đúc … đã có", Tạo disabled | PASS |
| C-05 | Create 5 cards | Created, toast | PASS |
| C-06 | Create 200 cards (1001–1200) | 200 created in ~3 s, progress text, counts right | PASS |
| C-07 | New project selected after creating it | Selected | R1 FAIL → R2 PASS |
| C-08 | Risk (d): board while the new project's snapshot arrives | No misleading state | R3 PASS (shows "Đang tải…" / "Đang tải bảng…" until the project arrives) |
| C-09 | Blank project name | Not saved | PASS |
| C-10 | Edit project code | Upper-cased | PASS |
| C-11 | Delete project (30 cards, 122 log docs) | All gone, progress toasts | R3 PASS (40 cards + 120 logs in 5.8 s, beforeunload guard on while deleting and off after) |

## 9. Delete

| ID | Steps | Expected | Status |
|---|---|---|---|
| X-01 | Xóa thẻ, quick double click | Not confirmed | PASS (R2 PASS) |
| X-02 | Confirm after 600 ms | Deleted, closed, toast | PASS (R2 PASS) |
| X-03 | Non-manager | Hidden | PASS |
| X-04 | Focus after deleting the open card | Focus somewhere visible | R3 PASS (focus on ＋ Tạo) |

## 10. Layout

| ID | Steps | Expected | Status |
|---|---|---|---|
| L-01 | Dark desktop, long project name | Wraps | PASS |
| L-02 | Long card name, long issue | Wraps and clamps | PASS |
| L-03 | Long note | Wraps | PASS |
| L-04 | 375 px board and issue view | No horizontal scroll | PASS |
| L-05 | 375 px stage menu | Fits | PASS |
| L-06 | 375 px conflict box with a 300-char remote value (dark) | Readable, buttons wrap, quote scrolls | PASS |
| L-07 | 375 px activity: move with date picker, long open note (light) | Fits, no overflow | PASS |
| L-08 | Issue view outer box on mobile | Header (✕) always visible | NOTE (`.issue` has 150–230 px of hidden overflow; after a desktop→mobile viewport switch it was scrolled 156 px and the header went off-screen with no way to scroll back. Not reproduced without a resize) |

## 11. Keyboard and accessibility

| ID | Steps | Expected | Status |
|---|---|---|---|
| K-01 | Focus card, Enter or Space | Opens, focus on ✕ | PASS (R2 PASS) |
| K-02 | Stage menu: arrows, Home/End, wrap, Enter moves | Correct; focus back on the stage button | PASS (R2 PASS) |
| K-03 | Escape in the menu | Menu closes only | PASS |
| K-04 | Escape in the issue | Closes, focus back on the card | PASS (R2 PASS) |
| K-05 | Tab wrap at both ends | Wraps | PASS (R2 PASS) |
| K-06 | Enter on "＋ Tải PDF lên" | Opens the file picker | PASS |
| K-07 | Ctrl+Enter saves a note | Saved | PASS (R2 PASS) |
| K-08 | Create dialog focus | Tên field | PASS |
| K-09 | Console errors during both rounds | None | PASS |

## 12. Round 3 additions

| ID | Steps | Expected | Status |
|---|---|---|---|
| H-08 | Risk (g): flag HOLDING, type "Chờ tư", pause 1.2 s, finish "Chờ tư vấn trả lời thép góc C3" | Reason = the full sentence | R3 FAIL → R4 PASS (empty after the pause, full sentence after blur) |
| W-01 | Risk (h): update fails with `unavailable` (offline) | Retries once, toast "(unavailable)", Chưa lưu được, no hang | PASS |
| W-02 | Risk (h): update fails `invalid_argument` with S.canW not true | Read-only toast, "· chỉ xem", fields disabled, banner | PASS (harness patched with `can:async()=>undefined`) |
| W-03 | Risk (h): update fails with another error and the follow-up `get()` never settles | Error shown, later writes on the card still go through | R3 FAIL → R4 PASS (toast after ~5 s, the next edit saves, sync back to Đã đồng bộ) |
| W-04 | Risk (h): update fails `invalid_argument` with S.canW true, doc exists | Generic toast | PASS |
| T-01 | Risk (i): move a card while a project delete is running | Move toast with Hoàn tác stays usable | R4 partly fixed → R5 PASS (completion message goes to the sync label, the undo toast stays) |
| F-22 | Risk (j): focus "Lấy bản mới" for one field while the remote value of both fields changes 4 times | Focus stays on the same button, quotes update | PASS |
| F-23 | Resolve one of two conflicts | Focus moves to the next conflict's first button; resolving the last focuses the field | PASS |
| F-24 | Regression F-06/F-07/F-08 after the write() change | Same as R2 | PASS |
| K-10 | Teams without M365 (S.mcp null) | Form hidden, fallback text, Teams link, code = card name, Sao chép selects with toast, code follows a rename | PASS |
| K-11 | Stage menu: Home/End, arrow wrap both ways, Escape, click outside | Correct | PASS |
| K-12 | Stage menu: Tab / Shift+Tab on an item | Menu closes, focus moves to the element after / before the status button | R4 PASS (→ next button / ✕) |
| K-13 | Focus trap with 2 conflicts open | ✕ then cf1/cf0 buttons first; wraps | PASS |
| D-10 | Drop a card again while it is busy | Ignored, one move | PASS (silently ignored) |
| D-11 | Remote change during a drag | Render waits for dragend, then updates | PASS |
| S-01 | localStorage pid points at a deleted project, reload | Falls back to the first project | PASS (brief "Đang tải…") |
| S-02 | Project deleted remotely while one of its cards is open | Card stays until its module is deleted, then closes with toast, focus on ＋ Tạo | PASS |
| L-09 | Card with an 8-char cast no, hold flag, open pill, ↩, PDF count, avatar | Footer fits | R3 FAIL → R4 PASS (wraps to 2 lines, 44 px, nothing past the edge) |
| L-10 | 80-char name with no spaces, 500-char note | Name wraps, note one line with ellipsis | PASS |
| L-11 | Mobile 375 px: only `.i-body` scrolls | Header (✕) always visible | R3 FAIL → R4 PASS (`.issue` scrollHeight = clientHeight = 812; focusing #iUpload or forcing scrollTop leaves ✕ at 16 px) |
| L-12 | Mobile 375 px: multi-conflict box with a 300-char quote | Fits, no horizontal overflow | PASS |
| P-08 | Board with 374 cards: sync render, remote write burst (10 in 1 s), move | No jank | PASS (render 15–20 ms, one 73 ms long task) |
| C-12 | Create 200 + 150 cards | All created, preview right | PASS |
| X-05 | Delete project: beforeunload guard | On while deleting, off after | PASS |
| R-15 | Non-manager after a join request | Pending section hidden | PASS |
| G-01 | Full regression: notes (Ctrl+Enter, double click, resolve, delete fallback), PDFs (mixed upload, unlink, double re-attach), move + undo, date future/past, create preview, roles u_eng/u_bim/u_new/u_mgr, members | Same as before | PASS |
| G-02 | Console errors in round 3 | None | PASS |

## 13. Round 4 additions

| ID | Steps | Expected | Status |
|---|---|---|---|
| R-16 | R-13 follow-on: u_eng loses the role with a step name, the issue and a PDF link all unsaved | All three texts kept | PASS (#lost lists all 3, "Sao chép tất cả", stays after the card closes) |
| LT-01 | Risk (k): 9 lost texts on a 375 px phone with a card open | The stack does not hide controls, or is easy to move away | R4 FAIL → R5 PASS (one line, 44 px: "6 đoạn chưa lưu · Xem · Sao chép tất cả · Đóng"; Xem expands to 252 px, Thu gọn collapses) |
| LT-02 | Keyboard: reach "Sao chép tất cả" / "Đóng" while a card is open | Reachable | R4 FAIL → R5 PASS (Xem, Sao chép tất cả, Đóng and Hoàn tác are in the Tab cycle; focus goes back to ✕ after Hoàn tác) |
| LT-03 | Risk (l): 2-line card footer | Card height grows evenly | PASS |
| H-09 | Risk (m): flag, type the issue (no blur), Escape | Reason filled on close | PASS |
| H-10 | Flag, type, unflag without blur | Reason filled when the hold ends | PASS |
| H-11 | Reopen a held card without typing, close | Hold entries unchanged | PASS |
| X-06 | Risk (n): project delete where one card's log listing hangs | Stops at 7/10 with "Dừng ở…", project kept, beforeunload off; re-run finishes the remaining 3 with logs | PASS |
| X-07 | Delete one card while its log listing hangs | Stops after 8 s with a toast, card kept | R5 PASS ("Đang xóa…", disabled while it runs). NOTE: the failure toast says "thay đổi chưa được lưu"; "chưa xóa được thẻ" would be clearer |
| X-08 | Project delete progress | Shown in the sync label, no toasts during the run | PASS |
| E-01 | Exploratory: new project, 1 named + 39 batch cards, 16 drags to all columns, step names, note + send back + resolve + forward, 3 holds, 3 deletes, PDF with a long name, Xem như (engineer / none / designer), switching projects, light/dark, 375 px | Nothing broken | PASS (console clean apart from the browser's blocked beforeunload notice) |
| E-02 | Steps skipped by a direct drag (e.g. firstcut → engineer check) | Can record who did the skipped steps | R5 PASS (see SK-*) |
| E-03 | Card shows the latest note after it is resolved | Clear it is resolved | R5 PASS (✓ on resolve, removed on reopen, a new note resets it, the delete fallback keeps ✓) |
| E-04 | New project: member row of the creator | Sensible text | R5 PASS ("Tạo dự án") |
| E-05 | 37 cards, 21 unnamed in one column | Find a card quickly | R5 PASS (see FL-*, BN-*) |

## 14. Round 5: search and filter, batch naming, skipped steps

| ID | Steps | Expected | Status |
|---|---|---|---|
| FL-01 | Search "0012", "12", "b2-l05", "B2 L05 M01" | Partial, multi-word AND, case-insensitive | PASS |
| FL-02 | Vietnamese: "goc dong", "GÓC ĐÔNG", "duc", "Đức", "nguyen van", "uu tien", "ưu", "tho"/"thờ", NFD input, padded spaces | All match the accented names | PASS |
| FL-03 | No match | "Không có thẻ nào khớp bộ lọc · Xóa lọc", cells say "Không có thẻ khớp lọc" | PASS |
| FL-04 | Escape in the search box | Clears it (only when it has text) | PASS |
| FL-05 | "/" from body or a focused card | Focuses search | PASS |
| FL-06 | "/" in a textarea, in the issue view, in the create dialog, on the Xem như select | Not captured | PASS |
| FL-07 | Chip HOLDING, then a remote hold on another card | Count and result update live (3 → 4) | PASS |
| FL-08 | HOLDING + Có vấn đề mở (AND); search + chip | Intersection | PASS |
| FL-09 | Filter per project; restored after reload | demo-b clean, demo-a restored (q + chips) | PASS |
| FL-10 | Drag while filtered, including onto a column with no visible cards | Moves; n/total counts update | PASS |
| FL-11 | "Của tôi" for a user named in steps | Matches | PASS |
| FL-12 | Risk (p): "Của tôi" for an account with no name, after moving a card (stages.by is set) | Card shown, or a hint | R5 FAIL → R6 PASS (no-name account patched in memory: hint shown before any match; after a move and a note the cards match by user id) |
| FL-13 | Search speed, 224 cards | Under 50 ms per keystroke | PASS (30 ms) |
| FL-14 | 375 px dark: toolbar | Fits, chips wrap, no horizontal scroll | PASS. NOTE: on a phone the matching cards are often in columns off-screen, so the first screen shows empty "Không có thẻ khớp lọc" columns |
| FL-15 | Open a card under a HOLDING filter, unflag it, close | Focus lands on a visible card | PASS |
| BN-01 | 1 card | Plain Tên field, no pattern | PASS |
| BN-02 | Pattern "B3-L{i}-M{n}" for 25–30 | B3-L01-M0025 … B3-L06-M0030 | PASS |
| BN-03 | Pattern without placeholders | Same name on every card | PASS (by design) |
| BN-04 | Special characters, "{{n}}", "{I}" | Literal text, case-sensitive | PASS |
| BN-05 | Fewer lines than cards | Lines first, then the pattern | PASS |
| BN-06 | More lines than cards | "(thừa N dòng tên, sẽ bỏ qua)" | PASS |
| BN-07 | Blank and whitespace lines | Fall back to the pattern | PASS |
| BN-08 | 200 cards with "T-{n}-{i}" | All 200 named right, 7 s | PASS. R6: {i} is 3 digits when the range has more than 99 codes (X001 … X150) |
| BN-09 | Risk (o): range 20–30 where 20–24 already exist, paste 11 names meant for 20–30 | 0025 gets "n25" | R5 FAIL → R6 PASS (0025 = n25 … 0030 = n30; preview says "Dòng 1–5 thuộc mã đã có (0020–0024), sẽ bỏ qua") |
| BN-10 | Risk (o): create 101–110 with 10 pasted names, stopped at 6/10 by an error; re-run with the same range and list (as the error toast says) | 0107 = "Tên 107" | R5 FAIL → R6 PASS (0107–0110 = Tên 107–110) |
| SK-01 | Drag firstcut → engineer check | Checkvn and Updated show "(bỏ qua)" with name inputs | PASS |
| SK-02 | Fill a skipped step | {who, t = jump move time, by, skipped:true}; the row shows the date | PASS |
| SK-03 | Clear a skipped name | Who empty, row kept | PASS |
| SK-04 | Per role (Xem như): engineer and designer can fill; no-role disabled | Correct | PASS |
| SK-05 | Back-date the jump move to 01/12 | Skipped steps follow | R5 FAIL → R6 PASS (both skipped steps follow the first and second back-date) |
| LN-01 | Risk (r): resolve, reopen, new note, delete fallback | ✓ follows the state | PASS |
| KB-01 | Risk (q): Tab cycle with 2 conflicts, an undo toast, date inputs and step inputs | 33 stops, none hidden; wraps both ways; includes date inputs, cf buttons, Hoàn tác | PASS |
| KB-02 | Stage menu Tab / Escape under the document-level trap | Next button / back to the status button | PASS |
| KB-03 | Card Enter opens; Escape closes and returns focus | Correct | PASS |
| G-03 | Console in round 5 | No errors | PASS |

## 15. Round 6: CSV export, phone strips, designer on a phone

Source check: `fold` uses `/[̀-ͯ]/`, the BOM is the `'﻿'` escape, and a scan of ppvc-board.html for control, format, combining and zero-width characters found none.

| ID | Steps | Expected | Status |
|---|---|---|---|
| BN-11 | Re-run of a batch where only one code is left to create (range 20–26, only 0022 missing), with a pattern and a pasted list | 0022 gets its pattern / line-3 name | R6 FAIL → R7 PASS (0022 = "c"; a single typed code still uses the plain Tên field) |
| CSV-01 | Export, no filter | 24 rows + header, 28 columns in every row, BOM EF BB BF, CRLF only, every field quoted, filename PPVC_DEMO-A_YYYYMMDD.csv, type text/csv | PASS |
| CSV-02 | Vietnamese (Nguyễn Đức Ánh, Ổ đỡ “cong”, ở, ư), decoded with TextDecoder | Exact | PASS |
| CSV-03 | Special: = + - @ tab at start, quotes, comma, newline, pipe, semicolon | '=…, '+…, '-M02, '@admin, '	TAB; "" doubled; newline kept inside quotes; parse stays at 28 columns | PASS |
| CSV-04 | Filtered (search b2-l06) | Only the 4 matches, in stage then cast order | PASS |
| CSV-05 | Empty result (filter matches nothing) | Header only | R7 PASS (Xuất CSV disabled when nothing matches; "Xóa lọc" becomes a primary button) |
| CSV-06 | Save rejected: user_declined / quota_exceeded / no code | Toast, button re-enabled; code shown except for declined | PASS |
| CSV-07 | Double click | One save (button disabled while saving) | PASS |
| CSV-08 | `use('downloads')` returns null | Button hidden, toolbar otherwise normal | PASS |
| ST-01 | 375 px dark, HOLDING filter | Non-matching columns 40 px strips with vertical name and n/total; board scrolls to the first match | PASS |
| ST-02 | Drag onto a strip cell and onto a strip header | Accepted; the strip widens and the source column becomes a strip | PASS |
| ST-03 | Resize 375 → desktop while filtered | Full 272 px columns, vertical names hidden, "Không có thẻ khớp lọc" shown | PASS |
| ST-04 | Keyboard on strips | Strips have no focus stops; cards keep their order | PASS |
| PH-01 | BIM Designer on a phone: search, open, rename, step name, note, PDF, move, close | All work; focus goes back to the card and the board scrolls to it | PASS |
| PH-02 | Phone: vertical space | The board gets a usable share of the screen | NOTE (board starts at y=439 and gets 369 of 812 px; header, project strip, title row, Sửa dự án and the 142 px toolbar take the rest) |
| PH-03 | Phone: Chi tiết (name, cast no, creator) in the issue view | Near the top | NOTE (1142 px down, below the activity list and Teams) |
| PH-04 | Page scroll on phone and desktop | None | R6 FAIL → R7 PASS (margin 0, no page scroll at 375, 768, 820, 1280) |
| G-04 | Regression: 2 conflicts + close block, own in-flight write, double Ctrl+Enter, hold reason, mixed upload, move + undo, future date, Tab cycle (29 stops, wraps), delete card + focus | Same as before | PASS |
| G-05 | Console in round 6 | No errors | PASS |

## 16. Round 7: ⋯ menu, collapsed toolbar, section nav, tablets, desktop order

| ID | Steps | Expected | Status |
|---|---|---|---|
| PM-01 | 375 px owner: ⋯ menu | "Thành viên · 1 chờ duyệt", "Sửa dự án"; title-row buttons hidden; board 546 px tall starting at y=258 | PASS |
| PM-02 | Xem như engineer / designer / none | Only "Thành viên" | PASS |
| PM-03 | u_new (no role) | "Thành viên", "Xin tham gia" | PASS |
| PM-04 | Keyboard: opens on the first item; ArrowDown wraps; Home/End; Escape closes and returns to ⋯ with aria-expanded false; Tab closes to ⋯; click outside closes | Correct | PASS |
| PM-05 | Menu inside the viewport | 99–359 of 375 px | PASS |
| PM-06 | Open "Sửa dự án" or "Thành viên" from ⋯, then close the dialog | Focus back on ⋯ | FAIL (low a11y: the menu item that opened the dialog is gone, so focus is lost: a hidden input in the closed dialog, or body) |
| PM-07 | Risk (u): role granted while the menu is open | Items refresh | FAIL (low: "Xin tham gia" stays until reopened; clicking it just opens Thành viên, which is harmless) |
| TB-01 | 375 px: one row (search + Lọc n); Lọc expands the chips and Xuất CSV (32 → 108 px), aria-expanded | Correct | PASS |
| TB-02 | Badge counts the active chips (0 → 1 → 2, highlighted), survives collapsing and reload; Xóa lọc resets it to 0 | Correct | PASS. NOTE: the badge counts chips only, not an active search; the result line covers it |
| TB-03 | "/" on a phone (hardware keyboard) | Focuses search | PASS |
| TB-04 | Tab order in the toolbar | search → Lọc → Xóa lọc | PASS |
| NV-01 | 375 px dark: section nav under the header, fixed while the body scrolls (top 56 px) | Correct | PASS |
| NV-02 | Chi tiết / File / Hoạt động | Body scrolls (never the page); focus on the section heading | PASS |
| NV-03 | Phone issue-view order | Title, status, Chi tiết, steps, issue, files, activity, Teams | PASS |
| NV-04 | Press Tab after jumping to a section (focus on a tabindex=-1 heading) | Next control in that section | FAIL (low a11y: goes back to ✕. The document-level Tab handler starts at the first item whenever the focused element isn't in its list. Same after clicking plain text in the card, which focuses #issue) |
| NV-05 | Nav buttons in the Tab cycle | After ✕ | PASS |
| TW-01 | 768 px and 820 px: board, toolbar, title row | Desktop toolbar and title buttons, no ⋯, no horizontal scroll, board 740 / 892 px | PASS |
| TW-02 | Risk (t): 768/820 px issue view | Details reachable | NOTE (one column, no section nav, Chi tiết 879 px down below activity and Teams, further down as activity grows) |
| DK-01 | 1280×800: board, toolbar (one row 32 px), title row, two-column issue view (645 + 360 px) | Unchanged apart from the intended items | PASS (numeric checks; pane screenshots timed out) |
| DK-02 | Risk (s): desktop Tab order | Close to visual order | NOTE (status row → right column: cast, name, creator, 8 step names, Xóa thẻ → left column: issue, PDF, activity, Teams. The destructive "Xóa thẻ" is reached before the issue box; Tab no longer follows reading order) |
| G-06 | Regression at 1280: 2-field conflict blocks close, double Ctrl+Enter, upload, move + undo, hold, close focus, filter + CSV, members | Same as before | PASS |
| G-07 | Console in round 7 | No errors | PASS |
