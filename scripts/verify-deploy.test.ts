// verify-deploy.ts의 테스트입니다. 검사하는 주제: 배포 뒤 운영 주소 확인.
import { verifyDeploy } from './verify-deploy'

const base = 'https://example.test/TerraNova/'

/** 주소별로 차례대로 답하는 가짜 fetch. 목록이 다 되면 마지막 답을 되풀이 */
function fakeFetch(site: number[], stamp: string[]) {
  let s = 0
  let m = 0
  return vi.fn(async (input: string | URL | Request) => {
    const url = String(input)
    if (url.includes('deploy.txt'))
      return new Response(stamp[Math.min(m++, stamp.length - 1)])
    return new Response('', { status: site[Math.min(s++, site.length - 1)] })
  })
}

const wait = async () => {}

describe('verifyDeploy', () => {
  it('주소가 200이고 이번 배포 표식이면 성공', async () => {
    const fetchImpl = fakeFetch([200], ['abc 1\n'])
    expect(await verifyDeploy(base, 'abc 1', { fetchImpl, wait })).toBe(true)
  })

  it('처음에는 옛 배포가 보여도 되풀이해 새 배포를 확인한다', async () => {
    const fetchImpl = fakeFetch([404, 200], ['abc 0', 'abc 1'])
    expect(await verifyDeploy(base, 'abc 1', { fetchImpl, wait })).toBe(true)
  })

  it('끝까지 옛 배포면 실패', async () => {
    const fetchImpl = fakeFetch([200], ['abc 0'])
    expect(
      await verifyDeploy(base, 'abc 1', { fetchImpl, wait, tries: 3 }),
    ).toBe(false)
    expect(fetchImpl).toHaveBeenCalledTimes(6)
  })

  it('요청이 터져도 다음 차례에 다시 본다', async () => {
    let calls = 0
    const ok = fakeFetch([200], ['abc 1'])
    const fetchImpl = vi.fn(async (input: string | URL | Request) => {
      if (calls++ === 0) throw new Error('연결 끊김')
      return ok(input)
    })
    expect(await verifyDeploy(base, 'abc 1', { fetchImpl, wait })).toBe(true)
  })
})
