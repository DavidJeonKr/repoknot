import assert from 'node:assert/strict'
import test from 'node:test'
import { analyze } from '../analysis.mjs'
import { cardSVG } from '../card.mjs'
import { portfolios, shareHash, comparison, sharedLanguages } from '../pair.mjs'

const profile = (login, language) => analyze({login, repos: [{name: 'atlas', language,
  created: '2025-09-03T00:00:00Z', pushed: null}]}, new Date('2026-12-17T00:00:00Z'))

test('validate both names before either request, reject duplicates regardless of case', async () => {
  let calls = 0
  const options = {lang: 'en', fetcher: () => calls++}
  await assert.rejects(portfolios(['one', '@One'], options), /different/)
  await assert.rejects(portfolios(['one', 'two&three'], options), /Second account: .*username/)
  await assert.rejects(portfolios(['one', ''], {...options, lang: 'ko'}), /두 번째 계정/)
  assert.equal(calls, 0)
})

test('fetch each account once, preserve order, and share only usernames', async () => {
  const calls = []
  const fetcher = async url => {
    const login = new URL(url).pathname.split('/')[2]
    calls.push(login)
    return Response.json([{name: 'test', owner: {login, type: 'User'}, private: false, fork: false,
      language: 'C++', created_at: '2025-01-01T00:00:00Z', pushed_at: null}])
  }
  const data = await portfolios(['one', '@Two'], {lang: 'ko', fetcher})
  assert.deepEqual(calls, ['one', 'Two'])
  assert.equal(shareHash(data), '#user=one&with=Two')
  assert.equal(shareHash(data.slice(0, 1)), '#user=one')
  await assert.rejects(portfolios(['one','bad'], {lang:'en', fetcher: url =>
    url.includes('/bad/') ? new Response('', {status: 404}) : fetcher(url)}), /@bad: GitHub user not found/)
})

test('the paired print and the report distinguish unknown languages from no overlap', () => {
  const first = profile('one', 'C&Example')
  const none = profile('two', 'Ruby')
  const unknown = profile('two', null)
  const second = profile('two', 'C&Example')
  assert.deepEqual(sharedLanguages(first, second), ['C&Example'])
  assert.deepEqual(sharedLanguages(first, none), [])
  assert.equal(sharedLanguages(first, unknown), null)
  assert.match(comparison([first, second], 'ko'), /공통 주 언어: C&Example/)
  assert.match(comparison([first, none], 'en'), /No shared/)
  assert.match(comparison([first, unknown], 'en'), /no primary/)
  const svg = cardSVG(first, second)
  for (const value of ['RepoKnot', '@one', '@two', 'C&amp;Example']) assert.ok(svg.includes(value))
  assert.match(cardSVG(first, unknown), /Not enough data/)
  assert.match(cardSVG(first, none), /None/)
  assert.doesNotMatch(svg, /NaN|<script|href=|Infinity|undefined/)
})
