// 미션 창의 글. 미션을 열 때만 받도록 화면 문구(messages.ts)와 따로 둡니다.

import type { Text } from '../../model/text'
import type {
  Check,
  DustEnding,
  Ending,
  Grade,
  Launch,
  Site,
  StormEnding,
  Watch,
} from '../../model/mission'

const text = (ko: string, en: string): Text => ({ ko, en })

export const WORDS = {
  kicker: text('미션 · 지구 쪽', 'Mission · Earth side'),
  rescue: text('귀환선 구조', 'Bring Dawn 7 home'),
  brief: text(
    '새벽 7호가 대기에 닿기 전에 내릴 바다를 정하세요. 바람과 파도를 지도에 켜고, 잔잔한 바다를 눌러 보세요.',
    'Choose the sea before Dawn 7 reaches the air. Turn on wind and waves, then tap somewhere calm.',
  ),
  limits: text(
    '견디는 바람 {wind}, 파도 {wave}. 남북 {lat}도 안',
    'Takes {wind} of wind, {wave} waves. Within {lat}° of the equator',
  ),
  show: text('지도에 켜기', 'Show on the map'),
  when: text('내리는 시각', 'Landing time'),
  pick: text('아직 고른 바다가 없습니다.', 'No landing spot yet.'),
  reading: text('그 바다의 예보를 읽는 중…', 'Reading the forecast there…'),
  failed: text(
    '이 자리의 예보를 받지 못했습니다. 다른 곳을 눌러 주세요.',
    'The forecast for this spot didn’t arrive. Try another.',
  ),
  land: text(
    '땅 위에는 내릴 수 없습니다. 바다를 눌러 주세요.',
    'It can’t land on the ground. Tap the sea.',
  ),
  far: text(
    '고른 길로는 여기까지 닿지 않습니다. 적도 쪽으로 옮겨 주세요.',
    'This course can’t reach that far. Move towards the equator.',
  ),
  go: text('여기에 내리기', 'Land here'),
  falling: text('낙하산이 펴졌습니다…', 'Parachutes open…'),
  quit: text('미션 그만두기', 'Leave the mission'),
  score: text('점수', 'Score'),
  best: text('최고 {n}점', 'Best {n}'),
  space: text('우주에서 찾고 길 잡기', 'Finding it and setting the course'),
  again: text('다른 바다에 내려 보기', 'Try another sea'),
  fresh: text('우주 지도에서 새로 시작', 'Start again in space'),
  done: text('지구본 둘러보기', 'Explore the globe'),
} as const

export const CHECKS: Record<Check['id'], Text> = {
  wind: text('바람', 'Wind'),
  wave: text('파도', 'Waves'),
  sky: text('비와 뇌우', 'Rain and storms'),
  light: text('햇빛', 'Daylight'),
  ship: text('구조선까지', 'To a rescue ship'),
}
export const GRADES: Record<Grade, Text> = {
  good: text('좋음', 'Good'),
  close: text('아슬아슬', 'Marginal'),
  bad: text('위험', 'Too much'),
}
/** 밤은 위험이 아니라 어두울 뿐 */
export const DARK = text('어두움', 'Dark')
export const DAY = text('낮', 'Day')
export const NIGHT = text('밤', 'Night')

export const ENDINGS: Record<Ending, { title: Text; note: Text }> = {
  safe: {
    title: text('세 사람 모두 무사합니다', 'All three are safe'),
    note: text(
      '새벽 7호가 잔잔한 물에 내려앉았습니다. 구조선이 다가가고 있습니다.',
      'Dawn 7 has settled on calm water. The rescue ship is on its way.',
    ),
  },
  rough: {
    title: text('거칠었지만 돌아왔습니다', 'Rough, but they made it'),
    note: text(
      '세게 떨어졌지만 배는 떠 있습니다. 조금 더 잔잔한 곳이 있었을지도 모릅니다.',
      'It came down hard but it floats. There may have been a calmer patch.',
    ),
  },
  lost: {
    title: text('귀환선을 잃었습니다', 'The ship was lost'),
    note: text(
      '낙하산이 견디지 못했습니다. 예보를 다시 읽고 다른 바다를 골라 보세요.',
      'The parachutes couldn’t take it. Read the forecast again and choose another sea.',
    ),
  },
}

