// 시나리오를 이 브라우저에 저장하고(localStorage), 링크로 공유하는 영역입니다.

import {
  useEffect,
  useId,
  useMemo,
  useState,
  useSyncExternalStore,
} from 'react'
import type { FormEvent } from 'react'
import {
  SHARE_PARAM,
  encodeSnapshot,
  loadSnapshotSchema,
  toSnapshot,
} from '../../model/world/snapshot'
import type { Snapshot } from '../../model/world/snapshot'
import type { SavedScenario } from '../../model/world/snapshotSchema'
import { useWorld } from '../../model/world/store'
import { formatSimDate } from './TimeControls'
import { readMigrated } from '@/shared/lib'
import { Button, StatusMessage } from '@/shared/ui'
import { useT } from '../i18n'

/** 저장 목록을 담는 localStorage 키 */
const STORAGE_KEY = 'terranova:saves'
/** 이름을 바꾸기 전(EARTH_PLAN 시절)의 키 */
const LEGACY_STORAGE_KEY = 'earth-plan:saves'
/** 실제로 쓸 키. 옛 키에서 새 키로 옮기지 못했으면 값이 남아 있는 옛 키에 계속 씁니다 */
let storageKey = STORAGE_KEY
/** 저장할 수 있는 시나리오 수(넘으면 오래된 것부터 밀려남) */
const MAX_SAVES = 8

// 같은 탭 안에서 저장 목록이 바뀐 것을 알릴 대상들.
// localStorage의 storage 이벤트는 "다른 탭"에서 바꿨을 때만 옵니다. 같은 탭의 변경은 직접 알려야 합니다
const listeners = new Set<() => void>()

/** 저장 목록의 변화를 구독합니다(useSyncExternalStore용): 같은 탭의 변경과 다른 탭의 변경(storage 이벤트)을 모두 듣습니다 */
function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

/**
 * 저장소의 날것 글자를 읽습니다(옛 키에 있으면 새 키로 옮김). 읽기가 막히면 빈 목록 '[]'.
 * 글자를 그대로 돌려주는 까닭: useSyncExternalStore는 "지난번과 같은 값인지"를 === 로 비교합니다.
 * 매번 JSON.parse한 새 배열을 돌려주면 늘 다르다고 보아 무한히 다시 그립니다. 글자는 내용이 같으면 같은 값입니다
 */
function readRaw(): string {
  try {
    const stored = readMigrated(
      window.localStorage,
      STORAGE_KEY,
      LEGACY_STORAGE_KEY,
    )
    storageKey = stored.key
    return stored.value ?? '[]'
  } catch {
    return '[]'
  }
}

/** 저장 목록을 쓰고, 구독자들에게 알립니다. 쓰기가 막히면(저장 공간 부족 등) false */
function writeSaves(items: SavedScenario[]): boolean {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(items))
    listeners.forEach((l) => l())
    return true
  } catch {
    return false
  }
}

/** 스냅숏을 담은 공유 주소를 만듭니다. 지금 주소에서 기존 검색어와 해시를 지우고 ?s=…만 붙입니다 */
export function shareUrl(snapshot: Snapshot, base: string): string {
  const url = new URL(base)
  url.search = ''
  url.hash = ''
  url.searchParams.set(SHARE_PARAM, encodeSnapshot(snapshot))
  return url.toString()
}

