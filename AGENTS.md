# AGENTS.md — TerraNova

AI 코딩 에이전트(Codex, Claude Code 등)가 이 저장소에서 일할 때 지킬 규칙입니다. 자세한 내용은 `docs/`와 `README.md`에 있습니다.

## 1. 프로젝트 개요

- 3D 지구 위에서 해수면 상승·화산·쓰나미·지진·소행성·태양 폭풍·산불·가뭄을 일으키고 거대 구조물로 막아 보는 웹 시뮬레이터입니다. 실제 궤도의 위성과 전투기 편대·함대 훈련, 대한민국 상공 곡예 비행·태평양 연합 훈련 장면(위성·군사 탭)도 보여 줍니다. 2026-11-20 EARTH_PLAN에서 이름을 바꿨습니다(1.0.1).
- 화면 축: 시뮬레이터(`/`)와 날씨 지구본(`/weather`, 1.16.0). 로그인 없음.
- 운영: https://ryushin01.github.io/TerraNova/ · Storybook https://ryushin01.github.io/TerraNova/storybook/

## 2. 기술 스택과 구조

- TanStack Start(정적 사전 렌더링) + TanStack Router, React 19.3(`Activity`·`ViewTransition`·`useEffectEvent`·`ref` prop), three.js·React Three Fiber 9·drei, 직접 작성한 GLSL, zustand, TanStack Query(사이트 안 자료 캐시)·ky(HTTP 호출, 앱 코드에서 `fetch` 직접 호출 대신), Tailwind CSS 4, Storybook 11.
- TypeScript는 두 판: 타입 검사는 TypeScript 7(`@typescript/native`의 `bin/tsc`), `typescript` 패키지는 6으로 둡니다(ESLint·Storybook·편집기용, typescript-eslint가 `<6.1`만 지원).
- **FSD 2.1, pages-first.** 층 순서(위→아래): `app` → `pages` → `shared`. 시뮬레이터에서만 쓰는 코드는 모두 `src/pages/simulator` 슬라이스(`api`·`lib`·`model`·`ui`)에, 날씨 지구본은 `src/pages/weather`(3D는 R3F 없이 three.js 클래스, 시뮬레이터를 가져다 쓰지 않음), 404는 `pages/not-found`, 여러 곳에서 쓰는 UI·유틸만 `shared`에 둡니다. `src/routes/`는 페이지를 연결만 합니다. `pnpm lint:fsd`(Steiger)로 검사하며 `src/routes`, `src/router.tsx`, 생성 파일은 뺍니다.
- 성능 규칙: 같은 모양을 여럿 그리면 인스턴스 메시로 묶습니다(지점 표식은 종류별 하나, `SiteMarkers`). 패널은 `useWorld` 대신 `useWorldSampled`로 읽습니다. 3D 장면은 `useWorld.getState()`로 매 프레임 읽습니다. 크기가 매 프레임 바뀌는 도형은 `args`로 넘기지 않고 `scale`·정점 수정으로 바꿉니다. 마운트 뒤 바꾸는 셰이더 값은 `ref.current.uniforms`에 씁니다.
- React 19.3 규칙: 가려진 탭은 `Tabs`가 `<Activity>`로 쉬게 합니다(처음 보이는 탭은 감싸지 않음: 감싸면 따로 늦게 하이드레이션되어 첫 입력을 놓침). 화면 전환은 `PageTransition`만 쓰고, 서버 HTML로 그려진 화면에는 `<ViewTransition>`을 넣지 않습니다. 이펙트 안에서 최신 값을 읽는 콜백은 `useEffectEvent`, `forwardRef` 대신 `ref` prop.
- 공용 훅은 `shared/lib/hooks.ts`(`useMediaQuery`·`usePrefersReducedMotion`·`useDocumentTitle`·`useInterval`·`useHydrated`·하이드레이션 전 입력을 살리는 `useEarlyInput`) 한 파일에(Steiger의 `shared/lib` 파일 수 한도 15), 한가할 때 실행은 `runWhenIdleAfterLoad`(`idle.ts`)를 씁니다.
- 고도 패치는 지구 셰이더 텍스처 16개 한도를 넘으면 안 됩니다(`detailPatches.test.ts`).
- 위성·군사: 계산은 `model/military/`(실제 단위 km·초·m/s), 보이게 키운 배율은 `motion.ts`의 `DISPLAY` 한 곳에만 둡니다(화면의 "표시 배율"과 같은 값). 훈련 장면(`exercise.ts`·`ExerciseLayer.tsx`)도 같은 배율·재질을 쓰고, 재해 규칙은 운항의 `trafficConditions`를 그대로 씁니다. 모형은 코드로 만든 저폴리만(상표·도장·로고 없음). 3D 모형은 운항 모형과 같은 재질을 써서 셰이더를 새로 컴파일하지 않고, 지구가 보인 뒤(`onReady`)에 올립니다. 군사 위성은 일반 유형 이름만 쓰고 위치는 설명용입니다.
- 자세한 내용: `docs/DEVELOPMENT.md`(구조, 모델, 셰이더, 캐시, 언어, 글꼴, 테스트, 접근성), `docs/FEATURES.md`(기능별 수치·규칙), `docs/DEPLOYMENT.md`, `docs/data-sources.md`, `docs/performance.md`, `docs/ARCHITECTURE.md`, `docs/sequence-diagrams.md`, `docs/DESIGN_SYSTEM.md`, `docs/RUNBOOK.md`, `docs/adr/`, `SECURITY.md`, `ROADMAP.md`.

