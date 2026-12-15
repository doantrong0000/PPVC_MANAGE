/* the PPVC workflow, in order; rev = the revision a module carries while in that column (null: keep the current one); cat = status colour */
export const STAGES = [
  { id: 'firstcut', name: 'Tạo firstcut', rev: '0', cat: 'grey' },
  { id: 'checkvn', name: 'Đã check ở VN', rev: '0', cat: 'blue' },
  { id: 'updated', name: 'Updated', rev: '0', cat: 'blue' },
  { id: 'engcheck', name: 'Sent to engineer check', rev: '0', cat: 'blue' },
  { id: 'sent0', name: 'Send out', rev: '0', cat: 'blue' },
  { id: 'rev1', name: 'Updated Rev 1', rev: '1', cat: 'purple' },
  { id: 'sent1', name: 'Sent out Rev 1', rev: '1', cat: 'purple' },
  { id: 'rev2', name: 'Updated Rev 2', rev: '2', cat: 'purple' },
  { id: 'finish', name: 'Finish', rev: null, cat: 'green' },
];
export const SIDX = {};
STAGES.forEach((s, i) => { SIDX[s.id] = i; });

export const DAY = 864e5, SAVE_DELAY = 800, BUSY_MS = 700, ARM_MS = 600, MAX_BATCH = 200, CHECK_MS = 4000;

/* per-project roles, kept in projects/<id>.members[<user id>] = {role, name, want, t, by, byName} */
export const ROLES = {
  manager: { name: 'Quản lý', cat: 'blue', desc: 'Tạo, xóa thẻ, kéo mọi cột, sửa dự án và phân quyền thành viên.' },
  engineer: { name: 'Kỹ sư', cat: 'green', desc: 'Kéo và cập nhật thẻ (HOLDING, vấn đề, PDF, người cập nhật) từ cột “Đã check ở VN” trở đi.' },
  designer: { name: 'BIM Designer', cat: 'purple', desc: 'Sửa nội dung thẻ và kéo thẻ qua các cột. Không tạo, xóa thẻ hay sửa dự án.' },
};
export const ROLE_ORDER = ['manager', 'engineer', 'designer'];
export const ENG_FROM = SIDX.checkvn;

/* text fields of the open card: [label, autosave while typing] */
export const FIELD = {
  issue: ['Đang treo ở đâu', true],
  name: ['Tên', true],
  creator: ['Người tạo firstcut', true],
  pdfLink: ['Link PDF', true],
  castNo: ['Mã đúc', false],
};
