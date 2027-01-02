"""
날씨 모드의 예보 자료를 만듭니다: python scripts/weather/forecast.py <출력 폴더> [받은 자료를 둘 폴더] [다 만든 뒤 옮길 폴더]
옮길 폴더를 주면 끝까지 만든 뒤에만 바꿔치기하므로, 도중에 실패해도 그 폴더의 지난 예보가 그대로 남습니다.

ECMWF IFS 공개 예보(0.25도, CC BY 4.0)를 항목마다 필요한 부분만 받아 두 가지로 씁니다.
- f/<층>/<시각>.webp : 지구에 입히는 그림. 밝기(0~255)가 값이며 범위는 meta.json에 적음
- p/<줄>-<칸>.bin    : 5도 칸마다의 지점 예보(기온·비·바람 등은 0.25도, 바다와 높은 하늘은 0.5도 간격, int16, 시간 차이로 줄여 gzip)
ECMWF가 공개하지 않는 안개(시정)·너울·대류 억제는 NOAA GFS에서, 바닷물 온도와 평년과의 차이는 NOAA OISST에서,
위성 구름은 NOAA GMGSI에서 받습니다(모두 퍼블릭 도메인). 이 셋은 하나가
막혀도 나머지로 만들고, 화면이 그 칸을 감춥니다.
Pages 배포가 하루 두 번 돌립니다(.github/workflows/pages.yml). 방문자 브라우저는 이 파일만 읽습니다.
"""

import gzip
import io
import json
import os
import re
import shutil
import sys
import threading
import time
import urllib.error
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import datetime, timedelta, timezone
from pathlib import Path

import eccodes
import numpy as np
from PIL import Image

OUT = Path(sys.argv[1])
CACHE = Path(sys.argv[2]) if len(sys.argv) > 2 else None
FINAL = Path(sys.argv[3]) if len(sys.argv) > 3 else OUT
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
    ("lcc", 0), ("sd", 0), ("tcwv", 0), ("100u", 0), ("100v", 0), ("ssrd", 0), ("mucape", 0), ("u", 250), ("v", 250), ("u", 500), ("v", 500), ("u", 850), ("v", 850),
    ("t", 925), ("t", 850), ("t", 700), ("t", 500), ("gh", 925), ("gh", 850), ("gh", 700), ("gh", 500),
    ("u", 10), ("v", 10), ("r", 700), ("vo", 500),
]  # fmt: skip
WAVE = [("swh", 0), ("mwp", 0), ("mwd", 0)]
# GFS 목록(.idx)에 적힌 이름
GFS = ["VIS:surface", "CIN:surface"]
GFS_WAVE = ["WVHGT:surface", "SWELL:1 in sequence", "SWPER:1 in sequence", "SWDIR:1 in sequence"]
NOAA = "https://noaa-gfs-bdp-pds.s3.amazonaws.com"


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


# 나뉜 프로세스(models.py)가 저마다 다시 찾거나 도중에 새 계산으로 바뀌지 않게, 처음 정한 때를 환경으로 물려줌
RUN = datetime.fromisoformat(os.environ["WEATHER_RUN"]) if "WEATHER_RUN" in os.environ else latest_run(datetime.now(timezone.utc))
os.environ["WEATHER_RUN"] = RUN.isoformat()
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


def fetch(url, start=None, length=None, timeout=90):
    """거울이 없는 곳(NOAA)에서 받음. 잠깐 끊기면 쉬어 가며 여섯 번까지"""
    headers = dict(AGENT)
    if start is not None:
        headers["Range"] = f"bytes={start}-{start + length - 1}"
    for attempt in range(6):
        try:
            with urllib.request.urlopen(urllib.request.Request(url, headers=headers), timeout=timeout) as response:
                body = response.read()
            if length is None or len(body) == length:
                return body
        except urllib.error.HTTPError:
            raise
        except OSError:
            if attempt == 5:
                raise
            time.sleep(2**attempt)
    raise OSError(f"{url}: 길이가 다름")


def noaa(path, wanted):
    """GFS 파일에서 원하는 항목만: {이름: 값}"""
    rows = [line.split(":") for line in fetch(f"{NOAA}/{path}.idx").decode().splitlines()]
    result = {}
    for i, row in enumerate(rows[:-1]):
        name = f"{row[3]}:{row[4]}"
        if name in wanted and name not in result:
            start = int(row[1])
            result[name] = decode(fetch(f"{NOAA}/{path}", start, int(rows[i + 1][1]) - start))
    if len(result) < len(wanted):
        raise OSError(f"{path}: 빠진 항목")
    return result


