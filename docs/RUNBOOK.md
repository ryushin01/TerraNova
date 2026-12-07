# 운영 런북

운영은 GitHub Pages의 정적 사이트(https://ryushin01.github.io/TerraNova/)입니다. 서버·DB가 없어 운영 장애는 배포 실패, 오늘의 지구 자료 갱신 실패, 배포 직후 옛 화면 문제로 한정됩니다.

## 확인할 곳

| 무엇                  | 어디서                                                             |
| --------------------- | ------------------------------------------------------------------ |
| 배포 상태             | `gh run list --workflow pages.yml`, Actions의 **Pages** 워크플로   |
| 사이트·Storybook 응답 | `curl -I https://ryushin01.github.io/TerraNova/`, `.../storybook/` |
| CI                    | `gh pr checks`, Actions의 **CI** 워크플로                          |

## 심각도

| 등급 | 예                                        | 조치                          |
| ---- | ----------------------------------------- | ----------------------------- |
| 높음 | 사이트가 열리지 않음, 3D 지구가 뜨지 않음 | 바로 되돌리기(아래)           |
| 중간 | 한 재해·패널만 오작동                     | 수정 PR                       |
| 낮음 | 오늘의 지구 자료가 하루 늦음              | 다음 예약 배포 또는 수동 배포 |

## 되돌리기

1. `gh run list --workflow pages.yml`로 직전 정상 배포를 찾습니다.
2. 문제 커밋을 `git revert`한 PR을 만들어 병합하면 main 푸시로 다시 배포됩니다. 이미 병합된 정상 상태로 되돌릴 때는 Actions에서 **Run workflow**로 `main`을 다시 배포합니다([배포](deployment.md#직접-실행)).
3. 배포 뒤 사이트와 Storybook 주소가 200인지 확인합니다.

## 자주 생기는 문제

### 오늘의 지구 자료가 갱신되지 않음

- 배포 때 USGS·NOAA가 응답하지 않으면 `scripts/fetch-today.ts`가 저장소의 마지막 자료를 그대로 두고 배포합니다(실패하지 않음). 화면은 마지막 자료로 보입니다.
- 외부가 복구된 뒤 Actions에서 **Run workflow**로 다시 배포하면 새 자료가 들어갑니다. 자료 파일까지 받지 못한 브라우저는 코드에 넣은 스냅숏과 "오프라인 자료로 표시 중" 안내를 보여 줍니다.

### 배포 직후 열어 둔 화면이 멈춤

- 사라진 코드 조각(`vite:preloadError`)을 받지 못하면 화면이 한 번 새로고침합니다(1분 안에 다시 실패하면 반복하지 않음). 서비스 워커는 새 버전이 켜질 때 옛 캐시를 지웁니다([개발 가이드](development.md#설치캐시)).

### 배포가 "산출물을 찾지 못함"으로 실패

- 1.9.2까지는 한 일 안에서 올리자마자 배포해, 올린 산출물이 목록에 잡히기 전이라 "No artifacts named github-pages"(0개)로 실패할 때가 있었습니다. 같은 실행을 다시 돌리면 산출물이 둘이 되어 "Multiple artifacts"로 또 실패합니다.
- 1.9.3부터 빌드(`build`)와 배포(`deploy`)가 다른 일입니다. 배포 일만 실패하면 **Re-run failed jobs**로 배포만 다시 돌립니다. 그래도 안 되면 Actions에서 **Run workflow**로 새 실행을 겁니다(`gh workflow run pages.yml --ref main`).

### 하위 경로에서 파일이 404

- 빌드에 `BASE_PATH=/TerraNova/`가 빠졌는지 확인합니다. 워크플로는 저장소 이름에서 계산합니다. `public`의 파일은 `import.meta.env.BASE_URL`을 앞에 붙여 부릅니다([배포](deployment.md#하위-경로)).

### 시각 회귀 테스트가 CI에서만 실패

- 기준 이미지는 Linux CI 결과물만 씁니다. 화면을 의도해서 바꿨다면 CI 실패 리포트의 `*-actual.png`를 같은 이름으로 커밋합니다([개발 가이드](development.md#시각-회귀프레임-기록)).

### 첫 화면에서 슬라이더·버튼이 늦게 반응하거나 E2E가 첫 입력을 놓침

- 처음 보이는 화면을 `<Activity>`나 `<ViewTransition>`으로 감쌌는지 확인합니다. `<Activity>` 안쪽은 따로 늦게 하이드레이션되고, 서버 HTML에 든 `<ViewTransition>`은 첫 방문에 전환을 돌려 입력을 막습니다. 처음 보이는 탭은 감싸지 않고(`Tabs`), 화면 전환은 `PageTransition`만 씁니다([개발 가이드](development.md#가려진-탭과-화면-전환)).

## 사후 분석

장애를 수습한 뒤 원인·영향·조치를 PR 본문과 `CHANGELOG.md`에 남기고, 재발 방지 테스트를 함께 넣습니다.
