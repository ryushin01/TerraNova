// 시뮬레이터 페이지 전체의 뼈대입니다: 머리말, 3D 지구, 왼쪽 제어판, 오른쪽 상태판, 모바일 아래쪽 이동 메뉴.
//
// 화면 배치(Tailwind의 lg: 접두어는 "넓은 화면(1024px 이상)에서만"이라는 뜻):
// - 좁은 화면: 지구가 위에 고정(sticky)되고 그 아래로 제어판·상태판이 세로로 이어져 스크롤됩니다.
// - 넓은 화면: 지구가 화면 전체를 채우고, 제어판과 상태판이 그 위 좌우에 떠 있습니다.
// 이 컴포넌트는 사전 렌더링(빌드 때 HTML로 미리 만듦)되므로, window 같은 브라우저 전용 값은 이펙트 안에서만 씁니다.

import { useEffect } from 'react'
import { useQuery } from '@tanstack/react-query'
import { useLocale, useLocaleSync } from '@/shared/i18n'
import { cn, finishEarlyInput, useDocumentTitle } from '@/shared/lib'
import { COSMOS_PATH } from '@/shared/config'
import { PageTransition } from '@/shared/ui'
import { useT } from './i18n'
import { floodCurveQuery } from '../api/loadFloodCurve'
import { useWorld } from '../model/world/store'
import { useSimulationClock } from '../model/useSimulationClock'
import { ControlPanel } from './panels/ControlPanel'
import { MissionHud } from './status/MissionHud'
import { SiteFinder } from './status/SiteFinder'
import { SiteInfoCard } from './status/SiteInfoCard'
import { TimeControls } from './status/TimeControls'
import { ScenarioShare } from './status/ScenarioShare'
import { MissionPanel } from './status/MissionPanel'
import { HistoryPanel } from './status/HistoryPanel'
import { GlobeViewport } from './globe/GlobeViewport'
import { SHARE_PARAM, loadSnapshotSchema } from '../model/world/snapshot'

// 패널 공통 모양. 반투명한 어두운 바탕입니다.
// 배경 흐림 효과(backdrop-filter)를 쓰지 않는 까닭: 뒤의 3D가 매 프레임 바뀌므로 흐림도 매 프레임 다시 계산해 GPU를 많이 씁니다. 불투명도로 가독성을 맞췄습니다
const panel = 'rounded-xs border border-line bg-panel p-4'
// 모바일에서 "제어판으로" 같은 페이지 안 링크로 이동할 때, 위에 고정된 지구(화면 높이의 45%)에 제목이 가려지지 않도록 스크롤 도착 위치를 그만큼 띄웁니다
const anchor = 'scroll-mt-[calc(45svh+0.5rem)] lg:scroll-mt-0'

// 모바일 아래쪽 메뉴의 항목. href는 페이지 안의 id, label은 문구 키
const MOBILE_LINKS = [
  { href: '#controls', label: 'page.controls' },
  { href: '#mission', label: 'page.mission' },
  { href: '#status', label: 'page.status' },
] as const

/** 언어 전환 버튼 둘(한국어 / English) */
function LanguageSwitch() {
  const { t, locale } = useT()
  const setLocale = useLocale((s) => s.setLocale)
  return (
    // role="group"과 aria-label로 "언어"라는 이름의 버튼 묶음임을 낭독기에 알림
    <div role="group" aria-label={t('page.language')} className="flex gap-1">
      {(
        [
          ['ko', '한국어'],
          ['en', 'English'],
        ] as const
      ).map(([value, label]) => (
        <button
          key={value}
          type="button"
          // lang: 이 버튼의 글이 어느 언어인지 표시("English"를 한국어 발음으로 읽지 않게)
          lang={value}
          // aria-pressed: 눌린(선택된) 상태인 토글 버튼임을 알림. 색만으로 선택을 표시하지 않습니다
          aria-pressed={locale === value}
          onClick={() => setLocale(value)}
          className={cn(
            'min-h-9 max-sm:min-h-7 rounded-xs border px-2.5 font-display text-xs font-semibold tracking-[0.04em]',
            locale === value
              ? 'border-accent bg-accent/15 text-ice'
              : 'border-line-strong text-muted hover:text-ice',
          )}
        >
          {label}
        </button>
      ))}
    </div>
  )
}

/**
 * 침수 면적 곡선(육지 고도 자료에서 계산)을 받아 세계 저장소에 넣는, 화면에 아무것도 그리지 않는 컴포넌트.
 * 따로 뺀 까닭: useQuery의 결과가 오면 그것을 쓰는 컴포넌트가 다시 그려집니다. 페이지 전체가 아니라 이 빈 컴포넌트만 다시 그려지게 한 것입니다.
 * 받지 못하면 곡선 없이 동작하고(침수 면적만 표시되지 않음), 페이지를 떠나면 요청이 취소됩니다
 */
