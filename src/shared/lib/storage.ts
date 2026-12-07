// 브라우저 저장소(localStorage)의 키 이름을 바꿨을 때 옛 값을 새 키로 옮겨 읽는 도우미입니다.
// 프로젝트 이름이 EARTH_PLAN에서 TerraNova로 바뀌면서 저장 키도 earth-plan:* → terranova:*로 바뀌었습니다.
// 이 코드를 지우면 예전 방문자의 저장한 시나리오와 언어 설정이 사라지므로 지우지 않습니다.

/** 읽은 값과, 앞으로 그 값을 쓸 때 사용할 키 */
export interface StoredValue {
  value: string | null
  key: string
}

/**
 * 새 키를 먼저 읽고, 비어 있으면 옛 키의 값을 새 키로 옮깁니다.
 * - 옮겨 쓰기가 막히면(저장 공간 부족, 사생활 보호 모드 등) 옛 값을 지우지 않고, 앞으로도 옛 키에 쓰라고 key로 알려 줍니다.
 * - 읽기 자체가 막히면 예외가 그대로 나갑니다. 부르는 쪽이 try/catch로 처리합니다.
 * storage를 인자로 받는 까닭: 테스트에서 가짜 저장소를 넣어 볼 수 있습니다(의존성 주입).
 */
export function readMigrated(
  storage: Storage,
  key: string,
  legacyKey: string,
): StoredValue {
  const current = storage.getItem(key)
  // 새 키에 값이 있으면 그것이 정답 (null은 "없음"이고 빈 문자열 ''은 "있음"이라 !== null로 비교)
  if (current !== null) return { value: current, key }
  const legacy = storage.getItem(legacyKey)
  // 옛 키에도 없으면 저장한 적이 없는 것
  if (legacy === null) return { value: null, key }
  // 새 키로 복사. setItem은 저장 공간이 차면 예외를 던지므로 try로 감쌉니다
  try {
    storage.setItem(key, legacy)
  } catch {
    return { value: legacy, key: legacyKey }
  }
  // 복사에 성공했으니 옛 값을 지움
  try {
    storage.removeItem(legacyKey)
  } catch {
    // 옛 값이 남아도 새 키를 먼저 읽으므로 괜찮음
  }
  return { value: legacy, key }
}
