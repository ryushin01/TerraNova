// 새 버전을 배포한 뒤, 옛 화면을 열어 둔 사용자가 겪는 문제를 풀어 주는 훅입니다.

import { useEffect } from 'react'

/** 마지막으로 다시 불러온 시각을 적어 두는 sessionStorage 키(탭을 닫으면 지워짐) */
const STORAGE_KEY = 'terranova:stale-reload'
/** 이 시간(60초) 안에 이미 한 번 다시 불러왔으면 또 하지 않습니다. 파일이 정말 없는 경우 무한 새로고침에 빠지지 않게 하는 안전장치 */
export const RELOAD_GUARD_MS = 60_000

/**
 * 문제 상황: 빌드할 때마다 코드 조각 파일 이름에 붙는 해시가 바뀝니다(GlobeCanvas-abc123.js).
 * 새 버전을 배포하면 옛 파일은 서버에서 사라지는데, 옛 화면을 열어 둔 탭은 나중에 옛 이름으로 3D 묶음을 받으려 해 404가 납니다.
 * 해결: Vite가 그때 내는 vite:preloadError 이벤트를 듣고 페이지를 한 번 다시 불러와 새 버전으로 엽니다.
 * reload를 인자로 받는 까닭: 테스트에서 진짜 새로고침 대신 가짜 함수를 넣어 불렸는지 확인하려고(기본값은 진짜 새로고침).
 */
export function useReloadOnStaleBuild(
  reload: () => void = () => {
    window.location.reload()
  },
) {
  useEffect(() => {
    const onPreloadError = () => {
      try {
        // 저장된 값이 없으면 0(아주 옛날)으로 봄. `??`는 왼쪽이 null·undefined일 때만 오른쪽 값을 씁니다
        const last = Number(window.sessionStorage.getItem(STORAGE_KEY) ?? 0)
        if (Date.now() - last < RELOAD_GUARD_MS) return
        window.sessionStorage.setItem(STORAGE_KEY, String(Date.now()))
      } catch {
        // 저장소가 막혀 있으면 횟수를 셀 수 없으므로 다시 불러오지 않음
        return
      }
      reload()
    }
    // 이벤트를 듣기 시작하고, 정리 함수에서 똑같은 함수로 뗍니다(다른 함수를 넘기면 떼어지지 않음)
    window.addEventListener('vite:preloadError', onPreloadError)
    return () => window.removeEventListener('vite:preloadError', onPreloadError)
  }, [reload])
}
