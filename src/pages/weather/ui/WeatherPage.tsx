// 날씨 지구본: 화면 전체의 3D 지구 위에 찾기·층·시간 막대·자리의 날씨를 얹습니다.
// 시뮬레이터와 다른 주소(/weather)라 따로 받습니다.

import {
  Suspense,
  lazy,
  useCallback,
  useEffect,
  useMemo,
  useRef,
  useState,
} from 'react'
import { useLocale, useLocaleSync } from '@/shared/i18n'
import { useDocumentTitle, usePrefersReducedMotion } from '@/shared/lib'
import type { LatLon } from '@/shared/lib'
import { useQuery } from '@tanstack/react-query'
import { modelFramesQuery } from '../api/queries'
import { loadLines, loadPlaces, loadSource } from '../api/load'
import type { Source } from '../api/load'
import { MODEL_NAMES, endOf, startOf } from '../model/data'
import { fromLink } from '../model/link'
import { magneticRings, ovalOf, riskOf, runFrom } from '../model/mission'
import type { Run } from '../model/mission'
import { nearestCity, searchCities } from '../model/places'
import type { City, Places } from '../model/places'
import {
  nowStep,
  restoreSaved,
  restoreSettings,
  set,
  toggleSaved,
  useWeather,
} from '../model/store'
import { coordinates } from '../model/units'
import { Warp } from './warp/Warp'
import { COVER_FIRST } from './warp/frame'
import warp from './warp/warp.module.css'
import { useLeave } from './useLeave'
import { useClock } from './panel/clock'
import { useLive } from './useLive'
import { useNow } from './useNow'
import type { LiveItem } from './useLive'
import { LayerBar, LayerPanel } from './LayerBar'
import { SearchBox } from './SearchBox'
import { Timeline } from './Timeline'
import { TopBar } from './TopBar'
import { useT } from './i18n'
import { Icon } from './icons'
import { Labels } from './globe/Labels'
import type { Way } from './globe/live'
import type { GlobeState, WeatherGlobe } from './globe/WeatherGlobe'
import css from './weather.module.css'

// 3D 엔진(three.js)과 평면 지도는 글과 단추가 뜬 뒤에 받음
const FlatMap = lazy(() =>
  import('./FlatMap').then((module) => ({ default: module.FlatMap })),
)
// 자리 창은 크므로 따로 두고, 첫 화면이 뜬 뒤 미리 받아 눌렀을 때 기다리지 않게 함
const loadPanel = () =>
  import('./panel/PlacePanel').then((module) => ({
    default: module.PlacePanel,
  }))
const PlacePanel = lazy(loadPanel)
const NowCard = lazy(() =>
  import('./NowCard').then((module) => ({ default: module.NowCard })),
)
const MissionPanel = lazy(() =>
  import('./mission/MissionPanel').then((module) => ({
    default: module.MissionPanel,
  })),
)
const Capsule = lazy(() =>
  import('./mission/Capsule').then((module) => ({
    default: module.Capsule,
  })),
)
const Rocket = lazy(() =>
  import('./mission/Capsule').then((module) => ({
    default: module.Rocket,
  })),
)
const loadEngine = () => import('./globe/WeatherGlobe')

const LOOK = ['제주', '도쿄', '레이캬비크', '카이로', '시드니']

const stateOf = (photo?: string): GlobeState => {
  const { time, layer, overlay, place, settings } = useWeather.getState()
  return { time, layer, overlay, photo, held: Boolean(place), ...settings }
}

