// 지구본이 놓이는 자리(뷰포트)입니다. 이 프로젝트에서 "첫 화면을 빨리 띄우는" 핵심 설계가 여기 있습니다.
//
// 문제: three.js와 3D 장면 코드는 무겁습니다(압축해도 270kB대). 처음부터 받으면 첫 화면이 늦게 뜹니다.
// 해결(단계적 불러오기):
// 1) 처음에는 3D와 똑같은 시점에서 미리 찍어 둔 정지 이미지(포스터)를 보여 줍니다. 사전 렌더링된 HTML에 들어 있어 바로 보입니다.
// 2) 페이지를 다 받고 한가해지면 3D 묶음과 텍스처를 "미리 받아만" 둡니다(usePrefetchGlobe).
// 3) 사용자가 움직이거나 5초가 지나면 3D를 실제로 그립니다(useWake). 지구가 보이면 포스터를 서서히 지웁니다.
// 3D를 못 그리는 환경(WebGL 없음, 오프라인)에서는 포스터를 그대로 두고 까닭을 알립니다.
// 이 파일 자체는 three.js를 가져오지 않습니다(그래야 첫 화면 묶음에 three.js가 들어가지 않음).

import {
  Component,
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useEffectEvent,
  useId,
  useRef,
  useState,
  useSyncExternalStore,
} from 'react'
import type { ReactNode } from 'react'
import { Button } from '@/shared/ui'
import { cn, runWhenIdleAfterLoad, usePrefersReducedMotion } from '@/shared/lib'
import type { CameraApi } from '../../model/camera'
import { SHARE_PARAM } from '../../model/world/snapshot'
import { useT } from '../i18n'
import type { MessageKey } from '../i18n'
import { WAKE_EVENTS, wokeEarly } from './earlyWake'
import { TrafficStatus } from './TrafficStatus'
import { TodayStatus } from './TodayStatus'
import { MigrationStatus } from './MigrationStatus'
import { useToday } from '../../model/today/store'
import { useMilitary } from '../../model/military/store'
import { MilitaryStatus } from './MilitaryStatus'
import { ExerciseStatus } from './ExerciseStatus'
import { fetchToday, loadTodaySnapshot } from '../../api/loadToday'
import poster600 from './poster/earth-600.webp'
import poster800 from './poster/earth-800.webp'
import poster1200 from './poster/earth-1200.webp'

// three.js를 쓰는 부분(GlobeCanvas)은 필요할 때 따로 받습니다.
// import()는 그 파일을 별도의 묶음(청크)으로 떼어 내고, 호출하는 순간 내려받습니다(같은 파일은 한 번만 받음).
// React.lazy는 "받아 온 뒤에 그릴 컴포넌트"를 만듭니다. 받는 동안은 가까운 Suspense의 fallback이 보입니다.
// lazy는 default로 내보낸 컴포넌트를 기대하므로, 이름으로 내보낸 GlobeCanvas를 { default: … } 모양으로 바꿔 줍니다
const loadGlobeCanvas = () => import('./GlobeCanvas')
const GlobeCanvas = lazy(() =>
  loadGlobeCanvas().then((m) => ({ default: m.GlobeCanvas })),
)

/** 상호작용이 없을 때 3D 지구를 불러오기까지 기다리는 시간(ms) */
export const IDLE_LOAD_MS = 5000

/** 페이지를 다 받은 뒤 3D 묶음을 미리 받기 시작할 때까지 기다리는 시간(ms) */
export const PREFETCH_DELAY_MS = 1000

/** 버튼·키 한 번에 지구를 돌리는 각(15도) */
const STEP = Math.PI / 12

// 구독할 것이 없는 값에 쓰는 빈 구독 함수
const subscribeNothing = () => () => {}

/**
 * 공유 링크(?s=…)로 열었는지. 그러면 세계 상태가 처음과 달라 미리 찍어 둔 정지 이미지가 맞지 않으므로, 포스터 없이 바로 3D를 불러옵니다.
 * 주소는 브라우저에만 있는 값이라 useSyncExternalStore로 읽습니다(서버·하이드레이션에서는 false, 그 뒤 실제 값)
 */
function useOpenedFromShareLink() {
  return useSyncExternalStore(
    subscribeNothing,
    () => new URLSearchParams(window.location.search).has(SHARE_PARAM),
    () => false,
  )
}

