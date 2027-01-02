"""
지도에서 고를 수 있는 다른 예보 모델의 그림을 만듭니다: python scripts/weather/models.py <gfs|icon> <출력 폴더> <옮길 폴더>
옮길 폴더(public/weather/data) 아래 <모델>/ 에 ECMWF와 같은 모양(f/<층>/<시각>.webp, meta.json)으로 놓습니다. 화면은 그 모델을 고른 때에만 받습니다.

미국 NOAA GFS(퍼블릭 도메인)와 독일 DWD ICON(출처 표시)을, Open-Meteo가 공개 저장소(AWS Open Data, CC BY 4.0)에 올려 둔
파일에서 필요한 항목만 부분 받기(Range)로 읽습니다. ECMWF와 같은 때에 시작한 계산을 써서 시각이 그대로 맞습니다.
그 모델이 계산하지 않는 층(ICON의 안개·수증기·10hPa 바람 등)은 만들지 않고, 화면이 ECMWF·GFS 것을 이름과 함께 대신 보여 줍니다.
"""

import gzip
import json
import os
import shutil
import sys
import threading
import urllib.request
from concurrent.futures import ProcessPoolExecutor
from datetime import timedelta
from pathlib import Path

import numpy as np
from fsspec.spec import AbstractFileSystem
from omfiles import OmFileReader

MODEL, WORK, FINAL = sys.argv[1], Path(sys.argv[2]), Path(sys.argv[3]) / sys.argv[1]
# 그림을 쓰는 함수와 계산 시각을 함께 씀(forecast.py는 첫 인자를 출력 폴더로 읽음)
ARGUMENTS, sys.argv = sys.argv, [sys.argv[0], str(WORK)]
import forecast  # noqa: E402

# 나뉜 프로세스도 이 파일을 처음부터 읽으므로 인자를 되돌려 둠
sys.argv = ARGUMENTS

STORE = "https://openmeteo.s3.amazonaws.com/data_spatial"
BLOCK = 1 << 20
# ICON은 이레 반까지, GFS는 열흘까지
LAST = {"gfs": 240, "icon": 180}[MODEL]
STEPS = [step for step in forecast.STEPS if step <= LAST]
CREDIT = {"gfs": "NOAA GFS via Open-Meteo (CC BY 4.0)", "icon": "DWD ICON via Open-Meteo (CC BY 4.0)"}[MODEL]
NAME = {"gfs": "NOAA GFS", "icon": "DWD ICON"}[MODEL]


