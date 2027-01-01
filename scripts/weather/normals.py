"""
평년값을 한 번 만듭니다: python scripts/weather/normals.py <출력 폴더> <받은 것을 둘 폴더>

NASA POWER(MERRA-2 재분석, 제한 없이 쓰는 공개 자료)의 하루 최고·최저 기온(0.5도, 1991~2020년)에서 달마다 '흔한 범위'를 셉니다.
받을 양이 약 5GB라 배포 때는 돌리지 않고, 결과(public/weather/normals/)를 저장소에 둡니다. 땅이 든 칸만 만듭니다.

파일 <줄>-<칸>.bin (5도 칸, gzip): uint8 [값 8가지][달 12][줄 10][칸 10]. 0은 바다라 자료 없음, 나머지는 값/2 - 70.5(도)
값: 최고의 평균·10%·90%·99%, 최저의 평균·10%·90%·1%
"""

import gzip
import io
import sys
import urllib.request
from concurrent.futures import ThreadPoolExecutor
from datetime import date, timedelta
from pathlib import Path

import h5py
import numcodecs
import numpy as np

OUT, KEEP = Path(sys.argv[1]), Path(sys.argv[2])
ROOT = "https://nasa-power.s3.us-west-2.amazonaws.com/merra2/temporal/power_merra2_daily_temporal_lst.zarr"
# 땅과 바다는 바닷물 온도 자료의 빈 칸으로 가름
SEA = "https://www.ncei.noaa.gov/data/sea-surface-temperature-optimum-interpolation/v2.1/access/avhrr/202007/oisst-avhrr-v02r01.20200701.nc"
SPAN, SIDE = 5844, 15  # zarr 조각 하나: 날 5844 × 위도 15줄 × 경도 15칸
FIRST = date(1981, 1, 1)
DAYS = [FIRST + timedelta(days=i) for i in range(SPAN * 3)]
MONTH = np.array([d.month if 1991 <= d.year <= 2020 else 0 for d in DAYS])


def get(url):
    for attempt in range(6):
        try:
            with urllib.request.urlopen(url, timeout=120) as response:
                return response.read()
        except OSError:
            if attempt == 5:
                raise


def block(job):
    """위도·경도 한 조각의 달별 백분위수 [값 8][달 12][15][15]"""
    y, x = job
    kept = KEEP / f"{y}-{x}.npy"
    # 몇 시간 걸리는 일이라 끊겨도 이어 받게 조각마다 남김
    if kept.exists():
        return y, x, np.load(kept)
    result = []
    for name, marks in (("T2M_MAX", (10, 90, 99)), ("T2M_MIN", (10, 90, 1))):
        parts = []
        for k in range(3):
            raw = np.frombuffer(numcodecs.Blosc().decode(get(f"{ROOT}/{name}/{k}.{y}.{x}")), "<f4")
            parts.append(raw.reshape(SPAN, SIDE, SIDE) / 100 + 1000)
        days = np.concatenate(parts)
        rows = np.stack([[days[MONTH == m].mean(axis=0), *np.percentile(days[MONTH == m], marks, axis=0)] for m in range(1, 13)], axis=1)
        result.append(rows)
    np.save(kept, np.concatenate(result))
    print(y, x, flush=True)
    return y, x, np.load(kept)


if __name__ == "__main__":
    KEEP.mkdir(parents=True, exist_ok=True)
    with h5py.File(io.BytesIO(get(SEA))) as file:
        sea = np.roll(file["sst"][0, 0][::-1], 720, axis=1) > -900
    land = ~sea.reshape(360, 2, 720, 2).all(axis=(1, 3))
    # 바닷가 도시는 칸의 가운데가 물이어도 평년이 있어야 하므로 한 칸 넓힘
    land = np.any([np.roll(land, (y, x), (0, 1)) for y in (-1, 0, 1) for x in (-1, 0, 1)], axis=0)
    # 우리 칸(0.5도, 북서쪽부터)의 가운데에 가장 가까운 원본 줄·칸
    rows = np.round((90 - np.arange(360) * 0.5 + 90) * 2).astype(int)
    columns = np.round(np.arange(720) * 0.5 / 0.625).astype(int) % 576
    wanted = sorted({(r // SIDE, c // SIDE) for r, c in zip(*(a[np.nonzero(land)[i]] for i, a in enumerate((rows, columns))))})
    print("조각", len(wanted), flush=True)
    source = np.full((8, 12, 375, 585), np.nan, np.float32)
    with ThreadPoolExecutor(16) as pool:
        for y, x, part in pool.map(block, wanted):
            source[:, :, y * SIDE : (y + 1) * SIDE, x * SIDE : (x + 1) * SIDE] = part
    grid = source[:, :, rows][:, :, :, columns]
    level = np.where(land & np.isfinite(grid), np.clip(np.round((np.nan_to_num(grid) + 70.5) * 2), 1, 255), 0).astype(np.uint8)
    OUT.mkdir(parents=True, exist_ok=True)
    for row in range(36):
        for column in range(72):
            tile = level[:, :, row * 10 : row * 10 + 10, column * 10 : column * 10 + 10]
            if tile.any():
                (OUT / f"{row}-{column}.bin").write_bytes(gzip.compress(tile.tobytes(), 9, mtime=0))