/** 네트워크 정보 API의 모양. 일부 브라우저에만 있어 표준 타입에 없으므로 직접 적습니다 */
type NetworkInformation = { saveData?: boolean; effectiveType?: string }

/** navigator.connection을 읽습니다(없는 브라우저에서는 undefined) */
function connection() {
  return (navigator as Navigator & { connection?: NetworkInformation })
    .connection
}

/** 브라우저의 데이터 절약 모드를 켰는지(지원하지 않으면 false) */
function prefersSaveData() {
  return connection()?.saveData === true
}

/** 2G급 느린 회선인지(지원하지 않으면 false). 정규식은 'slow-2g'와 '2g'에 맞습니다 */
function slowConnection() {
  return /(^|-)2g$/.test(connection()?.effectiveType ?? '')
}

/**
 * 페이지를 다 받고 한가해지면 3D 묶음과 텍스처를 미리 받아 둡니다. 그러면 첫 상호작용 뒤의 기다림이 짧아집니다.
 * 이미 3D를 불러오기 시작했거나(skip), 데이터 절약 모드·느린 회선이면 하지 않습니다(사용자의 데이터를 아낌)
 */
function usePrefetchGlobe(skip: boolean) {
  useEffect(() => {
    if (skip || prefersSaveData() || slowConnection()) return
    let cancelled = false
    // 묶음을 받고, 받았으면 텍스처도 미리 받기 시작. 실패해도 괜찮습니다(3D를 그릴 때 다시 받음)
    const run = () => {
      loadGlobeCanvas()
        .then((m) => {
          if (!cancelled) m.preloadGlobe()
        })
        .catch(() => undefined)
    }
    // 첫 화면(정지 이미지)을 그리는 일과 겹치지 않게, 페이지를 다 받고 잠시 뒤 한가할 때 실행
    const cancel = runWhenIdleAfterLoad(run, {
      delayMs: PREFETCH_DELAY_MS,
      timeoutMs: IDLE_LOAD_MS,
    })
    return () => {
      cancelled = true
      cancel()
    }
  }, [skip])
}

/**
 * 3D를 그리기 시작해도 되는지. 다음 중 하나면 true가 됩니다.
 * - 첫 상호작용(포인터, 키, 휠, 터치, 스크롤, 초점)
 * - IDLE_LOAD_MS(5초)가 지남. 단, 데이터 절약 모드에서는 저절로 받지 않고 상호작용할 때만
 * - 공유 링크로 열었거나(immediate), 페이지가 준비되기 전에 이미 입력이 있었음(earlyWake.ts가 기록) → 바로
 */
function useWake(immediate: boolean) {
  const [awake, setAwake] = useState(false)
  useEffect(() => {
    // 이미 깨어났으면 더 들을 필요 없음
    if (awake) return
    const wake = () => setAwake(true)
    // AbortController의 신호(signal)를 리스너 옵션에 넘기면, abort() 한 번으로 그 신호를 쓴 리스너가 모두 떼어집니다.
    // 이벤트 종류마다 removeEventListener를 부르던 예전 코드보다 짧고, 짝을 빠뜨릴 일이 없습니다
    const abort = new AbortController()
    const options = { capture: true, passive: true, signal: abort.signal }
    for (const type of WAKE_EVENTS) window.addEventListener(type, wake, options)
    const now = immediate || wokeEarly()
    // 바로 깨울 조건이면 0ms 뒤, 아니면 5초 뒤에 깨움. 데이터 절약 모드면 타이머를 걸지 않음
    const timer =
      now || !prefersSaveData()
        ? setTimeout(wake, now ? 0 : IDLE_LOAD_MS)
        : undefined
    return () => {
      clearTimeout(timer)
      abort.abort()
    }
  }, [awake, immediate])
  return awake
}

/**
 * 오류 경계: 안쪽 컴포넌트가 그리다가 예외를 던지면(WebGL 없음, 묶음 받기 실패) 앱 전체가 죽는 대신 여기서 잡습니다.
 * 오류 경계는 지금도 클래스 컴포넌트로만 만들 수 있습니다(훅으로는 못 만듦). 프로젝트에서 유일한 클래스 컴포넌트인 까닭입니다.
 * - getDerivedStateFromError: 오류가 나면 상태를 바꿔 다음 그리기에서 대체 화면(여기서는 아무것도 없음)을 그리게 함
 * - componentDidCatch: 오류가 났음을 바깥에 알림(정지 이미지를 다시 보이고 안내 글을 띄움)
 */
