/**
 * 배포 뒤 운영 주소 확인. Pages 배포 워크플로의 마지막에 돌립니다.
 * - 사이트 주소가 200인지
 * - 그 주소의 deploy.txt(빌드가 넣은 커밋·실행 번호)가 이번 배포의 것인지
 * CDN에 새 배포가 퍼지는 데 시간이 걸리므로 몇 번 되풀이하고, 끝까지 아니면 실패로 끝냅니다(자동으로 되돌리지는 않음).
 *
 * 사용법: node scripts/verify-deploy.ts <사이트 주소> <이번 배포 표식>
 */
type Fetch = typeof fetch

const TRIES = 10
const WAIT_MS = 15_000

interface Options {
  fetchImpl?: Fetch
  wait?: () => Promise<unknown>
  tries?: number
}

export async function verifyDeploy(
  siteUrl: string,
  expected: string,
  {
    fetchImpl = fetch,
    wait = () => new Promise((done) => setTimeout(done, WAIT_MS)),
    tries = TRIES,
  }: Options = {},
): Promise<boolean> {
  const base = siteUrl.endsWith('/') ? siteUrl : `${siteUrl}/`
  // 시간 제한을 두어 응답 없는 요청에 워크플로가 매달리지 않게 함. 주소 뒤 값은 CDN에 남은 옛 응답을 피함
  const get = (path: string, attempt: number) =>
    fetchImpl(
      `${base}${path}?verify=${encodeURIComponent(expected)}-${attempt}`,
      {
        signal: AbortSignal.timeout(20_000),
        cache: 'no-store',
      },
    )
  for (let attempt = 1; attempt <= tries; attempt++) {
    try {
      const site = await get('', attempt)
      const stamp = await get('deploy.txt', attempt)
      const seen = stamp.ok
        ? (await stamp.text()).trim()
        : `HTTP ${stamp.status}`
      if (site.status === 200 && seen === expected) {
        console.log(`배포 확인: ${base} 200, ${seen} (${attempt}번째)`)
        return true
      }
      console.log(`${attempt}/${tries}: 사이트 ${site.status}, 표식 "${seen}"`)
    } catch (error) {
      console.log(`${attempt}/${tries}: ${String(error)}`)
    }
    if (attempt < tries) await wait()
  }
  return false
}

if (import.meta.main) {
  const [siteUrl, expected] = process.argv.slice(2)
  if (!siteUrl || !expected)
    throw new Error('사용법: node scripts/verify-deploy.ts <주소> <표식>')
  if (!(await verifyDeploy(siteUrl, expected))) {
    console.log(
      `::error title=배포 확인 실패::${siteUrl}에서 이번 배포(${expected})를 확인하지 못했습니다`,
    )
    process.exitCode = 1
  }
}