## 3. 설치·개발 명령

- Node.js 26(`.nvmrc`, `engines`), pnpm 12(`packageManager`).

```bash
nvm use
corepack enable pnpm
pnpm install
pnpm dev   # http://localhost:3000
```

- 환경 변수(이름만): `BASE_PATH`(하위 경로 빌드, 예: `/TerraNova/`), `BASE_URL`(`pnpm screenshots` 대상), `E2E_PORT`(E2E 미리보기 서버 포트, 기본 4174, 다른 서버와 겹치면 바꿈), `UPDATE_SNAPSHOTS`(시각 회귀 기준 이미지를 새로 만들 때만 `missing`).
- 자료·도구 명령: `pnpm fonts`(화면 글자를 바꾼 뒤 한글 글꼴 다시 만들기, 원본을 바꾸면 `--all`), `pnpm poster`(지구본 정지 이미지, Storybook을 띄운 뒤), `pnpm screenshots`(README 화면), `pnpm data:elevation`, `pnpm data:detail`, `pnpm data:stars`(밤하늘 별), `pnpm data:albedo`(넓은 화면용 4K 지표), `pnpm data:clouds`(구름 2K·4K). 사용법은 각 스크립트 머리말.

## 4. 검사·테스트 명령

| 명령                                            | 내용                                                               |
| ----------------------------------------------- | ------------------------------------------------------------------ |
| `pnpm lint` / `pnpm lint:css` / `pnpm lint:fsd` | ESLint(React Hooks·jsx-a11y 포함) / Stylelint / Steiger(FSD)       |
| `pnpm format:check` / `pnpm format`             | Prettier 검사 / 정리(Markdown 포함)                                |
| `pnpm typecheck`                                | TypeScript 7 타입 검사                                             |
| `pnpm test`                                     | 단위·컴포넌트(jsdom, 3D 장면 그래프 포함)                          |
| `pnpm test:storybook`                           | 모든 스토리를 Chromium에서 렌더링 + `play` + axe(위반 시 실패)     |
| `pnpm test:coverage`                            | 단위 + 스토리(브라우저 모드) 커버리지, 로직 80%·전체 기준선        |
| `pnpm size`                                     | 코드 묶음 예산(size-limit, `.size-limit.js`), 먼저 빌드            |
| `pnpm build` / `pnpm build:all`                 | 사이트 빌드(`dist/client`) / 사이트 + Storybook                    |
| `pnpm test:e2e`                                 | 프로덕션 빌드 E2E(넘침·axe·키보드·흐름·오프라인·404), 먼저 빌드    |
| `pnpm lighthouse`                               | 접근성 ≥ 95, 권장사항·SEO ≥ 90, CLS ≤ 0.1은 실패, 성능·용량은 경고 |

