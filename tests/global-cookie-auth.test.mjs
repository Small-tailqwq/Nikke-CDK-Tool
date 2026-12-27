import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import test from 'node:test'
import vm from 'node:vm'

import {
  classifyGameProxyAuthResponse,
  createInitialEditCookieState,
  parseAndStandardizeCookie,
  parseApplicationCookie,
  parseStandardCookie,
  resolveCookieSavePlan,
  validateGlobalCookieWithDeps,
} from '../src/utils/cookieUtils.js'

const BASE_NOW = new Date('2026-12-27T12:00:00.000Z')
const DAY_MS = 24 * 60 * 60 * 1000

const buildAppLine = (name, value, domain, expires) =>
  `${name}\t${value}\t${domain}\t/\t${expires}`

const makeBaseAppLines = (tokenLines, extraLines = []) =>
  [
    ...tokenLines,
    buildAppLine('game_uid', '10001', '.blablalink.com', '2027-01-20T12:00:00.000Z'),
    buildAppLine('game_openid', 'OPENID_PLACEHOLDER', '.blablalink.com', '2027-01-20T12:00:00.000Z'),
    buildAppLine('game_gameid', '29080', '.blablalink.com', '2027-01-20T12:00:00.000Z'),
    buildAppLine('game_channelid', '131', '.blablalink.com', '2027-01-20T12:00:00.000Z'),
    buildAppLine('game_user_name', 'Commander', '.blablalink.com', '2027-01-20T12:00:00.000Z'),
    ...extraLines,
  ].join('\n')

const countCookieOccurrences = (cookieStr, key) =>
  cookieStr
    .split(';')
    .map((part) => part.trim())
    .filter((part) => part.startsWith(`${key}=`)).length

const extractCookieValue = (cookieStr, key) => {
  const match = cookieStr.match(new RegExp(`(?:^|;\\s*)${key}=([^;]+)`))
  return match?.[1] || ''
}

test('Application 格式多个同名 game_token 按 key 去重并优先保留过期时间更晚者（旧在前新在后）', () => {
  const earlierExpire = new Date(BASE_NOW.getTime() + 5 * DAY_MS).toISOString()
  const laterExpire = new Date(BASE_NOW.getTime() + 20 * DAY_MS).toISOString()
  const input = makeBaseAppLines([
    buildAppLine('game_token', 'TOKEN_OLD_PLACEHOLDER', '.pass.blablalink.com', earlierExpire),
    buildAppLine('game_token', 'TOKEN_NEW_PLACEHOLDER', '.www.blablalink.com', laterExpire),
  ])

  const parsed = parseApplicationCookie(input, BASE_NOW)
  assert.equal(parsed.isValid, true)
  assert.equal(countCookieOccurrences(parsed.standardCookie, 'game_token'), 1)
  assert.equal(extractCookieValue(parsed.standardCookie, 'game_token'), 'TOKEN_NEW_PLACEHOLDER')
  assert.equal(parsed.expireDays, 20)
  assert.equal(parsed.expireDate, laterExpire)
})

test('Application 格式多个同名 game_token 按 key 去重并优先保留过期时间更晚者（新在前旧在后）', () => {
  const earlierExpire = new Date(BASE_NOW.getTime() + 4 * DAY_MS).toISOString()
  const laterExpire = new Date(BASE_NOW.getTime() + 18 * DAY_MS).toISOString()
  const input = makeBaseAppLines([
    buildAppLine('game_token', 'TOKEN_NEW_PLACEHOLDER', '.www.blablalink.com', laterExpire),
    buildAppLine('game_token', 'TOKEN_OLD_PLACEHOLDER', '.pass.blablalink.com', earlierExpire),
  ])

  const parsed = parseApplicationCookie(input, BASE_NOW)
  assert.equal(parsed.isValid, true)
  assert.equal(countCookieOccurrences(parsed.standardCookie, 'game_token'), 1)
  assert.equal(extractCookieValue(parsed.standardCookie, 'game_token'), 'TOKEN_NEW_PLACEHOLDER')
  assert.equal(parsed.expireDays, 18)
  assert.equal(parsed.expireDate, laterExpire)
})

