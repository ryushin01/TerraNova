// 왼쪽 아래의 층 막대(고르기 줄·색 막대)와, 층을 모두 펼친 창.

import { MODELS } from '../model/data'
import { useEffect, useRef, useState } from 'react'
import type { Source } from '../api/load'
import { LAYERS, OVERLAYS, SCENES, layerById, stopsOf } from '../model/layers'
import type { Layer } from '../model/layers'
import { changeSettings, set, useWeather } from '../model/store'
import { measure, reading } from '../model/units'
import { LIVE_NAMES, LiveList } from './LiveList'
import { SettingsMenu, Toggle } from './TopBar'
import { useSheet } from './useSheet'
import { useT } from './i18n'
import { Icon } from './icons'
import css from './weather.module.css'

const gradient = (layer: Layer) =>
  layer.id === 'cloud'
    ? 'linear-gradient(90deg, #4a515e, #363c49 45%, #8d94a1)'
    : `linear-gradient(90deg, ${stopsOf(layer)
        .map(
          ({ hex, alpha, at }) =>
            // 지도에서 투명한 끝도 막대에서는 조금 보이게
            `#${hex}${Math.round(Math.max(0.2, alpha) * 255)
              .toString(16)
              .padStart(2, '0')} ${Number((at * 100).toFixed(1))}%`,
        )
        .join(', ')})`

/** 색 막대: 끝에서 끝까지 한 비율로 값을 적음 */
export function ColourKey({ layer }: { layer: Layer }) {
  const { t, pick } = useT()
  const units = useWeather((s) => s.settings.units)
  if (!layer.marks.length)
    return layer.note ? <p className={css.keyNote}>{pick(layer.note)}</p> : null
  const { label } = measure(layer.unit, units)
  const show = (value: number) => reading(value, layer.unit, units)
  return (
    <div
      role="img"
      className={css.key}
      aria-label={t('layers.key', {
        name: pick(layer.name),
        low: show(layer.low),
        high: show(layer.high),
        unit: label,
      })}
    >
      <i style={{ background: gradient(layer) }} />
      {layer.marks.map((mark) => (
        <span
          key={mark}
          style={{
            left: `${((mark - layer.low) / (layer.high - layer.low)) * 100}%`,
          }}
        >
          {Number(show(mark))}
        </span>
      ))}
      <b>{label}</b>
    </div>
  )
}