- **`pnpm check`**(`scripts/check.ts`)가 CI와 같은 검사를 한 번에 돕니다: `static`(lint·lint:css·lint:fsd·format:check·typecheck) → `test`(test:coverage·요약 표) → `build`(build:all·size) → `e2e`(test:e2e) → `lighthouse`. 단계만 고르려면 `pnpm check static build`.
- CI(`.github/workflows/ci.yml`, PR·main 푸시)도 일마다 `pnpm check <단계>`를 부릅니다. 정적 검사·커버리지·빌드가 나란히 돌고, 빌드 결과(dist)를 E2E(3개로 나눔, `--shard`)와 Lighthouse가 다시 씁니다. 필수 검사 이름 `Lint · Typecheck · Test · Build · E2E`는 모든 일을 모으는 마지막 일입니다(이름을 바꾸면 브랜치 보호도 바꿔야 함). 문서만 바뀌면 정적 검사만 돕니다. pnpm 저장소·Playwright Chromium·Vite·Storybook 캐시를 씁니다(원격 캐시 없음). 실패할 때만 리포트·차이 이미지를 7일 올립니다.
- 시각 회귀(`e2e/visual.spec.ts`): 기준 이미지는 Linux CI 결과물(`e2e/visual.spec.ts-snapshots/*-linux.png`)이고 다른 OS에서는 건너뜁니다. 화면을 바꿨으면 CI 실패 리포트의 `*-actual.png`를 같은 이름으로 커밋합니다.
- 스토리 테스트와 E2E는 SwiftShader(소프트웨어 WebGL)로 돕니다. 처음 한 번 `pnpm exec playwright install chromium`.
- 커밋 때 husky가 lint-staged로 바뀐 파일에만 ESLint·Stylelint(`--fix`)와 Prettier를 돌립니다(`prepare`가 설치, CI에서는 실패해도 넘어감). 그래도 PR 전에 위 검사를 직접 돌립니다.
- 오프라인: `e2e/offline.spec.ts`가 첫 방문(서비스 워커를 막고 localhost 밖 요청을 모두 끊음)과 설치 뒤 다시 방문(`setOffline`)에서 재해 8종·구조물·정책·미션·훈련 장면·오늘의 지구·공유 링크·영어·모바일·404가 내용과 함께 뜨고 axe를 통과하며 외부 요청이 0건인지, `data/today.json`이 끊기거나 이상하면 내장 스냅숏(`api/today-snapshot.json`)과 `role="status"` 안내가 나오는지 봅니다. 새 화면·상태를 더하면 여기에도 더합니다. 스냅숏은 Pages 배포 워크플로가 매번 함께 갱신합니다(수동으로는 `node scripts/fetch-today.ts src/pages/simulator/api/today-snapshot.json`).
- **테스트 원칙: Testing Library.** 구현 세부가 아니라 사용자가 보는 동작을 검사하고, 요소는 역할·이름(`getByRole`)으로 찾습니다. 버그를 고치면 고치기 전에 실패하는 테스트를 함께 넣습니다. 도구: 단위·컴포넌트는 Vitest + Testing Library(`@testing-library/react`·`user-event`), 3D 장면은 `@react-three/test-renderer`, 화면 흐름은 Playwright E2E, 접근성은 axe(`@axe-core/playwright`로 WCAG 2.2 AA, Storybook addon-a11y로 스토리마다).

