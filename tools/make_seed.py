"""Generate demo seed documents for the PPVC board (projects + modules), workflow v2:
firstcut -> checkvn -> updated -> engcheck -> sent0 -> rev1 -> sent1 -> rev2 -> finish."""
import json, os
from datetime import datetime, timedelta, timezone

OUT = os.path.join(os.path.dirname(os.path.abspath(__file__)), "seed")
os.makedirs(OUT, exist_ok=True)
for f in os.listdir(OUT):
    os.remove(os.path.join(OUT, f))

TZ = timezone(timedelta(hours=8))
NOW = datetime(2026, 12, 12, 9, 30, tzinfo=TZ)
ms = lambda d: int(d.timestamp() * 1000)

ORDER = ["firstcut", "checkvn", "updated", "engcheck", "sent0", "rev1", "sent1", "rev2", "finish"]
REV = {"firstcut": "0", "checkvn": "0", "updated": "0", "engcheck": "0", "sent0": "0",
       "rev1": "1", "sent1": "1", "rev2": "2"}
WHO = {"firstcut": "Eng A", "checkvn": "Checker VN", "updated": "Eng B", "engcheck": "Eng B", "sent0": "Eng A",
       "rev1": "Eng B", "sent1": "Eng A", "rev2": "Eng B", "finish": "Eng A"}

def build(pid, cast, name, stage, *, days_ago, skip=(), hold=False, issue="", pdf_link="", creator="Eng A"):
    path = [s for s in ORDER[: ORDER.index(stage) + 1] if s not in skip]
    end = NOW - timedelta(days=days_ago, hours=2)
    times = [end - timedelta(hours=40 * (len(path) - 1 - i)) for i in range(len(path))]
    stages = {}
    for i, s in enumerate(path):
        stages[s] = {"who": creator if s == "firstcut" else WHO[s], "t": ms(times[i]), "by": None}
    rev = "0"
    for s in path:
        if s in REV:
            rev = REV[s]
    return {
        "projectId": pid, "castNo": cast, "name": name, "creator": creator,
        "stage": stage, "rev": rev, "stages": stages,
        "hold": hold, "holdSince": ms(end + timedelta(hours=1)) if hold else None,
        "holdBy": WHO[stage] if hold else "", "issue": issue, "pdfLink": pdf_link, "files": {},
        "stageSince": ms(times[-1]), "createdAt": ms(times[0]), "createdBy": None,
        "updatedAt": ms(times[-1]), "updatedBy": None, "demo": True,
    }

projects = {
    "demo-a": {"name": "Sample Apartments", "code": "DEMO-A", "order": 1, "demo": True,
               "createdAt": ms(NOW - timedelta(days=40))},
    "demo-b": {"name": "Sample Dormitory", "code": "DEMO-B", "order": 2, "demo": True,
               "createdAt": ms(NOW - timedelta(days=12))},
}

