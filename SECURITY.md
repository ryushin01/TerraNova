# 보안 정책

## 지원 범위

TerraNova는 서버·로그인·사용자 데이터가 없는 정적 웹 시뮬레이터(개인 프로젝트)입니다. 보안 수정은 `main`의 최신 버전에만 합니다.

## 취약점 제보

- 저장소 Security 탭 → Report a vulnerability(비공개 제보)로 알려 주세요. 공개 이슈에 취약점 내용을 쓰지 마세요.
- 제보에는 영향 범위, 재현 순서, 확인한 버전(`package.json`의 `version`)을 포함해 주세요.

## 비밀값

- 이 저장소는 비밀값을 쓰지 않습니다. 배포 워크플로(`.github/workflows/pages.yml`)는 `GITHUB_TOKEN` 권한(`contents: read`, `pages: write`, `id-token: write`)만 씁니다.
- `.env`와 `VITE_*` 변수에 비밀값을 넣지 않고, 유료 API 키를 쓰지 않습니다.
- 환경 변수는 `BASE_PATH`(하위 경로 빌드), `BASE_URL`(`pnpm screenshots` 대상), `E2E_PORT`(E2E 미리보기 서버 포트), `UPDATE_SNAPSHOTS`(시각 회귀 기준 이미지를 새로 만들 때)뿐이며 모두 공개 값입니다.

## 외부 입력 검사

- 공유 링크(`?s=`), 브라우저에 저장한 시나리오, 오늘의 지구 자료는 ArkType 스키마로 범위·종류까지 검사하고, 잘못되면 무시합니다(`model/world/snapshotSchema.ts`, `model/today/parse.ts`).
- 방문자 브라우저는 외부 API·CDN·분석·오류 수집 서비스를 부르지 않습니다. 오늘의 지구 자료(USGS·NOAA)는 배포할 때 받아 사이트 안 파일(`public/data/today.json`)로 넣고, 받지 못하면 마지막 자료로 배포합니다. E2E가 외부 요청이 없는지 확인합니다.
- 예외는 날씨 지구본(`/weather`, 1.17.0)입니다. "지금" 탭의 비행기·특보·번개·레이더·웹캠을 켜거나, 길이 보일 만큼 다가가거나, 받아 둔 도시에서 먼 자리를 고를 때만 공개 서비스를 부르고([목록](docs/data-sources.md#방문자가-켤-때-받는-것)), 고른 자리의 위도·경도 말고는 아무것도 보내지 않습니다.
- 중계 서버(`relay/`)는 우리 사이트의 요청만 받고 정해 둔 주소만 부르며, 열쇠(`WINDY_KEY`·`KMA_KEY`)는 Worker 비밀값으로만 둡니다.
- 앱 코드는 `fetch`를 직접 부르지 않고 ky(`shared/api`)로 부릅니다.

## 서비스 워커

- `public/sw.js`는 프로덕션에서만 등록하고, 캐시 이름의 버전과 미리 받을 목록은 빌드가 채웁니다(`scripts/vite-sw-version.ts`). 손으로 버전을 올리지 않습니다.
- 저장 키는 `terranova:*`이고, 옛 키(`earth-plan:*`)를 옮기는 코드는 지우지 않습니다.

## 의존성

- Dependabot이 매주 월요일 의존성 PR을 열고(`.github/dependabot.yml`), 통과한 것만 ryushin01 커밋으로 다시 만들어 병합합니다.
- 하위 의존성 보안 경고는 `pnpm-workspace.yaml`의 `overrides`로 고친 버전에 맞춥니다.
- 보안 헤더(CSP 등)는 GitHub Pages가 응답 헤더를 바꿀 수 없어 서버에서 붙이지 못합니다.