/** 저장·공유 영역 */
export function ScenarioShare() {
  const { t } = useT()
  const loadSnapshot = useWorld((s) => s.loadSnapshot)
  // 저장소의 글자를 구독. 세 번째 인자는 서버(사전 렌더링)에서 쓸 값
  const raw = useSyncExternalStore(subscribe, readRaw, () => '[]')
  // 저장 목록의 검사 코드(ArkType)는 첫 화면 뒤에 따로 받습니다. 받기 전에는 목록을 보이지 않습니다(검사하지 않은 값을 그리지 않음).
  // 함수를 상태에 넣을 때는 setParseSaves(() => fn)처럼 한 번 감쌉니다: 그냥 넘기면 React가 "갱신 함수"로 알고 불러 버립니다
  const [parseSaves, setParseSaves] = useState<
    ((raw: string) => SavedScenario[]) | null
  >(null)
  useEffect(() => {
    let alive = true
    void loadSnapshotSchema().then(({ parseSavedScenarios }) => {
      if (alive) setParseSaves(() => parseSavedScenarios)
    })
    return () => {
      alive = false
    }
  }, [])
  // 검사 함수와 글자가 바뀔 때만 다시 풀어 목록으로 만듭니다
  const saves = useMemo(
    () => (parseSaves ? parseSaves(raw) : []),
    [parseSaves, raw],
  )
  const [name, setName] = useState('')
  const [link, setLink] = useState('')
  const [status, setStatus] = useState<{ message: string; ok: boolean }>({
    message: '',
    ok: true,
  })
  const nameId = useId()
  const linkId = useId()

  // 공유 링크를 만들어 입력칸에 보여 주고 클립보드에 복사. 복사가 막혀도 링크는 입력칸에 남아 직접 복사할 수 있습니다
  const copyLink = async () => {
    const url = shareUrl(toSnapshot(useWorld.getState()), window.location.href)
    setLink(url)
    try {
      await navigator.clipboard.writeText(url)
      setStatus({
        ok: true,
        message: t('share.copied'),
      })
    } catch {
      setStatus({
        ok: false,
        message: t('share.copyBlocked'),
      })
    }
  }

  // 지금 시나리오를 저장. 폼의 제출(submit)로 받아 Enter 키로도 저장되게 하고, preventDefault로 페이지가 새로 불리는 것을 막습니다
  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // 목록의 검사 코드를 아직 받지 않았더라도 이미 저장한 항목을 덮어쓰지 않도록, 저장소에서 다시 읽어 그 앞에 붙입니다
    const { parseSavedScenarios } = await loadSnapshotSchema()
    const current = parseSavedScenarios(readRaw())
    const state = useWorld.getState()
    const label =
      name.trim() || t('share.defaultName', { date: formatSimDate(state.year) })
    const item: SavedScenario = {
      id: `${Date.now()}`,
      name: label.slice(0, 40),
      savedAt: new Date().toISOString(),
      snapshot: toSnapshot(state),
    }
    const next = [item, ...current].slice(0, MAX_SAVES)
    if (!writeSaves(next)) {
      setStatus({
        ok: false,
        message: t('share.saveBlocked'),
      })
      return
    }
    setName('')
    setStatus({ ok: true, message: t('share.saved', { name: item.name }) })
  }

  const remove = (item: SavedScenario) => {
    const next = saves.filter((s) => s.id !== item.id)
    if (!writeSaves(next)) {
      setStatus({
        ok: false,
        message: t('share.removeBlocked', { name: item.name }),
      })
      return
    }
    setStatus({ ok: true, message: t('share.removed', { name: item.name }) })
  }

  return (
    <section aria-labelledby="share-title" className="grid gap-3">
      <h3 id="share-title" className="label-caps">
        {t('share.title')}
      </h3>
      <Button onClick={copyLink}>{t('share.copy')}</Button>
      {link ? (
        <div className="grid gap-1">
          <label htmlFor={linkId} className="label-caps">
            {t('share.link')}
          </label>
          <input
            id={linkId}
            readOnly
            value={link}
            onFocus={(e) => e.currentTarget.select()}
            className="min-h-11 w-full rounded-xs border border-line-strong bg-panel-solid px-3 text-xs text-ice"
          />
        </div>
      ) : null}
      <form onSubmit={(event) => void save(event)} className="grid gap-2">
        <label htmlFor={nameId} className="label-caps">
          {t('share.name')}
        </label>
        <div className="flex gap-2">
          <input
            id={nameId}
            value={name}
            maxLength={40}
            onChange={(e) => setName(e.target.value)}
            placeholder={t('share.placeholder')}
            autoComplete="off"
            className="min-h-11 min-w-0 flex-1 rounded-xs border border-line-strong bg-panel-solid px-3 text-sm text-ice placeholder:text-muted"
          />
          <Button type="submit">{t('share.save')}</Button>
        </div>
      </form>
      <StatusMessage
        message={status.message}
        tone={status.ok ? 'info' : 'error'}
      />
      {saves.length ? (
        <ul className="grid gap-1" aria-label={t('share.list')}>
          {saves.map((item) => (
            <li
              key={item.id}
              className="flex items-center gap-2 border-t border-line py-1.5 text-sm"
            >
              <span className="min-w-0 flex-1 truncate">
                {item.name}
                <span className="block text-xs text-muted">
                  {t('share.item', {
                    date: formatSimDate(item.snapshot.year),
                    n: item.snapshot.structures.length,
                  })}
                </span>
              </span>
              <Button
                size="sm"
                aria-label={t('share.loadNamed', { name: item.name })}
                onClick={() => {
                  loadSnapshot(item.snapshot, {
                    ko: `저장한 "${item.name}"`,
                    en: `saved "${item.name}"`,
                  })
                  setStatus({
                    ok: true,
                    message: t('share.loaded', { name: item.name }),
                  })
                }}
              >
                {t('share.load')}
              </Button>
              <Button
                size="sm"
                aria-label={t('share.removeNamed', { name: item.name })}
                onClick={() => remove(item)}
              >
                {t('share.remove')}
              </Button>
            </li>
          ))}
        </ul>
      ) : null}
    </section>
  )
}
