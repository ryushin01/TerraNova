"""
검조소의 조석 상수를 한 번 추려 둡니다: python scripts/weather/tides.py <TICON-4 CSV> <출력 폴더>

TICON-4(Hart-Davis 외, DGFI-TUM, CC BY 4.0, doi:10.17882/109129)에서 물때를 셈하는 데 큰 몫을 하는 분조 열두 가지만 남깁니다.
tides.json: {"names": [분조…], "gauges": [[이름, 위도, 경도, [진폭(mm), 지각(도), …]]…]}. 없는 분조는 0, 0
"""

import csv
import json
import re
import sys
from pathlib import Path

NAMES = ["M2", "S2", "N2", "K2", "K1", "O1", "P1", "Q1", "NU2", "2N2", "M4", "MS4"]

gauges = {}
with open(sys.argv[1], newline="", encoding="utf-8") as file:
    for row in csv.DictReader(file):
        if row["con"] not in NAMES:
            continue
        lat, lon = float(row["lat"]), (float(row["lon"]) + 180) % 360 - 180
        key = (row["tide_gauge_name"], row["lat"], row["lon"])
        one = gauges.setdefault(key, {"lat": lat, "lon": lon, "years": float(row["years_of_obs"] or 0), "type": row["type"], "waves": {}})
        one["waves"][row["con"]] = (float(row["amp"]) * 10, float(row["pha"]) % 360)

kept = {}
for (name, *_), one in gauges.items():
    # 강 위쪽은 바다의 물때와 달라 뺌. 큰 분조가 없는 기록도 뺌
    if one["type"] == "River" or not {"M2", "S2", "K1", "O1"} <= one["waves"].keys():
        continue
    # 2km 안에 여럿이면 오래 잰 것 하나
    spot = (round(one["lat"] * 50), round(one["lon"] * 50))
    if spot not in kept or kept[spot][1]["years"] < one["years"]:
        kept[spot] = (name, one)

rows = []
for name, one in kept.values():
    short = re.split(r"-\d|-[a-z0-9]{2,6}-[a-z]{3}-", name)[0].replace("_", " ").title()
    waves = [round(v) for wave in NAMES for v in one["waves"].get(wave, (0, 0))]
    rows.append([short, round(one["lat"], 2), round(one["lon"], 2), waves])
out = Path(sys.argv[2]) / "tides.json"
out.write_text(json.dumps({"names": NAMES, "gauges": rows}, ensure_ascii=False, separators=(",", ":")))
print("검조소", len(rows), round(out.stat().st_size / 1024), "KB")
