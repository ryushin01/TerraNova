# 디자인 시스템

EnduroSat 스타일(검은 우주 배경, 하늘색 포인트, 대문자 라벨, 각진 모서리)을 참고한 어두운 단일 테마입니다. 토큰은 `src/app/styles/index.css`의 `@theme`(Tailwind CSS 4)에 있습니다.

## 색

| 토큰                                               | 값                                | 쓰임                   |
| -------------------------------------------------- | --------------------------------- | ---------------------- |
| `--color-space`                                    | `#000`                            | 배경                   |
| `--color-panel` / `--color-panel-solid`            | `rgb(8 10 14 / 88%)` / `#0b0e13`  | 패널 바탕              |
| `--color-ice`                                      | `#daf2ff`                         | 본문 글자              |
| `--color-muted`                                    | `#9aa5b1`                         | 보조 글자              |
| `--color-line` / `--color-line-strong`             | ice 18% / 40%                     | 경계선                 |
| `--color-accent` / `--color-accent-strong`         | `#00a1ff` / `#33b4ff`             | 포인트·초점            |
| `--color-warn` / `--color-danger` / `--color-safe` | `#fc6a18` / `#ff6b6b` / `#3ddc97` | 상태(글자와 함께 표시) |
| `--color-steel`                                    | `#23232c`                         | 비활성 면              |

## 글꼴

영문·숫자는 Epilogue(Variable), 한글은 페이퍼로지입니다. 제목·라벨(`--font-display`)과 본문(`--font-sans`)이 같은 짝을 씁니다. 한글은 화면에 쓰는 글자만 담은 조각 파일이고, 화면 글자를 바꾸면 `pnpm fonts`를 다시 돌립니다(빠지면 `fonts.test.ts` 실패).

## 모양과 유틸리티

- 모서리 `--radius-xs: 2px`. `.label-caps`(작은 대문자 라벨), `.display-num`(숫자용 서체·자리 맞춤).
- `:focus-visible`은 2px `--color-accent` 외곽선, `prefers-reduced-motion: reduce`이면 전환·애니메이션을 사실상 끕니다.
- 조작 요소는 최소 높이 44px(`min-h-11`)를 씁니다.
- 움직임: 404·오류 화면에서 처음 화면으로 갈 때 두 화면이 겹쳐 바뀝니다(브라우저 기본 교차 페이드, 따로 정한 시간·곡선 없음). 첫 방문에는 전환이 없고, 동작 줄이기에서는 바로 바뀝니다.

## 공용 컴포넌트(`src/shared/ui`)

각 컴포넌트 옆에 Storybook 스토리(axe 검사)와 테스트가 있습니다(`PageTransition`은 보이는 모양이 없어 테스트만).

| 컴포넌트         | 내용                                                                                     |
| ---------------- | ---------------------------------------------------------------------------------------- |
| `Button`         | `buttonClasses`로 버튼 모양 링크도 만듦                                                  |
| `Tabs`           | APG 탭 패턴(화살표·Home·End, roving tabindex). 가려진 탭의 내용은 `<Activity>`로 쉬게 함 |
| `RangeField`     | 슬라이더, 값은 `aria-valuetext`로 전달                                                   |
| `SelectField`    | 직접 그린 화살표(`aria-hidden`)를 쓰는 셀렉트                                            |
| `ChoiceGroup`    | `fieldset` + 라디오 버튼 묶음                                                            |
| `StatusMessage`  | 결과 알림(`role="status"`), 톤(info·error)                                               |
| `MessageScreen`  | 404·오류 안내 틀                                                                         |
| `PageTransition` | 화면 이동 때 겹쳐 바뀌는 전환(React `<ViewTransition>`)                                  |

접근성 기준은 [개발 가이드](DEVELOPMENT.md#접근성)에 있습니다.
