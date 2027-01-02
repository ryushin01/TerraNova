// 중계할 수 있는 주소의 목록입니다. 여기에 없는 곳은 부를 수 없습니다(아무 주소나 넘겨받지 않음).

export interface Env {
  WINDY_KEY?: string
  KMA_KEY?: string
}
export interface Upstream {
  url: string
  /** 보관해 두고 다시 쓰는 시간(초). 공개 서비스의 한도를 지킴 */
  seconds: number
  headers?: Record<string, string>
}

/** MeteoAlarm이 특보를 모으는 나라(주소에 쓰는 이름) */
export const EUROPE = [
  'andorra',
  'austria',
  'belgium',
  'bosnia-herzegovina',
  'bulgaria',
  'croatia',
  'cyprus',
  'czechia',
  'denmark',
  'estonia',
  'finland',
  'france',
  'germany',
  'greece',
  'hungary',
  'iceland',
  'ireland',
  'israel',
  'italy',
  'latvia',
  'lithuania',
  'luxembourg',
  'malta',
  'moldova',
  'montenegro',
  'netherlands',
  'norway',
  'poland',
  'portugal',
  'republic-of-north-macedonia',
  'romania',
  'serbia',
  'slovakia',
  'slovenia',
  'spain',
  'sweden',
  'switzerland',
  'ukraine',
  'united-kingdom',
] as const

/** 범위 안의 수. 아니면 없음 */
function number(value: string | null, low: number, high: number) {
  const n = value === null || value === '' ? Number.NaN : Number(value)
  return n >= low && n <= high ? n : undefined
}

export function upstream(url: URL, env: Env): Upstream | undefined {
  const [, kind, name = ''] = url.pathname.split('/')
  const lat = number(url.searchParams.get('lat'), -90, 90)
  const lon = number(url.searchParams.get('lon'), -180, 180)
  switch (kind) {
    // 한 자리 둘레 250해리의 비행기. 세계를 한 번에 주는 곳(OpenSky)은 Worker를 막아서 지역마다 나눠 받음
    case 'planes':
      return lat === undefined || lon === undefined
        ? undefined
        : {
            url: `https://opendata.adsb.fi/api/v2/lat/${Math.round(lat)}/lon/${Math.round(lon)}/dist/250`,
            seconds: 120,
          }
    // 비행기 하나의 기종·높이·바깥 온도
    case 'plane':
      return /^[0-9a-f]{6}$/.test(name)
        ? { url: `https://api.adsb.lol/v2/hex/${name}`, seconds: 20 }
        : undefined
    case 'route':
      return /^[A-Z0-9]{3,8}$/.test(name)
        ? {
            url: `https://api.adsbdb.com/v0/callsign/${name}`,
            seconds: 86_400,
          }
        : undefined
    case 'alerts':
      if (name === 'korea') {
        if (!env.KMA_KEY) return undefined
        const query = new URLSearchParams({
          serviceKey: env.KMA_KEY,
          dataType: 'JSON',
          numOfRows: '1',
          pageNo: '1',
        })
        return {
          url: `https://apis.data.go.kr/1360000/WthrWrnInfoService/getPwnStatus?${query}`,
          seconds: 300,
        }
      }
      return EUROPE.some((country) => country === name)
        ? {
            url: `https://feeds.meteoalarm.org/feeds/meteoalarm-legacy-atom-${name}`,
            seconds: 600,
          }
        : undefined
    case 'cams': {
      if (!env.WINDY_KEY) return undefined
      const query = new URLSearchParams({
        limit: '50',
        include: 'location',
        lang: 'en',
      })
      if (lat !== undefined && lon !== undefined)
        query.set('nearby', `${lat.toFixed(1)},${lon.toFixed(1)},250`)
      const offset = number(url.searchParams.get('offset'), 0, 950)
      if (offset) query.set('offset', String(Math.floor(offset / 50) * 50))
      return {
        url: `https://api.windy.com/webcams/api/v3/webcams?${query}`,
        seconds: 21_600,
        headers: { 'x-windy-api-key': env.WINDY_KEY },
      }
    }
    // 그림 주소가 10분이면 끝나므로 누를 때마다 새로
    case 'cam':
      return env.WINDY_KEY && /^\d{1,12}$/.test(name)
        ? {
            url: `https://api.windy.com/webcams/api/v3/webcams/${name}?include=images,location,urls`,
            seconds: 300,
            headers: { 'x-windy-api-key': env.WINDY_KEY },
          }
        : undefined
    default:
      return undefined
  }
}
