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

const LIVE =
  'https://github.com/ryushin01/TerraNova/releases/download/live-data/'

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
    // GitHub 작업(.github/workflows/live.yml)이 모아 둔 세계의 비행기와 기상 특보.
    // 원래 서비스는 Worker를 막거나(OpenSky) 너무 커서(특보 160MB) 여기서 바로 받지 않음
    case 'planes':
      return { url: `${LIVE}planes.json`, seconds: 180 }
    case 'alerts':
      return { url: `${LIVE}alerts.json`, seconds: 600 }
    // 우리나라 기상청의 특보 현황(글). 모으는 작업(scripts/weather/now.ts)이 한 시간마다 읽음
    case 'korea':
      return env.KMA_KEY
        ? {
            url: `https://apis.data.go.kr/1360000/WthrWrnInfoService/getPwnStatus?${new URLSearchParams(
              {
                serviceKey: env.KMA_KEY,
                dataType: 'JSON',
                numOfRows: '1',
                pageNo: '1',
              },
            )}`,
            seconds: 300,
          }
        : undefined
    case 'route':
      return /^[A-Z0-9]{3,8}$/.test(name)
        ? {
            url: `https://api.adsbdb.com/v0/callsign/${name}`,
            seconds: 86_400,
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
      const continent = url.searchParams.get('continent')
      if (continent && /^(AS|EU|NA|SA|AF|OC)$/.test(continent))
        query.set('continents', continent)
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