class GlobeErrorBoundary extends Component<
  { onError: () => void; children: ReactNode },
  { failed: boolean }
> {
  state = { failed: false }

  static getDerivedStateFromError() {
    return { failed: true }
  }

  componentDidCatch() {
    this.props.onError()
  }

  render() {
    return this.state.failed ? null : this.props.children
  }
}

/** 카메라 동작의 이름 */
type CameraAction = 'left' | 'right' | 'up' | 'down' | 'in' | 'out'

/** 동작 이름 → 실제로 할 일. 버튼과 키보드가 같은 표를 써서 둘의 동작이 늘 같습니다 */
const ACTIONS: Record<CameraAction, (api: CameraApi) => void> = {
  left: (api) => api.rotate(-STEP, 0),
  right: (api) => api.rotate(STEP, 0),
  up: (api) => api.rotate(0, -STEP),
  down: (api) => api.rotate(0, STEP),
  in: (api) => api.zoom(0.8),
  out: (api) => api.zoom(1.25),
}

/** 키 → 동작. '+'는 자판에 따라 Shift 없이 '='로 들어오므로 둘 다 받습니다. Partial이라 표에 없는 키는 undefined */
const KEY_ACTIONS: Partial<Record<string, CameraAction>> = {
  ArrowLeft: 'left',
  ArrowRight: 'right',
  ArrowUp: 'up',
  ArrowDown: 'down',
  '+': 'in',
  '=': 'in',
  '-': 'out',
}

/** 지구 아래 조작 버튼들. 기호만 있는 버튼이라 label(낭독기가 읽을 이름)이 꼭 필요합니다 */
const BUTTONS: Array<{
  action: CameraAction
  label: MessageKey
  symbol: string
}> = [
  { action: 'left', label: 'globe.left', symbol: '←' },
  { action: 'right', label: 'globe.right', symbol: '→' },
  { action: 'up', label: 'globe.up', symbol: '↑' },
  { action: 'down', label: 'globe.down', symbol: '↓' },
  { action: 'in', label: 'globe.in', symbol: '+' },
  { action: 'out', label: 'globe.out', symbol: '−' },
]

/** 켜고 끄는 토글 버튼. aria-pressed로 눌린 상태를 알립니다 */
function ToggleButton({
  pressed,
  onClick,
  children,
}: {
  pressed: boolean
  onClick: () => void
  children: string
}) {
  return (
    <button
      type="button"
      aria-pressed={pressed}
      onClick={onClick}
      className={cn(
        'min-h-11 rounded-xs border px-3 font-display text-xs font-semibold uppercase tracking-[0.04em] transition-colors',
        pressed
          ? 'border-accent bg-accent/15 text-ice'
          : 'border-line-strong text-muted hover:text-ice',
      )}
    >
      {children}
    </button>
  )
}

/** 지구 아래 요약 한 칸. 좁은 화면에서는 지구를 가리지 않게 화면에서는 숨기고 낭독기만 읽게 합니다 */
function StatusSlot({ children }: { children: ReactNode }) {
  return <div className="sr-only lg:not-sr-only lg:self-center">{children}</div>
}

/**
 * 끌어서 돌리고 확대할 수 있는 3D 지구본(의 자리).
 * 처음에는 같은 시점의 정지 이미지를 보여 주고, 첫 상호작용이나 잠시 뒤에 3D를 불러와 바꿉니다
 */
