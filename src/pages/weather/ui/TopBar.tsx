// 위쪽 줄: 이름, 찾기, 온도 단위, 사진·공유·둘러보기·설정.

import { useEffect, useRef, useState } from 'react'
import type { ReactNode } from 'react'
import { useLocale } from '@/shared/i18n'
import { changeSettings, useWeather } from '../model/store'
import type { Settings } from '../model/store'
import { useT } from './i18n'
import type { MessageKey } from './i18n'
import { Icon } from './icons'
import type { IconName } from './icons'
import css from './weather.module.css'

/** 단추를 누르면 열리고, 밖을 누르거나 Escape를 누르면 닫히는 창 */
function Menu({
  name,
  icon,
  wide,
  kind,
  children,
}: {
  name: string
  icon: IconName
  wide?: string
  kind: 'share' | 'explore' | 'settings'
  children: (close: () => void) => ReactNode
}) {
  const [open, setOpen] = useState(false)
  const root = useRef<HTMLDivElement>(null)
  const button = useRef<HTMLButtonElement>(null)
  useEffect(() => {
    if (!open) return
    const outside = (event: Event) => {
      if (event.target instanceof Node && !root.current?.contains(event.target))
        setOpen(false)
    }
    const escape = (event: KeyboardEvent) => {
      if (event.key !== 'Escape') return
      // 뒤의 날씨 창까지 함께 닫히지 않게 여기서 멈춤
      event.stopImmediatePropagation()
      setOpen(false)
      button.current?.focus()
    }
    document.addEventListener('pointerdown', outside)
    document.addEventListener('focusin', outside)
    document.addEventListener('keydown', escape, true)
    return () => {
      document.removeEventListener('pointerdown', outside)
      document.removeEventListener('focusin', outside)
      document.removeEventListener('keydown', escape, true)
    }
  }, [open])
  return (
    <div ref={root} className={css.menu} data-kind={kind}>
      <button
        ref={button}
        type="button"
        className={css.round}
        data-wide={wide ? true : undefined}
        aria-label={name}
        aria-expanded={open}
        onClick={() => setOpen(!open)}
      >
        <Icon name={icon} size={wide ? 18 : 20} />
        {wide && <span>{wide}</span>}
      </button>
      {open && (
        <div className={css.popup} data-kind={kind}>
          {children(() => setOpen(false))}
        </div>
      )}
    </div>
  )
}

/** 몇 가지 가운데 하나를 고르는 줄 */
export function Choices<TValue extends string>({
  label,
  value,
  options,
  onChange,
}: {
  label: string
  value: TValue
  options: readonly (readonly [TValue, string])[]
  onChange: (value: TValue) => void
}) {
  return (
    <div role="group" aria-label={label} className={css.choices}>
      {options.map(([key, name]) => (
        <button
          key={key}
          type="button"
          aria-pressed={key === value}
          onClick={() => onChange(key)}
        >
          {name}
        </button>
      ))}
    </div>
  )
}

export function Toggle({
  label,
  note,
  checked,
  onChange,
}: {
  label: string
  note?: string
  checked: boolean
  onChange: (checked: boolean) => void
}) {
  return (
    <label className={css.toggle}>
      <span>
        {label}
        {note && <small>{note}</small>}
      </span>
      <input
        type="checkbox"
        role="switch"
        checked={checked}
        onChange={(event) => onChange(event.currentTarget.checked)}
      />
    </label>
  )
}

const FLAGS: readonly ['names' | 'borders' | 'lights' | 'spin', MessageKey][] =
  [
    ['names', 'set.names'],
    ['borders', 'set.borders'],
    ['lights', 'set.lights'],
    ['spin', 'set.spin'],
  ]

function SettingsMenu() {
  const { t, locale } = useT()
  const setLocale = useLocale((s) => s.setLocale)
  const settings = useWeather((s) => s.settings)
  const choice = <TKey extends 'units' | 'style' | 'shade'>(
    key: TKey,
    name: string,
    options: readonly (readonly [Settings[TKey], string])[],
  ) => (
    <section>
      <h2>{name}</h2>
      <Choices
        label={name}
        value={settings[key]}
        options={options}
        onChange={(value) => changeSettings({ [key]: value })}
      />
    </section>
  )
  return (
    <>
      {choice('units', t('set.units'), [
        ['metric', t('set.metric')],
        ['uk', t('set.uk')],
        ['us', t('set.us')],
      ])}
      {choice('style', t('set.style'), [
        ['dots', t('set.dots')],
        ['natural', t('set.natural')],
        ['dark', t('set.dark')],
      ])}
      {choice('shade', t('set.shade'), [
        ['real', t('set.real')],
        ['soft', t('set.soft')],
        ['day', t('set.day')],
      ])}
      {FLAGS.map(([key, name]) => (
        <Toggle
          key={key}
          label={t(name)}
          checked={settings[key]}
          onChange={(checked) => changeSettings({ [key]: checked })}
        />
      ))}
      <section>
        <h2>{t('set.language')}</h2>
        <Choices
          label={t('set.language')}
          value={locale}
          options={[
            ['ko', '한국어'],
            ['en', 'English'],
          ]}
          onChange={setLocale}
        />
      </section>
    </>
  )
}