## 5. 코드 스타일

- TypeScript strict, `any`·`as` 단언·`@ts-ignore` 금지. 외부 입력(공유 링크 `?s=`, 저장값, 오늘의 지구 자료)은 ArkType 스키마로 범위·종류를 검사합니다(`model/world/snapshotSchema.ts`, `model/today/parse.ts`, 첫 화면 묶음에 넣지 않게 동적 `import`).
- Prettier(`prettier.config.js`): 세미콜론 없음, 작은따옴표, 끝 쉼표 `all`. Markdown도 검사 대상입니다(표 정렬 포함).
- 화면 문구는 `pages/simulator/ui/messages.ts`에 `[한국어, 영어]` 쌍으로 적고 `useT()`로 씁니다. 사건 기록은 `{ ko, en }`을 함께 만듭니다(`model/text.ts`의 `compose`).
- 화면 글자를 바꾸면 `pnpm fonts`를 다시 돌립니다(빠지면 `fonts.test.ts` 실패).
- 주석(1.9.1): 파일 머리에 역할을, 의미 있는 줄에 "왜"를 신입도 읽을 수 있게 한국어로 적습니다(뻔한 줄 생략, 테스트·스토리·데이터·생성 파일은 머리말만). 기존 주석은 그대로 둡니다(2026-12-08 기준). 코드를 고치면 주석도 함께 고칩니다. Tailwind 4는 주석·문서의 글자도 클래스 이름으로 읽으므로 주석에 쓰지 않는 클래스 이름을 적지 않고, 메서드 체이닝 줄 사이에는 주석을 넣지 않습니다(Prettier가 코드를 바꿈).
- 접근성(WCAG 2.2·KWCAG 2.2, 기본은 공통 규칙): 3D 지구도 키보드(화살표·`+`/`-`)와 같은 기능의 버튼·"지점으로 이동" 목록으로 쓸 수 있게, 결과·사건 알림은 `role="status"`(3초 안의 사건은 한 번에 묶어 읽음), 탭은 APG 패턴, 슬라이더는 `aria-valuetext`, 상태는 색과 글자를 함께, 동작 줄이기면 자동 회전 끔.
- 접근성 자동 검사는 axe(Storybook 스토리 테스트·Playwright E2E)와 Lighthouse 접근성 점수입니다. ESLint는 `@tanstack/eslint-config` + React Hooks 규칙 + `eslint-plugin-jsx-a11y` recommended이며, 스크롤 영역(`region`·`group`·`ol`)의 `tabIndex={0}`는 규칙 옵션으로 허용합니다. 지구본 조작 영역의 키 입력은 JSX `onKeyDown` 대신 DOM 이벤트로 받습니다(`GlobeViewport`). CSS는 Stylelint(`.stylelintrc.json`, `stylelint-config-standard`, Tailwind at-rule 허용).

## 6. Git·PR