function FloodCurveSync() {
  const setFloodCurve = useWorld((s) => s.setFloodCurve)
  const { data } = useQuery(floodCurveQuery)
  useEffect(() => {
    if (data) setFloodCurve(data)
  }, [data, setFloodCurve])
  return null
}

/** 시뮬레이터 페이지 */
export function SimulatorPage() {
  // 저장된 언어 불러오기, 탭 제목 맞추기, 시뮬레이션 시계 돌리기
  useLocaleSync()
  const { t } = useT()
  useDocumentTitle(`TerraNova · ${t('page.tagline')}`)
  useSimulationClock()
  // 하이드레이션 전 입력 기록을 지움. 이 이펙트는 자식(입력 칸)들의 이펙트가 자기 값을 꺼낸 뒤에 돕니다
  useEffect(() => finishEarlyInput(), [])

  // 서비스 워커 등록(프로덕션 빌드에서만). 서비스 워커가 텍스처와 코드를 캐시해 두어, 다시 방문하면 빠르고 오프라인에서도 열립니다.
  // import.meta.env.PROD는 Vite가 넣어 주는 값으로 개발 서버에서는 false입니다. 등록 실패는 조용히 넘깁니다(없어도 앱은 동작)
  useEffect(() => {
    if (!import.meta.env.PROD || !('serviceWorker' in navigator)) return
    const base = import.meta.env.BASE_URL
    navigator.serviceWorker
      .register(`${base}sw.js`, { scope: base })
      .catch(() => {})
  }, [])

  // 공유 링크(?s=…)로 열었으면 그 시나리오를 불러옵니다.
  // 검사 코드를 받는 동안 페이지를 떠났을 수 있어 cancelled 깃발로 "이미 떠났으면 하지 않음"을 표시합니다(비동기 작업의 기본 예절)
  useEffect(() => {
    const code = new URLSearchParams(window.location.search).get(SHARE_PARAM)
    if (!code) return
    let cancelled = false
    // void: "이 Promise의 결과를 기다리지 않는다"는 것을 드러내는 표시(린트 규칙용)
    void loadSnapshotSchema().then(({ decodeSnapshot }) => {
      const snapshot = decodeSnapshot(code)
      if (snapshot && !cancelled)
        useWorld
          .getState()
          .loadSnapshot(snapshot, { ko: '공유 링크의', en: 'a shared link' })
    })
    return () => {
      cancelled = true
    }
  }, [])

  return (
    // 404·오류 화면에서 이동해 올 때만 두 화면이 겹쳐 바뀝니다(첫 방문과 화면 안의 변화는 움직이지 않음)
    <PageTransition>
      <div className="relative min-h-svh bg-space pb-20 text-ice lg:h-svh lg:overflow-hidden lg:pb-0">
        <FloodCurveSync />
        {/*
          본문 바로가기 링크: 평소에는 숨겨져 있다가(sr-only) Tab 키로 초점이 오면 나타납니다.
          키보드 사용자가 머리말을 건너뛰고 바로 제어판으로 갈 수 있게 하는 접근성 기본 장치입니다
        */}
        <a
          href="#controls"
          className="sr-only z-50 rounded-xs bg-accent px-4 py-3 font-semibold text-black focus:not-sr-only focus:absolute focus:left-4 focus:top-4"
        >
          {t('page.skip')}
        </a>

        {/* 머리말. 넓은 화면에서는 지구 위에 떠 있으므로, 빈 곳의 클릭이 지구로 지나가게 하고(pointer-events-none) 글자와 버튼만 다시 클릭을 받게 합니다 */}
        <header className="relative z-20 flex items-center justify-between gap-4 px-4 pt-4 lg:absolute lg:inset-x-0 lg:top-0 lg:pointer-events-none">
          <div className="lg:pointer-events-auto">
            <h1 className="font-display text-2xl font-semibold uppercase leading-none tracking-[-0.03em]">
              Terra<span className="text-accent">Nova</span>
            </h1>
            <p className="mt-1 text-xs text-muted">{t('page.tagline')}</p>
          </div>
          {/* 휴대폰에서는 늘 두 줄(길 · 언어). 줄바꿈에 맡기면 글꼴이 바뀔 때 줄 수가 달라져 아래의 지구가 밀림 */}
          <div className="flex shrink-0 flex-wrap justify-end gap-1 max-sm:flex-col max-sm:items-end lg:pointer-events-auto">
            <div className="flex gap-1">
              {/* 날씨 지구본은 three.js 장면이 따로라, 문서를 새로 열어 앞 화면의 3D 자원을 모두 놓음 */}
              <a
                href={`${import.meta.env.BASE_URL}weather`}
                aria-label={t('page.weather')}
                className="inline-flex min-h-9 max-sm:min-h-7 items-center rounded-xs border border-line-strong px-2.5 text-xs font-semibold text-muted hover:text-ice"
              >
                {/* 휴대폰 머리말은 자리가 좁아 짧은 이름만 보임(한 줄이 넘치면 지구가 아래로 밀림) */}
                <span className="sm:hidden">{t('page.weatherShort')}</span>
                <span className="max-sm:hidden">{t('page.weather')}</span>
              </a>
              {/* 형제 프로젝트 Original Universe의 우주 지도(같은 GitHub Pages 아래). 도착하면 지구 가까이에서 시작함 */}
              <a
                href={COSMOS_PATH}
                aria-label={t('page.cosmos')}
                className="inline-flex min-h-9 max-sm:min-h-7 items-center rounded-xs border border-line-strong px-2.5 text-xs font-semibold text-muted hover:text-ice"
              >
                <span className="sm:hidden">{t('page.cosmosShort')}</span>
                <span className="max-sm:hidden">{t('page.cosmos')}</span>
              </a>
            </div>
            <LanguageSwitch />
          </div>
        </header>

        <main className="lg:absolute lg:inset-0">
          {/* 3D 지구 영역. 제목(h2)은 화면에는 숨기고 낭독기만 읽게 해, 영역의 이름으로 씁니다 */}
          <section
            aria-labelledby="globe-title"
            className="sticky top-0 z-30 flex h-[45svh] flex-col bg-space lg:fixed lg:inset-0 lg:z-auto lg:block lg:h-auto lg:bg-transparent"
          >
            <h2 id="globe-title" className="sr-only">
              {t('page.globe')}
            </h2>
            <div className="relative min-h-0 flex-1 lg:absolute lg:inset-0">
              {/* 지구본. 정지 이미지와 조작 버튼은 사전 렌더링되고, 무거운 three.js 묶음은 필요할 때 따로 받습니다 */}
              <GlobeViewport hintId="globe-hint" />
            </div>
            {/* 조작 안내 글. 3D 묶음 밖(이 페이지)에 두어 사전 렌더링되게 했습니다. 지구본 조작 영역이 aria-describedby로 이 글을 가리킵니다 */}
            <p
              id="globe-hint"
              className="sr-only text-center text-xs text-muted lg:not-sr-only lg:pointer-events-none lg:absolute lg:inset-x-0 lg:bottom-3 lg:z-10"
            >
              {t('page.hint')}
            </p>
          </section>

          <div className="relative z-10 grid gap-4 p-4 lg:pointer-events-none lg:absolute lg:inset-0 lg:top-16 lg:flex lg:items-start lg:justify-between lg:pb-28">
            {/* 왼쪽 제어판. tabIndex={-1}은 "Tab 키로는 오지 않지만 코드나 링크(#controls)로는 초점을 줄 수 있음"입니다(본문 바로가기의 도착점) */}
            <section
              id="controls"
              tabIndex={-1}
              aria-labelledby="controls-title"
              className={`${panel} ${anchor} lg:pointer-events-auto lg:max-h-full lg:w-[23rem] lg:overflow-y-auto`}
            >
              <h2
                id="controls-title"
                className="mb-3 font-display text-lg font-semibold uppercase tracking-[-0.02em]"
              >
                {t('page.controls')}
              </h2>
              <ControlPanel />
            </section>

            {/* 오른쪽 상태판. aside는 "본문을 보조하는 내용"이라는 뜻의 랜드마크입니다 */}
            <aside
              id="status"
              aria-labelledby="status-title"
              className={`${panel} ${anchor} grid gap-5 lg:pointer-events-auto lg:max-h-full lg:w-[22rem] lg:overflow-y-auto`}
            >
              <h2
                id="status-title"
                className="font-display text-lg font-semibold uppercase tracking-[-0.02em]"
              >
                {t('page.status')}
              </h2>
              <TimeControls />
              <MissionPanel />
              <SiteFinder />
              <SiteInfoCard />
              <MissionHud />
              <HistoryPanel />
              <ScenarioShare />
            </aside>
          </div>
        </main>
        {/* 모바일 전용 아래쪽 이동 메뉴. nav에 이름(aria-label)을 붙여 낭독기가 "화면 이동 내비게이션"으로 읽습니다 */}
        <nav
          aria-label={t('page.mobileNav')}
          className="fixed inset-x-0 bottom-0 z-40 border-t border-line bg-panel-solid/95 lg:hidden"
        >
          <ul className="grid grid-cols-3">
            {MOBILE_LINKS.map((link) => (
              <li key={link.href}>
                <a
                  href={link.href}
                  className="flex min-h-14 items-center justify-center font-display text-sm font-semibold uppercase tracking-[0.04em] text-ice hover:text-accent"
                >
                  {t(link.label)}
                </a>
              </li>
            ))}
          </ul>
        </nav>
      </div>
    </PageTransition>
  )
}