export function TopBar({
  search,
  onPhoto,
  onSay,
  onLeave,
  places,
}: {
  search: ReactNode
  onPhoto: () => void
  onSay: (text: string) => void
  onLeave: () => void
  places: readonly { name: string; go: () => void }[]
}) {
  const { t } = useT()
  const units = useWeather((s) => s.settings.units)
  const copy = () =>
    navigator.clipboard.writeText(window.location.href).then(
      () => onSay(t('share.copied')),
      () => onSay(t('share.failed')),
    )
  const canSend = typeof navigator !== 'undefined' && 'share' in navigator
  return (
    <header className={css.top} data-ui>
      <a href={import.meta.env.BASE_URL} className={css.brand}>
        <svg viewBox="0 0 36 36" width="36" height="36" aria-hidden="true">
          <circle
            cx="18"
            cy="18"
            r="9.5"
            fill="#0d2545"
            stroke="#8fcbff"
            strokeWidth="1.6"
          />
          <path
            d="M9 20c5-4 12 3 18-3M11 14c4 2 8-2 12 0"
            stroke="#8fcbff"
            strokeWidth="1.6"
            fill="none"
            strokeLinecap="round"
          />
          <path
            d="M4 12A15.5 15.5 0 0 1 29 7M32 24A15.5 15.5 0 0 1 7 29"
            stroke="#4a9be8"
            strokeWidth="1.8"
            fill="none"
            strokeLinecap="round"
          />
        </svg>
        <span>
          Terra<b>Nova</b>
        </span>
      </a>
      {search}
      <div className={css.actions}>
        <div role="group" aria-label={t('nav.units')} className={css.degrees}>
          {(['metric', 'us'] as const).map((key) => (
            <button
              key={key}
              type="button"
              aria-pressed={(units === 'us') === (key === 'us')}
              onClick={() => changeSettings({ units: key })}
            >
              {key === 'us' ? '°F' : '°C'}
            </button>
          ))}
        </div>
        <button
          type="button"
          className={css.round}
          aria-label={t('nav.photo')}
          onClick={onPhoto}
        >
          <Icon name="camera" />
        </button>
        <Menu name={t('nav.share')} icon="share" kind="share">
          {(close) => (
            <ul className={css.list}>
              <li>
                <button
                  type="button"
                  onClick={() => {
                    void copy()
                    close()
                  }}
                >
                  {t('share.copy')}
                </button>
              </li>
              {canSend && (
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      navigator
                        .share({
                          title: document.title,
                          url: window.location.href,
                        })
                        // 보내기를 그만둔 것은 오류가 아님
                        .catch(() => {})
                      close()
                    }}
                  >
                    {t('share.device')}
                  </button>
                </li>
              )}
              <li>
                <a
                  href={`mailto:?subject=${encodeURIComponent(t('page.title'))}&body=${encodeURIComponent(typeof window === 'undefined' ? '' : window.location.href)}`}
                >
                  {t('share.mail')}
                </a>
              </li>
            </ul>
          )}
        </Menu>
        <Menu
          name={t('nav.explore')}
          wide={t('nav.explore')}
          icon="compass"
          kind="explore"
        >
          {(close) => (
            <>
              <ul className={css.modes}>
                <li data-here>
                  <b>
                    {t('explore.weather')} <em>{t('explore.here')}</em>
                  </b>
                  <small>{t('explore.weatherNote')}</small>
                </li>
                <li>
                  <a href={import.meta.env.BASE_URL}>
                    <b>{t('nav.simulator')}</b>
                    <small>{t('explore.simulatorNote')}</small>
                  </a>
                </li>
                <li>
                  <button
                    type="button"
                    onClick={() => {
                      close()
                      onLeave()
                    }}
                  >
                    <b>{t('explore.cosmos')}</b>
                    <small>{t('explore.cosmosNote')}</small>
                  </button>
                </li>
              </ul>
              <section className={css.goto}>
                <h2>{t('explore.places')}</h2>
                <ul>
                  {places.map((place) => (
                    <li key={place.name}>
                      <button
                        type="button"
                        onClick={() => {
                          close()
                          place.go()
                        }}
                      >
                        {place.name}
                      </button>
                    </li>
                  ))}
                </ul>
              </section>
            </>
          )}
        </Menu>
        <Menu name={t('nav.settings')} icon="sliders" kind="settings">
          {() => <SettingsMenu />}
        </Menu>
      </div>
    </header>
  )
}
