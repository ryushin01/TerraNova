// 왼쪽 아래의 층 막대(고르기 줄·색 막대)와, 층을 모두 펼친 창.

import { useEffect, useRef, useState } from 'react'
import { LAYERS, OVERLAYS, SCENES, layerById } from '../model/layers'
import type { Layer, Live } from '../model/layers'
import { changeSettings, set, useWeather } from '../model/store'
import { measure, reading } from '../model/units'
import { LiveList } from './LiveList'
import { Toggle } from './TopBar'
import { useT } from './i18n'
import { Icon } from './icons'
import css from './weather.module.css'

const gradient = (layer: Layer) =>
  `linear-gradient(90deg, ${layer.colors
    .split(' ')
    .map((hex) => `#${hex}`)
    .join(', ')})`

/** 색 막대: 끝에서 끝까지 한 비율로 값을 적음 */
export function ColourKey({ layer }: { layer: Layer }) {
  const { t, pick } = useT()
  const units = useWeather((s) => s.settings.units)
  if (!layer.marks.length)
    return layer.note ? <p className={css.keyNote}>{pick(layer.note)}</p> : null
  const { label } = measure(layer.unit, units)
  const show = (value: number) => reading(value, layer.unit, units)
  const fading = layer.colors.split(' ').every((hex) => hex === 'ffffff')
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
      <i
        style={{
          background: fading
            ? 'linear-gradient(90deg, #39404d, #2c323d 35%, #aab0bd)'
            : gradient(layer),
        }}
      />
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
  const main = LAYERS.filter((item) => item.group === 'main')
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
  }, [layer])
  return (
    <div className={css.bar}>
      <div className={css.picker}>
        <button
          type="button"
          className={css.square}
          aria-label={t(open ? 'layers.close' : 'layers.open')}
          aria-expanded={open}
          onClick={() => onOpen(!open)}
        >
          <Icon name="layers" />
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

/** 층 여럿을 단추로 늘어놓음 */
function LayerList({ group }: { group: Layer['group'] | 'weather' }) {
  const { pick } = useT()
  const layer = useWeather((s) => s.layer)
  return (
    <ul className={css.layers}>
      {LAYERS.filter(
        (item) =>
          item.id !== 'none' &&
          (item.group === group ||
            (group === 'weather' && item.group === 'main')),
      ).map((item) => (
        <li key={item.id}>
          <button
            type="button"
            aria-pressed={item.id === layer}
            onClick={() => set({ layer: item.id === layer ? 'none' : item.id })}
          >
            <i
              style={{
                background:
                  item.id === 'photo'
                    ? 'linear-gradient(120deg, #1b4a6e, #7a9a5a, #e9edf2)'
                    : gradient(item),
              }}
            />
            {pick(item.name)}
            {item.note && <small>{pick(item.note)}</small>}
          </button>
        </li>
      ))}
    </ul>
  )
}

export function LayerPanel({ onClose }: { onClose: () => void }) {
  const { t, pick } = useT()
  const [tab, setTab] = useState<TabId>('scenes')
  const layer = useWeather((s) => s.layer)
  const overlay = useWeather((s) => s.overlay)
  const settings = useWeather((s) => s.settings)
  const live = useWeather((s) => s.live)
  const tabs = useRef<HTMLDivElement>(null)
  const active = [
    ...(layer === 'none' ? [] : [layer]),
    ...(overlay ? [overlay] : []),
  ]
  return (
    <section className={css.panel} aria-label={t('layers.open')} data-ui>
      <header>
        <ul className={css.chosen}>
          {active.map((id) => (
            <li key={id}>
              <button
                type="button"
                aria-label={t('layers.remove', {
                  name: pick(layerById(id).name),
                })}
                onClick={() =>
                  set(
                    id === overlay ? { overlay: undefined } : { layer: 'none' },
                  )
                }
              >
                <i style={{ background: gradient(layerById(id)) }} />
                {pick(layerById(id).name)}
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
                    layer === scene.layer && overlay === scene.overlay
                  }
                  onClick={() =>
                    set({
                      layer: scene.layer,
                      overlay: scene.overlay,
                      live: (scene.live ?? []).filter((id): id is Live =>
                        [
                          'cyclones',
                          'quakes',
                          'fires',
                          'aurora',
                          'satellites',
                        ].includes(id),
                      ),
                    })
                  }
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
        {tab === 'live' && <LiveList live={live} />}
        {tab === 'display' && (
          <>
            <label className={css.slider}>
              <span>{t('layers.strength')}</span>
              <output>{Math.round(settings.strength * 100)}%</output>
              <input
                type="range"
                min={20}
                max={100}
                value={Math.round(settings.strength * 100)}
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
                    onClick={() =>
                      set({ overlay: id === overlay ? undefined : id })
                    }
                  >
                    {pick(layerById(id).name)}
                  </button>
                </li>
              ))}
            </ul>
            <Toggle
              label={t('layers.flow')}
              note={t('layers.flowNote')}
              checked={settings.flow}
              onChange={(flow) => changeSettings({ flow })}
            />
            <Toggle
              label={t('layers.flowAll')}
              checked={settings.flowAll}
              onChange={(flowAll) => changeSettings({ flowAll })}
            />
          </>
        )}
      </div>
    </section>
  )
}