def gfs(step):
    """한 시각의 시정·대류 억제와 너울. ECMWF와 같은 시각에 시작한 계산을 씀"""
    root = f"gfs.{RUN:%Y%m%d}/{RUN:%H}"
    air = noaa(f"{root}/atmos/gfs.t{RUN:%H}z.pgrb2.0p25.f{step:03}", GFS)
    sea = noaa(f"{root}/wave/gridded/gfswave.t{RUN:%H}z.global.0p25.f{step:03}.grib2", GFS_WAVE)
    return {**air, **sea}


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

# 이름, 배율(파일을 줄이려고 화면에 보일 만큼만 남김). 앞 아홉은 모든 시각, 바다와 불안정은 6시간마다, 상층은 첫 24시간, 바닷물 온도는 하루치 한 장
POINT_ALL = [("t", 5), ("td", 2), ("u", 2), ("v", 2), ("gust", 1), ("rain", 10), ("snow", 10), ("msl", 2), ("cloud", 0.2)]
POINT_SIX = [("wave", 20), ("period", 2), ("from", 0.2), ("windsea", 20), ("swell", 20), ("swellperiod", 2), ("swellfrom", 0.2), ("cape", 0.1)]
POINT_AIR = [("gh500", 1), ("t850", 10), ("r700", 1), ("jet", 10), ("shear", 10), ("vort", 100), ("zero", 1), ("gu", 10), ("gv", 10), ("cin", 1)]
POINT_SEA = [("sea", 10), ("seadiff", 10)]
AIR_STEPS = [0, 6, 12, 18, 24]
GONE = -32768
points = {}
# 미리 받기 시작한 GFS 자료: {시각: 결과가 올 자리}
early = {}


def spots(wet, gap):
    """0.5도(gap 2)나 0.25도(gap 1) 칸마다 어느 0.25도 점을 대표로 쓸지. wet이면 물이 있는 점, 아니면 땅에 가장 가까운 점(바닷가 도시가 바다 기온을 읽지 않게)"""
    land = fields("oper", 0, [("lsm", 0)])["lsm", 0]
    wave = fields("wave", 0, [("swh", 0)])["swh", 0]
    score = np.where(np.isnan(wave), 0, 1.0) if wet else land
    rows, columns = np.mgrid[0:720:gap, 0:1440:gap]
    best, chosen = score[rows, columns], [rows.copy(), columns.copy()]
    for down in (-1, 0, 1):
        for right in (-1, 0, 1):
            y, x = np.clip(rows + down, 0, 720), (columns + right) % 1440
            # 가운데 점이 이미 넉넉히 땅(물)이면 옮기지 않음
            better = (score[y, x] > best + 0.2) & (best < 0.5)
            best = np.where(better, score[y, x], best)
            for axis, index in zip(chosen, (y, x)):
                axis[better] = index[better]
    return tuple(chosen)


FINE = {name for name, _ in POINT_ALL}
WET = {name for name, _ in POINT_SIX if name != "cape"}
chosen = {}


def point(name, scale, step, values):
    """0.5도 간격으로(늘 보는 아홉 항목은 0.25도 그대로) 추려 정수로. 빈 값은 GONE"""
    key = name in WET, 1 if name in FINE else 2
    if key not in chosen:
        chosen[key] = spots(*key)
    thin = values[chosen[key]] * scale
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
        vectors("vortex", step, f["u", 10], f["v", 10], 130)
        # 파도 자료가 없는 곳은 땅이나 얼음
        w = fields("wave", step, WAVE)
        image("wave", step, w["swh", 0], 0, 16, 0.5)
        try:
            g = early.pop(step).result() if step in early else gfs(step)
            image("fog", step, g["VIS:surface"] / 1000, 0, 24, 0.5)
            image("swell", step, g["SWELL:1 in sequence"], 0, 16, 0.5)
        except OSError as error:
            print(f"::warning::날씨의 GFS {step}시간 자료를 받지 못했습니다: {error}")
            g = {}
        none = np.full_like(t, np.nan)
        for (name, scale), values in zip(
            POINT_SIX,
            (
                w["swh", 0], w["mwp", 0], w["mwd", 0], g.get("WVHGT:surface", none), g.get("SWELL:1 in sequence", none),
                g.get("SWPER:1 in sequence", none), g.get("SWDIR:1 in sequence", none), f["mucape", 0],
            ),
        ):  # fmt: skip
            point(name, scale, step, values)
        if step in AIR_STEPS:
            gu, gv = geostrophic(f["msl", 0])
            air = (
                f["gh", 500] / 10, f["t", 850] - kelvin, f["r", 700], np.hypot(f["u", 250], f["v", 250]),
                np.hypot(f["u", 500] - f["u", 850], f["v", 500] - f["v", 850]), f["vo", 500] * 1e5, freezing_level(f), gu, gv, -g.get("CIN:surface", none),
            )  # fmt: skip
            for (name, scale), values in zip(POINT_AIR, air):
                point(name, scale, step, values)
        before = {**before, "sun": sun_sum, "step6": step}
    print(f"{step}시간", flush=True)
    return {**before, "rain": rain_sum, "snow": snow_sum, "step": step}


