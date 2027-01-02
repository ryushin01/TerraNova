# 아키텍처

## 시스템 개요

서버가 없는 정적 웹 앱입니다. 빌드가 HTML을 사전 렌더링하고(TanStack Start), 브라우저에서 React 19.3과 three.js(React Three Fiber)가 3D 지구를 그립니다. 방문자 브라우저는 날씨 지구본의 실시간 층을 켤 때 말고는 외부 요청을 하지 않습니다.

| 구성                | 내용                                                                                                                                                                                |
| ------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- |
| 라우팅              | TanStack Router 파일 라우트(`src/routes/`). 연결만 하고 화면은 `pages`가 그립니다                                                                                                   |
| 화면 구조           | FSD 2.1 pages-first: `app` → `pages` → `shared`. 시뮬레이터 코드는 모두 `src/pages/simulator`, 날씨 지구본은 `src/pages/weather`                                                    |
| 3D                  | three.js + React Three Fiber 9 + drei, 직접 작성한 GLSL(`pages/simulator/lib/shaders.ts`)                                                                                           |
| 상태                | zustand 스토어(`model/world`), 패널은 솎은 상태(`useWorldSampled`), 3D 장면은 `useWorld.getState()`                                                                                 |
| 자료 캐시·호출      | TanStack Query(캐시) + ky(HTTP). 앱 코드는 `fetch`를 직접 부르지 않음                                                                                                               |
| 외부 입력 검사      | ArkType(공유 링크 `?s=`, 저장 시나리오, 오늘의 지구 자료)                                                                                                                           |
| 가려진 탭·화면 전환 | 가려진 탭은 React `<Activity>`로 쉬게 하고(`shared/ui/tabs`), 화면 이동은 `<ViewTransition>`으로 겹쳐 바꿈(`shared/ui/page-transition`). 첫 방문의 하이드레이션에는 둘 다 넣지 않음 |
| 스타일              | Tailwind CSS 4(`src/app/styles/index.css`의 `@theme` 토큰)                                                                                                                          |
| 오프라인            | 서비스 워커(`public/sw.js`, 버전·미리 받기 목록은 빌드가 채움)                                                                                                                      |

## 시뮬레이션과 렌더링 분리

- 시뮬레이션 엔진은 순수 함수(`model/world`)이고, `model/frame.ts`가 스토어 상태를 매 프레임 셰이더 입력(태양 방향, 파면, 화산재, 폭풍, 오로라)으로 바꿉니다.
- 크기가 매 프레임 바뀌는 도형은 `args`로 넘기지 않고 `scale`·정점 수정으로 바꾸고, 마운트 뒤 바꾸는 셰이더 값은 `ref.current.uniforms`에 씁니다.
- 위성·군사 계산은 `model/military/`(실제 단위 km·초·m/s), 보이게 키운 배율은 `motion.ts`의 `DISPLAY` 한 곳에만 둡니다.
- 고도 패치는 지구 셰이더 텍스처 16개 한도를 넘지 않습니다(`detailPatches.test.ts`).
- 탈것 3D 모형은 코드로 만든 저폴리가 기본이고, 저장소 맨 위 `models/`에 종류 이름의 glTF를 넣으면 지구가 보인 뒤 바꿔 끼웁니다(`ui/globe/customModels.ts`, 모두 재질 하나를 써서 새 셰이더를 컴파일하지 않음).

자세한 모델·셰이더·성능 규칙은 [개발 가이드](DEVELOPMENT.md), [성능](performance.md), 자료 출처는 [데이터 출처](data-sources.md)에 있습니다.

## 데이터 흐름

1. 배포 워크플로가 USGS 지진·NOAA 지자기 Kp를 받아 `public/data/today.json`과 코드에 넣는 오프라인 스냅숏(`api/today-snapshot.json`)을 갱신합니다(`scripts/fetch-today.ts`).
2. 빌드가 사이트와 Storybook을 `dist/client`에 만듭니다(`BASE_PATH`로 하위 경로 반영). 이때 Vite 플러그인이 서비스 워커의 캐시 버전·미리 받기 목록(`scripts/vite-sw-version.ts`)과 RSS 피드 `feed.xml`(`scripts/vite-feed.ts`, 오늘의 지구 자료와 CHANGELOG)을 만듭니다.
3. 브라우저는 사이트 안 파일(`textures/`, `data/`, 글꼴)만 받고, 서비스 워커가 한 번 방문 뒤 오프라인 동작을 맡습니다.

흐름을 시간 순서로 그린 그림은 [시퀀스 다이어그램](sequence-diagrams.md)에 있습니다.

날씨 지구본은 따로 흐릅니다. 배포 워크플로가 `scripts/weather/`로 공개 예보를 받아 층 그림(`f/<층>/<시각>.webp`, 밝기가 값)과 5도 칸마다의 지점 파일(`p/<줄>-<칸>.bin`)로 나눠 두고, 미국·독일 모델은 층 그림만 같은 모양으로 `gfs/`·`icon/`에 두고 고를 때 받습니다. 브라우저는 보는 층·시각과 고른 자리의 파일만 받습니다. 3D는 React Three Fiber 없이 three.js 클래스(`ui/globe/WeatherGlobe.ts`)가 그리고, React는 바뀐 상태만 `set()`으로 넘깁니다(매 프레임 React가 다시 그리지 않음).

미션은 형제 사이트 Original Universe의 우주 지도와 이어집니다. 우주 지도가 주소에 `mission`과 `run=<판>.<길>.<시간>.<점수>`를 담아 보내면 `model/mission.ts`가 검사해 읽고, 고른 자리의 지점 예보로 판정합니다. 가장 좋은 점수는 두 사이트가 함께 보는 `localStorage`의 `terranova:missions`에 남습니다. 미션 창은 미션을 열 때만 받습니다.

실시간 층(1.17.0)은 켰을 때만 받습니다. 브라우저가 바로 부를 수 있는 것(레이더·번개·길)은 바로, 열쇠가 필요하거나 서비스가 브라우저를 막는 것은 중계 서버 `relay/`(Cloudflare Worker, 우리 사이트의 요청만 받음)를 거칩니다. 비행기와 특보는 GitHub 작업 `live.yml`이 15분·1시간마다 모아 릴리스 `live-data`에 올린 파일을 중계 서버가 넘깁니다(OpenSky는 Worker를 막고, 특보 원본은 160MB라 그 자리에서 풀 수 없음). 질의는 `api/now.ts`, 자료의 모양은 `model/now.ts`, 그리기는 `ui/globe/`의 `planes`·`alerts`·`radar`·`roads`, 켜고 누르는 것은 `ui/useNow.ts`·`ui/NowCard.tsx`가 맡습니다.

## 배포 구조

GitHub Pages(`pages.yml`)에 main 푸시마다, 그리고 매일 한국 시각 오전 6시와 오후 6시에 배포합니다. 자세히는 [배포](DEPLOYMENT.md).

## 결정 기록

- [ADR-001: TanStack Start 정적 사전 렌더링 + React Three Fiber, 서버 없는 GitHub Pages 배포](adr/001-tanstack-start-static-r3f.md)
