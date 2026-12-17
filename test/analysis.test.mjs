import test from 'node:test'
import assert from 'node:assert/strict'
import { analyze, methodFor } from '../analysis.mjs'
import { cardSVG } from '../card.mjs'

const now = new Date('2026-12-17T12:00:00Z')
const iso = days => new Date(now - days * 86400000).toISOString()
const repo = (name, language = 'Ruby', created = 150, pushed = 1) =>
  ({name, language, created: iso(created), pushed: iso(pushed)})
const result = (...repos) => analyze({login: 'demo', repos, scanned: repos.length, more: false}, now)

test('small samples do not imply a specialty, unknown languages stay in the denominator', () => {
  assert.throws(() => result(), /저장소/)
  const small = analyze({login: 'demo', repos: [repo('a'), repo('b')], scanned: 100, more: true, forks: 97, profiles: 1}, now)
  assert.equal(small.type, 'First Signal')
  assert.match(small.reason, /조회한 저장소 중 분석 대상은 2개/)
  assert.deepEqual([small.forks, small.profiles, small.more], [97, 1, true])
  const mix = result(repo('a'), repo('b', null), {...repo('c', null), pushed: null})
  assert.equal(mix.type, 'Open Mix')
  assert.deepEqual(mix.languages, [{name: 'Ruby', count: 1}])
  assert.equal(mix.evidence[2].fact, '언어 미표시')
  assert.equal(result(repo('a'), repo('b'), repo('c', null)).type, 'Specialist')
})

test('365-day spans win over recent projects and language affinity at the exact threshold', () => {
  const old = ['a', 'b', 'c'].map(name => repo(name, 'Go', 366, 1))
  const recent = ['d', 'e', 'f'].map(name => repo(name, 'Go', 90))
  const long = result(...old, ...recent)
  assert.equal(long.type, 'Cultivator')
  assert.deepEqual(long.evidence.map(r => r.name), ['a', 'b', 'c'])
  const maker = result(...old.slice(1), ...recent, repo('g', 'Go'))
  assert.equal(maker.type, 'Maker')
  assert.deepEqual(maker.evidence.map(r => r.name), ['d', 'e', 'f'])
  assert.equal(result(...recent.slice(1), repo('g', 'Go', 91)).type, 'Specialist')
})

test('Explorer cites different languages; ordering does not affect the artwork', () => {
  const repos = ['Go', 'Ruby', 'Go', 'C', 'Java'].map((language, i) => repo(`lib-${i}`, language))
  const profile = result(...repos)
  assert.equal(profile.type, 'Explorer')
  assert.deepEqual(profile.evidence.map(r => r.fact), ['Go', 'C', 'Java', 'Ruby'])
  assert.equal(cardSVG(profile), cardSVG(result(...repos.toReversed())))
  assert.notEqual(profile.fingerprint, result(...repos, repo('other')).fingerprint)
})

test('downloadable SVG is self-contained, handles absent languages and escapes XML text', () => {
  const empty = result(repo('a', null))
  assert.match(cardSVG(empty), /—/)
  const svg = cardSVG({...empty, login: 'w'.repeat(39), languages: [{name: 'A&B<script>'}]})
  assert.doesNotMatch(svg, /<script|<foreignObject|href=|NaN|undefined|Infinity/i)
  assert.match(svg, /A&amp;B&lt;script&gt;/)
  assert.match(svg, /<tspan[^>]+>@w{19}<\/tspan><tspan[^>]+>w{20}/)
})

test('English localizes all six explanations and facts without changing analysis data', () => {
  const trio = days => ['a', 'b', 'c'].map(name => repo(name, 'Go', days))
  for (const [repos, reason, fact] of [
    [[repo('a', null)], /1 repository qualifies/, 'No language listed'],
    [trio(366), /3 of 3 repositories had a push/, '365 days from creation to last push'],
    [trio(1), /3 of 3 repositories were created/, 'Created 2026-12-16'],
    [trio(150), /Go is the primary language/, 'Go'],
    [['C', 'Go', 'Java', 'Ruby'].map(name => repo(name, name)), /4 distinct primary languages/, 'C'],
    [[repo('a'), repo('b', null), repo('c', null)], /No single pattern/, 'Ruby'],
  ]) {
    const ko = result(...repos)
    const en = analyze({login: 'demo', repos, scanned: repos.length, more: false}, now, 'en')
    assert.match(en.reason, reason)
    assert.equal(en.evidence[0].fact, fact)
    assert.deepEqual({...en, reason: ko.reason, evidence: en.evidence.map(({name}) => name)},
      {...ko, evidence: ko.evidence.map(({name}) => name)})
  }
  assert.throws(() => analyze({repos: []}, now, 'en'), /No original public repositories/)
  assert.match(methodFor(), /처음 맞는 유형/)
  assert.match(methodFor('en'), /first matching pattern.*365 days.*90 days.*UTC/s)
})