- **흐름: GitHub Flow.** `main`에 직접 커밋·푸시하지 않습니다. 최신 `main`에서 브랜치를 만들어 PR로만 병합합니다. PR은 목적 하나로 작게, 본문에 무엇·왜·검사 결과를 적습니다.
- **브랜치 이름:** `feat/…`, `fix/…`, `refactor/…`, `docs/…`, `test/…`, `chore/…`, `release/…`(예: `feat/today-earth`, `docs/readme-screens`).
- **커밋 메시지: Conventional Commits.** `<타입>: <한국어 요약>`, 타입은 `feat`, `fix`, `refactor`, `perf`, `docs`, `test`, `style`, `chore`, `ci`, `build`. 버전을 올린 커밋·PR 제목은 끝에 `(x.y.z)`. 호환이 깨지면 본문에 `BREAKING CHANGE:`. 실제 예: `feat: 오늘의 지구 — 실제 지진·지자기 Kp, 오프라인에서도 마지막 자료 (1.5.0)`, `chore: 타입 검사를 TypeScript 7로, 단위 테스트를 vmThreads로`.
- **기여자는 ryushin01만 남깁니다(2026-11-21 사용자 결정).** 커밋 작성자는 늘 `ryushin0 <141554987+ryushin01@users.noreply.github.com>`입니다. 이 저장소는 백엔드 코드가 없으므로 `Co-Authored-By` 줄을 넣지 않습니다(백엔드 저장소만 `Co-Authored-By: <실제로 작업한 모델> <noreply@anthropic.com>`(모델 이름은 고정하지 않고 그 커밋을 만든 모델로 적음, 예: `Claude Fable 5.2`)). PR 본문 끝에는 `🤖 Generated with [Claude Code](https://claude.com/claude-code)`를 적습니다.
  - GitHub Actions가 커밋하는 워크플로는 작성자를 ryushin01로 설정합니다(`github-actions[bot]` 금지)(지금은 커밋하는 워크플로 없음).
  - Dependabot PR은 그대로 병합하지 않고, 같은 변경을 ryushin01 커밋으로 다시 만들어 PR로 병합합니다.
- **버전: Semantic Versioning.** 호환이 깨지면 주, 기능 추가는 부, 버그 수정·작은 개선은 수. `package.json`의 `version`, README 버전 배지(`version-x.y.z`), `CHANGELOG.md`를 한 번에 맞춥니다. 문서만 바뀐 PR은 보통 버전을 올리지 않습니다.
- **변경 기록: Keep a Changelog.** `CHANGELOG.md`에 최신 버전을 위에 `## x.y.z - YYYY-MM-DD`로 적습니다. 표준과 다른 점: 추가·변경·수정·제거 소제목 대신 요약 한 문단과 `새 기능:`·`고침:`·`테스트:` 같은 머리말 목록으로 적고, `[Unreleased]` 절은 쓰지 않습니다(버전을 올리는 PR에서 바로 적음).
- 병합은 squash(제목 끝 `(#번호)`). **CI가 통과하면 바로 병합**하고 CodeRabbit 리뷰는 기다리지 않습니다(이미 달린 맞는 지적은 반영).
- 공개 저장소라 Actions가 돕니다. Actions가 막히면 CI와 같은 검사를 로컬에서 돌려 대신합니다.

## 7. 배포·릴리스

- GitHub Pages(`.github/workflows/pages.yml`). **main 푸시마다 배포**하고(문서만 바뀌어도 배포), 매일 한국 시각 오전 6시·오후 6시에 오늘의 지구 자료(USGS·NOAA, `public/data/today.json`과 오프라인 스냅숏)와 날씨 지구본의 예보(`scripts/weather/`, `public/weather/data/`는 커밋하지 않음)를 받아 다시 배포합니다. Actions에서 **Run workflow**로 수동 배포.
- 빌드는 `BASE_PATH=/<저장소 이름>/ pnpm build:all`(저장소 이름에서 계산). 공개 자료만 쓰며 데모 모드·비밀값은 없습니다.
- 배포 뒤 사이트·Storybook 주소가 200인지 확인합니다.
- 릴리스: 병합 뒤 태그 `vX.Y.Z`, 제목 `vX.Y.Z — 요약`, 대상은 병합 커밋 전체 SHA, 본문은 CHANGELOG의 해당 절. 그 뒤 백업 `bash ~/Documents/Archive/Backup/backup.sh`.
- 보관함 계획 문서(`~/Documents/Obsidian Vault/01_Projects/TerraNova/`): `TerraNova v1.0.0 고도화 계획.md`, `TerraNova 1.5 오프라인·오늘의 지구·인구 이동·README.md` 등 `TerraNova *.md`(옛 이름의 계획 문서는 `01_Projects/EARTH_PLAN/EARTH_PLAN v1.0.0 고도화 계획.md`). 진행 기록을 날짜와 함께 남깁니다.
- 소개가 크게 바뀌면 프로필 저장소 `ryushin01/ryushin01` README 프로젝트 표(내용·기술·확인 칸)를 고칩니다. 버전 숫자는 Actions가 자동으로 고칩니다.

