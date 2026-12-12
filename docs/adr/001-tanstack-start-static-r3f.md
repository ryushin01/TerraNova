# ADR-001: TanStack Start 정적 사전 렌더링 + React Three Fiber, 서버 없는 GitHub Pages 배포

- 상태: 채택
- 날짜: 2026-11-12(0.1.0 첫 버전 기준)

## 1. 배경

3D 지구 위에서 재해를 일으키고 구조물로 막아 보는 시뮬레이터를 개인 프로젝트로 공개해야 합니다. 로그인·서버·유료 API 없이 누구나 열 수 있어야 하고, 한 번 방문하면 오프라인에서도 동작해야 합니다.

## 2. 검토한 대안

- 서버 렌더링(Node 서버) 배포
- 순수 클라이언트 SPA
- 실시간 외부 API(ADS-B·AIS, 지진 API)를 브라우저에서 직접 호출

## 3. 결정

- TanStack Start로 빌드 때 HTML을 사전 렌더링해 정적 파일(`dist/client`)로 배포하고, TanStack Router(파일 라우트)를 씁니다.
- 3D는 three.js + React Three Fiber 9 + drei와 직접 작성한 GLSL, 상태는 zustand. 3D 묶음(`GlobeCanvas`)만 `lazy`로 따로 받습니다.
- 배포는 GitHub Pages(`pages.yml`)이고, 오늘의 지구 자료(USGS·NOAA)는 배포할 때 받아 사이트 안 파일로 넣습니다.
- FSD 2.1 pages-first 구조(`app` → `pages` → `shared`)를 Steiger로 검사합니다.

## 4. 선택 이유

- 정적 호스팅이면 서버 비용·비밀값이 없고 서비스 워커로 오프라인 동작을 보장하기 쉽습니다([docs/DEVELOPMENT.md](../DEVELOPMENT.md#설치캐시)).
- 사전 렌더링으로 첫 화면(정지 이미지 포함)이 3D 코드 없이 바로 보입니다.
- 방문자 브라우저가 외부 API를 부르지 않아 장애·개인정보 걱정이 없습니다([SECURITY.md](../../SECURITY.md)).

## 5. 트레이드오프

- 오늘의 지구 자료는 배포 시점 기준이라 매일 오전 6시(KST) 예약 배포로 갱신합니다. 받지 못하면 마지막 자료를 씁니다.
- GitHub Pages는 응답 헤더를 바꿀 수 없어 CSP 같은 보안 헤더를 붙이지 못합니다.
- 저장소 이름 하위 경로(`/TerraNova/`)에서 서비스되므로 `BASE_PATH`를 모든 정적 파일 주소에 반영해야 합니다([docs/DEPLOYMENT.md](../DEPLOYMENT.md#하위-경로)).

## 6. 이후 변경

결정은 그대로이고, 그 위에 더한 것만 적습니다.

- 1.7.1: 사이트 안 자료 받기를 TanStack Query(캐시) + ky(HTTP)로 통일했습니다. 서버는 여전히 없습니다.
- 1.7.2: 외부 입력(공유 링크·저장값·오늘의 지구 자료)을 ArkType 스키마로 검사합니다.
- 1.9.0: React 19.3의 `<Activity>`(가려진 탭 쉬게 하기)와 `<ViewTransition>`(화면 이동)을 씁니다. 사전 렌더링한 HTML의 하이드레이션을 늦추지 않도록 처음 보이는 탭과 서버 HTML로 그려진 화면에는 넣지 않습니다([시퀀스 다이어그램](../sequence-diagrams.md#5-탭-바꾸기와-화면-이동)).
