# 시퀀스 다이어그램

주요 흐름을 시간 순서로 그린 그림입니다. 이름은 실제 파일·함수 이름이고, 구조 설명은 [아키텍처](ARCHITECTURE.md), 자세한 규칙은 [개발 가이드](DEVELOPMENT.md)에 있습니다. 흐름이 바뀌면 이 문서도 함께 고칩니다.

## 1. 첫 방문: 정지 이미지에서 3D 지구로

사전 렌더링한 HTML과 정지 이미지를 먼저 보여 주고, 3D 묶음은 한가할 때 받아 두었다가 첫 상호작용이나 5초 뒤에 그립니다([지구본 정지 이미지](DEVELOPMENT.md#지구본-정지-이미지)).

```mermaid
sequenceDiagram
    autonumber
    actor 방문자
    participant 브라우저
    participant 문서 as index.html (사전 렌더링)
    participant 화면 as GlobeViewport
    participant 묶음 as GlobeCanvas (3D 묶음)
    participant 워커 as 서비스 워커 (sw.js)

    방문자->>브라우저: 사이트 열기
    브라우저->>문서: HTML·CSS·화면 글꼴·정지 이미지
    Note over 문서: 문서 머리의 EARLY_WAKE_SCRIPT가<br/>준비 전 첫 입력을 기록
    문서-->>방문자: 제어판과 지구 정지 이미지가 바로 보임
    브라우저->>화면: 하이드레이션(처음 보이는 탭 포함)
    브라우저->>워커: 등록(프로덕션만), 코드·글꼴·자료 미리 받기
    Note over 화면: 페이지를 다 받고 1초 뒤 한가할 때<br/>runWhenIdleAfterLoad
    화면->>묶음: preloadGlobe: 묶음과 텍스처 미리 받기(그리지 않음)
    화면->>워커: warmOfflineCache: 이 기기가 쓰는 지구 파일을 캐시에
    alt 첫 상호작용(포인터·키·휠·터치·초점)
        방문자->>화면: 입력
    else 5초 경과(데이터 절약 모드 제외)
        화면->>화면: 타이머
    end
    화면->>묶음: 3D 장면 올리기(lazy)
    묶음->>묶음: 텍스처 해석(ImageBitmapLoader), 셰이더 compileAsync
    묶음-->>화면: onReady: 지구가 보임
    화면-->>방문자: 정지 이미지를 흐리게 지움, 자동 회전 시작
    묶음->>워커: 고도 패치를 받은 뒤 warmOfflineCache 한 번 더
```

공유 링크(`?s=`)로 열면 상태가 처음과 달라 정지 이미지 없이 바로 3D를 받습니다. 3D를 그리지 못하면 이미지를 그대로 두고 이유를 `role="status"`로 알립니다.

## 2. 시간 진행: 스토어에서 3D 장면과 패널로

재생 중에는 스토어가 매 프레임 바뀝니다. 3D 장면은 매 프레임 직접 읽고, 패널은 0.1초마다 솎은 사본을 읽습니다([화면 갱신 솎기](DEVELOPMENT.md#화면-갱신-솎기)).

```mermaid
sequenceDiagram
    autonumber
    participant 시계 as useSimulationClock
    participant 스토어 as useWorld (zustand)
    participant 엔진 as 엔진 (model/world, 순수 함수)
    participant 사본 as useWorldSampled
    participant 패널 as 보이는 탭 패널
    participant 장면 as GlobeScene (useFrame)
    participant 셰이더 as 지구 셰이더

    loop 재생 중 매 화면 갱신
        시계->>스토어: tick(지난 시간)
        스토어->>엔진: 다음 상태 계산(해수면·기온·폭풍·사건)
        엔진-->>스토어: 새 상태
        장면->>스토어: getState()로 직접 읽기
        장면->>셰이더: model/frame.ts가 만든 입력을 ref.current.uniforms에
        장면->>장면: renderMode로 다음 프레임을 정함(바로·1/30초 뒤·쉼)
    end
    loop 100ms마다(SAMPLE_MS)
        스토어-->>사본: 시간 진행에서 온 변경을 한 번에
        사본-->>패널: 다시 그리기
    end
    Note over 사본,패널: 사용자 조작(건설·슬라이더·재생 버튼)은<br/>기다리지 않고 바로 옮김
    Note over 패널: 가려진 탭은 Activity가 숨겨<br/>구독·타이머가 쉼
```

## 3. 재해 일으키기: 쓰나미의 예

패널의 버튼 하나가 스토어를 바꾸면 3D 효과, 도시 피해, 운항·훈련 조건, 낭독기 알림이 같은 상태에서 나옵니다.

```mermaid
sequenceDiagram
    autonumber
    actor 사용자
    participant 패널 as 쓰나미 탭
    participant 스토어 as useWorld
    participant 엔진 as 재해 계산 (model/world)
    participant 장면 as GlobeScene
    participant 운항 as 항공·선박, 훈련 장면
    participant 기록 as 사건 기록 (role="status")

    사용자->>패널: "일본 해구 지진 일으키기"
    패널->>스토어: 재해 시작 동작
    스토어->>엔진: 파고·도달 시간·도시 피해 계산
    엔진-->>스토어: 재해 상태 + 사건({ ko, en })
    스토어-->>패널: 도시별 도달 표(바로 반영)
    스토어-->>장면: 구독으로 깨움(invalidate)
    장면->>장면: 60초(TRANSIENT_MS) 동안 매 프레임 그림: 파면, 피난 호
    장면->>운항: trafficConditions·exerciseConditions로 결항·우회·훈련 중단
    스토어-->>기록: 3초 안의 사건을 묶어 한 번 읽음
```

## 4. 오늘의 지구: 배포할 때 받고, 브라우저는 사이트 안 파일만

방문자 브라우저는 외부 API를 부르지 않습니다. 자료는 배포 워크플로가 받아 사이트에 넣습니다([데이터 출처](data-sources.md#오늘의-지구-usgsnoaa)).

```mermaid
sequenceDiagram
    autonumber
    participant 워크플로 as pages.yml (main 푸시, 매일 06시 KST)
    participant 외부 as USGS·NOAA
    participant 사이트 as GitHub Pages
    actor 방문자
    participant 탭 as 오늘 탭 / "오늘의 지구" 버튼
    participant 불러오기 as fetchToday (TanStack Query + ky)
    participant 워커 as 서비스 워커

    워크플로->>외부: scripts/fetch-today.ts: 지진·지자기 Kp
    alt 받음
        외부-->>워크플로: 새 자료
    else 받지 못하거나 이상한 응답
        워크플로->>워크플로: 저장소의 마지막 자료를 그대로 쓰고 실행 요약에 경고
    end
    워크플로->>사이트: data/today.json, 스냅숏, feed.xml과 함께 빌드·배포
    방문자->>탭: 탭이 화면에 보이거나 버튼을 켬
    탭->>불러오기: 자료 요청
    불러오기->>워커: data/today.json
    alt 받음(네트워크 또는 캐시)
        워커-->>불러오기: JSON
        불러오기->>불러오기: parseTodayData(ArkType, 동적 import)
        불러오기-->>탭: 지진 목록·Kp
    else 받지 못하거나 검사 실패
        불러오기->>불러오기: 코드에 넣어 둔 today-snapshot.json
        불러오기-->>탭: 스냅숏 + "오프라인 자료로 표시 중"(role="status")
    end
```

## 5. 탭 바꾸기와 화면 이동

1.9.0부터 가려진 탭은 React `<Activity>`가 쉬게 하고, 화면 이동은 `<ViewTransition>`으로 겹쳐 바꿉니다. 둘 다 첫 방문의 하이드레이션을 늦추지 않도록 예외가 있습니다([가려진 탭과 화면 전환](DEVELOPMENT.md#가려진-탭과-화면-전환)).

```mermaid
sequenceDiagram
    autonumber
    actor 사용자
    participant 탭 as Tabs (shared/ui)
    participant 이전 as 이전 탭 패널
    participant 다음 as 고른 탭 패널
    participant 라우터 as TanStack Router
    participant 전환 as PageTransition

    사용자->>탭: 탭 누르기 또는 화살표·Home·End
    탭->>이전: Activity mode="hidden": 숨기고 이펙트·구독·타이머 정리(입력값 유지)
    탭->>다음: Activity mode="visible": 이펙트 다시 실행, useWorldSampled 구독
    Note over 탭: 처음 보이는 탭은 Activity로 감싸지 않음<br/>(감싸면 따로 늦게 하이드레이션됨)
    사용자->>라우터: 404·오류 화면에서 "처음 화면으로"
    라우터->>전환: 새 화면 그리기
    alt 브라우저에서 이동해 온 화면
        전환-->>사용자: 두 화면이 겹쳐 바뀜(동작 줄이기면 바로)
    else 서버 HTML로 처음 그려진 화면
        전환-->>사용자: 전환 없이 그대로(첫 입력을 막지 않음)
    end
```

## 6. 설치 뒤 오프라인으로 다시 방문

```mermaid
sequenceDiagram
    autonumber
    actor 방문자
    participant 브라우저
    participant 워커 as 서비스 워커
    participant 캐시 as 캐시 (빌드 버전 이름)

    방문자->>브라우저: 네트워크 없이 사이트 열기
    브라우저->>워커: 페이지 요청
    워커->>워커: 네트워크 먼저 → 실패
    alt 첫 화면 주소
        워커->>캐시: 저장해 둔 첫 화면
    else 다른 주소
        워커->>캐시: 설치 때 받은 404 셸(404.html)
    end
    캐시-->>브라우저: HTML
    브라우저->>워커: 코드·글꼴·텍스처·고도 패치·today.json
    워커->>캐시: 캐시 먼저(Vary 무시)
    캐시-->>브라우저: 파일
    브라우저-->>방문자: 3D 지구와 모든 패널이 그대로 동작
    Note over 워커,캐시: 새 버전이 켜지면 이름이 다른 옛 캐시를 지움
```