test('Application 格式中已过期 token 与 Session 或未过期 token 并存时优先保留有效项', () => {
  const expired = new Date(BASE_NOW.getTime() - 3 * DAY_MS).toISOString()
  const withSession = makeBaseAppLines([
    buildAppLine('game_token', 'TOKEN_EXPIRED_PLACEHOLDER', '.old.blablalink.com', expired),
    buildAppLine('game_token', 'TOKEN_SESSION_PLACEHOLDER', '.www.blablalink.com', 'Session'),
  ])

  const parsedSession = parseApplicationCookie(withSession, BASE_NOW)
  assert.equal(parsedSession.isValid, true)
  assert.equal(countCookieOccurrences(parsedSession.standardCookie, 'game_token'), 1)
  assert.equal(
    extractCookieValue(parsedSession.standardCookie, 'game_token'),
    'TOKEN_SESSION_PLACEHOLDER'
  )

  const future = new Date(BASE_NOW.getTime() + 12 * DAY_MS).toISOString()
  const withFuture = makeBaseAppLines([
    buildAppLine('game_token', 'TOKEN_SESSION_PLACEHOLDER', '.old.blablalink.com', 'Session'),
    buildAppLine('game_token', 'TOKEN_FUTURE_PLACEHOLDER', '.www.blablalink.com', future),
  ])
  const parsedFuture = parseApplicationCookie(withFuture, BASE_NOW)
  assert.equal(parsedFuture.isValid, true)
  assert.equal(
    extractCookieValue(parsedFuture.standardCookie, 'game_token'),
    'TOKEN_FUTURE_PLACEHOLDER'
  )
  assert.equal(parsedFuture.expireDays, 12)
})

test('Application 格式重复 game_uid 等字段同样按 key 去重，标准格式空值 game_token 被拒绝', () => {
  const future = new Date(BASE_NOW.getTime() + 10 * DAY_MS).toISOString()
  const laterUidExpire = new Date(BASE_NOW.getTime() + 30 * DAY_MS).toISOString()
  const input = makeBaseAppLines(
    [buildAppLine('game_token', 'TOKEN_VALID_PLACEHOLDER', '.blablalink.com', future)],
    [buildAppLine('game_uid', '20002', '.www.blablalink.com', laterUidExpire)]
  )
  const parsed = parseAndStandardizeCookie(input, BASE_NOW)
  assert.equal(parsed.isValid, true)
  assert.equal(countCookieOccurrences(parsed.standardCookie, 'game_uid'), 1)
  assert.equal(extractCookieValue(parsed.standardCookie, 'game_uid'), '20002')

  const emptyToken =
    'game_token=; game_uid=10001; game_openid=OPENID_PLACEHOLDER; game_gameid=29080; game_channelid=131; game_user_name=Commander'
  const parsedEmpty = parseStandardCookie(emptyToken, BASE_NOW)
  assert.equal(parsedEmpty.isValid, false)
  assert.match(parsedEmpty.error, /game_token/)
})

test('GetUserGamePlayerInfo 返回 code 0 但游戏侧强鉴权返回 300001 时，校验必须判失败', async () => {
  const cookie =
    'game_token=TOKEN_STALE_PLACEHOLDER; game_uid=10001; game_openid=OPENID_PLACEHOLDER; game_gameid=29080; game_channelid=131; game_user_name=Commander'

  const result = await validateGlobalCookieWithDeps(
    cookie,
    {
      async requestGameHistory() {
        return { code: 300001, msg: 'game not login' }
      },
      async fetchCompletePlayerInfo() {
        return {
          success: true,
          data: { role_name: 'FakeOK', player_level: 300, region_name: '日区' },
        }
      },
    },
    { includePlayerInfo: true, now: BASE_NOW }
  )

  assert.equal(result.success, false)
  assert.equal(result.authInvalid, true)
  assert.equal(result.transient, false)
  assert.equal(result.code, 300001)
  assert.equal(result.data, null)
})

