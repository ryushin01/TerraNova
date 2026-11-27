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

const STORAGE_KEY = 'terranova:saves'
/** 이름을 바꾸기 전(EARTH_PLAN) 키 */
const LEGACY_STORAGE_KEY = 'earth-plan:saves'
/** 옛 키에서 옮기지 못했으면 옛 키에 계속 씀 (읽을 수 있는 값이 있는 곳) */
let storageKey = STORAGE_KEY
const MAX_SAVES = 8

const listeners = new Set<() => void>()

function subscribe(listener: () => void) {
  listeners.add(listener)
  window.addEventListener('storage', listener)
  return () => {
    listeners.delete(listener)
    window.removeEventListener('storage', listener)
  }
}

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

function writeSaves(items: SavedScenario[]): boolean {
  try {
    window.localStorage.setItem(storageKey, JSON.stringify(items))
    listeners.forEach((l) => l())
    return true
  } catch {
    return false
  }
}

export function shareUrl(snapshot: Snapshot, base: string): string {
  const url = new URL(base)
  url.search = ''
  url.hash = ''
  url.searchParams.set(SHARE_PARAM, encodeSnapshot(snapshot))
  return url.toString()
}

/** 시나리오를 이 브라우저에 저장하고, 링크로 공유합니다 */
export function ScenarioShare() {
  const { t } = useT()
  const loadSnapshot = useWorld((s) => s.loadSnapshot)
  const raw = useSyncExternalStore(subscribe, readRaw, () => '[]')
  // 저장 목록 검사(ArkType)는 첫 화면 뒤에 따로 받으므로, 받기 전에는 목록을 보이지 않음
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

  const save = async (event: FormEvent<HTMLFormElement>) => {
    event.preventDefault()
    // 목록 검사를 아직 받지 않았어도 이미 저장한 항목을 덮어쓰지 않도록 저장소에서 다시 읽음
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
