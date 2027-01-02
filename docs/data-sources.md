# 데이터 출처

| 파일 (`public/textures/`)                                                                                                     | 출처                                                                                                                                                                                                             | 사용 허락                                                              |
| ----------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ---------------------------------------------------------------------- |
| `earth-albedo.webp`, `earth-lights.webp`, `earth-clouds.webp`, 작은 화면용 `earth-albedo-1024.webp`, `earth-lights-1024.webp` | [three.js 예제 텍스처](https://github.com/mrdoob/three.js/tree/r160/examples/textures/planets) (r160)                                                                                                            | MIT (three.js 저장소)                                                  |
| `earth-elevation.webp`, 작은 화면용 `earth-elevation-1024.webp`, `land-elevation-512x256.u8`                                  | NOAA NGDC ETOPO1 얼음 표면판. [NOAA CoastWatch ERDDAP `etopo180`](https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.html)에서 1/6° 간격으로 받음                                                          | 자유롭게 쓰고 다시 배포할 수 있음. 법적 용도가 아니며 정확성 보증 없음 |
| `*-elevation.webp` 고도 패치 11개                                                                                             | 같은 ETOPO1에서 저지대 열한 곳만 원래 해상도인 1분(약 1.8km) 간격으로 받음([고해상도 고도 패치](#고해상도-고도-패치))                                                                                            | 위와 같음                                                              |
| `earth-albedo-4096.webp` (넓은 화면용 4K 지표)                                                                                | 색은 위 `earth-albedo.webp`(2K)를 키운 것, 고운 결(밝기 고주파)만 [three.js `earth_day_4096.jpg`](https://github.com/mrdoob/three.js/tree/dev/examples/textures/planets)에서 합침(`scripts/build-albedo-4k.mjs`) | MIT (three.js 저장소)                                                  |
| `earth-clouds.webp`(2K), `earth-clouds-4096.webp`(넓은 화면용)                                                                | [three.js `earth_bump_roughness_clouds_4096.jpg`](https://github.com/mrdoob/three.js/tree/dev/examples/textures/planets)의 B 채널(구름)을 예전 구름과 같은 밝기 분포로 맞춰 회색으로(`scripts/build-clouds.mjs`) | MIT (three.js 저장소)                                                  |
| `moon-512.webp`                                                                                                               | [three.js `moon_1024.jpg`](https://github.com/mrdoob/three.js/tree/dev/examples/textures/planets)를 512×256으로 줄임                                                                                             | MIT (three.js 저장소)                                                  |
| `stars-bsc5.bin` (실제 별 8,404개)                                                                                            | 예일 밝은 별 목록 5판(Yale Bright Star Catalog, BSC5). [하버드-스미스소니언 천체물리 센터 배포본 `ybsc5`](http://tdc-www.harvard.edu/catalogs/bsc5.html)에서 6.5등급까지(`scripts/build-stars.mjs`)              | 천문 자료 목록으로 저작권 표시 없이 공개 배포됨. 아래 문헌을 밝힘      |

ETOPO1을 쓸 때 NOAA가 밝히도록 한 문헌입니다.

> Amante, C. and B. W. Eakins, ETOPO1 1 Arc-Minute Global Relief Model: Procedures, Data Sources and Analysis. NOAA Technical Memorandum NESDIS NGDC-24, 19 pp, March 2009.

별 자료의 문헌입니다.

> Hoffleit, D. and W. H. Warren Jr., The Bright Star Catalogue, 5th Revised Ed. (Preliminary Version), Yale University Observatory, 1991.

은하수는 자료가 아니라 은하 좌표(은하 북극 적경 192.86°·적위 27.13°, 은하 중심 적경 266.4°·적위 −28.94°)와 노이즈로 직접 그린 그림입니다(`model/sky.ts`의 `buildMilkyWay`). 달의 위치는 장 메이우스 「천문 계산」(Astronomical Algorithms) 47장의 주된 항만 쓴 근사(오차 1도 안팎)이고, 달의 거리는 화면에서 보이게 실제의 약 1/4(지구 반지름의 16배)로 줄였습니다(크기는 실제 비율).

색·불빛·구름 텍스처는 원본(JPG·PNG)을 WebP(손실)로 바꿨습니다. 도시 고도·인구(국내 도시 포함), 화산·해구·단층 기록, 해협·빙하·산불·가뭄 지역 정보는 널리 알려진 대략값을 직접 정리한 것입니다.

## 고도 텍스처 구성

`earth-elevation.webp` (2048×1024, 무손실 WebP, 등장방형 도법, 경도 −180°가 왼쪽)

| 채널 | 값                                                                       | 쓰임                  |
| ---- | ------------------------------------------------------------------------ | --------------------- |
| R    | 고도 −50~205m를 1m 단위로 (`값 − 50`)                                    | 해수면 상승 침수 판정 |
| G    | 128 이상은 육지 고도 0\~8,800m, 127 이하는 수심 0\~11,000m (제곱근 척도) | 만년설 고도           |
| B    | 255 육지, 0 바다 (three.js 반사 텍스처의 바다 마스크)                    | 육지·바다 구분        |

마스크는 육지인데 ETOPO1 고도가 −8m보다 낮은 곳은 호수 바닥(바다로 처리)이나 남극 빙붕(50m로 처리)입니다.

`earth-elevation-1024.webp`는 같은 텍스처를 한 칸씩 건너 고른 것(최근접)입니다. 값을 섞어 줄이면 침수 판정이 틀어지기 때문입니다.

`land-elevation-512x256.u8`은 같은 R 채널 값을 512×256 Uint8 격자로 줄인 것입니다(0 바다, 1~254는 `값 − 51`m, 255는 204m 이상). 브라우저에서 위도별 면적 가중치를 곱해 해수면별 침수 면적 곡선을 만듭니다.

## 고해상도 고도 패치

고도 패치(무손실 WebP, 회색조)는 ETOPO1 1분 격자를 한 칸 = 한 픽셀로 옮긴 것입니다. 픽셀 값은 전 세계 고도 텍스처의 R 채널과 같은 척도(고도 −50~205m, `값 − 50`)이고, 첫 줄이 북쪽, 첫 칸이 서쪽입니다. 격자점이 픽셀 가운데라 덮는 범위는 사방으로 반 칸(1/120°)씩 넓습니다(`src/shared/config`의 `DETAIL_PATCHES`).

| 파일                               | 범위                                                 | 크기    | 용량   |
| ---------------------------------- | ---------------------------------------------------- | ------- | ------ |
| `korea-elevation.webp`             | 북위 33\~43°, 동경 124\~131°                         | 421×601 | 60KB   |
| `tokyo-bay-elevation.webp`         | 북위 34.8\~36.5°, 동경 139.2\~141°                   | 109×103 | 5.0KB  |
| `netherlands-elevation.webp`       | 북위 50.7\~53.8°, 동경 2.5\~7.5°                     | 301×187 | 20.5KB |
| `bengal-delta-elevation.webp`      | 북위 20.4\~25.4°, 동경 87\~92.8° (방글라데시·콜카타) | 349×301 | 37.4KB |
| `mekong-delta-elevation.webp`      | 북위 8.2\~12°, 동경 104.2\~107.4° (호찌민·프놈펜)    | 193×229 | 15.3KB |
| `chao-phraya-elevation.webp`       | 북위 12.9\~14.9°, 동경 99.6\~101.3° (방콕)           | 103×121 | 4.9KB  |
| `yangtze-delta-elevation.webp`     | 북위 29.8\~32.6°, 동경 119.6\~122.6° (상하이)        | 181×169 | 11.6KB |
| `pearl-river-delta-elevation.webp` | 북위 21.6\~23.6°, 동경 112.4\~114.6° (광저우·홍콩)   | 133×121 | 10.8KB |
| `nile-delta-elevation.webp`        | 북위 29.9\~31.9°, 동경 29.3\~32.7° (알렉산드리아)    | 205×121 | 8.9KB  |
| `jakarta-elevation.webp`           | 남위 6.7\~5.8°, 동경 106.3\~107.6°                   | 79×55   | 1.8KB  |
| `south-florida-elevation.webp`     | 북위 24.4\~27°, 서경 82\~79.8° (마이애미)            | 133×157 | 4.7KB  |

지구 셰이더는 각 범위 안에서 침수 판정에 이 고도를 쓰고(가장자리는 전 세계 고도와 부드럽게 섞음), 육지·바다 구분과 색은 전 세계 텍스처를 그대로 씁니다. 해발 0m 아래 육지(네덜란드 간척지 등)는 전 세계 고도처럼 기존 제방이 0.5m까지 지킨다고 봅니다. 섞는 가장자리(패치 크기의 4%)에 낮은 해안이 걸리지 않게 범위를 넉넉히 잡았습니다(젤란트·바덴 제도·돌라르트, 조시·보소 반도 끝). 지구가 보인 뒤에 받아 첫 화면을 늦추지 않습니다.

```bash
# ERDDAP etopo180은 가끔 503을 돌려주므로 실패하면 다시 받습니다
curl -o korea.nc "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(33.0):1:(43.0)%5D%5B(124.0):1:(131.0)%5D"
curl -o tokyo-bay.nc "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(34.8):1:(36.5)%5D%5B(139.2):1:(141.0)%5D"
curl -o netherlands.nc "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(50.7):1:(53.8)%5D%5B(2.5):1:(7.5)%5D"
# 나머지 여덟 곳: 이름 남 북 서 동
while read r s n w e; do
  curl -o $r.nc "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B($s):1:($n)%5D%5B($w):1:($e)%5D"
done <<'EOF'
bengal-delta 20.4 25.4 87.0 92.8
mekong-delta 8.2 12.0 104.2 107.4
chao-phraya 12.9 14.9 99.6 101.3
yangtze-delta 29.8 32.6 119.6 122.6
pearl-river-delta 21.6 23.6 112.4 114.6
nile-delta 29.9 31.9 29.3 32.7
jakarta -6.7 -5.8 106.3 107.6
south-florida 24.4 27.0 -82.0 -79.8
EOF
for r in korea tokyo-bay netherlands bengal-delta mekong-delta chao-phraya yangtze-delta pearl-river-delta nile-delta jakarta south-florida; do
  pnpm data:detail $r.nc $r-elevation.png
  cwebp -lossless -exact -z 9 $r-elevation.png -o public/textures/$r-elevation.webp
done
```

## 오늘의 지구 (USGS·NOAA)

`public/data/today.json`은 사이트를 배포할 때 `node scripts/fetch-today.ts`가 받아 씁니다.

| 자료      | 출처                                                                                                                | 내용                                                                                                    |
| --------- | ------------------------------------------------------------------------------------------------------------------- | ------------------------------------------------------------------------------------------------------- |
| 지진      | [USGS Earthquake Hazards Program](https://earthquake.usgs.gov/earthquakes/feed/v1.0/geojson.php) `4.5_week.geojson` | 지난 7일 규모 4.5 이상 지진(시각·규모·깊이·위치·설명·쓰나미 정보). 위치는 0.01°, 깊이는 1km 단위로 줄임 |
| 지자기 Kp | [NOAA SWPC](https://www.swpc.noaa.gov/products/planetary-k-index) `noaa-planetary-k-index.json`                     | 3시간 간격 행성 Kp 지수 최근 7일(56개)                                                                  |

두 자료 모두 미국 정부 공공 자료(퍼블릭 도메인)입니다. Pages 배포 워크플로가 매일 한국 시각 오전 6시(`cron: '0 21 * * *'`)와 main에 합칠 때마다 다시 받습니다. 받지 못하거나 응답이 이상하면(지진 0건, Kp 없음) 저장소에 들어 있는 마지막 자료로 배포합니다. 이때 Actions 실행 요약에 남겨 둔 자료의 기준 시각과 며칠 전 것인지가 경고로 뜹니다([운영 런북](RUNBOOK.md#오늘의-지구-자료가-갱신되지-않음)). 방문자 브라우저는 외부 API를 부르지 않고 이 파일만 읽으므로, API가 멈추거나 오프라인이어도 마지막 자료가 보입니다(화면에 기준 시각 표시). 자료 기준 시각이 48시간(갱신 간격 하루의 두 배: 하루 건너뛰거나 예약 실행이 늦는 것은 넘기고, 이틀 이어서 못 받으면 알림)보다 오래되면 화면이 마지막 갱신 시각과 함께 "자료가 오래됐습니다"를 알립니다. CI는 받지 않고 저장소의 자료로 테스트합니다. GitHub는 60일 동안 활동이 없는 저장소의 예약 실행을 멈추므로, 그때는 Actions에서 다시 켭니다.

Kp는 오로라 띠가 내려오는 지자기 위도와 밝기로 바꿉니다. G3·G4·G5(Kp 7·8·9)는 태양 폭풍 기능과 같은 값(지자기 위도 50·45·40°, 밝기 0.6·0.75·0.9)이고, 조용할 때(Kp 0\~3)는 지자기 위도 63\~67°의 옅은 띠입니다.

```bash
node scripts/fetch-today.ts   # public/data/today.json
```

## 인공위성 궤도

궤도 값은 아래 공개 자료에서 확인할 수 있는 궤도 종류·고도·경사각·정지 경도만 씁니다(`src/pages/simulator/model/military/satellites.ts`). 시각 0의 위치(위상)는 설명용이고, 실시간 궤도 요소(TLE)는 쓰지 않습니다.

| 위성                                            | 쓴 값                                           | 출처                                                |
| ----------------------------------------------- | ----------------------------------------------- | --------------------------------------------------- |
| 국제우주정거장                                  | 고도 약 420km, 경사각 51.64°                    | NASA                                                |
| 허블 우주 망원경                                | 고도 약 515km, 경사각 28.47°                    | NASA                                                |
| 랜드샛 9호                                      | 태양동기 705km(경사각 98.2°)                    | USGS·NASA                                           |
| 천리안위성 2A호 · 히마와리 9호 · GOES-East      | 정지궤도 128.2°E · 140.7°E · 75.2°W             | 기상청 국가기상위성센터 · JMA · NOAA                |
| 갈릴레오                                        | 고도 23,222km, 경사각 56°                       | EUSPA                                               |
| GPS                                             | 고도 약 20,180km, 경사각 55°, 궤도면 6개        | U.S. Space Force (gps.gov)                          |
| GLONASS                                         | 고도 약 19,100km, 경사각 64.8°                  | Roscosmos (GLONASS-IAC)                             |
| 일반 유형(통신 군집·정찰·조기경보·군 통신·방송) | 궤도 종류별 대표값(몰니야: 600×39,700km, 63.4°) | 궤도 역학 교과서 값. 실제 위성·배치를 나타내지 않음 |

전투기·함선 길이(F-15 19.4m, F-16 15.1m, T-50 13.1m, E-3 46.6m, KC-46 50.5m, B-2 날개폭 52.4m, MH-60 19.8m, 니미츠급 333m, 아이오와급 270m, 타이콘데로가급 173m, 알레이 버크급 155m 등)와 속도는 공개된 대표값입니다. 대형 항공기(A380급·747 화물기급·An-225급)는 실루엣 계열로만 나타냅니다. 모형은 모두 이 저장소에서 코드로 만들었고 외부 3D 에셋·상표·도장·로고는 쓰지 않았습니다. 훈련 장면의 공역·경로·편성은 가상입니다.

## 날씨 지구본

날씨 지구본(`/weather`)의 자료입니다. 모두 무료 공개 자료이고, 예보는 방문자 브라우저가 사이트 안 파일만 읽습니다(실시간 층은 아래 "방문자가 켤 때 받는 것"). 위쪽 표는 배포할 때마다(하루 두 번) 새로 만들어 `public/weather/data/`에 두며 저장소에는 넣지 않습니다.

| 자료                                                 | 출처                                                                                                                                                                                                              | 라이선스                                                                |
| ---------------------------------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ----------------------------------------------------------------------- |
| 열흘 예보(기온·비·눈·바람·기압·구름·파도·상층)       | [ECMWF IFS 공개 예보](https://www.ecmwf.int/en/forecasts/datasets/open-data) 0.25°, 0시·12시(UTC) 계산                                                                                                            | CC BY 4.0. "Contains modified ECMWF IFS open data (CC BY 4.0), © ECMWF" |
| 안개(시정)·대류 억제·너울                            | [NOAA GFS·GFS-Wave](https://registry.opendata.aws/noaa-gfs-bdp-pds/) 0.25°                                                                                                                                        | 퍼블릭 도메인                                                           |
| 지도에서 고르는 미국·독일 모델                       | [NOAA GFS](https://registry.opendata.aws/noaa-gfs-bdp-pds/)와 [DWD ICON·GWAM](https://www.dwd.de/EN/ourservices/opendata/opendata.html)을 [Open-Meteo 공개 저장소](https://registry.opendata.aws/open-meteo/)에서 | 퍼블릭 도메인(NOAA), CC BY 4.0(DWD·Open-Meteo)                          |
| 바닷물 온도와 평년과의 차이                          | [NOAA OISST v2.1](https://www.ncei.noaa.gov/products/optimum-interpolation-sst) 하루 분석                                                                                                                         | 퍼블릭 도메인                                                           |
| 위성 구름(지난 24시간, 3시간마다)                    | [NOAA GMGSI](https://registry.opendata.aws/noaa-gmgsi/) 적외선(GOES·Meteosat·히마와리)                                                                                                                            | 퍼블릭 도메인                                                           |
| 위성 사진(어제)                                      | [NASA GIBS](https://www.earthdata.nasa.gov/engage/open-data-services-software/earthdata-developer-portal/gibs-api) VIIRS NOAA-21                                                                                  | 공개(NASA EOSDIS 표기)                                                  |
| 세 모델 비교(7일), 지난 45일의 최고·최저(도시 624곳) | [Open-Meteo](https://open-meteo.com/) (ECMWF, NOAA GFS, DWD ICON)                                                                                                                                                 | CC BY 4.0, 비상업 무료                                                  |
| 공항 관측                                            | [NOAA 항공기상센터](https://aviationweather.gov/) METAR                                                                                                                                                           | 퍼블릭 도메인                                                           |
| 태풍과 경로                                          | [GDACS](https://www.gdacs.org/) (JTWC·NHC)                                                                                                                                                                        | 출처 표기                                                               |
| 지진, 경계가 올라간 화산                             | [USGS 지진](https://earthquake.usgs.gov/earthquakes/feed/)·[화산](https://volcanoes.usgs.gov/hans-public/api/volcano/)                                                                                            | 퍼블릭 도메인                                                           |
| 산불                                                 | [NASA FIRMS](https://firms.modaps.eosdis.nasa.gov/) VIIRS NOAA-20, 24시간                                                                                                                                         | 공개                                                                    |
| 오로라                                               | [NOAA SWPC OVATION](https://www.swpc.noaa.gov/products/aurora-30-minute-forecast)                                                                                                                                 | 퍼블릭 도메인                                                           |
| 위성 궤도(밝은 위성·정거장·스타링크)                 | [CelesTrak](https://celestrak.org/)                                                                                                                                                                               | 출처 표기                                                               |

### 방문자가 켤 때 받는 것

"지금" 탭의 층을 켜거나, 가까이 다가가거나, 받아 둔 도시에서 먼 자리를 고를 때만 브라우저가 받습니다. 받지 못하면 그 층만 비고 나머지는 그대로입니다.

| 자료                          | 받는 곳                                                                                                                                                                                                                                                                          | 새로움  | 이용 조건                    |
| ----------------------------- | -------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------- | ---------------------------- |
| 비행기                        | [OpenSky Network](https://opensky-network.org/), 기종은 [tar1090-db](https://github.com/wiedehopf/tar1090-db), 노선은 [adsbdb](https://www.adsbdb.com/)                                                                                                                          | 15분쯤  | 비상업 이용, 출처 표기       |
| 기상 특보                     | [세계기상기구 SWIC](https://severeweather.wmo.int/)가 모은 각 나라 기상청, 우리나라 땅은 [기상청 특보 현황](https://www.data.go.kr/data/15000415/openapi.do)(구역은 통계청 시·군·구 경계를 줄인 `scripts/weather/korea-areas.json`), [일본 기상청](https://www.jma.go.jp/bosai/) | 1시간   | 낸 기관 표기                 |
| 번개                          | [NOAA nowCOAST](https://nowcoast.noaa.gov/), [EUMETSAT](https://view.eumetsat.int/) LI                                                                                                                                                                                           | 5~15분  | 퍼블릭 도메인, EUMETSAT 표기 |
| 비 레이더                     | [RainViewer](https://www.rainviewer.com/api.html)                                                                                                                                                                                                                                | 10분    | 개인·비상업 이용, 출처 표기  |
| 웹캠                          | [Windy Webcams](https://api.windy.com/webcams)                                                                                                                                                                                                                                   | 몇 분   | 출처와 링크 표기             |
| 길·철도                       | [OpenFreeMap](https://openfreemap.org/)의 OpenStreetMap                                                                                                                                                                                                                          | 주마다  | ODbL, © OpenStreetMap 표기   |
| 먼 자리의 모델 비교·지난 45일 | [Open-Meteo](https://open-meteo.com/)                                                                                                                                                                                                                                            | 누를 때 | CC BY 4.0, 비상업 이용       |

비행기와 특보는 `.github/workflows/live.yml`이 `scripts/weather/now.ts`로 모아 릴리스 `live-data`에 올리고, 중계 서버 `relay/`(Cloudflare Worker)가 넘겨줍니다. 웹캠은 열쇠(`WINDY_KEY`)가, 기상청 특보는 공공데이터포털 열쇠(`KMA_KEY`)가 필요해 중계 서버만 부릅니다(둘 다 Worker 비밀값).

### 저장소에 둔 것

한 번 만들어 저장소에 둔 것(`public/weather/`)입니다.

| 파일                          | 출처와 만든 방법                                                                                                                                                                                                                                                                                                                                                                                      | 라이선스                 |
| ----------------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | ------------------------ |
| `places.json`                 | [GeoNames](https://www.geonames.org/) cities15000(인구 10만 이상, 우리나라는 모두), 한국어 이름은 Natural Earth 것을 먼저(`scripts/weather/places.py`)                                                                                                                                                                                                                                                | CC BY 4.0, 퍼블릭 도메인 |
| `lines.bin`, `roads.bin`      | [Natural Earth](https://www.naturalearthdata.com/) 50m 해안·국경·호수·주 경계, 10m 큰길·철도(`scripts/weather/places.py`)                                                                                                                                                                                                                                                                             | 퍼블릭 도메인            |
| `normals/`                    | [NASA POWER](https://registry.opendata.aws/nasa-power/) MERRA-2 하루 최고·최저 기온 1991~2020년에서 달마다 평균·10%·90%·1%·99%(`scripts/weather/normals.py`, 받을 양 약 5GB)                                                                                                                                                                                                                          | 공개(NASA POWER 표기)    |
| `tides/`                      | 검조소는 [TICON-4](https://www.seanoe.org/data/00980/109129/)(Hart-Davis, Dettmering, Seitz 2025, DGFI-TUM, doi:10.17882/109129), 검조소에서 먼 바닷가는 [EOT20](https://www.seanoe.org/data/00683/79489/) 세계 모형(Hart-Davis 외 2021, DGFI-TUM, doi:10.17882/79489)의 조석 상수에서 분조 12가지를 5도 칸으로(`scripts/weather/tides.py`). 보스턴에서 미국 해양대기청의 예측과 3분·10cm 안에서 맞음 | CC BY 4.0                |
| `sample/`                     | 위 예보를 줄인 지난 표본. 새 예보가 없을 때와 시험에 씀(`scripts/weather/sample.py`)                                                                                                                                                                                                                                                                                                                  | 위와 같음                |
| `src/pages/weather/ui/fonts/` | [Geist·Geist Mono](https://github.com/vercel/geist-font), [Sora](https://github.com/sora-xor/sora-font)                                                                                                                                                                                                                                                                                               | SIL OFL 1.1              |

다시 만들기(파이썬 3.12 이상):

```bash
pip install -r scripts/weather/requirements.txt
python scripts/weather/forecast.py public/weather/data   # 예보, 약 1.2GB를 받아 200MB로
python scripts/weather/models.py gfs /tmp/weather public/weather/data   # 미국 모델의 그림(icon이면 독일)
node scripts/weather/live.ts public/weather/data          # 지금 자료, 모델 비교
python scripts/weather/sample.py public/weather/data public/weather/sample
```

미션 "태양 폭풍 추적"의 자기 위도는 지구 자기장 쌍극자의 2025년 북쪽 끝(북위 80.8도, 서경 72.7도, [IGRF-14](https://www.ncei.noaa.gov/products/international-geomagnetic-reference-field))으로, 오로라가 내려오는 선은 [NOAA 우주기상예측센터의 Kp 표](https://www.swpc.noaa.gov/content/tips-viewing-aurora)로 셈합니다. 전력망이 위험한 선(오로라보다 3도 낮은 자기 위도)은 어림입니다.

미션 "소행성 막기"의 먼지 길은 받아 둔 지점 예보의 땅 위 10m 바람을 세 시간씩 이어 셈합니다. 먼지가 뜬 높이의 바람을 땅의 1.5배로 어림한 것이라 실제 먼지 확산 예보가 아닙니다.

색 막대의 범위와 배치는 참고한 화면을 잰 값입니다([대조표](WEATHER-REFERENCE.md)).

## 3D 모형(glTF)

`models/` 폴더에 glTF 모형을 넣으면 코드 모형 대신 쓰입니다([DEVELOPMENT.md "3D 모형 바꾸기"](DEVELOPMENT.md#3d-모형-바꾸기)). 넣은 모형의 저작자·라이선스·원본 주소는 [`models/README.md`](../models/README.md)의 출처 표에 적고, 여기에도 한 줄씩 옮깁니다. 지금 넣은 모형은 없습니다.

## 다시 만들기

```bash
# 1. ETOPO1 받기 (약 4.7MB)
curl -o etopo.nc "https://coastwatch.pfeg.noaa.gov/erddap/griddap/etopo180.nc?altitude%5B(-90.0):10:(90.0)%5D%5B(-180.0):10:(180.0)%5D"
# 2. three.js 반사 텍스처(바다 마스크) 받기
curl -o earth_specular_2048.jpg https://cdn.jsdelivr.net/gh/mrdoob/three.js@r160/examples/textures/planets/earth_specular_2048.jpg
# 3. 변환 (마지막 인자는 작은 화면용 1024 고도 텍스처)
pnpm data:elevation etopo.nc earth_specular_2048.jpg earth-elevation.png public/textures/land-elevation-512x256.u8 earth-elevation-1024.png
# 4. 무손실 WebP로 (픽셀 값이 그대로 남아야 침수 계산이 맞음)
cwebp -lossless -exact -z 9 earth-elevation.png -o public/textures/earth-elevation.webp
cwebp -lossless -exact -z 9 earth-elevation-1024.png -o public/textures/earth-elevation-1024.webp
```

이 절차로 만든 고도 텍스처 두 장과 육지 격자는 저장소의 파일과 픽셀까지 같습니다(2026-11-14 확인).

색·불빛 텍스처는 three.js 원본(`earth_atmos_2048.jpg`, `earth_lights_2048.png`)을 WebP로 바꾸고, 작은 화면용은 1024×512로 줄여 바꿉니다. 손실 압축이라 도구에 따라 바이트는 달라질 수 있습니다.

```bash
cwebp -q 82 earth_atmos_2048.jpg -o public/textures/earth-albedo.webp
cwebp -q 82 -resize 1024 512 earth_atmos_2048.jpg -o public/textures/earth-albedo-1024.webp
cwebp -q 80 earth_lights_2048.png -o public/textures/earth-lights.webp
cwebp -q 80 -resize 1024 512 earth_lights_2048.png -o public/textures/earth-lights-1024.webp
cwebp -q 80 -alpha_q 85 earth_clouds_1024.png -o public/textures/earth-clouds.webp
```