export function WeatherPage() {
  useLocaleSync()
  const { t, pick, locale } = useT()
  useDocumentTitle(t('page.document'))
  const page = useRef<HTMLElement>(null)
  const root = useRef<HTMLDivElement>(null)
  const canvas = useRef<HTMLCanvasElement>(null)
  const labelLayer = useRef<HTMLDivElement>(null)
  const pin = useRef<HTMLDivElement>(null)
  const sharedPlace = useRef<LatLon>(undefined)
  const globe = useRef<WeatherGlobe>(undefined)
  const labels = useRef<Labels>(undefined)
  const [source, setSource] = useState<Source>()
  const [places, setPlaces] = useState<Places>()
  const [phase, setPhase] = useState<'loading' | 'ready' | 'failed'>('loading')
  const [noWebgl, setNoWebgl] = useState(false)
  const [panel, setPanel] = useState(false)
  const [say, setSay] = useState('')
  const [leaving, setLeaving] = useState(0)
  /** 우주 지도에서 이어진 미션 */
  const [mission, setMission] = useState<Run>()
  const [falling, setFalling] = useState(false)
  /** 미션이 지구 위에 그리는 선(먼지의 길 등) */
  const [missionWays, setMissionWays] = useState<readonly Way[]>([])
  const [attempt, setAttempt] = useState(0)
  const place = useWeather((s) => s.place)
  const flat = useWeather((s) => s.flat)
  const [coast, setCoast] = useState<ArrayBuffer>()
  const liveLayer = useRef<HTMLDivElement>(null)
  const [item, setItem] = useState<LiveItem>()
  const currentGlobe = useCallback(() => globe.current, [])
  /** 다가가서 보고 있는 곳(1도 칸). 둘레의 웹캠을 더 받는 데 씀 */
  const [close, setClose] = useState<LatLon>()
  const fresh = useNow(Boolean(source), currentGlobe, close)
  // 폭풍 미션: 오로라가 내려오는 선과 전력망이 위험한 선
  const paths = useMemo(
    (): Way[] =>
      mission?.mission !== 'storm'
        ? [...fresh.path, ...missionWays]
        : [
            ...fresh.path,
            ...magneticRings(ovalOf(mission.kp)).map((points): Way => ({
              points,
              colour: [0.42, 1, 0.66],
            })),
            ...magneticRings(riskOf(mission.kp)).map((points): Way => ({
              points,
              colour: [1, 0.62, 0.3],
              dashed: true,
            })),
          ],
    [fresh.path, mission, missionWays],
  )
  const live = useLive(source, currentGlobe, paths)
  const [opened, setOpened] = useState(0)
  const [radarAt, setRadarAt] = useState<number>()
  const show = useCallback((next?: LiveItem) => {
    setItem(next)
    setOpened(Date.now())
    set({ plane: next?.plane })
  }, [])
  const clock = useClock()
  const still = usePrefersReducedMotion()
  const [drawn, setDrawn] = useState(false)
  /** 지금 보이는 위성 구름의 차례 */
  const [cloud, setCloud] = useState<number>()
  // 매 프레임 도는 엔진이 늘 최신 자료를 읽도록
  const liveRef = useRef(live)
  const freshRef = useRef(fresh)
  useEffect(() => {
    liveRef.current = live
    freshRef.current = fresh
  })
  const saved = useWeather((s) => s.saved)
  const roads = useWeather((s) => s.settings.roads)
  const model = useWeather((s) => s.model)
  const { data: chosen, isError: noModel } = useQuery(
    modelFramesQuery(source, model),
  )

  const openPlace = useCallback((at: LatLon, city?: City) => {
    set({
      place: {
        lat: at.lat,
        lon: at.lon,
        name: city?.name,
        country: city?.country,
        zone: city?.zone,
      },
    })
  }, [])

  useEffect(() => {
    let gone = false
    restoreSettings()
    restoreSaved()
    const shared = fromLink(window.location.search)
    // 공유받은 자리는 도시 이름까지 찾은 뒤에 엶
    sharedPlace.current = shared.place
    const asked = runFrom(window.location.search)
    Promise.all([
      loadSource(),
      loadPlaces(),
      // 엔진 코드를 못 받으면 3D 없이 글로
      loadEngine().catch(() => undefined),
      // 해안선이 없어도 지구본은 쓸 수 있음
      loadLines('lines').catch(() => undefined),
    ])
      .then(([found, names, engine, lines]) => {
        if (gone || !root.current || !canvas.current) return
        const { meta } = found
        set({
          meta,
          layer: shared.layer ?? useWeather.getState().layer,
          model: shared.model ?? 'ecmwf',
          overlay: shared.overlay,
          live: shared.live ?? [],
          flat: shared.flat ?? false,
          time: Math.min(
            endOf(meta),
            Math.max(startOf(meta), shared.time ?? nowStep(meta)),
          ),
        })
        setSource(found)
        if (names) setPlaces(names)
        setCoast(lines)
        setMission(asked)
        if (asked) {
          // 새로 고치면 미션이 되풀이되지 않게 주소를 정리
          const url = new URL(window.location.href)
          for (const key of ['mission', 'run']) url.searchParams.delete(key)
          window.history.replaceState(null, '', url)
        }
        setPhase('ready')
        loadPanel().catch(() => {})
        try {
          if (!engine) throw new Error('3D 코드를 받지 못함')
          globe.current = new engine.WeatherGlobe(
            root.current,
            canvas.current,
            meta,
            found.base,
            lines,
            stateOf(`${found.base}photo.jpg`),
            {
              onTap: (at, x, y) => {
                const hit = nearestLive(x, y)
                const alerts = !hit && at ? freshRef.current.alertsAt(at) : []
                show(
                  hit ??
                    (at && alerts.length
                      ? { ...at, title: '', note: '', alerts }
                      : undefined),
                )
                if (!hit && at && !alerts.length) openPlaceRef.current(at)
              },
              onLeave: setLeaving,
              onMove: () => {
                labels.current?.update(
                  useWeather.getState().settings.names &&
                    !useWeather.getState().flat,
                )
                movePin()
                moveLive()
                setDrawn(globe.current?.ready ?? false)
                setCloud(globe.current?.live.shown)
                setRadarAt(globe.current?.live.radar.shown)
                watch()
              },
              onNear: () =>
                void loadLines('roads')
                  .then((coarse) => globe.current?.addRoads(coarse))
                  .catch(() => {}),
            },
          )
        } catch {
          setNoWebgl(true)
          return
        }
        if (names && labelLayer.current)
          labels.current = new Labels(
            labelLayer.current,
            names,
            () => globe.current,
            () => useLocale.getState().locale,
          )
      })
      .catch(() => {
        if (!gone) setPhase('failed')
      })
    /** 누른 곳에서 16px 안의 지진·태풍·위성 */
    const nearestLive = (x: number, y: number) => {
      const { items, everySatellite } = liveRef.current
      let best: { one: LiveItem; gap: number } | undefined
      for (const one of [
        ...items,
        ...freshRef.current.spots(),
        ...everySatellite(useWeather.getState().time),
      ]) {
        const at = globe.current?.screenOf(one, one.radius)
        if (!at) continue
        const gap = Math.hypot(at[0] - x, at[1] - y)
        if (gap < (best?.gap ?? 16)) best = { one, gap }
      }
      return best?.one
    }
    const watch = () => {
      const at = globe.current
      if (!at) return
      const next =
        at.distance < 2.1
          ? { lat: Math.round(at.lat), lon: Math.round(at.lon) }
          : undefined
      // 값이 그대로면 앞의 것을 돌려줘 다시 그리지 않음
      setClose((old) =>
        old?.lat === next?.lat && old?.lon === next?.lon ? old : next,
      )
    }
    // 태풍과 우주 정거장의 이름표. 몇 개뿐이라 매번 다시 놓음
    const moveLive = () => {
      const layer = liveLayer.current
      if (!layer || !globe.current) return
      const { items, satellites } = liveRef.current
      const tagged = [
        ...items,
        ...satellites(useWeather.getState().time),
      ].filter((one) => one.tag)
      while (layer.childElementCount > tagged.length) layer.lastChild?.remove()
      tagged.forEach((one, i) => {
        const element =
          layer.children.item(i) ??
          layer.appendChild(document.createElement('span'))
        if (!(element instanceof HTMLElement)) return
        if (element.textContent !== one.tag) element.textContent = one.tag ?? ''
        element.dataset.kind = one.radius ? 'station' : 'storm'
        const at = globe.current?.screenOf(one, one.radius)
        element.style.opacity = at ? '1' : '0'
        if (at)
          element.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`
      })
    }
    const movePin = () => {
      const now = useWeather.getState().place
      if (!pin.current) return
      const at = now && globe.current?.screenOf(now)
      pin.current.style.opacity = at ? '1' : '0'
      if (at)
        pin.current.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`
    }
    return () => {
      gone = true
      globe.current?.dispose()
      globe.current = undefined
      labels.current = undefined
    }
  }, [attempt, show])

  // 지도를 눌렀을 때: 가까운 도시가 있으면 그 이름을 씀
  const openPlaceRef = useRef(openPlace)
  // 고른 예보 모델의 그림으로 바꿈. 받지 못하면 알리고 ECMWF로 되돌림
  useEffect(() => {
    globe.current?.setModel(model === 'ecmwf' ? undefined : chosen)
  }, [chosen, model, phase])
  useEffect(() => {
    if (!noModel || model === 'ecmwf') return
    const timer = setTimeout(() => {
      setSay(t('layers.modelFailed', { name: MODEL_NAMES[model] }))
      set({ model: 'ecmwf' })
    })
    return () => clearTimeout(timer)
  }, [noModel, model, t])
  useEffect(() => {
    openPlaceRef.current = (at) => {
      const near = places && nearestCity(places.cities, at)
      if (near && near.away < 12) openPlace(near.city, near.city)
      else
        set({
          place: {
            ...at,
            name: near && near.away < 400 ? near.city.name : undefined,
            country: near && near.away < 400 ? near.city.country : undefined,
            zone: near?.city.zone,
            away: near?.away,
          },
        })
    }
    const asked = sharedPlace.current
    if (!asked || !places) return
    sharedPlace.current = undefined
    openPlaceRef.current(asked)
    globe.current?.flyTo(asked)
  }, [places, openPlace, phase])

  // 상태가 바뀔 때마다 엔진에 알림
  useEffect(() => {
    const tell = () =>
      globe.current?.set(stateOf(source && `${source.base}photo.jpg`))
    // 공유 주소의 자리는 여기보다 먼저 정해지므로 한 번 바로 알림(아니면 고른 자리를 두고 계속 돎)
    tell()
    return useWeather.subscribe(tell)
  }, [source])
  useEffect(() => labels.current?.clear(), [locale])
  useEffect(() => {
    // 좁은 화면에서는 아래가 막대나 창에 가려지므로 그만큼 지구를 올림
    const narrow = window.innerWidth <= 900
    globe.current?.setShift(
      !narrow ? 0.012 : place || panel || mission ? 0.185 : 0.1,
    )
  }, [place, panel, phase, mission])
  useEffect(() => {
    if (globe.current) globe.current.live.still = still
  }, [still, phase])
  // 화면 키보드가 올라오면 찾은 목록이 그 위에서 끝나게
  useEffect(() => {
    const view = window.visualViewport
    if (!view) return
    const fit = () =>
      page.current?.style.setProperty('--visible', `${view.height}px`)
    fit()
    view.addEventListener('resize', fit)
    return () => view.removeEventListener('resize', fit)
  }, [])
  useEffect(() => {
    if (!say) return
    const timer = setTimeout(() => setSay(''), 4000)
    return () => clearTimeout(timer)
  }, [say])

  // 지구본의 키보드 조작은 DOM 이벤트로(초점이 지구본에 있을 때만)
  useEffect(() => {
    const element = root.current
    if (!element) return
    const key = (event: KeyboardEvent) => {
      if (event.target !== element) return
      const turn = {
        ArrowLeft: [0, -8],
        ArrowRight: [0, 8],
        ArrowUp: [6, 0],
        ArrowDown: [-6, 0],
      }[event.key]
      const now = globe.current
      if (!now) return
      if (turn) now.turn(turn[0], turn[1])
      else if (event.key === '+' || event.key === '=') now.zoom(-0.3)
      else if (event.key === '-' || event.key === '_') now.zoom(0.3)
      else if (event.key === 'Enter')
        openPlaceRef.current({ lat: now.lat, lon: now.lon })
      else return
      event.preventDefault()
    }
    element.addEventListener('keydown', key)
    return () => element.removeEventListener('keydown', key)
  }, [])

  const pickPlace = useCallback((at: LatLon) => openPlaceRef.current(at), [])
  const find = useCallback(
    (query: string) => (places ? searchCities(places.cities, query) : []),
    [places],
  )
  const countryName = useCallback(
    (code: string) => {
      const country = places?.countries.find((one) => one.code === code)
      return country ? pick(country.name) : ''
    },
    [places, pick],
  )
  const visit = (city: City) => {
    openPlace(city, city)
    globe.current?.flyTo(city)
  }
  const look = useMemo(
    () =>
      places
        ? LOOK.flatMap((name) => searchCities(places.cities, name, 1))
        : [],
    [places],
  )
  const locate = () =>
    navigator.geolocation.getCurrentPosition(
      ({ coords }) => {
        const at = { lat: coords.latitude, lon: coords.longitude }
        openPlaceRef.current(at)
        globe.current?.flyTo(at)
      },
      () => setSay(t('search.locateFailed')),
      { timeout: 10_000, maximumAge: 600_000 },
    )
  const photo = async () => {
    const blob = await globe.current?.photo()
    if (!blob) return setSay(t('photo.failed'))
    const link = document.createElement('a')
    link.href = URL.createObjectURL(blob)
    link.download = `terranova-weather-${new Date().toISOString().slice(0, 10)}.png`
    link.click()
    setTimeout(() => URL.revokeObjectURL(link.href), 10_000)
    setSay(t('photo.saved'))
  }
  const stay = useCallback(() => {
    setLeaving(0)
    setSay(t('leave.stay'))
    globe.current?.comeBack()
  }, [t])
  const { phase: trip, leave } = useLeave(
    stay,
    drawn || noWebgl || flat || phase === 'failed',
  )
  // 덮개가 걷히는 순간부터 멀리서 다가옴(덮인 동안 다 와 버리지 않게)
  useEffect(() => {
    if (trip === 'arrive') globe.current?.approach()
  }, [trip])
  // 끝까지 굴려 나가면 떠남
  useEffect(() => {
    if (leaving >= 1) void leave()
  }, [leaving, leave])

  // 예보를 받은 뒤에도 지구가 그려질 때까지는 기다리는 까닭을 보임
  const waiting =
    !noWebgl && (phase === 'loading' || (phase === 'ready' && !drawn && !flat))
  return (
    <main
      ref={page}
      className={css.page}
      data-place={Boolean(place) && !mission}
      data-panel={panel || Boolean(mission)}
      data-flat={flat}
    >
      <script dangerouslySetInnerHTML={{ __html: COVER_FIRST }} />
      <i className={warp.first} aria-hidden="true" />
      <h1 className="sr-only">{t('page.title')}</h1>
      <div
        ref={root}
        className={css.globe}
        role="group"
        aria-roledescription={t('page.globeRole')}
        aria-label={t('page.globe')}
        tabIndex={0}
      >
        {/* 지구를 그리기 전에 같은 자리에 두는 어두운 원 */}
        {!noWebgl && (
          <i className={css.shade} data-gone={drawn} aria-hidden="true" />
        )}
        <canvas ref={canvas} data-drawn={drawn} aria-hidden="true" />
        <div
          ref={labelLayer}
          className={css.labels}
          data-drawn={drawn}
          aria-hidden="true"
        />
        <div ref={liveLayer} className={css.liveTags} aria-hidden="true" />
        <div ref={pin} className={css.pin} aria-hidden="true">
          {place && (
            <span>
              {place.name && (place.away ?? 0) < 60
                ? pick(place.name)
                : coordinates(place)}
            </span>
          )}
          {falling && (
            <Suspense>
              {mission?.mission === 'voyager' ? <Rocket /> : <Capsule />}
            </Suspense>
          )}
        </div>
      </div>
      {flat && source && (
        <Suspense>
          <FlatMap
            source={source}
            places={places}
            lines={coast}
            start={currentGlobe}
            onPick={pickPlace}
            onLocate={locate}
          />
        </Suspense>
      )}
      <TopBar
        onPhoto={() => void photo()}
        onSay={setSay}
        onLeave={() => void leave()}
        onMission={() => void leave('&mission=list')}
        places={look.map((city) => ({
          name: pick(city.name),
          go: () => visit(city),
        }))}
        search={
          <SearchBox
            find={find}
            countryName={countryName}
            onPick={visit}
            onReturn={(again) => {
              set({ place: again })
              globe.current?.flyTo(again)
            }}
            onLocate={locate}
          />
        }
      />
      {mission && source && !flat && (
        <Suspense>
          <MissionPanel
            run={mission}
            hidden={panel}
            source={source}
            places={places}
            onWays={setMissionWays}
            onShow={(at) => globe.current?.flyTo(at, 3.2)}
            onFall={(now) => {
              setFalling(now)
              const at = useWeather.getState().place
              if (now && at) globe.current?.flyTo(at)
            }}
            onClose={() => {
              setMission(undefined)
              setMissionWays([])
              set({ place: undefined })
            }}
            onLeave={(more) => void leave(more)}
            onAgain={() => void leave(`&mission=${mission.mission}`)}
          />
        </Suspense>
      )}
      {panel && !flat && (
        <LayerPanel source={source} onClose={() => setPanel(false)} />
      )}
      {source && (
        <div className={css.bottom} data-ui>
          {!flat && <LayerBar open={panel} onOpen={setPanel} />}
          <Timeline meta={source.meta} chosen={chosen} />
          <nav className={css.foot} aria-label={t('nav.explore')}>
            <a href={import.meta.env.BASE_URL}>{t('nav.simulator')}</a>
            <a href="https://github.com/ryushin01/TerraNova/blob/main/docs/data-sources.md">
              {t('nav.sources')}
            </a>
            {/* 길 타일의 이용 조건: 보이는 동안 출처를 적음 */}
            {close && roads && (
              <a href="https://www.openstreetmap.org/copyright">
                {t('map.credit')}
              </a>
            )}
            <button type="button" onClick={() => void leave()}>
              {t('nav.leave')}
            </button>
          </nav>
        </div>
      )}
      {source && place && !mission && (
        <Suspense>
          <PlacePanel
            // 자리가 바뀌면 창 안의 재생·펼침을 처음으로
            key={`${place.lat},${place.lon}`}
            source={source}
            place={place}
            countryName={countryName}
            saved={saved.some(
              (one) => one.lat === place.lat && one.lon === place.lon,
            )}
            onSave={() => toggleSaved(place)}
          />
        </Suspense>
      )}
      {/* 휴대폰에서 자리 창이 아래 막대를 가렸을 때 층을 여는 단추 */}
      {source && place && !panel && !flat && !mission && (
        <button
          type="button"
          className={css.float}
          aria-label={t('layers.open')}
          onClick={() => {
            set({ place: undefined })
            setPanel(true)
          }}
          data-ui
        >
          <Icon name="layers" />
        </button>
      )}
      {(waiting || phase !== 'ready' || noWebgl) && (
        <div
          className={css.notice}
          data-quiet={waiting}
          role={waiting ? 'status' : 'alert'}
          data-ui
        >
          <p>
            {t(
              waiting
                ? 'page.loading'
                : phase === 'failed'
                  ? 'page.failed'
                  : 'page.noWebgl',
            )}
          </p>
          {phase === 'failed' && (
            <button
              type="button"
              onClick={() => {
                setPhase('loading')
                setAttempt(attempt + 1)
              }}
            >
              {t('page.retry')}
            </button>
          )}
        </div>
      )}
      {item ? (
        <section
          key={`${item.lat},${item.lon}`}
          className={css.item}
          data-card={Boolean(item.plane ?? item.cam ?? item.alerts)}
          aria-label={item.title || t('live.card')}
          data-ui
        >
          {source && (item.plane ?? item.cam ?? item.alerts) ? (
            <Suspense fallback={<div className={css.card} />}>
              <NowCard
                item={item}
                source={source}
                opened={opened}
                onForecast={() => {
                  show()
                  pickPlace(item)
                }}
              />
            </Suspense>
          ) : (
            <div>
              <h2>{item.title}</h2>
              <p>{item.note}</p>
            </div>
          )}
          <button
            type="button"
            className={css.bare}
            aria-label={t('place.close')}
            onClick={() => show()}
          >
            <Icon name="close" size={17} />
          </button>
        </section>
      ) : live.calm || live.failed || fresh.failed ? (
        <p role="status" className={css.item}>
          {t(live.failed || fresh.failed ? 'live.failed' : 'live.calm')}
        </p>
      ) : fresh.radar && radarAt !== undefined ? (
        <p className={css.item}>{t('radar.at', { d: clock.full(radarAt) })}</p>
      ) : (
        live.clouds &&
        cloud !== undefined && (
          <p className={css.item}>
            {t('live.cloudsAt', {
              d: clock.full(Date.parse(live.clouds[cloud])),
            })}
          </p>
        )
      )}
      {source?.sample && (
        <p role="status" className={css.sample}>
          {t('page.sample', { d: clock.date(startOf(source.meta)) })}
        </p>
      )}
      <p role="status" className={say ? css.toast : 'sr-only'}>
        {say}
      </p>
      {leaving > 0 && leaving < 1 && (
        <p className={css.leaving} aria-hidden="true">
          <i style={{ width: `${leaving * 100}%` }} />
          {t('leave.more')}
        </p>
      )}
      {trip && (
        <Warp
          phase={trip}
          label={t(trip === 'leave' ? 'leave.to' : 'leave.back')}
        />
      )}
    </main>
  )
}