// ── 태양 폭풍 추적 ──

export const STORM = {
  name: text('태양 폭풍 추적', 'Chase the solar storm'),
  brief: text(
    '세기 {kp}의 폭풍이 지구에 닿습니다. 초록 고리는 오로라가 내려오는 선, 주황 고리는 전력망이 위험한 선입니다. 지도의 위도와 다르게 기울어 있으니 고리를 보고 고르세요.',
    'A Kp {kp} storm is arriving. The green ring marks how far the aurora comes down, the orange one where power grids are at risk. They are tilted against the map, so go by the rings.',
  ),
  cities: text('경보를 낼 도시 네 곳', 'Warn four cities'),
  when: text('오로라를 볼 시각', 'When to look up'),
  pick: text(
    '오로라를 볼 자리를 지구에서 눌러 주세요. 밤이고, 구름이 없고, 초록 고리 안이어야 합니다.',
    'Tap the globe to choose where to watch. It needs night, clear sky and a place inside the green ring.',
  ),
  left: text('경보를 낼 도시 {n}곳 더 고르기', 'Choose {n} more to warn'),
  needSpot: text('오로라를 볼 자리 고르기', 'Choose where to watch'),
  go: text('경보를 보내고 하늘 보기', 'Send the warning and look up'),
  no: text('안 됨', 'No'),
  space: text('우주에서 폭풍 읽기', 'Reading the storm in space'),
  warned: text('경보를 낸 도시', 'Cities warned'),
  again: text('다시 골라 보기', 'Choose again'),
  why: text('왜 그 도시가 위험할까요?', 'Why those cities?'),
  whyNote: text(
    '오로라와 정전은 자기 위도를 따릅니다. 자기 북극이 캐나다 쪽으로 기울어 있어, 북미는 지도에서 보기보다 위험하고 시베리아는 덜 위험합니다. 이번 오로라는 자기 위도 {n}도까지 내려왔습니다.',
    'Auroras and blackouts follow magnetic latitude. The magnetic pole leans towards Canada, so North America is more exposed than the map suggests and Siberia less so. This time the aurora came down to {n}° magnetic.',
  ),
} as const

export const TWILIGHT = text('어스름', 'Twilight')
export const WATCHES: Record<Watch['id'], Text> = {
  dark: text('하늘', 'Sky'),
  clear: text('구름', 'Cloud'),
  magnetic: text('자기 위도', 'Magnetic latitude'),
}
export const STORM_ENDINGS: Record<StormEnding, { title: Text; note: Text }> = {
  bright: {
    title: text('하늘이 온통 초록빛입니다', 'The whole sky turned green'),
    note: text(
      '맑은 밤하늘에 오로라가 머리 위까지 번졌습니다. 경보를 받은 도시들은 전력망을 나눠 지켰습니다.',
      'The aurora spread overhead in a clear night sky, and the warned cities split their grids in time.',
    ),
  },
  faint: {
    title: text('오로라가 어렴풋이 보입니다', 'A faint glow on the horizon'),
    note: text(
      '보이기는 했지만 구름이나 어스름, 낮은 위도에 가렸습니다. 더 좋은 자리가 있습니다.',
      'You saw it, but cloud, twilight or low latitude hid the best of it. There is a better spot.',
    ),
  },
  dark: {
    title: text('오로라를 놓쳤습니다', 'You missed the aurora'),
    note: text(
      '이 자리에서는 보이지 않았습니다. 밤이고 구름이 없는 고리 안쪽을 찾아보세요.',
      'It couldn’t be seen from here. Look for night and clear sky inside the ring.',
    ),
  },
}

// ── 보이저의 길 ──

