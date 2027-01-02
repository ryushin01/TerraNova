"""
작은 표본을 만듭니다: python scripts/weather/sample.py <예보 폴더> <출력 폴더>

새 예보를 한 번도 받지 못했을 때와 시험·Storybook에서 쓰는 지난 예보입니다(public/weather/sample/, 저장소에 둠).
그림은 절반 크기로 몇 시각만, 지점은 이름난 도시 둘레만 남깁니다.
"""

import gzip
import json
import shutil
import sys
from pathlib import Path

from PIL import Image

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
# 재생해 볼 만한 층은 하루에 두 장, 나머지는 첫날만
MANY, FEW = list(range(0, 241, 24)), [0, 12, 24]
RICH = {"temp", "rain", "wind"}
# 표본에 남길 도시(위도, 경도): 서울·부산·제주·도쿄·런던·레이캬비크·케이프타운·카이로·시드니, 미션의 발사장 케이프커내버럴
PLACES = [(37.57, 126.98), (35.18, 129.08), (33.5, 126.53), (35.69, 139.69), (51.51, -0.13), (64.14, -21.9), (-33.93, 18.42), (30.04, 31.24), (-33.87, 151.2), (28.58, -80.58)]

shutil.rmtree(OUT, ignore_errors=True)
(OUT / "p").mkdir(parents=True)
meta = json.loads((SRC / "meta.json").read_text())
for name, info in meta["layers"].items():
    wanted = [s for s in (MANY if name in RICH else FEW) if s in info["steps"]] or info["steps"][:1]
    info["steps"] = wanted
    (OUT / "f" / name).mkdir(parents=True)
    for step in wanted:
        picture = Image.open(SRC / "f" / name / f"{step}.webp")
        if info.get("fine"):
            # 16비트를 두 색에 나눠 담은 그림은 섞어 줄이면 값이 깨지므로 그대로
            shutil.copy(SRC / "f" / name / f"{step}.webp", OUT / "f" / name)
            continue
        small = picture.resize((picture.width // 2, picture.height // 2), Image.Resampling.BOX)
        small.save(OUT / "f" / name / f"{step}.webp", "WEBP", quality=60, method=6)
if "clouds" in meta:
    (OUT / "clouds").mkdir()
    meta["clouds"] = meta["clouds"][:3]
    for i in range(len(meta["clouds"])):
        Image.open(SRC / "clouds" / f"{i}.webp").resize((720, 360)).save(OUT / "clouds" / f"{i}.webp", "WEBP", quality=55, method=6)
(OUT / "meta.json").write_text(json.dumps(meta, separators=(",", ":")))

for lat, lon in PLACES:
    y = min(719, max(0, round((90 - lat) * 4)))
    x = round((lon + 180) * 4) % 1440
    shutil.copy(SRC / "p" / f"{y // 20}-{x // 20}.bin", OUT / "p")


def near(text):
    lat, lon = map(float, text.split(","))
    return any(abs(lat - a) < 0.3 and abs(lon - b) < 0.3 for a, b in PLACES)


for name in ("models.json", "recent.json"):
    data = json.loads((SRC / name).read_text())
    data["cities"] = {key: value for key, value in data["cities"].items() if near(key)}
    (OUT / name).write_text(json.dumps(data, separators=(",", ":")))
for name, most in (("stations.json", None), ("quakes.json", 60), ("fires.json", 300), ("satellites.json", 40), ("cyclones.json", None), ("volcanoes.json", None)):
    rows = json.loads((SRC / name).read_text())
    if name == "stations.json":
        rows = [row for row in rows if any(abs(row[1] - a) < 0.6 and abs(row[2] - b) < 0.8 for a, b in PLACES)]
    (OUT / name).write_text(json.dumps(rows[:most], separators=(",", ":"), ensure_ascii=False))
shutil.copy(SRC / "aurora.u8", OUT)
Image.open(SRC / "photo.jpg").resize((1024, 512)).save(OUT / "photo.jpg", quality=70)
print("표본", round(sum(f.stat().st_size for f in OUT.rglob("*") if f.is_file()) / 1e6, 1), "MB")
