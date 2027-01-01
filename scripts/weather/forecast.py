"""
날씨 모드의 예보 자료를 만듭니다: python scripts/weather/forecast.py <출력 폴더> [받은 자료를 둘 폴더]

ECMWF IFS 공개 예보(0.25도, CC BY 4.0)를 항목마다 필요한 부분만 받아 두 가지로 씁니다.
- f/<층>/<시각>.webp : 지구에 입히는 그림. 밝기(0~255)가 값이며 범위는 meta.json에 적음
- p/<줄>-<칸>.bin    : 5도 칸마다의 지점 예보(0.5도 간격, int16, 시간 차이로 줄여 gzip)
Pages 배포가 하루 두 번 돌립니다(.github/workflows/pages.yml). 방문자 브라우저는 이 파일만 읽습니다.
"""

import gzip
import json
import sys
import threading
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import eccodes
import numpy as np
from PIL import Image

OUT = Path(sys.argv[1])
CACHE = Path(sys.argv[2]) if len(sys.argv) > 2 else None
# 같은 자료의 거울. 앞의 것이 막히면 다음 것으로
MIRRORS = [
    "https://storage.googleapis.com/ecmwf-open-data",
    "https://data.ecmwf.int/forecasts",
]
AGENT = {"User-Agent": "TerraNova static site build"}

# 처음 사흘은 3시간, 그 뒤 열흘까지 6시간 간격
STEPS = [*range(0, 73, 3), *range(78, 241, 6)]
SIX = [s for s in STEPS if s % 6 == 0]
LAND = [("2t", 0), ("2d", 0), ("tp", 0), ("sf", 0), ("10u", 0), ("10v", 0), ("10fg", 0), ("msl", 0), ("tcc", 0)]
UPPER = [
    ("lcc", 0), ("sd", 0), ("tcwv", 0), ("100u", 0), ("100v", 0), ("ssrd", 0), ("mucape", 0), ("skt", 0),
    ("svn", 0), ("sve", 0), ("u", 250), ("v", 250), ("u", 500), ("v", 500), ("u", 850), ("v", 850),
    ("t", 925), ("t", 850), ("t", 700), ("t", 500), ("gh", 925), ("gh", 850), ("gh", 700), ("gh", 500),
    ("gh", 10), ("r", 700), ("vo", 500),
]  # fmt: skip
WAVE = [("swh", 0), ("mwp", 0), ("mwd", 0)]


def get(path, start=None, length=None):
    """거울을 돌아가며 받음. 부분 받기(Range)로 필요한 항목만"""
    error = None
    for attempt in range(6):
        url = f"{MIRRORS[attempt % len(MIRRORS)]}/{path}"
        headers = dict(AGENT)
        if start is not None:
            headers["Range"] = f"bytes={start}-{start + length - 1}"
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=60) as response:
                body = response.read()
            if length is None or len(body) == length:
                return body
            error = OSError(f"{url}: {len(body)}/{length}바이트")
        except OSError as caught:
            error = caught
    raise error


