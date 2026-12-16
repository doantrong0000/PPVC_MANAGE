/* the PPVC workflow, in order; rev = the revision a module carries while in that column (null: keep the current one); cat = status colour */
export const STAGES = [
  { id: 'firstcut', name: 'Firstcut', rev: '0', cat: 'grey' },
  { id: 'checkvn', name: 'Checked in VN', rev: '0', cat: 'blue' },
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
  manager: { name: 'Manager', cat: 'blue', desc: 'Creates and deletes cards, moves cards in any column, edits the project and assigns member roles.' },
  engineer: { name: 'Engineer', cat: 'green', desc: 'Moves and updates cards (HOLDING, issue, PDFs, who updated) from “Checked in VN” onward.' },
  designer: { name: 'BIM Designer', cat: 'purple', desc: 'Edits cards and moves them between columns. Cannot create or delete cards or edit the project.' },
  viewer: { name: 'Viewer', cat: 'grey', desc: 'Sees every card, its steps and history, and can export CSV. Cannot change anything.' },
};
export const ROLE_ORDER = ['manager', 'engineer', 'designer', 'viewer'];
export const ENG_FROM = SIDX.checkvn;

/* text fields of the open card: [label, autosave while typing] */
export const FIELD = {
  issue: ['Where it is stuck', true],
  name: ['Name', true],
  creator: ['Firstcut by', true],
  pdfLink: ['PDF link', true],
  castNo: ['Cast no.', false],
};