## 8. 보안·주의사항

- 비밀값·`.env`를 커밋하지 않습니다. 유료 API 키를 쓰지 않습니다.
- 방문자 브라우저는 외부 API를 부르지 않습니다(예외: 날씨 지구본의 실시간 층·길·먼 자리의 모델 비교, `docs/data-sources.md`). 오늘의 지구 자료는 배포할 때 받아 `public/data/today.json`에 넣습니다(받지 못하면 마지막 자료로 배포하고 Actions 실행 요약에 경고). E2E가 외부 요청 없음을 확인합니다.
- 서비스 워커 캐시 버전과 미리 받을 목록은 빌드가 채웁니다(`scripts/vite-sw-version.ts`). 손으로 버전을 올리지 않습니다.
- 저장 키는 `terranova:*`입니다. 옛 키(`earth-plan:*`)를 옮기는 코드(`readMigrated`)를 지우지 않습니다.
- 공유 링크(`?s=`)는 불러올 때 모든 값을 범위·종류까지 검사하고, 잘못되면 무시합니다.
- 자료·글꼴·아이콘을 새로 넣으면 README 출처 표와 `docs/data-sources.md`에 저작자·라이선스·원본을 적습니다(ETOPO1은 NOAA 인용 문헌 유지, Orbit 아이콘은 CC BY 3.0 표기). 도시 고도·인구·피해 규모는 대략값이므로 교육·탐색용이라고 밝힙니다.

- CI·배포·릴리스 상태는 명령 결과(`gh run`, `gh release`, `curl`)로 확인한 것만 말합니다.
- 먼저 묻기: 새 런타임 의존성, 빌드 설정(`vite.config.ts`, `tsconfig.json`, `playwright.config.ts`, `lighthouserc.cjs`, 워크플로) 변경.
- 절대 금지: 비밀값을 `VITE_*`에 넣기, `.env` 커밋, `eslint-disable`·`--no-verify`로 검사 우회, `main` 직접 푸시.

## 9. 공통 규칙

규칙은 3계층입니다. 1층 전역(`~/.claude/CLAUDE.md`, OpenCode는 `~/.config/opencode/AGENTS.md`로 같은 파일) → 2층 ryushin01 공통(`~/Documents/GitHub/CLAUDE.md`, Claude Code만 읽음) → 3층 이 파일. 충돌하면 이 파일이 우선합니다. 2층을 읽지 못하는 도구를 위해 핵심을 아래에 요약합니다.

- 답변·커밋·PR·문서·코드 주석은 한국어로 씁니다.
- 묻지 않고 끝까지 진행하고 결과를 한 번에 보고합니다. 비용이 드는 일, 비밀값 새로 만들기, 디자인 결정, 되돌리기 어려운 일, 다른 조직 저장소에 공개로 글 올리기는 진행 전에 보고하고 결정을 받습니다.
- 사용자의 진행 중인 작업(커밋하지 않은 변경, 원격에 없는 브랜치)을 건드리지 말고 `git worktree add /tmp/<이름> -b <브랜치> origin/main`에서 작업한 뒤 worktree를 지웁니다.
- 다른 세션에 공지할 때는 Paseo ryushin01 그룹 세션에만 보냅니다(Etc 그룹·다른 계정 세션 제외).

## 10. 결정·WBS

- 질문·답·결정 전문은 [`docs/DECISIONS.md`](docs/DECISIONS.md)에 남기고, 핵심 결정만 아래에 한 줄로 더합니다.
- 작업 분해는 파트별 [`docs/wbs/`](docs/wbs/README.md)에 씁니다.

### 결정

- 아직 없음