def latest_run(now):
    """열흘 뒤까지 모두 올라온 가장 새 예보(00시·12시 UTC)"""
    run = now.replace(hour=now.hour // 12 * 12, minute=0, second=0, microsecond=0)
    for _ in range(5):
        stamp = f"{run:%Y%m%d%H%M%S}"
        try:
            get(f"{run:%Y%m%d}/{run:%H}z/ifs/0p25/wave/{stamp}-240h-wave-fc.index")
            return run
        except OSError:
            run -= timedelta(hours=12)
    raise SystemExit("쓸 수 있는 예보를 찾지 못했습니다")


RUN = latest_run(datetime.now(timezone.utc))
BASE = f"{RUN:%Y%m%d}/{RUN:%H}z/ifs/0p25"
STAMP = f"{RUN:%Y%m%d%H%M%S}"
# eccodes의 해독은 한 번에 하나씩
decoding = threading.Lock()


def decode(body):
    with decoding:
        message = eccodes.codes_new_from_message(body)
        eccodes.codes_set(message, "missingValue", 1e20)
        values = eccodes.codes_get_values(message)
        west = eccodes.codes_get(message, "longitudeOfFirstGridPointInDegrees")
        eccodes.codes_release(message)
    grid = values.reshape(721, 1440).astype(np.float32)
    grid[grid > 1e19] = np.nan
    # 모두 경도 -180도에서 시작하게 맞춤
    return np.roll(grid, 720, axis=1) if abs(west) < 1 else grid


def fields(stream, step, wanted):
    """한 시각의 항목들을 받아 {(이름, 기압면): 값}"""
    name = f"{STAMP}-{step}h-{stream}-fc"
    rows = [json.loads(line) for line in get(f"{BASE}/{stream}/{name}.index").decode().splitlines()]
    place = {(r["param"], int(r.get("levelist", 0) or 0)): (r["_offset"], r["_length"]) for r in rows if r["levtype"] in ("sfc", "pl")}
    result = {}
    for key in wanted:
        # 0시간에는 쌓인 양(비·눈·햇빛)과 돌풍이 없음
        if key not in place:
            continue
        kept = CACHE and CACHE / f"{STAMP}-{step}-{key[0]}-{key[1]}.grib2"
        if kept and kept.exists():
            body = kept.read_bytes()
        else:
            body = get(f"{BASE}/{stream}/{name}.grib2", *place[key])
            if kept:
                kept.parent.mkdir(parents=True, exist_ok=True)
                kept.write_bytes(body)
        result[key] = decode(body)
    return result


# ── 그림 ──

LAYERS = {}


def image(layer, step, values, low, high, curve=1.0, size=(1440, 720), quality=78):
    """값을 밝기로. curve가 0.5면 제곱근이라 작은 값을 더 촘촘히 담음. 빈 곳(바다 밖)은 투명"""
    LAYERS.setdefault(layer, {"low": low, "high": high, "curve": curve, "steps": []})["steps"].append(step)
    share = np.clip((values - low) / (high - low), 0, 1) ** curve
    level = np.nan_to_num(share * 255).round().astype(np.uint8)[:720]
    picture = Image.fromarray(level, "L")
    path = OUT / "f" / layer / f"{step}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    if np.isnan(values).any():
        seen = Image.fromarray((~np.isnan(values[:720])).astype(np.uint8) * 255, "L")
        picture = Image.merge("RGBA", (picture, picture, picture, seen))
    if picture.size != size:
        picture = picture.resize(size, Image.Resampling.BOX)
    picture.save(path, "WEBP", quality=quality, method=4)


def vectors(layer, step, u, v, reach):
    """바람·해류: 위 절반은 동서, 아래 절반은 남북 성분"""
    LAYERS.setdefault(layer, {"low": -reach, "high": reach, "curve": 1, "vector": True, "steps": []})["steps"].append(step)
    both = np.concatenate([np.nan_to_num(u[:720]), np.nan_to_num(v[:720])])
    level = np.clip((both + reach) / (2 * reach) * 255, 0, 255).round().astype(np.uint8)
    path = OUT / "f" / layer / f"{step}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(level, "L").resize((720, 720), Image.Resampling.BOX).save(path, "WEBP", quality=84, method=4)


def fine(layer, step, values, low, high):
    """등치선을 그릴 값(기압·높이)은 16비트로: 빨강이 큰 자리, 초록이 작은 자리. 줄이지 않는 압축"""
    LAYERS.setdefault(layer, {"low": low, "high": high, "curve": 1, "fine": True, "steps": []})["steps"].append(step)
    coarse = values[:720].reshape(180, 4, 360, 4).mean(axis=(1, 3))
    level = np.clip((coarse - low) / (high - low) * 65535, 0, 65535).round().astype(np.uint16)
    picture = np.stack([level >> 8, level & 255, np.zeros_like(level)], axis=-1).astype(np.uint8)
    path = OUT / "f" / layer / f"{step}.webp"
    path.parent.mkdir(parents=True, exist_ok=True)
    Image.fromarray(picture, "RGB").save(path, "WEBP", lossless=True, method=4)


def humidity(temperature, dew):
    """Magnus 식으로 이슬점에서 상대 습도(%)"""
    grow = lambda c: np.exp(17.625 * c / (243.04 + c))  # noqa: E731
    return np.clip(100 * grow(dew) / grow(temperature), 0, 100)


def freezing_level(f):
    """기온이 0도가 되는 높이(m): 땅에서 500hPa까지 층 사이를 곧은 선으로 이음"""
    heights = [np.zeros((721, 1440), np.float32)] + [f["gh", p] for p in (925, 850, 700, 500)]
    warmth = [f["2t", 0] - 273.15] + [f["t", p] - 273.15 for p in (925, 850, 700, 500)]
    level = np.zeros((721, 1440), np.float32)
    for i in range(4):
        crosses = (warmth[i] >= 0) & (warmth[i + 1] < 0)
        share = warmth[i] / np.maximum(warmth[i] - warmth[i + 1], 1e-3)
        level = np.where(crosses, heights[i] + share * (heights[i + 1] - heights[i]), level)
    return np.maximum(level, 0)


def geostrophic(pressure):
    """기압 경도에서 구한 지균풍(m/s). 적도 곁(10도 안)은 뜻이 없어 비움"""
    lat = np.radians(90 - np.arange(721) * 0.25)[:, None]
    turn = 2 * 7.2921e-5 * np.sin(lat)
    spacing = np.radians(0.25) * 6.371e6
    east = (np.roll(pressure, -2, 1) - np.roll(pressure, 2, 1)) / (4 * spacing * np.maximum(np.cos(lat), 0.02))
    north = -np.gradient(pressure, axis=0) / spacing
    with np.errstate(divide="ignore", invalid="ignore"):
        u, v = -north / (1.2 * turn), east / (1.2 * turn)
    calm = np.abs(lat) < np.radians(10)
    return np.where(calm, np.nan, u), np.where(calm, np.nan, v)


# ── 지점 ──

# 이름, 배율(파일을 줄이려고 화면에 보일 만큼만 남김). 앞 아홉은 모든 시각, 바다와 불안정은 6시간마다, 상층은 첫 24시간
POINT_ALL = [("t", 5), ("td", 2), ("u", 2), ("v", 2), ("gust", 1), ("rain", 10), ("snow", 10), ("msl", 2), ("cloud", 0.2)]
POINT_SIX = [("wave", 20), ("period", 2), ("from", 0.2), ("sea", 2), ("cu", 20), ("cv", 20), ("cape", 0.1)]
POINT_AIR = [("gh500", 1), ("t850", 10), ("r700", 1), ("jet", 10), ("shear", 10), ("vort", 100), ("zero", 1), ("gu", 10), ("gv", 10)]
AIR_STEPS = [0, 6, 12, 18, 24]
GONE = -32768
points = {}


def point(name, scale, step, values):
    """0.5도 간격으로 추려 정수로. 빈 값은 GONE"""
    thin = values[:720:2, ::2] * scale
    points[name, step] = np.where(np.isnan(thin), GONE, np.clip(np.nan_to_num(thin), -32000, 32000).round()).astype(np.int16)


def work(step, before):
    """한 시각의 모든 층. before는 바로 앞 시각의 쌓인 양"""
    f = fields("oper", step, LAND + (UPPER if step in SIX else []))
    hours = max(1, step - before.get("step", 0))
    kelvin = 273.15
    t, td = f["2t", 0] - kelvin, f["2d", 0] - kelvin
    zero = np.zeros_like(t)
    rain_sum, snow_sum = f.get(("tp", 0), zero) * 1000, f.get(("sf", 0), zero) * 1000
    rain = np.maximum(rain_sum - before.get("rain", zero), 0)
    snow = np.maximum(snow_sum - before.get("snow", zero), 0)
    u, v = f["10u", 0], f["10v", 0]
    gust = f.get(("10fg", 0), np.hypot(u, v))
    pressure = f["msl", 0] / 100
    cloud = f["tcc", 0] * (1 if np.nanmax(f["tcc", 0]) > 1.5 else 100)
    image("temp", step, t, -60, 55)
    image("rain", step, rain / hours, 0, 30, 0.5)
    image("snow", step, snow / hours, 0, 10, 0.5)
    image("gust", step, gust, 0, 60)
    image("humidity", step, humidity(t, td), 0, 100)
    image("cloud", step, cloud, 0, 100)
    vectors("wind", step, u, v, 50)
    fine("pressure", step, pressure, 900, 1100)
    for (name, scale), values in zip(POINT_ALL, (t, td, u, v, gust, rain, snow, pressure - 1000, cloud)):
        point(name, scale, step, values)
    if step in SIX:
        span = max(1, step - before.get("step6", 0))
        sun_sum = f.get(("ssrd", 0), zero)
        sun = np.maximum(sun_sum - before.get("sun", zero), 0) / (span * 3600)
        low = f["lcc", 0] * (1 if np.nanmax(f["lcc", 0]) > 1.5 else 100)
        image("lowcloud", step, low, 0, 100)
        image("depth", step, f["sd", 0] * 3, 0, 3, 0.5)
        image("vapour", step, f["tcwv", 0], 0, 75)
        image("sunshine", step, sun, 0, 1000)
        image("cape", step, f["mucape", 0], 0, 5000, 0.5)
        image("t850", step, f["t", 850] - kelvin, -45, 35)
        image("vort", step, f["vo", 500] * 1e5, -40, 40)
        image("freezing", step, freezing_level(f), 0, 6000)
        vectors("wind100", step, f["100u", 0], f["100v", 0], 60)
        vectors("jet", step, f["u", 250], f["v", 250], 110)
        fine("gh500", step, f["gh", 500] / 10, 450, 610)
        fine("vortex", step, f["gh", 10] / 10, 2700, 3250)
        # 물 위에서만: 파도 자료가 없는 곳은 땅이나 얼음
        w = fields("wave", step, WAVE)
        sea = np.where(np.isnan(w["swh", 0]), np.nan, f["skt", 0] - kelvin)
        image("wave", step, w["swh", 0], 0, 16, 0.5)
        image("period", step, w["mwp", 0], 0, 22)
        image("sea", step, sea, -2, 34)
        vectors("current", step, f["sve", 0], f["svn", 0], 2.5)
        for (name, scale), values in zip(
            POINT_SIX, (w["swh", 0], w["mwp", 0], w["mwd", 0], sea, f["sve", 0], f["svn", 0], f["mucape", 0])
        ):
            point(name, scale, step, values)
        if step in AIR_STEPS:
            gu, gv = geostrophic(f["msl", 0])
            air = (
                f["gh", 500] / 10, f["t", 850] - kelvin, f["r", 700], np.hypot(f["u", 250], f["v", 250]),
                np.hypot(f["u", 500] - f["u", 850], f["v", 500] - f["v", 850]), f["vo", 500] * 1e5, freezing_level(f), gu, gv,
            )  # fmt: skip
            for (name, scale), values in zip(POINT_AIR, air):
                point(name, scale, step, values)
        before = {**before, "sun": sun_sum, "step6": step}
    print(f"{step}시간", flush=True)
    return {**before, "rain": rain_sum, "snow": snow_sum, "step": step}


def tiles():
    """5도 칸마다 [항목][줄][칸][시각] 순서로 이어 붙이고, 시간 차이로 바꿔 압축"""
    groups = [(POINT_ALL, STEPS), (POINT_SIX, SIX), (POINT_AIR, AIR_STEPS)]
    stacks = [np.stack([points[name, s] for s in steps], axis=-1) for group, steps in groups for name, _ in group]
    (OUT / "p").mkdir(parents=True, exist_ok=True)
    size = 0
    for row in range(36):
        for column in range(72):
            part = []
            for stack in stacks:
                block = stack[row * 10 : row * 10 + 10, column * 10 : column * 10 + 10].astype(np.int32)
                part.append(np.diff(block, axis=-1, prepend=0).astype(np.int16).tobytes())
            body = gzip.compress(b"".join(part), 9, mtime=0)
            size += len(body)
            (OUT / "p" / f"{row}-{column}.bin").write_bytes(body)
    print("지점", round(size / 1e6, 1), "MB")
    return [{"names": [list(p) for p in group], "steps": steps} for group, steps in groups]


if __name__ == "__main__":
    # 받기가 대부분의 시간을 쓰므로 미리 나란히 받아 두고, 쌓인 양의 차이 때문에 계산은 차례대로
    if CACHE:
        with ThreadPoolExecutor(8) as pool:
            jobs = [pool.submit(fields, "oper", s, LAND + (UPPER if s in SIX else [])) for s in STEPS]
            jobs += [pool.submit(fields, "wave", s, WAVE) for s in SIX]
            for job in jobs:
                job.result()
    state = {}
    for step in STEPS:
        state = work(step, state)
    groups = tiles()
    meta = {
        "run": f"{RUN:%Y-%m-%dT%H:%M:%SZ}",
        "steps": STEPS,
        "layers": LAYERS,
        "points": groups,
        "credit": "Contains modified ECMWF IFS open data (CC BY 4.0), © ECMWF",
    }
    (OUT / "meta.json").write_text(json.dumps(meta, separators=(",", ":")))
    print("끝", meta["run"])
