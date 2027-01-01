"""
날씨 지구본의 도시·나라 이름과 해안선·국경을 만듭니다: python scripts/weather/places.py <받은 자료 폴더> <출력 폴더>

받은 자료: GeoNames cities15000.zip·countryInfo.txt(CC BY 4.0), Natural Earth 50m·10m geojson(퍼블릭 도메인).
- places.json : 도시 [한국어, 영어, 나라, 위도, 경도, 인구, 시간대], 나라 [부호, 한국어, 영어, 위도, 경도, 크기]
- lines.bin   : 선마다 [종류, 점 수, 경도·위도(int16, 1/180 * 32767)...]. 종류 0 해안, 1 국경, 2 호수, 3 주 경계
- roads.bin   : 같은 모양. 4 큰길, 5 철도(10m)
"""

import io
import json
import math
import re
import struct
import sys
import zipfile
from pathlib import Path

SRC, OUT = Path(sys.argv[1]), Path(sys.argv[2])
HANGUL = re.compile(r"^[가-힣][가-힣 ·\-]*$")
# 인구가 이만큼은 되어야 찾기 목록에 듦. 우리나라는 모두 넣음
LEAST = 100_000


# GeoNames의 한글 이름에는 옛 이름(경성·비잔티움)이 섞여 있어, 위키데이터에서 온 Natural Earth의 이름을 먼저 씀
NATURAL = {
    f["properties"]["GEONAMESID"]: f["properties"]["NAME_KO"]
    for f in json.loads((SRC / "ne_10m_populated_places.geojson").read_text())["features"]
    if f["properties"].get("NAME_KO")
}
FIXED = {"Seoul": "서울", "Seogwipo": "서귀포", "Hwado": "화도", "Muan": "무안", "Buan": "부안", "Hayang": "하양", "Tokyo": "도쿄", "Pudong": "푸둥"}


def korean(code, english, names):
    """한글 이름. 뒤에 붙은 '시'는 떼어 짧게 (제주시 → 제주)"""
    if english in FIXED:
        return FIXED[english]
    found = [n for n in names.split(",") if HANGUL.match(n) and len(n) > 1]
    name = NATURAL.get(code) or (min(found, key=len) if found else english)
    short = re.sub(r"(특별자치|특별|광역|직할)?시$", "", name).strip()
    return short if len(short) > 1 else name


def cities():
    rows = []
    with zipfile.ZipFile(SRC / "cities15000.zip") as archive:
        for line in io.TextIOWrapper(archive.open("cities15000.txt"), "utf-8"):
            c = line.rstrip("\n").split("\t")
            population = int(c[14] or 0)
            # PPLX는 큰 도시의 한 구역이라 뺌. 수도는 작아도 넣음
            if c[7] == "PPLX" or not (population >= LEAST or c[8] == "KR" or c[7] == "PPLC"):
                continue
            name = korean(int(c[0]), c[1], c[3])
            # 우리나라에 한글 이름이 없는 것은 옛 로마자 표기로 겹쳐 적힌 곳
            if c[8] == "KR" and name == c[1]:
                continue
            rows.append([name, c[1], c[8], round(float(c[4]), 3), round(float(c[5]), 3), population // 1000, c[17], int(c[7] == "PPLC")])
    return sorted(rows, key=lambda r: -r[5])


# 지도에 길게 적히는 나라는 평소 부르는 이름으로
SHORT = {"CN": "중국", "TR": "튀르키예", "CD": "콩고민주공화국", "ZA": "남아프리카공화국"}


def countries():
    rows = []
    for feature in json.loads((SRC / "ne_50m_admin_0_countries.geojson").read_text())["features"]:
        p = feature["properties"]
        code = p["ISO_A2_EH"] if p["ISO_A2_EH"] != "-99" else p["ADM0_A3"]
        rows.append([code, SHORT.get(code) or p["NAME_KO"] or p["NAME"], p["NAME"], round(p["LABEL_Y"], 2), round(p["LABEL_X"], 2), p["LABELRANK"]])
    return sorted(rows, key=lambda r: r[5])


def simplify(part, gap):
    """더글러스-포이커: 줄에서 gap(도) 안에 드는 점을 뺌"""
    keep = [True] + [False] * (len(part) - 2) + [True]
    work = [(0, len(part) - 1)]
    while work:
        first, last = work.pop()
        (x1, y1), (x2, y2) = part[first][:2], part[last][:2]
        length = math.hypot(x2 - x1, y2 - y1) or 1e-9
        far, at = gap, None
        for i in range(first + 1, last):
            x, y = part[i][:2]
            away = abs((x - x1) * (y2 - y1) - (y - y1) * (x2 - x1)) / length if length > 1e-6 else math.hypot(x - x1, y - y1)
            if away > far:
                far, at = away, i
        if at:
            keep[at] = True
            work += [(first, at), (at, last)]
    return [p for p, k in zip(part, keep) if k]


def lines(sources, gap=None):
    """sources: [(종류, 파일 이름, 넣을지 고르는 함수)]"""
    out = bytearray()
    for kind, name, wanted in sources:
        for feature in json.loads((SRC / f"{name}.geojson").read_text())["features"]:
            shape = feature["geometry"]
            if not shape or not wanted(feature["properties"]):
                continue
            parts = shape["coordinates"]
            if shape["type"] == "LineString":
                parts = [parts]
            elif shape["type"] == "MultiPolygon":
                parts = [ring for polygon in parts for ring in polygon]
            for part in parts:
                if gap:
                    kept = simplify(part, gap)
                else:
                    # 0.06도보다 가까운 점은 지구 전체를 보는 거리에서 겹치므로 뺌
                    kept = [part[0]]
                    for x, y in (p[:2] for p in part[1:]):
                        if abs(x - kept[-1][0]) + abs(y - kept[-1][1]) > 0.06:
                            kept.append([x, y])
                    if kept[-1][:2] != part[-1][:2]:
                        kept.append(part[-1])
                if len(kept) < (6 if kind == 2 else 2):
                    continue
                out += struct.pack("<HH", kind, len(kept))
                for x, y, *_ in kept:
                    out += struct.pack("<hh", round(x / 180 * 32767), round(y / 180 * 32767))
    return out


OUT.mkdir(parents=True, exist_ok=True)
data = {"cities": cities(), "countries": countries()}
(OUT / "places.json").write_text(json.dumps(data, ensure_ascii=False, separators=(",", ":")))
always = lambda p: True  # noqa: E731
(OUT / "lines.bin").write_bytes(
    lines(
        [
            (0, "ne_50m_coastline", always),
            (1, "ne_50m_admin_0_boundary_lines_land", always),
            (2, "ne_50m_lakes", always),
            (3, "ne_50m_admin_1_states_provinces_lines", always),
        ]
    )
)
# 가까이 다가갔을 때만 받는 큰길과 철도
(OUT / "roads.bin").write_bytes(
    lines(
        [
            (4, "ne_10m_roads", lambda p: p["scalerank"] <= 7 and p["featurecla"] == "Road"),
            (5, "ne_10m_railroads", lambda p: p["scalerank"] <= 8),
        ],
        0.03,
    )
)
print("도시", len(data["cities"]), "나라", len(data["countries"]), "선", (OUT / "lines.bin").stat().st_size)
