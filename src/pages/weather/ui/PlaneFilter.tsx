// 비행기를 켰을 때 그 아래에 펼치는 칸: 하늘에 몇 대인지, 편명·기종 찾기, 갈래 여덟 가지.

import { useId } from 'react'
import { useQuery } from '@tanstack/react-query'
import { planesQuery } from '../api/now'
import { PLANE_KINDS, wanted } from '../model/now'
import { set, useWeather } from '../model/store'
import { PLANE_PATHS } from '../model/planeShapes'
import { useT } from './i18n'
import { useClock } from './panel/clock'
import css from './weather.module.css'

export function PlaneFilter() {
  const { t, pick } = useT()
  const clock = useClock()
  const id = useId()
  const filter = useWeather((s) => s.planes)
  const { data } = useQuery(planesQuery)
  const count = data?.list.filter((plane) =>
    wanted(plane, filter.kinds, filter.query),
  ).length
  return (
    <section className={css.planes} aria-label={t('plane.filter')}>
      <p role="status">
        {count === undefined || !data
          ? t('plane.loading')
          : t('plane.count', {
              n: count.toLocaleString('en-US'),
              d: clock.time(data.at),
            })}
      </p>
      <label htmlFor={id} className="sr-only">
        {t('plane.search')}
      </label>
      <input
        id={id}
        type="search"
        autoComplete="off"
        placeholder={t('plane.search')}
        value={filter.query}
        onChange={(event) =>
          set({ planes: { ...filter, query: event.currentTarget.value } })
        }
      />
      <ul>
        {PLANE_KINDS.map(({ name }, kind) => {
          const on = filter.kinds.includes(kind)
          return (
            <li key={kind}>
              <button
                type="button"
                aria-pressed={on}
                onClick={() =>
                  set({
                    planes: {
                      ...filter,
                      kinds: on
                        ? filter.kinds.filter((one) => one !== kind)
                        : [...filter.kinds, kind],
                    },
                  })
                }
              >
                <svg viewBox="-32 -32 64 64" aria-hidden="true">
                  <path d={PLANE_PATHS[kind]} />
                </svg>
                {pick(name)}
              </button>
            </li>
          )
        })}
      </ul>
    </section>
  )
}
