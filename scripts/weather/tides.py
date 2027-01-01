"""
물때를 셈할 조석 상수를 한 번 추려 둡니다: python scripts/weather/tides.py <TICON-4 CSV> <EOT20 ocean_tides 폴더> <출력 폴더>

- 검조소: TICON-4(Hart-Davis 외, DGFI-TUM, CC BY 4.0, doi:10.17882/109129)
- 검조소에서 먼 바닷가(0.25도 간격, 이름 없음): EOT20(Hart-Davis 외 2021, DGFI-TUM, CC BY 4.0, doi:10.17882/79489)

물 높이에 큰 몫을 하는 분조 열두 가지만 남깁니다.
고른 자리의 것만 받게 지점 예보와 같은 5도 칸(가장자리는 0.5도 겹침)으로 나눈 tides/<줄>-<칸>.json이고,
모양은 {"names": [분조…], "gauges": [[이름, 위도, 경도, [진폭(mm), 지각(도), …]]…]}. 없는 분조는 0, 0
"""

import csv
import json
import re
import sys
from pathlib import Path

import h5py
import numpy as np

NAMES = ["M2", "S2", "N2", "K2", "K1", "O1", "P1", "Q1", "NU2", "2N2", "M4", "MS4"]
OUT = Path(sys.argv[3])


def save(rows):
    tiles = {}
    for row in rows:
        _, lat, lon, _ = row
        for y in {int((90 - lat + d) // 5) for d in (-0.5, 0.5)}:
            for x in {int((lon + 180 + d) // 5) % 72 for d in (-0.5, 0.5)}:
                tiles.setdefault((y, x), []).append(row)
    folder = OUT / "tides"
    folder.mkdir(parents=True, exist_ok=True)
    size = 0
    for (y, x), part in tiles.items():
        body = json.dumps({"names": NAMES, "gauges": part}, ensure_ascii=False, separators=(",", ":"))
        (folder / f"{y}-{x}.json").write_text(body)
        size += len(body)
    print("칸", len(tiles), "곳", len(rows), round(size / 1024), "KB")


def gauges():
    found = {}
    with open(sys.argv[1], newline="", encoding="utf-8") as file:
        for row in csv.DictReader(file):
            if row["con"] not in NAMES:
                continue
            lat, lon = float(row["lat"]), (float(row["lon"]) + 180) % 360 - 180
            key = (row["tide_gauge_name"], row["lat"], row["lon"])
            one = found.setdefault(key, {"lat": lat, "lon": lon, "years": float(row["years_of_obs"] or 0), "type": row["type"], "waves": {}})
            one["waves"][row["con"]] = (float(row["amp"]) * 10, float(row["pha"]) % 360)
    kept = {}
    for (name, *_), one in found.items():
        # 강 위쪽과 호수는 바다의 물때와 달라 뺌. 큰 분조가 없는 기록도 뺌
        if one["type"] != "Coastal" or not {"M2", "S2", "K1", "O1"} <= one["waves"].keys():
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
    return rows


def model(known):
    """뭍에서 40km 안이면서 검조소가 25km 안에 없는 바다 칸"""
    grids = {}
    for name in NAMES:
        path = Path(sys.argv[2]) / f"{name}_ocean_eot20.nc"
        if path.exists():
            with h5py.File(path) as file:
                lats, lons = file["lat"][:], file["lon"][:]
                grids[name] = (file["amplitude"][:].astype(np.float32), file["phase"][:].astype(np.float32))
    amp = grids["M2"][0]
    # 뭍은 0으로 채워져 있음
    sea = np.isfinite(amp) & (amp > 0) & (amp < 1e4)
    land = ~sea
    near = land.copy()
    for _ in range(3):
        near = near | np.roll(near, 1, 1) | np.roll(near, -1, 1) | np.roll(near, 1, 0) | np.roll(near, -1, 0)
    points = np.array([(row[1], row[2]) for row in known])
    rows = []
    for y in range(0, len(lats), 2):
        if abs(lats[y]) > 72:
            continue
        for x in range(0, len(lons) - 1, 2):
            # 0.25도 칸에서 물이 있는 첫 점을 대표로
            spot = next(((a, b) for a in (y, y + 1) for b in (x, x + 1) if a < len(lats) and sea[a, b] and near[a, b]), None)
            if not spot:
                continue
            lat, lon = float(lats[spot[0]]), (float(lons[spot[1]]) + 180) % 360 - 180
            away = np.hypot((points[:, 0] - lat) * 111, (points[:, 1] - lon) * 111 * np.cos(np.radians(lat)))
            if away.min() < 25:
                continue
            waves = []
            for name in NAMES:
                a, p = (grid[spot] for grid in grids[name]) if name in grids else (0, 0)
                waves += [round(float(a) * 10), round(float(p) % 360)] if np.isfinite(a) and np.isfinite(p) else [0, 0]
            rows.append(["", round(lat, 2), round(lon, 2), waves])
    return rows


if __name__ == "__main__":
    known = gauges()
    save([*known, *model(known)])
