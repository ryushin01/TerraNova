# 배포

`main`에 올라가면 `.github/workflows/pages.yml`이 GitHub Pages에 배포합니다. 사이트를 빌드해 올리는 일(`build`)과 GitHub Pages에 배포하는 일(`deploy`)로 나뉘어 있어, 배포만 실패하면 배포 일만 다시 실행할 수 있습니다([운영 런북](RUNBOOK.md#배포가-산출물을-찾지-못함으로-실패)).

배포 일의 마지막에 `scripts/verify-deploy.ts`가 운영 주소가 200이고 이번 실행이 올린 것인지(빌드가 넣은 `deploy.txt`의 커밋·실행 번호) 15초 간격으로 10번까지 확인합니다. 아니면 실행이 실패로 표시되며 자동으로 되돌리지는 않습니다.

| 주소                                             | 내용        |
| ------------------------------------------------ | ----------- |
| https://ryushin01.github.io/TerraNova/           | 시뮬레이터  |
| https://ryushin01.github.io/TerraNova/weather/   | 날씨 지구본 |
| https://ryushin01.github.io/TerraNova/storybook/ | Storybook   |

## 하위 경로

Pages 주소는 저장소 이름 아래(`/TerraNova/`)라서, 빌드할 때 `BASE_PATH`로 경로 접두사를 넘깁니다. 배포 워크플로는 이 값을 저장소 이름에서 계산합니다.

```bash
BASE_PATH=/TerraNova/ pnpm build:all
```

- `vite.config.ts`의 `base`와 TanStack Router의 `basepath`가 이 값을 씁니다. 기본값은 `/`입니다.
- 텍스처·파비콘처럼 `public`에 있는 파일은 `import.meta.env.BASE_URL`을 앞에 붙여 부릅니다(`src/shared/config`).
- 없는 주소에는 GitHub Pages가 `404.html`을 내줍니다. 이 파일은 빌드가 TanStack Start의 SPA 셸(본문 없이 문서 틀만 있는 HTML, `vite.config.ts`의 `spa`)로 만들고, 브라우저에서 라우터가 404 안내를 그립니다. 첫 화면(`index.html`)은 지금처럼 내용까지 사전 렌더링합니다.
- 공유 링크(`?s=`)는 현재 주소를 바탕으로 만들므로 하위 경로에서도 그대로 동작합니다.

## 날씨 지구본의 실시간 자료

- `.github/workflows/live.yml`이 15분마다 비행기를, 한 시간마다 특보를 모아 릴리스 `live-data`(시험판으로 표시, 버전이 아님)의 파일을 갈아 끼웁니다. 사이트는 다시 배포하지 않습니다.
- 중계 서버는 `https://terranova-relay.ryushin01.workers.dev`(`relay/`)입니다. 코드를 바꾸면 이 Mac에서 `cd relay && npx wrangler@4 deploy`로 올립니다. 비밀값은 `WINDY_KEY`(웹캠)와 `KMA_KEY`(기상청 특보)입니다.

## 날씨 지구본의 예보

배포 일이 빌드 전에 `scripts/weather/forecast.py`와 `scripts/weather/live.ts`로 예보를 받아 `public/weather/data/`(약 350MB)에 만듭니다. 지도에서 고르는 미국·독일 모델의 그림(`scripts/weather/models.py`, 약 120MB)은 오래 걸려 `models` 작업이 나란히 만들고, 빌드가 산출물로 받아 `gfs/`·`icon/`에 넣습니다. main 푸시마다, 그리고 매일 한국 시각 오전 6시와 오후 6시에 돕니다.

- 비밀값이 없습니다(모두 로그인 없는 공개 자료). 파이썬 꾸러미는 `scripts/weather/requirements.txt`에만 있고 사이트에는 들어가지 않습니다.
- GitHub Pages는 1GB까지입니다. Storybook이 `public/`을 통째로 베껴 예보가 두 벌이 되므로 올리기 전에 `storybook/weather/data`를 지웁니다(스토리는 표본 예보를 씀). 전체 크기는 그 단계의 기록에 남습니다.
- 앞 배포에서 만든 예보를 Actions 캐시(`weather-*`)에 남겨 둡니다. 새 계산이 아직 없으면 다시 받지 않고 그대로 쓰며, 받다가 실패해도(30분 제한) 배포는 지난 예보로 이어집니다. 미국·독일 모델은 만들지 못하면 그 모델을 고를 때 안내가 나오고 ECMWF로 돌아옵니다. 캐시도 없으면 저장소의 표본이 "지난 표본" 안내와 함께 나옵니다.
- GitHub Pages는 사이트 1GB, 한 달 전송 100GB가 권장 한도입니다. 첫 화면에 받는 예보는 약 1MB이고, 층을 바꾸거나 재생할 때 한 장에 수십 KB씩 더 받습니다.

## 검색·공유

- 문서 머리에 canonical(`https://ryushin01.github.io/TerraNova/`)과 Open Graph·트위터 카드를 넣습니다. 미리보기 이미지는 `public/og-image.jpg`(1200×630, 로고와 이름)이고, 주소는 `src/shared/config`의 `SITE_URL`·`OG_IMAGE`에 있습니다. 로고(`public/logo.jpg`)가 바뀌면 파비콘·앱 아이콘·미리보기 이미지를 다시 만듭니다.
- RSS 피드(`https://ryushin01.github.io/TerraNova/feed.xml`)는 빌드가 `scripts/vite-feed.ts`로 `dist/client/feed.xml`에 넣습니다. 오늘의 지구 자료(`public/data/today.json`)와 `CHANGELOG.md`만 읽고 외부 요청이 없으며, 같은 입력이면 같은 결과입니다. 매일 두 번의 예약 배포가 자료를 새로 받은 뒤 빌드하므로 피드도 함께 갱신됩니다. 페이지 머리에 자동 발견 링크(`src/routes/__root.tsx`)가 있고, 주소는 `src/shared/config`의 `FEED_URL`입니다. 사이트맵에는 넣지 않습니다.
- `public/sitemap.xml`은 검색 엔진에 직접 제출합니다. 저장소 이름 하위 경로(프로젝트 페이지)라 `robots.txt`는 도메인 루트에 둘 수 없어 두지 않습니다.

## 캐시

서비스 워커 캐시 이름에는 빌드할 때 버전이 들어가므로([개발 가이드](DEVELOPMENT.md#설치캐시)), 배포하면 다시 방문한 브라우저가 바뀐 코드·텍스처만 새로 받고 옛 캐시를 지웁니다. 배포 직후 열려 있던 화면은 사라진 코드 조각을 받지 못하면 한 번 새로고침합니다.

## 이름 변경 (1.0.1)

2026-11-20 EARTH_PLAN에서 TerraNova로 이름을 바꿨습니다. GitHub는 옛 저장소 주소(`github.com/ryushin01/EARTH_PLAN`)를 새 저장소로 넘겨 주지만, 옛 사이트 주소(`ryushin01.github.io/EARTH_PLAN/`)는 넘겨 주지 않아 404가 됩니다. 같은 출처(`ryushin01.github.io`)라 브라우저에 남은 값은 이렇게 이어받습니다.

- 저장한 시나리오·화면 언어: 옛 키(`earth-plan:*`)에 값이 있으면 처음 읽을 때 새 키(`terranova:*`)로 옮깁니다(`readMigrated`). 저장 공간이 모자라 옮기지 못하면 옛 값을 지우지 않고 옛 키에 계속 씁니다(같은 출처의 다른 프로젝트와 저장 공간을 함께 씀).
- 서비스 워커 캐시: 새 서비스 워커가 활성화될 때 옛 이름(`earth-plan-*`) 캐시를 지웁니다.

## 직접 실행

Actions 탭에서 **Pages** 워크플로를 고르고 **Run workflow**를 누르면 `main`을 다시 배포합니다.

## 되돌리는 방법

GitHub Pages에는 이전 배포로 돌리는 단추가 없습니다. 문제 커밋을 되돌리는 PR을 병합해 다시 배포합니다(`main`에 직접 푸시하지 않음). 배포 직후 문제가 생기면 원인을 고치기 전에 먼저 되돌립니다.

1. 문제 배포의 커밋을 찾습니다: `gh run list -w pages.yml -L 10`. 예약 배포(`schedule`)부터 문제면 코드가 아니라 그날 받은 오늘의 지구 자료일 수 있습니다([운영 런북](RUNBOOK.md#오늘의-지구-자료가-갱신되지-않음))
2. 되돌리는 PR을 만들어 병합합니다.

   ```bash
   git fetch origin && git switch -c fix/revert-<PR 번호> origin/main
   git revert --no-commit <커밋>      # 여러 개면 최신 것부터
   git commit -m "fix: <무엇>을 되돌림"
   git push -u origin fix/revert-<PR 번호>
   gh pr create --fill && gh pr checks --watch
   gh pr merge --squash
   ```

3. `main`에 올라가면 `Pages`가 다시 배포합니다.

옛 `Pages` 실행을 다시 돌리는 방법(`gh run rerun`)은 기대지 않습니다. 산출물이 둘이 되어 배포가 실패할 수 있고, 되더라도 매일 오전 6시 예약 배포가 `main`의 문제 코드를 다시 올립니다.

### 되돌린 뒤 확인

- `gh run list -w pages.yml -L 3`: 되돌린 커밋의 `Pages`가 성공했는지
- 시뮬레이터 https://ryushin01.github.io/TerraNova/ 와 Storybook https://ryushin01.github.io/TerraNova/storybook/ 이 200이고 3D 지구가 뜨는지
- 버전: 화면에 버전 표시가 없습니다. 피드 https://ryushin01.github.io/TerraNova/feed.xml 의 `TerraNova v<버전> 릴리스` 가운데 가장 높은 버전이 되돌린 커밋의 `CHANGELOG.md`와 같은지 봅니다. 버전을 올리지 않은 변경이면 `Pages` 실행의 커밋(`gh run view <실행 번호> --json headSha`)으로 확인합니다