class Blocks(AbstractFileSystem):
    """작은 요청 수백 번을 1MB 묶음 몇 번으로 바꿔 받음"""

    cachable = False

    def __init__(self):
        super().__init__()
        self.sizes, self.kept, self.lock = {}, {}, threading.Lock()

    @classmethod
    def _strip_protocol(cls, path):
        return path

    def size(self, path):
        if path not in self.sizes:
            request = urllib.request.Request(path, method="HEAD", headers=forecast.AGENT)
            with urllib.request.urlopen(request, timeout=60) as response:
                self.sizes[path] = int(response.headers["content-length"])
        return self.sizes[path]

    def info(self, path, **_):
        return {"name": path, "size": self.size(path), "type": "file"}

    def cat_file(self, path, start=None, end=None, **_):
        parts = []
        for i in range(start // BLOCK, (end - 1) // BLOCK + 1):
            if (path, i) not in self.kept:
                length = min(BLOCK, self.size(path) - i * BLOCK)
                self.kept[path, i] = forecast.fetch(path, i * BLOCK, length)
            parts.append(self.kept[path, i][max(0, start - i * BLOCK) : end - i * BLOCK])
        return b"".join(parts)

    def forget(self, path):
        for key in [key for key in list(self.kept) if key[0] == path]:
            self.kept.pop(key, None)


WEB = Blocks()


def icon_index():
    """ICON의 삼각 칸 가운데 0.25도 점마다 가장 가까운 것(DWD의 CLAT·CLON으로 미리 계산)"""
    steps = np.frombuffer(gzip.decompress((Path(__file__).parent / "icon-grid.gz").read_bytes()), "<i4")
    return np.cumsum(steps)


INDEX = icon_index() if MODEL == "icon" else None
# 0.25도 지도의 줄·칸
LATS, LONS = 90 - np.arange(721) * 0.25, -180 + np.arange(1440) * 0.25


def square(values, dataset):
    """어느 격자든 북쪽·경도 -180도에서 시작하는 721×1440으로"""
    if dataset == "dwd_icon_global_native" or dataset == "dwd_icon_global_native_model_level":
        return values.reshape(-1)[INDEX].reshape(721, 1440)
    south, step_lat, step_lon = {
        "ncep_gfs025": (-90, 0.25, 0.25),
        "ncep_gfswave025": (-90, 0.25, 0.25),
        "dwd_gwam": (-85.25, 0.25, 0.25),
        "ncep_gfs013": (-89.912125, 2 * 89.912125 / 1535, 360 / 3072),
    }[dataset]
    rows = np.round((LATS - south) / step_lat).astype(int)
    columns = np.round((LONS + 180) / step_lon).astype(int) % values.shape[1]
    inside = (rows >= -1) & (rows <= values.shape[0])
    grid = values[np.clip(rows, 0, values.shape[0] - 1)][:, columns]
    return np.where(inside[:, None], grid, np.nan)


class Hour:
    """한 시각의 파일들. 부른 항목만 받음"""

    def __init__(self, step):
        self.step = step
        self.time = forecast.RUN + timedelta(hours=step)
        self.files = {}

    def get(self, dataset, name):
        path = f"{STORE}/{dataset}/{forecast.RUN:%Y/%m/%d/%H%MZ}/{self.time:%Y-%m-%dT%H%M}.om"
        if path not in self.files:
            self.files[path] = OmFileReader.from_fsspec(WEB, path)
        try:
            child = self.files[path].get_child_by_name(name)
        except ValueError:
            # 앞 시각부터의 평균으로 내는 것(GFS의 구름양 등)은 시작 시각 파일에 없어 한 시간 뒤 것을 씀
            if self.step:
                raise
            later = Hour(1)
            value = later.get(dataset, name)
            later.close()
            return value
        return square(child.read_array(...), dataset).astype(np.float32)

    def close(self):
        for path in self.files:
            WEB.forget(path)


def times(dataset):
    """그 계산이 올려 둔 시각(시작부터 몇 시간 뒤). 내리는 양은 바로 앞 시각부터의 합이라 모두 더해야 함"""
    url = f"{STORE}/{dataset}/{forecast.RUN:%Y/%m/%d/%H%MZ}/meta.json"
    meta = json.loads(forecast.fetch(url))
    start = forecast.RUN.timestamp()
    return [round((forecast.datetime.fromisoformat(t.replace("Z", "+00:00")).timestamp() - start) / 3600) for t in meta["valid_times"]]


BASE = {"gfs": "ncep_gfs013", "icon": "dwd_icon_global_native"}[MODEL]
UPPER = {"gfs": "ncep_gfs025", "icon": "dwd_icon_global_native"}[MODEL]
SEA = {"gfs": "ncep_gfswave025", "icon": "dwd_gwam"}[MODEL]


def total(name, before, step, every, mean=False):
    """before 뒤부터 step까지의 합(mean이면 평균)"""
    result, hours = 0, 0
    for at in [t for t in every if before < t <= step]:
        hour = Hour(at)
        gap = at - max([t for t in every if t < at], default=at - 1)
        value = sum(hour.get(BASE, one) for one in name)
        result = result + np.nan_to_num(value) * (gap if mean else 1)
        hours += gap
        hour.close()
    return result / max(1, hours) if mean else result


def vorticity(u, v):
    """500hPa 소용돌이도(10⁻⁵/s): 동서 바람의 남북 차이와 남북 바람의 동서 차이"""
    lat = np.radians(LATS)[:, None]
    dx = np.radians(0.25) * 6.371e6 * np.maximum(np.cos(lat), 0.02)
    dy = np.radians(0.25) * 6.371e6
    across = (np.roll(v, -1, 1) - np.roll(v, 1, 1)) / (2 * dx)
    along = -np.gradient(u * np.cos(lat), axis=0) / dy / np.maximum(np.cos(lat), 0.02)
    return (across - along) * 1e5


def work(step, before, every, sea_steps):
    hour = Hour(step)
    low = lambda name: hour.get(BASE, name)  # noqa: E731
    up = lambda name: hour.get(UPPER, name)  # noqa: E731
    zero = np.zeros((721, 1440), np.float32)
    hours = max(1, step - before)
    image, vectors, fine = forecast.image, forecast.vectors, forecast.fine
    image("temp", step, low("temperature_2m"), -60, 55)
    image("rain", step, total(["precipitation"], before, step, every) / hours if step else zero, 0, 30, 0.5)
    image("snow", step, total(["snowfall_water_equivalent"], before, step, every) / hours if step else zero, 0, 10, 0.5)
    wind = low("wind_u_component_10m"), low("wind_v_component_10m")
    # 시작 시각에는 돌풍이 없어 바람을 씀(ECMWF와 같음)
    image("gust", step, up("wind_gusts_10m") if step else np.hypot(*wind), 0, 60)
    image("humidity", step, low("relative_humidity_2m"), 0, 100)
    image("cloud", step, low("cloud_cover"), 0, 100)
    vectors("wind", step, *wind, 50)
    fine("pressure", step, up("pressure_msl"), 900, 1100)
    if step % 6 == 0:
        sun = ["shortwave_radiation"] if MODEL == "gfs" else ["direct_radiation", "diffuse_radiation"]
        image("lowcloud", step, low("cloud_cover_low"), 0, 100)
        image("depth", step, low("snow_depth"), 0, 3, 0.5)
        image("sunshine", step, total(sun, step - 6, step, every, mean=True) if step else zero, 0, 1000)
        image("cape", step, up("cape"), 0, 5000, 0.5)
        image("t850", step, up("temperature_850hPa"), -45, 35)
        image("freezing", step, np.maximum(np.nan_to_num(up("freezing_level_height")), 0), 0, 6000)
        image("vort", step, vorticity(up("wind_u_component_500hPa"), up("wind_v_component_500hPa")), -40, 40)
        vectors("jet", step, up("wind_u_component_250hPa"), up("wind_v_component_250hPa"), 110)
        fine("gh500", step, up("geopotential_height_500hPa") / 10, 450, 610)
        if MODEL == "gfs":
            image("vapour", step, low("total_column_integrated_water_vapour"), 0, 75)
            image("fog", step, up("visibility") / 1000, 0, 24, 0.5)
            vectors("wind100", step, up("wind_u_component_100m"), up("wind_v_component_100m"), 60)
            vectors("vortex", step, up("wind_u_component_10hPa"), up("wind_v_component_10hPa"), 130)
        else:
            # ICON은 80m와 120m에서 계산함
            levels = "dwd_icon_global_native_model_level"
            pair = [(hour.get(levels, f"wind_{way}_component_80m") + hour.get(levels, f"wind_{way}_component_120m")) / 2 for way in "uv"]
            vectors("wind100", step, *pair, 60)
        if step in sea_steps:
            image("wave", step, hour.get(SEA, "wave_height"), 0, 16, 0.5)
            image("swell", step, hour.get(SEA, "swell_wave_height"), 0, 16, 0.5)
    hour.close()
    print(MODEL, f"{step}시간", flush=True)


def run(job):
    """한 시각을 만들고, 그 프로세스가 쓴 층 목록을 돌려줌"""
    forecast.LAYERS.clear()
    try:
        work(*job)
    except Exception as error:
        # 연결을 쥔 오류(HTTPError)는 프로세스 사이를 건너지 못하므로 글로 바꿈
        raise RuntimeError(f"{MODEL} {job[0]}시간: {error!r}") from None
    return dict(forecast.LAYERS)


if __name__ == "__main__":
    stamp = f"{forecast.RUN:%Y-%m-%dT%H:%M:%SZ}"
    try:
        kept = json.loads((FINAL / "meta.json").read_text())
        # 지난번에 덜 올라온 채로 만들었으면 다시 만듦
        if kept["run"] == stamp and kept["steps"][-1] >= LAST:
            print(MODEL, "이미 가장 새 예보입니다")
            raise SystemExit
    except (OSError, ValueError, KeyError):
        pass
    every = times(BASE)
    # 아직 다 올라오지 않은 계산이면 있는 시각까지만. 그 뒤는 화면이 ECMWF 그림으로 이어 줌
    steps = [step for step in STEPS if step in set(every)]
    if not steps or steps[-1] < 72:
        raise SystemExit(f"{MODEL} 자료가 아직 모자람: {steps[-1:]}시간까지")
    sea_steps = set(times(SEA))
    # 푸는 일(omfiles·numpy)이 한 줄로만 돌아 프로세스를 나눔. 받기가 절반이라 코어보다 많이 띄움
    jobs = [(step, before, every, sea_steps) for before, step in zip([0, *steps], steps)]
    with ProcessPoolExecutor(int(os.environ.get("WEATHER_JOBS", (os.cpu_count() or 4) * 2))) as pool:
        for layers in pool.map(run, jobs):
            for name, info in layers.items():
                forecast.LAYERS.setdefault(name, {**info, "steps": []})["steps"] += info["steps"]
    for info in forecast.LAYERS.values():
        info["steps"].sort()
    meta = {"run": stamp, "steps": steps, "layers": forecast.LAYERS, "name": NAME, "credit": CREDIT}
    (WORK / "meta.json").write_text(json.dumps(meta, separators=(",", ":")))
    shutil.rmtree(FINAL, ignore_errors=True)
    FINAL.parent.mkdir(parents=True, exist_ok=True)
    shutil.move(WORK, FINAL)
    print("끝", MODEL, stamp)