def ashore(grid, reach=3):
    """바닷물 자료는 바닷가 칸이 비어 있음. 물에서 뭍 쪽으로 몇 칸(한 칸 0.25도) 이웃의 평균을 채워 바닷가 자리도 읽게 함"""
    for _ in range(reach):
        near = np.stack([np.roll(grid, (y, x), (0, 1)) for y in (-1, 0, 1) for x in (-1, 0, 1)])
        known = np.isfinite(near)
        mean = np.nansum(near, axis=0) / np.maximum(known.sum(axis=0), 1)
        grid = np.where(np.isnan(grid) & known.any(axis=0), mean, grid)
    return grid


def sea_surface():
    """바닷물 겉 온도와 평년(1991~2020)과의 차이. 하루치 분석이라 이틀쯤 늦음. 그 날짜를 돌려줌"""
    root = "https://www.ncei.noaa.gov/data/sea-surface-temperature-optimum-interpolation/v2.1/access/avhrr"
    for back in range(1, 12):
        day = RUN - timedelta(days=back)
        for tail in ("", "_preliminary"):
            try:
                body = fetch(f"{root}/{day:%Y%m}/oisst-avhrr-v02r01.{day:%Y%m%d}{tail}.nc")
            except urllib.error.HTTPError:
                continue
            import h5py  # 위성 구름·바닷물 온도에만 씀. 모델 그림(models.py)은 없어도 됨

            with h5py.File(io.BytesIO(body)) as file:
                for layer, name, low, high in (("sea", "sst", -2, 34), ("seadiff", "anom", -6, 6)):
                    raw = file[name][0, 0].astype(np.float32)
                    grid = np.where(raw < -900, np.nan, raw * 0.01)
                    # 원본은 남쪽·경도 0도에서 시작하고 칸 가운데의 값이라, 반 칸 밀린 것은 화면에서 티가 나지 않음
                    grid = np.roll(grid[::-1], 720, axis=1)
                    image(layer, 0, np.vstack([grid, grid[-1:]]), low, high)
                    point(layer, 10, 0, ashore(np.vstack([grid, grid[-1:]])))
            return f"{day:%Y-%m-%d}"
    raise OSError("바닷물 온도 자료가 없음")


def satellite_clouds():
    """지난 24시간의 구름(적외선, 3시간마다). 찬 구름일수록 밝음. 찍은 시각들을 돌려줌"""
    store = "https://noaa-gmgsi-pds.s3.amazonaws.com"
    now = datetime.now(timezone.utc).replace(minute=0, second=0, microsecond=0)
    times = []
    for back in range(0, 30):
        if len(times) == 9:
            break
        # 가장 새 것을 찾은 뒤에는 3시간씩
        if times and (times[-1] - (now - timedelta(hours=back))) < timedelta(hours=3):
            continue
        when = now - timedelta(hours=back)
        found = re.search(r"<Key>([^<]+\.nc)</Key>", fetch(f"{store}/?list-type=2&prefix=GMGSI_LW/{when:%Y/%m/%d/%H}/").decode())
        if not found:
            continue
        import h5py

        with h5py.File(io.BytesIO(fetch(f"{store}/{found[1]}"))) as file:
            light = np.ma.filled(np.ma.masked_invalid(file["data"][0].astype(np.float32)), 0)
            lats, lons = file["lat"][:, 0], file["lon"][0]
        # 메르카토르에 가까운 줄 간격을 0.25도 지도로
        rows = np.abs(lats[None, :] - (89.875 - np.arange(720) * 0.25)[:, None]).argmin(axis=1)
        turn = (lons + 180) % 360
        columns = np.abs(turn[None, :] - (np.arange(1440) * 0.25 + 0.125)[:, None]).argmin(axis=1)
        grid = np.clip(light[rows][:, columns], 0, 255)
        # 위성이 보지 못하는 극지방은 투명하게 사라지게
        edge = np.clip((72 - np.abs(89.875 - np.arange(720) * 0.25)) / 6, 0, 1)[:, None]
        folder = OUT / "clouds"
        folder.mkdir(parents=True, exist_ok=True)
        Image.fromarray((grid * edge).round().astype(np.uint8), "L").save(folder / f"{len(times)}.webp", "WEBP", quality=74, method=4)
        times.append(when)
    if not times:
        raise OSError("위성 구름이 없음")
    return [f"{when:%Y-%m-%dT%H:00:00Z}" for when in times]


