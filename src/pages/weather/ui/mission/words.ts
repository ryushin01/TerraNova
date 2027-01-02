// 미션 창의 글. 미션을 열 때만 받도록 화면 문구(messages.ts)와 따로 둡니다.

import type { Text } from '../../model/text'
import type { Check, Ending, Grade } from '../../model/mission'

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