A, B = "demo-a", "demo-b"
# (doc id, cast no, name, stage, days ago, extra)
plan_a = [
    ("a-b1-l05-m01", "0001", "B1-L05-M01 · 2BR-A", "finish", 2, {"skip": ("rev2",)}),
    ("a-b1-l05-m02", "0002", "B1-L05-M02 · 2BR-B", "finish", 1, {}),
    ("a-b1-l05-m03", "0003", "B1-L05-M03 · 3BR-A", "rev2", 1, {}),
    ("a-b1-l05-m04", "0004", "B1-L05-M04 · 3BR-B (corner)", "rev2", 4, {"hold": True,
        "issue": "Engineer asked for more ties in the corner column; waiting to confirm the anchorage length. The markup is in the Rev 2 folder.",
        "pdf_link": "\\\\server\\sample-project\\ppvc\\0004\\0004_Rev2_markup.pdf"}),
    ("a-b1-l06-m01", "0005", "B1-L06-M01 · 2BR-A", "sent1", 1, {}),
    ("a-b1-l06-m02", "0006", "B1-L06-M02 · 2BR-B", "sent1", 3, {}),
    ("a-b1-l06-m03", "0007", "B1-L06-M03 · 3BR-A", "rev1", 2, {}),
    ("a-b1-l06-m04", "0008", "B1-L06-M04 · 3BR-B", "rev1", 6, {"hold": True,
        "issue": "Stuck with architecture: the bedroom 2 window opening size is not confirmed yet."}),
    ("a-b1-l07-m01", "0009", "B1-L07-M01 · 2BR-A", "sent0", 1, {}),
    ("a-b1-l07-m02", "0010", "B1-L07-M02 · 2BR-B", "sent0", 2, {}),
    ("a-b1-l07-m03", "0011", "B1-L07-M03 · 3BR-A", "engcheck", 1, {}),
    ("a-b1-l07-m04", "0012", "B1-L07-M04 · 3BR-B", "engcheck", 5, {"hold": True,
        "issue": "Sent for engineer check 5 days ago, no reply yet."}),
    ("a-b2-l05-m01", "0013", "B2-L05-M01 · 2BR-A", "updated", 1, {}),
    ("a-b2-l05-m02", "0014", "B2-L05-M02 · 2BR-B", "updated", 2, {}),
    ("a-b2-l05-m03", "0015", "B2-L05-M03 · 3BR-A", "updated", 0, {}),
    ("a-b2-l05-m04", "0016", "B2-L05-M04 · 3BR-B", "checkvn", 1, {}),
    ("a-b2-l06-m01", "0017", "B2-L06-M01 · 2BR-A", "checkvn", 0, {}),
    ("a-b2-l06-m02", "0018", "B2-L06-M02 · 2BR-B", "checkvn", 2, {}),
    ("a-b2-l06-m03", "0019", "B2-L06-M03 · 3BR-A", "firstcut", 1, {"creator": "Eng B"}),
    ("a-b2-l06-m04", "0020", "B2-L06-M04 · 3BR-B", "firstcut", 1, {"creator": "Eng B"}),
    ("a-b2-l07-m01", "0021", "B2-L07-M01 · 2BR-A", "firstcut", 0, {"creator": "Eng B"}),
    ("a-b2-l07-m02", "0022", "B2-L07-M02 · 2BR-B", "firstcut", 0, {}),
    ("a-b2-l07-m03", "0023", "B2-L07-M03 · 3BR-A", "firstcut", 0, {}),
    ("a-b2-l07-m04", "0024", "B2-L07-M04 · 3BR-B", "firstcut", 0, {}),
]
plan_b = []
stages_b = ["sent0", "sent0", "engcheck", "engcheck", "updated", "updated", "checkvn", "checkvn",
            "firstcut", "firstcut", "firstcut", "firstcut"]
ids_b = [f"b-a-l0{l}-m0{m}" for l in (2, 3, 4) for m in range(1, 5)]
for i, (doc_id, st) in enumerate(zip(ids_b, stages_b)):
    lvl, mod = doc_id[5], doc_id[-1]
    plan_b.append((doc_id, f"{101 + i:04d}", f"A-L0{lvl}-M0{mod} · STUDIO", st, i % 3, {}))

mods = {}
for pid, plan in ((A, plan_a), (B, plan_b)):
    for doc_id, cast, name, stage, days, extra in plan:
        mods[doc_id] = build(pid, cast, name, stage, days_ago=days, **extra)

json.dump({"projects": projects, "modules": mods}, open(os.path.join(OUT, "_all.json"), "w", encoding="utf-8"), ensure_ascii=False)
for mid, m in mods.items():
    json.dump(m, open(os.path.join(OUT, f"modules__{mid}.json"), "w", encoding="utf-8"), ensure_ascii=False)
print(len(mods), "modules")
for mid, m in mods.items():
    print(mid, m["castNo"], m["stage"], "rev", m["rev"], "hold" if m["hold"] else "")