def extra(name, job):
    """없어도 되는 자료. 막히면 경고만 남김"""
    try:
        value = job()
        print(name, value if isinstance(value, str) else len(value), flush=True)
        return value
    except Exception as error:  # noqa: BLE001 - 남의 서버의 어떤 오류로도 예보 배포를 멈추지 않음
        print(f"::warning::날씨의 {name} 자료를 받지 못했습니다: {error}")
        return None


def tiles():
    """5도 칸마다 [항목][줄][칸][시각] 순서로 이어 붙이고, 시간 차이로 바꿔 압축"""
    groups = [(POINT_ALL, STEPS), (POINT_SIX, SIX), (POINT_AIR, AIR_STEPS)]
    if ("sea", 0) in points:
        groups.append((POINT_SEA, [0]))
    stacks = [np.stack([points[name, s] for s in steps], axis=-1) for group, steps in groups for name, _ in group]
    (OUT / "p").mkdir(parents=True, exist_ok=True)
    size = 0
    for row in range(36):
        for column in range(72):
            part = []
            for stack in stacks:
                side = stack.shape[0] // 36
                block = stack[row * side : (row + 1) * side, column * side : (column + 1) * side].astype(np.int32)
                part.append(np.diff(block, axis=-1, prepend=0).astype(np.int16).tobytes())
            body = gzip.compress(b"".join(part), 9, mtime=0)
            size += len(body)
            (OUT / "p" / f"{row}-{column}.bin").write_bytes(body)
    print("지점", round(size / 1e6, 1), "MB")
    return [{"names": [list(p) for p in group], "steps": steps, "side": 20 if group is POINT_ALL else 10} for group, steps in groups]


def already():
    """같은 계산으로 만든 것이 이미 있으면(배포가 잦은 날) 다시 받지 않음"""
    try:
        meta = json.loads((FINAL / "meta.json").read_text())
    except (OSError, ValueError):
        return False
    # 지점 간격이 0.5도이던 때 만든 것이면 다시 만듦
    fine = any(group.get("side") == 20 for group in meta["points"])
    return fine and meta.get("run") == f"{RUN:%Y-%m-%dT%H:%M:%SZ}" and {"sea", "clouds"} <= meta.keys() and "fog" in meta["layers"]


if __name__ == "__main__":
    if already():
        print("이미 가장 새 예보입니다")
        raise SystemExit
    # 받기가 대부분의 시간을 쓰므로 미리 나란히 받아 두고, 쌓인 양의 차이 때문에 계산은 차례대로
    if CACHE:
        with ThreadPoolExecutor(8) as pool:
            jobs = [pool.submit(fields, "oper", s, LAND + (UPPER if s in SIX else [])) for s in STEPS]
            jobs += [pool.submit(fields, "wave", s, WAVE) for s in SIX]
            early.update({s: pool.submit(gfs, s) for s in SIX})
            for job in jobs:
                job.result()
    state = {}
    for step in STEPS:
        state = work(step, state)
    dated = {
        "sea": extra("바닷물 온도", sea_surface),
        "clouds": extra("위성 구름", satellite_clouds),
    }
    groups = tiles()
    meta = {
        "run": f"{RUN:%Y-%m-%dT%H:%M:%SZ}",
        "steps": STEPS,
        "layers": LAYERS,
        "points": groups,
        **{name: value for name, value in dated.items() if value},
        "credit": "Contains modified ECMWF IFS open data (CC BY 4.0), © ECMWF",
    }
    (OUT / "meta.json").write_text(json.dumps(meta, separators=(",", ":")))
    if FINAL != OUT:
        # 지금 자료(live.ts)는 남기고 예보만 바꿈
        FINAL.mkdir(parents=True, exist_ok=True)
        for made in OUT.iterdir():
            old = FINAL / made.name
            shutil.rmtree(old) if old.is_dir() else old.unlink(missing_ok=True)
            shutil.move(made, old)
    print("끝", meta["run"])