export function LayerBar({
  open,
  onOpen,
}: {
  open: boolean
  onOpen: (open: boolean) => void
}) {
  const { t, pick } = useT()
  const layer = useWeather((s) => s.layer)
  const flat = useWeather((s) => s.flat)
  const row = useRef<HTMLDivElement>(null)
  const live = useWeather((s) => s.live)
  const overlay = useWeather((s) => s.overlay)
  const more = live.length + (overlay ? 1 : 0)
  const main = LAYERS.filter((item) => item.group === 'weather')
  const now = layerById(layer)
  // 옆으로 넘기는 줄이라 고른 것을 가운데로 데려옴
  const shown = main.includes(now) ? main : [...main, now]
  useEffect(() => {
    const on = row.current?.querySelector('[aria-checked="true"]')
    if (!(on instanceof HTMLElement) || !row.current) return
    row.current.scrollTo({
      left: on.offsetLeft - (row.current.clientWidth - on.offsetWidth) / 2,
      behavior: 'smooth',
    })
    // 막대의 폭이 바뀌면(창을 열거나 휴대폰을 돌리면) 다시 가운데로
  }, [layer])
  return (
    <div className={css.bar}>
      <div className={css.picker}>
        <button
          type="button"
          className={css.square}
          aria-label={[
            t(open ? 'layers.close' : 'layers.open'),
            // 보이는 수(켜 둔 층)도 이름에 들어가야 함
            more > 0 && more,
          ]
            .filter(Boolean)
            .join(' ')}
          aria-expanded={open}
          onClick={() => onOpen(!open)}
        >
          <Icon name="layers" />
          {more > 0 && <b className={css.badge}>{more}</b>}
        </button>
        <div
          ref={row}
          role="radiogroup"
          aria-label={t('layers.main')}
          className={css.row}
        >
          {shown.map((item) => (
            <button
              key={item.id}
              type="button"
              role="radio"
              aria-checked={item.id === layer}
              tabIndex={item.id === layer ? 0 : -1}
              onClick={() => set({ layer: item.id })}
              onKeyDown={(event) => {
                const step = {
                  ArrowRight: 1,
                  ArrowDown: 1,
                  ArrowLeft: -1,
                  ArrowUp: -1,
                }[event.key]
                if (!step) return
                event.preventDefault()
                const at = shown.indexOf(now)
                const next = shown[(at + step + shown.length) % shown.length]
                set({ layer: next.id })
                const buttons = row.current?.querySelectorAll('button')
                buttons?.[shown.indexOf(next)].focus({ preventScroll: true })
              }}
            >
              {pick(item.name)}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={css.square}
          data-flat={flat}
          data-strong
          aria-label={t(flat ? 'layers.globe' : 'layers.flat')}
          title={t(flat ? 'layers.globe' : 'layers.flat')}
          onClick={() => set({ flat: !flat })}
        >
          <Icon name={flat ? 'globe' : 'grid'} size={22} />
        </button>
      </div>
      <ColourKey layer={now} />
    </div>
  )
}

const TABS = ['scenes', 'weather', 'live', 'sea', 'upper', 'display'] as const
type TabId = (typeof TABS)[number]

/** 층 여럿을 단추로 늘어놓고, 고른 층의 설명을 아래에 */
function LayerList({ group }: { group: Layer['group'] }) {
  const { t, pick } = useT()
  const layer = useWeather((s) => s.layer)
  const shown = LAYERS.filter(
    (item) => item.id !== 'none' && item.group === group,
  )
  const now = shown.find((item) => item.id === layer)
  return (
    <>
      <ul className={css.layers}>
        {shown.map((item) => (
          <li key={item.id}>
            <button
              type="button"
              aria-pressed={item.id === layer}
              onClick={() =>
                set({ layer: item.id === layer ? 'none' : item.id })
              }
            >
              {pick(item.name)}
              <i style={{ background: gradient(item) }} />
            </button>
          </li>
        ))}
      </ul>
      {now?.note && (
        <p className={css.about} role="status">
          {pick(now.note)}{' '}
          <a href="https://github.com/ryushin01/TerraNova/blob/main/docs/data-sources.md">
            {t('layers.how')}
          </a>
        </p>
      )}
    </>
  )
}

/** 색 세기, 위에 겹칠 것, 바람의 흐름 */
function Blend() {
  const { t, pick } = useT()
  const overlay = useWeather((s) => s.overlay)
  const model = useWeather((s) => s.model)
  const settings = useWeather((s) => s.settings)
  const percent = Math.round(settings.strength * 100)
  return (
    <>
      <label className={css.slider}>
        <span>{t('layers.strength')}</span>
        <output>{percent}%</output>
        <input
          type="range"
          // output도 이름표를 받는 요소라 label만으로는 이 칸에 이름이 붙지 않음
          aria-label={t('layers.strength')}
          min={20}
          max={100}
          value={percent}
          style={{
            background: `linear-gradient(90deg, #324b70, #4b79ab) 0 / ${((percent - 20) / 80) * 100}% 100% no-repeat, rgb(150 190 255 / 9%)`,
          }}
          onChange={(event) =>
            changeSettings({
              strength: Number(event.currentTarget.value) / 100,
            })
          }
        />
      </label>
      <h3>
        {t('layers.over')} <small>{t('layers.overNote')}</small>
      </h3>
      <ul className={css.chips}>
        {OVERLAYS.map((id) => (
          <li key={id}>
            <button
              type="button"
              aria-pressed={id === overlay}
              onClick={() => set({ overlay: id === overlay ? undefined : id })}
            >
              {pick(layerById(id).name)}
            </button>
          </li>
        ))}
      </ul>
      <h3>{t('layers.model')}</h3>
      <div role="group" aria-label={t('layers.model')} className={css.models}>
        {MODELS.map((id) => (
          <button
            key={id}
            type="button"
            aria-pressed={id === model}
            onClick={() => set({ model: id })}
          >
            <i data-model={id} />
            {id.toUpperCase()}
          </button>
        ))}
      </div>
      <Toggle
        label={t('layers.flow')}
        note={t('layers.flowNote')}
        checked={settings.flow}
        onChange={(flow) => changeSettings({ flow })}
      />
      <Toggle
        label={t('layers.flowAll')}
        note={t('layers.flowAllNote')}
        checked={settings.flowAll}
        onChange={(flowAll) => changeSettings({ flowAll })}
      />
    </>
  )
}

export function LayerPanel({
  source,
  onClose,
}: {
  source?: Source
  onClose: () => void
}) {
  const { t, pick } = useT()
  const [tab, setTab] = useState<TabId>('scenes')
  const layer = useWeather((s) => s.layer)
  const overlay = useWeather((s) => s.overlay)
  const live = useWeather((s) => s.live)
  const tabs = useRef<HTMLDivElement>(null)
  const sheet = useSheet(onClose)
  // 켜 둔 것 모두: 바탕, 위에 겹친 것, 지금 자료
  const active = [
    ...(layer === 'none' ? [] : [layer]),
    ...(overlay ? [overlay] : []),
  ].map((id) => ({
    id,
    name: pick(layerById(id).name),
    colour: gradient(layerById(id)),
    off: () => set(id === overlay ? { overlay: undefined } : { layer: 'none' }),
  }))
  const chosen = [
    ...active,
    ...live.map((id) => ({
      id,
      name: pick(LIVE_NAMES[id].name),
      colour: LIVE_NAMES[id].colour,
      off: () => set({ live: live.filter((item) => item !== id) }),
    })),
  ]
  useEffect(() => {
    // 마지막 탭(그리기)은 줄 밖에 있으므로 고른 탭이 보이게 밀어 줌
    const on = tabs.current?.querySelector('[aria-selected="true"]')
    if (on instanceof HTMLElement && tabs.current)
      tabs.current.scrollTo({
        left: on.offsetLeft - (tabs.current.clientWidth - on.offsetWidth) / 2,
        behavior: 'smooth',
      })
  }, [tab])
  return (
    <section
      className={css.panel}
      style={sheet.style}
      data-pulling={sheet.pulling}
      aria-label={t('layers.open')}
      data-ui
    >
      <button
        type="button"
        className={css.grip}
        aria-label={t(sheet.tall ? 'sheet.small' : 'sheet.tall')}
        {...sheet.grip}
      />
      <h2 className="sr-only">{t('layers.open')}</h2>
      <header>
        <ul className={css.chosen}>
          {chosen.map((item) => (
            <li key={item.id}>
              <button
                type="button"
                aria-label={t('layers.remove', { name: item.name })}
                onClick={item.off}
              >
                <i style={{ background: item.colour }} />
                {item.name}
                <Icon name="close" size={13} />
              </button>
            </li>
          ))}
        </ul>
        <button
          type="button"
          className={css.bare}
          aria-label={t('layers.close')}
          onClick={onClose}
        >
          <Icon name="close" />
        </button>
      </header>
      <div
        ref={tabs}
        role="tablist"
        aria-label={t('layers.open')}
        className={css.tabs}
      >
        {TABS.map((id) => (
          <button
            key={id}
            type="button"
            role="tab"
            id={`layer-tab-${id}`}
            aria-selected={id === tab}
            aria-controls="layer-tabpanel"
            tabIndex={id === tab ? 0 : -1}
            onClick={() => setTab(id)}
            onKeyDown={(event) => {
              const step = { ArrowRight: 1, ArrowLeft: -1 }[event.key]
              if (!step) return
              const at = (TABS.indexOf(tab) + step + TABS.length) % TABS.length
              setTab(TABS[at])
              tabs.current?.querySelectorAll('button')[at].focus()
            }}
          >
            {t(`layers.${id}`)}
          </button>
        ))}
      </div>
      <div
        role="tabpanel"
        id="layer-tabpanel"
        aria-labelledby={`layer-tab-${tab}`}
        className={css.scroll}
        tabIndex={0}
      >
        {tab === 'scenes' && (
          <ul className={css.scenes}>
            {SCENES.map((scene) => (
              <li key={scene.id}>
                <button
                  type="button"
                  aria-pressed={
                    layer === scene.layer &&
                    overlay === scene.overlay &&
                    live.join() === (scene.live ?? []).join()
                  }
                  onClick={() => {
                    set({
                      layer: scene.layer,
                      overlay: scene.overlay,
                      live: scene.live ?? [],
                    })
                    changeSettings({ flowAll: Boolean(scene.flow) })
                  }}
                >
                  <i
                    style={{
                      background: `linear-gradient(90deg, ${scene.sample})`,
                    }}
                  />
                  {pick(scene.name)}
                  <small>{pick(scene.note)}</small>
                </button>
              </li>
            ))}
          </ul>
        )}
        {(tab === 'weather' || tab === 'sea' || tab === 'upper') && (
          <LayerList group={tab} />
        )}
        {tab === 'weather' && <Blend />}
        {tab === 'live' && <LiveList source={source} />}
        {tab === 'display' && <SettingsMenu />}
      </div>
    </section>
  )
}