export function GlobeViewport({
  className,
  hintId,
}: {
  className?: string
  /** 조작 안내 문구 id (페이지에 미리 그려 둠) */
  hintId: string
}) {
  // 3D 장면이 만들어 넣어 주는 카메라 손잡이. 3D가 아직 없으면 null
  const apiRef = useRef<CameraApi | null>(null)
  const { t } = useT()
  const reducedMotion = usePrefersReducedMotion()
  // 자동 회전: 사용자가 직접 고르기 전(null)에는 '동작 줄이기' 설정을 따릅니다.
  // "사용자의 선택"과 "기본값"을 따로 두면, 고른 적이 없을 때 운영 체제 설정이 바뀌는 것도 바로 따라갑니다
  const [autoRotateChoice, setAutoRotate] = useState<boolean | null>(null)
  const autoRotate = autoRotateChoice ?? !reducedMotion
  const [showClouds, setShowClouds] = useState(true)
  const [showMarkers, setShowMarkers] = useState(true)
  const [showTraffic, setShowTraffic] = useState(true)
  const [showMigration, setShowMigration] = useState(true)
  const todayEnabled = useToday((s) => s.enabled)
  const militaryEnabled = useMilitary((s) => s.enabled)
  const setMilitaryEnabled = useMilitary((s) => s.setEnabled)
  const setTodayEnabled = useToday((s) => s.setEnabled)
  // 오늘의 지구를 켜면 사이트 안의 자료를 불러옵니다(서비스 워커가 미리 받아 두어 오프라인에서도 됨)
  useEffect(() => {
    if (todayEnabled)
      void useToday.getState().ensureLoaded(fetchToday, loadTodaySnapshot)
  }, [todayEnabled])
  // 모바일에서는 보기 토글들을 접어 두고 "보기" 버튼으로 펼칩니다. optionsId는 그 버튼과 펼쳐지는 영역을 잇는 id
  const [moreOpen, setMoreOpen] = useState(false)
  const optionsId = useId()

  const shared = useOpenedFromShareLink()
  const awake = useWake(shared)
  usePrefetchGlobe(awake)
  // percent: 텍스처 내려받기 진행률. ready: 지구가 화면에 보이기 시작했는지
  const [percent, setPercent] = useState<number | null>(null)
  const [ready, setReady] = useState(false)
  // 3D를 그리지 못한 까닭: 오프라인이라 지구 자료를 받지 못함 / 그 밖(WebGL 없음 등). 까닭에 따라 안내 글이 다릅니다
  const [failed, setFailed] = useState<'offline' | 'webgl' | null>(null)
  // 정지 이미지가 다 사라졌는지(사라지는 전환이 끝나면 true)
  const [posterFaded, setPosterFaded] = useState(false)
  // 지구가 보이기 전에 누른 회전·확대는 여기 모아 두었다가, 보이면 이어서 실행합니다.
  // 정지 이미지와 3D가 같은 자리에서 바뀐 "뒤에" 움직여야 화면이 튀지 않습니다
  const pending = useRef<CameraAction[]>([])

  // 카메라 동작을 실행. 사용자가 직접 조작했으므로 자동 회전은 끕니다
  const perform = (action: CameraAction) => {
    setAutoRotate(false)
    const api = apiRef.current
    if (api && ready) ACTIONS[action](api)
    else pending.current.push(action)
  }

  // 지구가 처음 보였을 때: 모아 둔 동작을 차례로 실행. splice(0)은 배열을 비우면서 들어 있던 것을 돌려줍니다.
  // useCallback([])으로 감싸 늘 같은 함수가 되게 합니다(3D 쪽 이펙트의 의존성이라, 바뀌면 그쪽이 다시 실행됨)
  const onReady = useCallback(() => {
    setReady(true)
    const api = apiRef.current
    if (api)
      for (const action of pending.current.splice(0)) ACTIONS[action](api)
  }, [])
  // 3D를 그리지 못했을 때. navigator.onLine으로 오프라인인지 가늠합니다
  const onFailed = useCallback(() => {
    setFailed(navigator.onLine ? 'webgl' : 'offline')
    // 지구가 보인 뒤에 멈춘 경우에도 정지 이미지를 다시 보여 줍니다
    setReady(false)
    setPosterFaded(false)
  }, [])

  // 조작 영역의 키 입력은 JSX의 onKeyDown이 아니라 DOM 이벤트로 받습니다.
  // (div에 onKeyDown을 달면 접근성 린트가 "대화형이 아닌 요소에 키 핸들러"라고 막습니다. 이 영역은 role="group"인 조작 영역입니다.)
  //
  // useEffectEvent(React 19.2+): 이펙트 "안에서 부르는" 함수를 만들되, 부를 때마다 가장 최근 렌더링의 값(perform → ready)을 봅니다.
  // 덕분에 리스너는 처음 한 번만 달면 됩니다. 예전에는 의존성 배열 없이 이펙트를 써서 다시 그릴 때마다 리스너를 뗐다 붙였습니다
  const viewportRef = useRef<HTMLDivElement>(null)
  const onKey = useEffectEvent((event: globalThis.KeyboardEvent) => {
    const action = KEY_ACTIONS[event.key]
    // 모르는 키이거나, 영역 안의 버튼 등 자식에서 온 키 입력이면 무시(영역 자체에 초점이 있을 때만 반응)
    if (!action || event.target !== event.currentTarget) return
    // 화살표 키의 기본 동작(페이지 스크롤)을 막음
    event.preventDefault()
    perform(action)
  })
  useEffect(() => {
    const element = viewportRef.current
    if (!element) return
    const onKeyDown = (event: globalThis.KeyboardEvent) => onKey(event)
    element.addEventListener('keydown', onKeyDown)
    return () => element.removeEventListener('keydown', onKeyDown)
  }, [])

  // 정지 이미지를 보일지: 공유 링크가 아니고, 아직 "3D가 보이고 포스터도 다 사라진" 상태가 아닐 때.
  // 동작 줄이기면 서서히 사라지는 전환이 없어 transitionend가 오지 않으므로, 지구가 보이면 바로 뗍니다
  const showPoster = !shared && !(ready && (posterFaded || reducedMotion))
  // 상태 글: 실패 안내 → 불러오는 중(진행률) → 없음
  const status = failed
    ? t(failed === 'offline' ? 'globe.offline' : 'globe.noWebgl')
    : awake && !ready
      ? percent === null
        ? t('page.globeLoading')
        : t('globe.loading', { percent })
      : ''

  return (
    <div
      className={cn('relative flex h-full w-full flex-col lg:block', className)}
    >
      {/*
        조작 영역. 초점을 받으면 화살표 키로 돌리고 +, − 키로 확대합니다.
        role="group"과 이름(aria-label)·역할 설명(aria-roledescription)·사용법(aria-describedby)을 주어 낭독기가 무엇인지 알 수 있게 합니다
      */}
      <div
        role="group"
        aria-roledescription={t('globe.role')}
        aria-label={t('globe.area')}
        aria-describedby={hintId}
        tabIndex={0}
        ref={viewportRef}
        className="relative min-h-0 flex-1 touch-none focus-visible:outline-offset-[-4px] lg:absolute lg:inset-0"
      >
        {/* 깨어난 뒤에만 3D를 그립니다. 오류 경계 → Suspense(묶음을 받는 동안) → GlobeCanvas 순으로 감쌉니다 */}
        {awake ? (
          <GlobeErrorBoundary onError={onFailed}>
            <Suspense fallback={null}>
              <GlobeCanvas
                apiRef={apiRef}
                // 자동 회전은 지구가 보인 뒤에 시작(정지 이미지와 같은 자리에서 바뀌도록)
                autoRotate={autoRotate && ready}
                showClouds={showClouds}
                showMarkers={showMarkers}
                showTraffic={showTraffic}
                showMigration={showMigration}
                reducedMotion={reducedMotion}
                onProgress={setPercent}
                onReady={onReady}
              />
            </Suspense>
          </GlobeErrorBoundary>
        ) : null}
        {showPoster ? (
          // 3D와 같은 시점·시각에서 찍은 정지 이미지. 같은 지구를 보여 주는 꾸밈이라 alt를 비웁니다(낭독기가 건너뜀).
          // srcSet·sizes로 화면 크기에 맞는 파일을 고르게 하고, fetchPriority="high"로 첫 화면의 가장 큰 그림을 먼저 받게 합니다(LCP 개선).
          // width·height를 적어 두면 그림이 오기 전에도 자리가 잡혀 화면이 밀리지 않습니다(CLS 방지)
          <div className="pointer-events-none absolute inset-0 flex justify-center overflow-hidden">
            <img
              src={poster1200}
              srcSet={`${poster600} 600w, ${poster800} 800w, ${poster1200} 1200w`}
              sizes="(min-width: 1024px) 100vh, 45vh"
              width={1200}
              height={1200}
              alt=""
              fetchPriority="high"
              onTransitionEnd={() => setPosterFaded(true)}
              className={cn(
                'h-full w-auto max-w-none transition-opacity duration-500 motion-reduce:transition-none',
                ready && 'opacity-0',
              )}
            />
          </div>
        ) : null}
      </div>
      {/* 상태 알림(role="status"): 글이 바뀌면 낭독기가 읽어 줍니다. 정지 이미지가 보이는 동안의 "준비 중"은 화면에서 감추고 낭독기에만 알립니다 */}
      <p
        role="status"
        className={cn(
          'pointer-events-none absolute inset-x-0 top-1/3 z-10 text-center',
          // 실패 안내는 정지 이미지 위에서도 읽히도록 어두운 상자에 보통 글자로
          failed
            ? 'mx-auto w-fit max-w-[calc(100%-2rem)] rounded-xs border border-line bg-panel-solid px-4 py-2 text-sm text-ice'
            : 'label-caps px-6',
          showPoster && !failed && 'sr-only',
        )}
      >
        {status}
      </p>
      {/* 지구 아래: 요약 글들과 조작 버튼. 빈 곳의 클릭은 지구로 지나가게 하고(pointer-events-none) 버튼 상자만 클릭을 받습니다 */}
      <div className="pointer-events-none absolute inset-x-0 bottom-1 flex flex-wrap items-end justify-center gap-2 px-3 lg:bottom-8 lg:gap-3 lg:p-3">
        {showTraffic ? (
          <StatusSlot>
            <TrafficStatus />
          </StatusSlot>
        ) : null}
        {militaryEnabled ? (
          <>
            <StatusSlot>
              <MilitaryStatus />
            </StatusSlot>
            <StatusSlot>
              <ExerciseStatus />
            </StatusSlot>
          </>
        ) : null}
        {todayEnabled ? (
          <StatusSlot>
            <TodayStatus />
          </StatusSlot>
        ) : null}
        {showMigration ? (
          <StatusSlot>
            <MigrationStatus />
          </StatusSlot>
        ) : null}
        <div className="pointer-events-auto flex flex-wrap items-center justify-center gap-1.5 rounded-xs border border-line bg-panel p-1.5">
          {BUTTONS.map((button) => (
            <Button
              key={button.action}
              size="sm"
              indicator={false}
              className="min-w-10 text-base lg:min-w-11"
              aria-label={t(button.label)}
              onClick={() => perform(button.action)}
            >
              {button.symbol}
            </Button>
          ))}
          {/* 모바일 전용 "보기" 버튼. aria-expanded(펼쳐졌는지)와 aria-controls(무엇을 펼치는지)로 낭독기에 알립니다 */}
          <button
            type="button"
            aria-expanded={moreOpen}
            aria-controls={optionsId}
            onClick={() => setMoreOpen((v) => !v)}
            className="min-h-9 rounded-xs border border-line-strong px-3 font-display text-xs font-semibold uppercase tracking-[0.04em] text-ice lg:hidden"
          >
            {t('globe.view')}
          </button>
          <div
            id={optionsId}
            className={cn(
              'flex-wrap justify-center gap-1.5 lg:flex',
              moreOpen ? 'flex' : 'hidden',
            )}
          >
            <ToggleButton
              pressed={autoRotate}
              onClick={() => setAutoRotate(!autoRotate)}
            >
              {t('globe.autoRotate')}
            </ToggleButton>
            <ToggleButton
              pressed={showClouds}
              onClick={() => setShowClouds((v) => !v)}
            >
              {t('globe.clouds')}
            </ToggleButton>
            <ToggleButton
              pressed={showMarkers}
              onClick={() => setShowMarkers((v) => !v)}
            >
              {t('globe.markers')}
            </ToggleButton>
            <ToggleButton
              pressed={showTraffic}
              onClick={() => setShowTraffic((v) => !v)}
            >
              {t('globe.traffic')}
            </ToggleButton>
            <ToggleButton
              pressed={showMigration}
              onClick={() => setShowMigration((v) => !v)}
            >
              {t('globe.migration')}
            </ToggleButton>
            <ToggleButton
              pressed={militaryEnabled}
              onClick={() => setMilitaryEnabled(!militaryEnabled)}
            >
              {t('globe.military')}
            </ToggleButton>
            <ToggleButton
              pressed={todayEnabled}
              onClick={() => setTodayEnabled(!todayEnabled)}
            >
              {t('globe.today')}
            </ToggleButton>
          </div>
        </div>
      </div>
    </div>
  )
}
