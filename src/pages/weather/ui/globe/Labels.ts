// 지구본 위의 이름표: 나라와 도시. 보이는 것을 가끔 고르고, 자리는 매 프레임 옮깁니다.
// 매 프레임 React가 다시 그리지 않도록, 요소를 직접 만들어 transform만 바꿉니다.

import type { Places } from '../../model/places'
import type { WeatherGlobe } from './WeatherGlobe'

interface Tag {
  key: string
  kind: 'country' | 'city'
  lat: number
  lon: number
  ko: string
  en: string
  /** 큰 것부터 놓음 */
  weight: number
}

const GAP = 6

export class Labels {
  private readonly tags: Tag[]
  private readonly shown = new Map<string, HTMLElement>()
  private chosen = new Set<string>()
  private ticks = 0
  private readonly layer: HTMLElement
  private readonly globe: () => WeatherGlobe | undefined
  private readonly locale: () => 'ko' | 'en'

  constructor(
    layer: HTMLElement,
    places: Places,
    globe: () => WeatherGlobe | undefined,
    locale: () => 'ko' | 'en',
  ) {
    this.layer = layer
    this.globe = globe
    this.locale = locale
    this.tags = [
      ...places.countries.map((country): Tag => ({
        key: `n${country.code}${country.lat}`,
        kind: 'country',
        lat: country.lat,
        lon: country.lon,
        ko: country.name.ko,
        en: country.name.en,
        weight: 9 - country.rank,
      })),
      ...places.cities.map((city): Tag => ({
        key: `c${city.lat},${city.lon}`,
        kind: 'city',
        lat: city.lat,
        lon: city.lon,
        ko: city.name.ko,
        en: city.name.en,
        // 인구 로그에 수도 덤. 천만 도시가 큰 나라와 비슷한 무게
        weight: Math.log10(city.population + 1) * 1.6 + (city.capital ? 1 : 0),
      })),
    ]
  }

  update(visible: boolean) {
    const globe = this.globe()
    if (!globe) return
    if (!visible) {
      for (const element of this.shown.values()) element.remove()
      this.shown.clear()
      return
    }
    if (this.ticks++ % 14 === 0) this.choose(globe)
    for (const tag of this.tags) {
      const element = this.shown.get(tag.key)
      if (!element) continue
      const at = globe.screenOf(tag)
      const keep = this.chosen.has(tag.key) && at
      element.style.opacity = keep ? String(at[2]) : '0'
      if (!keep) {
        // 흐려진 뒤에 떼어 냄
        if (Number(getComputedStyle(element).opacity) < 0.02) {
          element.remove()
          this.shown.delete(tag.key)
        }
        continue
      }
      element.style.transform = `translate(${at[0].toFixed(1)}px, ${at[1].toFixed(1)}px)`
    }
  }

  /** 언어가 바뀌면 다음에 새로 만듦 */
  clear() {
    for (const element of this.shown.values()) element.remove()
    this.shown.clear()
    this.ticks = 0
  }

  private choose(globe: WeatherGlobe) {
    const height = globe.distance - 1
    // 멀리서는 큰 것만, 다가가면 작은 도시까지
    const least = height > 2.4 ? 6.2 : height > 1.3 ? 5 : height > 0.5 ? 4 : 2.6
    const limit = globe.width < 768 ? 16 : height > 2.4 ? 30 : 64
    const korean = this.locale() === 'ko'
    const boxes: [number, number, number, number][] = []
    const next = new Set<string>()
    const ready = this.tags
      .filter((tag) => tag.weight >= least - (tag.kind === 'country' ? 0.5 : 0))
      .map((tag) => ({ tag, at: globe.screenOf(tag) }))
      .filter(
        ({ at }) =>
          at &&
          at[0] > -20 &&
          at[0] < globe.width + 20 &&
          at[1] > 70 &&
          at[1] < globe.height - 20,
      )
      // 이미 보이던 것을 조금 먼저 두어 자꾸 바뀌지 않게 함
      .sort(
        (a, b) =>
          b.tag.weight +
          (this.chosen.has(b.tag.key) ? 0.6 : 0) -
          a.tag.weight -
          (this.chosen.has(a.tag.key) ? 0.6 : 0),
      )
    for (const { tag, at } of ready) {
      if (!at || next.size >= limit) break
      const name = korean ? tag.ko : tag.en
      const country = tag.kind === 'country'
      const width = name.length * (korean ? 11 : country ? 9.5 : 6.4) + 14
      const left = country ? at[0] - width / 2 : at[0] - 6
      const box: [number, number, number, number] = [
        left - GAP,
        at[1] - 9 - GAP,
        left + width + GAP,
        at[1] + 9 + GAP,
      ]
      if (
        boxes.some(
          (b) =>
            b[0] < box[2] && b[2] > box[0] && b[1] < box[3] && b[3] > box[1],
        )
      )
        continue
      boxes.push(box)
      next.add(tag.key)
      if (this.shown.has(tag.key)) continue
      const element = document.createElement('span')
      element.dataset.kind = tag.kind
      element.textContent = name
      element.style.opacity = '0'
      this.layer.append(element)
      this.shown.set(tag.key, element)
    }
    this.chosen = next
  }
}