export const LAUNCH = {
  name: text('보이저의 길', 'The Voyager road'),
  pad: text('케이프커내버럴', 'Cape Canaveral'),
  brief: text(
    '1977년 8월 20일, 보이저 2호가 이곳 케이프커내버럴에서 떠났습니다. 다시 쏘아 올린다면 언제가 좋을까요? 실제 예보를 읽고 때를 정하세요.',
    'On 20 August 1977 Voyager 2 left from here, Cape Canaveral. If you launched it again, when would you go? Read the real forecast and choose.',
  ),
  when: text('발사 시각(현지)', 'Launch time (local)'),
  note: text(
    '목성으로 가는 창은 하루에 아침부터 낮까지만 열립니다. 하나라도 위험이면 쏠 수 없습니다.',
    'The window to Jupiter opens only from morning to midday. Any red line and you can’t launch.',
  ),
  open: text('열림', 'Open'),
  shut: text('닫힘', 'Shut'),
  go: text('발사', 'Launch'),
  hold: text('지금은 쏠 수 없음', 'Hold: not at this time'),
  rising: text('하늘로 올라갑니다…', 'Lift-off…'),
} as const
export const RULES: Record<Launch['id'], Text> = {
  window: text('발사 창', 'Launch window'),
  gust: text('돌풍', 'Gusts'),
  rain: text('비', 'Rain'),
  storm: text('번개 가능성', 'Lightning risk'),
  cloud: text('구름', 'Cloud'),
}

// ── 소행성 막기 ──

export const SITE_NAMES: Record<Site, Text> = {
  siberia: text('퉁구스카', 'Tunguska'),
  sahara: text('사하라 사막', 'The Sahara'),
  patagonia: text('파타고니아', 'Patagonia'),
}
export const DUST = {
  name: text('소행성 막기', 'Turn the asteroid aside'),
  brief: text(
    '{d}, 조각이 {site} 하늘에서 터집니다. 먼지는 바람을 타고 떠갑니다. 24시간 뒤 먼지가 있을 곳을 지구에서 눌러 주세요.',
    'On {d} the fragment bursts over {site}. The dust rides the wind. Tap where you think it will be 24 hours later.',
  ),
  hint: text(
    '먼지 높이의 바람은 땅 위의 1.5배쯤입니다. 땅의 바람이 {wind}면 하루에 {far}쯤 갑니다.',
    'The wind at the height of the dust is about 1.5 times stronger than near the ground. With {wind} at the ground, it covers about {far} in a day.',
  ),
  when: text('바람을 볼 시각', 'Look at the wind at'),
  pick: text(
    '흐르는 줄을 따라가 보고, 시각을 옮겨 바람이 바뀌는 것도 보세요.',
    'Follow the streaks, and move the time to see how the wind changes.',
  ),
  chosen: text('여기로 갈 것 같습니다.', 'I think it ends up here.'),
  need: text('먼지가 갈 곳 고르기', 'Choose where it goes'),
  go: text('먼지의 길 보기', 'Show where the dust went'),
  working: text('바람을 따라가는 중…', 'Following the wind…'),
  failed: text(
    '바람 자료를 받지 못했습니다. 다시 눌러 주세요.',
    'The wind data didn’t arrive. Try again.',
  ),
  landed: text(
    '먼지는 고른 곳에서 {far} 떨어진 데로 갔습니다.',
    'The dust ended up {far} from your spot.',
  ),
  landedNear: text(
    '먼지는 고른 곳에서 {far} 떨어진 데로 갔습니다. 가장 먼저 경보를 받을 도시는 {city}입니다.',
    'The dust ended up {far} from your spot. {city} should be warned first.',
  ),
  space: text('우주에서 밀어내기', 'Pushing it aside'),
  guessed: text('먼지가 갈 곳 맞히기', 'Predicting the dust'),
  see: text('지도에서 길 보기', 'See it on the map'),
} as const
export const DUST_ENDINGS: Record<DustEnding, Text> = {
  close: text('바람을 정확히 읽었습니다', 'You read the wind exactly'),
  near: text('꽤 가까웠습니다', 'Close enough to help'),
  far: text('바람이 다른 데로 데려갔습니다', 'The wind took it elsewhere'),
}
