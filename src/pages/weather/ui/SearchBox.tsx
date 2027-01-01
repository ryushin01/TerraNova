// 찾기 칸: 도시를 한국어·영어·앞 글자로 찾습니다(APG 콤보박스).

import { useId, useState } from 'react'
import type { City } from '../model/places'
import { useWeather } from '../model/store'
import type { Place } from '../model/store'
import { coordinates } from '../model/units'
import { useT } from './i18n'
import { Icon } from './icons'
import css from './weather.module.css'

const TRY = ['서울', '제주', '도쿄', '런던', '레이캬비크', '케이프타운']

export function SearchBox({
  find,
  countryName,
  onPick,
  onReturn,
  onLocate,
}: {
  find: (query: string) => City[]
  countryName: (code: string) => string
  onPick: (city: City) => void
  /** 즐겨찾기에 둔 자리로 */
  onReturn: (place: Place) => void
  onLocate: () => void
}) {
  const { t, pick } = useT()
  const saved = useWeather((s) => s.saved)
  const [query, setQuery] = useState('')
  const [open, setOpen] = useState(false)
  const [active, setActive] = useState(0)
  const id = useId()
  const results = open ? find(query) : []
  const finish = () => {
    setQuery('')
    setOpen(false)
    // 휴대폰의 화면 키보드를 내려 지구본이 보이게 함
    if (document.activeElement instanceof HTMLElement)
      document.activeElement.blur()
  }
  const choose = (city: City) => {
    finish()
    onPick(city)
  }
  return (
    <div
      className={css.search}
      data-open={open}
      onBlur={(event) => {
        if (!event.currentTarget.contains(event.relatedTarget)) setOpen(false)
      }}
    >
      {/* 찾기 칸 둘레를 도는 점들 (장식) */}
      <svg className={css.halo} aria-hidden="true">
        <rect x="5" y="5" rx="31" />
        <rect x="5" y="5" rx="31" />
      </svg>
      <div className={css.field}>
        <Icon name="search" size={16} />
        <input
          type="text"
          role="combobox"
          autoComplete="off"
          spellCheck={false}
          enterKeyHint="search"
          aria-label={t('search.label')}
          aria-expanded={results.length > 0}
          aria-controls={`${id}-list`}
          aria-activedescendant={results.length ? `${id}-${active}` : undefined}
          aria-autocomplete="list"
          value={query}
          onFocus={() => setOpen(true)}
          onChange={(event) => {
            setQuery(event.currentTarget.value)
            setActive(0)
            setOpen(true)
          }}
          onKeyDown={(event) => {
            if (event.nativeEvent.isComposing) return
            const step = { ArrowDown: 1, ArrowUp: -1 }[event.key]
            if (step && results.length) {
              event.preventDefault()
              setActive((active + step + results.length) % results.length)
            } else if (event.key === 'Enter' && results.length)
              choose(results[active] ?? results[0])
            else if (event.key === 'Escape') {
              event.stopPropagation()
              if (query) setQuery('')
              else event.currentTarget.blur()
            }
          }}
        />
        {!query && (
          <>
            <span aria-hidden="true">{t('search.placeholder')}</span>
            <span data-short aria-hidden="true">
              {t('search.short')}
            </span>
          </>
        )}
        <button
          type="button"
          aria-label={t('search.locate')}
          title={t('search.locate')}
          onClick={onLocate}
        >
          <Icon name="locate" size={16} />
        </button>
      </div>
      {open && (
        <div className={css.found}>
          {!query.trim() && (
            <>
              {saved.length > 0 && (
                <section aria-label={t('search.saved')}>
                  <p>{t('search.saved')}</p>
                  <ul className={css.chips}>
                    {saved.map((place) => (
                      <li key={`${place.lat},${place.lon}`}>
                        <button
                          type="button"
                          onClick={() => {
                            finish()
                            onReturn(place)
                          }}
                        >
                          <Icon name="star" size={13} fill />{' '}
                          {place.name && (place.away ?? 0) < 60
                            ? pick(place.name)
                            : coordinates(place)}
                        </button>
                      </li>
                    ))}
                  </ul>
                </section>
              )}
              <p>{t('search.hint')}</p>
              <ul className={css.chips}>
                {TRY.flatMap((name) => find(name).slice(0, 1)).map((city) => (
                  <li key={city.name.en}>
                    <button type="button" onClick={() => choose(city)}>
                      <Icon name="locate" size={13} /> {pick(city.name)}
                    </button>
                  </li>
                ))}
              </ul>
            </>
          )}
          <ul
            id={`${id}-list`}
            role="listbox"
            aria-label={t('search.results')}
            hidden={!results.length}
          >
            {results.map((city, i) => (
              <li
                key={`${city.name.en}${city.lat}`}
                id={`${id}-${i}`}
                role="option"
                aria-selected={i === active}
                onPointerMove={() => setActive(i)}
                // 입력 칸의 초점을 잃기 전에 고름
                onPointerDown={(event) => event.preventDefault()}
                onPointerUp={() => choose(city)}
              >
                <i>
                  <Icon name="locate" size={15} />
                </i>
                <span>
                  {pick(city.name)}
                  <small>{countryName(city.country)}</small>
                </span>
                <em>{t(city.capital ? 'search.capital' : 'search.city')}</em>
              </li>
            ))}
          </ul>
          <p role="status" className={results.length ? 'sr-only' : undefined}>
            {query.trim() &&
              (results.length
                ? t('search.count', { n: results.length })
                : t('search.none'))}
          </p>
        </div>
      )}
    </div>
  )
}