test('联调 Worker 沙箱：/global/history 返回 300001 判失效，返回 0 通过且展示接口故障不推翻强鉴权', async () => {
  const workerSource = await readFile('cloudflare-worker/Nikke-CDK-Combined.js', 'utf8')
  const validToken = 'TOKEN_LIVE_PLACEHOLDER'
  const seenRequests = []

  const worker = vm.runInNewContext(
    workerSource.replace('export default {', 'globalThis.worker = {'),
    {
      URL,
      Request,
      Response,
      console: { error() {}, warn() {}, log() {} },
      async fetch(request) {
        const pathname = new URL(request.url).pathname
        const cookie = request.headers.get('Cookie') || ''
        seenRequests.push(pathname)

        if (pathname === '/api/ugc/direct/standalonesite/User/GetUserGamePlayerInfo') {
          return new Response(
            JSON.stringify({
              code: 0,
              data: { role_name: 'PublicRole', player_level: 250, area_id: 81 },
            }),
            { status: 200, headers: { 'Content-Type': 'application/json' } }
          )
        }

        if (pathname === '/api/game/proxy/Game/GetCdkRedemptionHistory') {
          if (cookie.includes(`game_token=${validToken}`)) {
            return new Response(
              JSON.stringify({ code: 0, data: { cdk_redemption_list: [], total: 0 } }),
              { status: 200, headers: { 'Content-Type': 'application/json' } }
            )
          }
          return new Response(JSON.stringify({ code: 300001, msg: 'game not login' }), {
            status: 200,
            headers: { 'Content-Type': 'application/json' },
          })
        }

        throw new Error(`unexpected upstream path: ${pathname}`)
      },
    }
  )

  const postWorker = async (path, body) => {
    const response = await worker.fetch(
      new Request(`https://worker.example${path}`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(body),
      }),
      {},
      {}
    )
    return response.json()
  }

  const fakeCookie =
    'game_token=TOKEN_EXPIRED_PLACEHOLDER; game_uid=10001; game_openid=OPENID_PLACEHOLDER; game_gameid=29080; game_channelid=131; game_user_name=Commander'
  const failResult = await validateGlobalCookieWithDeps(
    fakeCookie,
    {
      requestGameHistory: (c) => postWorker('/global/history', { cookie: c, page_num: 1, page_size: 1 }),
      fetchCompletePlayerInfo: async (c) => {
        const res = await postWorker('/global/player-info', {
          cookie: c,
          payload: { intl_openid: '29080-OPENID_PLACEHOLDER' },
        })
        return { success: res.code === 0, data: res.data }
      },
    },
    { includePlayerInfo: true, now: BASE_NOW }
  )

  assert.equal(failResult.success, false)
  assert.equal(failResult.authInvalid, true)
  assert.equal(failResult.code, 300001)
  assert.ok(seenRequests.includes('/api/game/proxy/Game/GetCdkRedemptionHistory'))

  const liveCookie = fakeCookie.replace('TOKEN_EXPIRED_PLACEHOLDER', validToken)
  const okWithoutDisplay = await validateGlobalCookieWithDeps(
    liveCookie,
    {
      requestGameHistory: (c) => postWorker('/global/history', { cookie: c, page_num: 1, page_size: 1 }),
      fetchCompletePlayerInfo: async () => {
        throw new Error('display endpoint timeout')
      },
    },
    { includePlayerInfo: true, now: BASE_NOW }
  )

  assert.equal(okWithoutDisplay.success, true)
  assert.equal(okWithoutDisplay.code, 0)
  assert.equal(okWithoutDisplay.playerInfo, null)
})

test('上游 1300015 / system error 被归类为临时错误而非 Cookie 失效', () => {
  const res = classifyGameProxyAuthResponse({ code: 1300015, msg: 'system error' })
  assert.equal(res.valid, false)
  assert.equal(res.transient, true)
  assert.equal(res.authInvalid, false)
})

test('编辑模式未改 Cookie 保存时保留原有倒计时或 -1 状态，不重置为 30 天', () => {
  const cookie =
    'game_token=TOKEN_KEEP_PLACEHOLDER; game_uid=10001; game_openid=OPENID_PLACEHOLDER; game_gameid=29080; game_channelid=131; game_user_name=Commander'
  const expireAt17d = new Date(BASE_NOW.getTime() + 17 * DAY_MS).toISOString()

  const validInitial = createInitialEditCookieState({
    cookie,
    cookieOriginal: cookie,
    cookieExpireDays: 17,
    cookieActualExpireDate: expireAt17d,
  })

  // 未验证直接保存
  const unchangedIdle = resolveCookieSavePlan({
    isEdit: true,
    cookieInput: cookie,
    initialState: validInitial,
    validationState: { targetCookie: cookie, status: 'unchanged' },
    now: BASE_NOW,
  })
  assert.equal(unchangedIdle.allowed, true)
  assert.equal(unchangedIdle.cookieExpireDays, 17)
  assert.equal(unchangedIdle.cookieActualExpireDate, expireAt17d)

  // 未改 Cookie 且点击验证仍有效：依然保留 17 天，不刷成 30 天
  const unchangedValid = resolveCookieSavePlan({
    isEdit: true,
    cookieInput: cookie,
    initialState: validInitial,
    validationState: { targetCookie: cookie, status: 'valid' },
    now: BASE_NOW,
  })
  assert.equal(unchangedValid.allowed, true)
  assert.equal(unchangedValid.cookieExpireDays, 17)
  assert.equal(unchangedValid.cookieActualExpireDate, expireAt17d)

  // 未改 Cookie 但在弹窗内验证测出 300001：保存为 -1
  const unchangedNowInvalid = resolveCookieSavePlan({
    isEdit: true,
    cookieInput: cookie,
    initialState: validInitial,
    validationState: { targetCookie: cookie, status: 'invalid', message: '300001' },
    now: BASE_NOW,
  })
  assert.equal(unchangedNowInvalid.allowed, true)
  assert.equal(unchangedNowInvalid.cookieExpireDays, -1)
  assert.equal(unchangedNowInvalid.skipHistorySync, true)

  // 原用户已处于 -1 异常状态，未改 Cookie 直接保存：仍为 -1
  const invalidInitial = createInitialEditCookieState({
    cookie,
    cookieOriginal: cookie,
    cookieExpireDays: -1,
    cookieActualExpireDate: BASE_NOW.toISOString(),
  })
  const stayInvalid = resolveCookieSavePlan({
    isEdit: true,
    cookieInput: cookie,
    initialState: invalidInitial,
    validationState: { targetCookie: cookie, status: 'invalid' },
    now: BASE_NOW,
  })
  assert.equal(stayInvalid.allowed, true)
  assert.equal(stayInvalid.cookieExpireDays, -1)
})

test('新增或修改 Cookie 时，未校验或强鉴权失败/临时异常均禁止写入 30 天，且旧 valid 不跨文本复用', () => {
  const oldCookie =
    'game_token=TOKEN_OLD_PLACEHOLDER; game_uid=10001; game_openid=OPENID_PLACEHOLDER; game_gameid=29080; game_channelid=131; game_user_name=Commander'
  const newCookie = oldCookie.replace('TOKEN_OLD_PLACEHOLDER', 'TOKEN_NEW_PLACEHOLDER')
  const initial = createInitialEditCookieState({
    cookie: oldCookie,
    cookieOriginal: oldCookie,
    cookieExpireDays: 17,
    cookieActualExpireDate: new Date(BASE_NOW.getTime() + 17 * DAY_MS).toISOString(),
  })

  // 修改文本后，即便旧 Cookie 曾 valid，新文本也必须重新强鉴权
  const needsRevalidate = resolveCookieSavePlan({
    isEdit: true,
    cookieInput: newCookie,
    initialState: initial,
    validationState: { targetCookie: oldCookie, status: 'valid' },
    now: BASE_NOW,
  })
  assert.equal(needsRevalidate.allowed, false)
  assert.equal(needsRevalidate.needsValidation, true)

  // 新 Cookie 强鉴权失败：阻断保存，禁止写入 30 天
  const blockedInvalid = resolveCookieSavePlan({
    isEdit: false,
    cookieInput: newCookie,
    initialState: null,
    validationState: {
      targetCookie: newCookie,
      status: 'invalid',
      message: '游戏未登录或Cookie已过期 (300001)',
    },
    now: BASE_NOW,
  })
  assert.equal(blockedInvalid.allowed, false)
  assert.equal(blockedInvalid.cookieExpireDays, -1)

  // 新 Cookie 遇到临时错误：同样阻断写入未验证的 30 天
  const blockedTransient = resolveCookieSavePlan({
    isEdit: false,
    cookieInput: newCookie,
    initialState: null,
    validationState: {
      targetCookie: newCookie,
      status: 'transient_error',
      message: 'timeout',
    },
    now: BASE_NOW,
  })
  assert.equal(blockedTransient.allowed, false)
  assert.equal(blockedTransient.cookieExpireDays, -1)

  // 新 Cookie 强鉴权通过：允许保存并写入 30 天
  const allowedNew = resolveCookieSavePlan({
    isEdit: false,
    cookieInput: newCookie,
    initialState: null,
    validationState: { targetCookie: newCookie, status: 'valid' },
    now: BASE_NOW,
  })
  assert.equal(allowedNew.allowed, true)
  assert.equal(allowedNew.cookieExpireDays, 30)
  assert.equal(allowedNew.skipHistorySync, false)
})
