import assert from 'node:assert/strict';
import test from 'node:test';
import { fetchPortfolio, normalizeLogin } from '../github.mjs';

const repo = {
  name: 'a_B.c-1', owner: { login: 'Octo-Cat', type: 'User' }, fork: false, private: false,
  language: 'C++', created_at: '2024-02-29T01:02:03Z', pushed_at: '2025-03-01T04:05:06Z',
};
const load = rows => fetchPortfolio('octo-cat', { fetcher: async () => Response.json(rows) });

test('login accepts an optional @ and up to 39 ASCII characters', async () => {
  assert.equal(normalizeLogin('  @Ab-12  '), 'Ab-12');
  assert.equal(normalizeLogin('a'.repeat(39)), 'a'.repeat(39));
  assert.equal(normalizeLogin('0'), '0');
  for (const input of [null, 1, '', '@', '@@a', '@ a', '-a', 'a-', 'a--b', 'a_b', 'a/b', '한', 'a'.repeat(40)]) {
    assert.throws(() => normalizeLogin(input), /사용자명/);
  }
  let calls = 0;
  await assert.rejects(fetchPortfolio('../', { fetcher: () => calls++ }), /사용자명/);
  assert.equal(calls, 0);
});

test('one anonymous request, canonical owner, raw count and only public originals', async () => {
  const { signal } = new AbortController();
  const calls = [];
  const result = await fetchPortfolio(' @octo-cat ', { signal, fetcher: async (...args) => {
    calls.push(args);
    return Response.json([
      repo, { ...repo, fork: true }, { ...repo, private: true },
      { ...repo, name: 'OCTO-cat' }, { ...repo, private: true, fork: true },
      { ...repo, name: '.github', language: null, pushed_at: undefined },
    ], { headers: { Link: '<https://example.org>; rel="next", <https://example.org>; rel="last"' } });
  } });
  assert.deepEqual(calls, [[
    'https://api.github.com/users/octo-cat/repos?type=owner&sort=pushed&direction=desc&per_page=100',
    { signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' },
  ]]);
  assert.equal(calls[0][1].signal, signal);
  assert.deepEqual(result, { login: 'Octo-Cat', scanned: 6, more: true, forks: 1, profiles: 1, repos: [
    { name: repo.name, language: 'C++', created: repo.created_at, pushed: repo.pushed_at },
    { name: '.github', language: null, created: repo.created_at, pushed: null },
  ] });
  assert.equal((await load([{ ...repo, pushed_at: null }])).more, false);
});

test('login-named forks count only as forks and private names do not count', async () => {
  const named = { ...repo, name: 'octo-cat' };
  const result = await load([repo, { ...named, fork: true }, { ...named, private: true }]);
  assert.equal(result.forks, 1);
  assert.equal(result.profiles, 0);
  assert.equal(result.repos.length, 1);
});

test('no eligible repos reports only the exclusions found in the sample', async () => {
  const profile = { ...repo, name: 'OCTO-CAT' };
  const fork = { ...repo, fork: true };
  await assert.rejects(load([profile]), error => {
    assert.match(error.message, /조회한 1개.*사용자명과 이름이 같은 저장소 1개/);
    assert.doesNotMatch(error.message, /포크|이후 페이지/);
    return true;
  });
  await assert.rejects(load([fork, profile]), /조회한 2개.*포크 1개.*사용자명과 이름이 같은 저장소 1개/);
});

test('100 forks with a next link do not imply later pages have no originals', async () => {
  const rows = Array.from({ length: 100 }, (_, i) => ({ ...repo, name: `fork-${i}`, fork: true }));
  let calls = 0;
  await assert.rejects(fetchPortfolio('octo-cat', { fetcher: async () => {
    calls++;
    return Response.json(rows, { headers: { Link: '<https://example.org>; rel="next"' } });
  } }), /조회한 100개.*포크 100개.*이후 페이지는 확인하지 않았어요/);
  assert.equal(calls, 1);
});

test('empty, fork-only and organization responses have distinct errors', async () => {
  await assert.rejects(load([]), /공개 저장소/);
  await assert.rejects(load([{ ...repo, fork: true }]), /포크/);
  await assert.rejects(load([{ ...repo, owner: { ...repo.owner, type: 'Organization' } }]), /개인/);
});

test('rejects malformed bodies, mixed owners, unsafe fields and impossible dates', async () => {
  for (const rows of [null, {}, [null], Array(101).fill(repo)]) await assert.rejects(load(rows), /응답/);
  for (const fields of [
    { owner: { ...repo.owner, login: 'other' } }, { owner: { ...repo.owner, type: 'Bot' } },
    { fork: 'false' }, { private: undefined }, { name: '..' }, { name: 'x/y' }, { name: 'x%20' },
    { language: {} }, { language: 'a\nb' }, { language: '<script>' }, { language: ' ' },
    { created_at: '2023-02-29T00:00:00Z' }, { pushed_at: 'yesterday' }, { created_at: null },
  ]) await assert.rejects(load([repo, { ...repo, ...fields }]), /응답/);
  await assert.rejects(fetchPortfolio('a', { fetcher: async () => new Response('not JSON') }), /응답/);
});

test('maps API and transport failures without exposing details and preserves cancellation', async () => {
  for (const [status, message] of [[404, /찾을 수/], [403, /한도/], [429, /한도/], [500, /실패/]]) {
    await assert.rejects(fetchPortfolio('a', { fetcher: async () => new Response('internal', { status }) }), message);
  }
  await assert.rejects(fetchPortfolio('a', { fetcher: async () => { throw new Error('internal'); } }),
    error => /네트워크/.test(error.message) && !error.message.includes('internal'));
  const abort = new DOMException('cancelled', 'AbortError');
  await assert.rejects(fetchPortfolio('a', { fetcher: async () => { throw abort; } }), error => error === abort);
});

test('English validation covers usernames, response fields and sample exclusions', async () => {
  const english = (rows, headers) => fetchPortfolio('octo-cat', {
    lang: 'en', fetcher: async () => Response.json(rows, { headers }),
  });
  assert.throws(() => normalizeLogin('a--b', 'en'), /valid GitHub username/);
  await assert.rejects(fetchPortfolio('../', { lang: 'en', fetcher: assert.fail }), /valid GitHub username/);
  assert.deepEqual(await english([repo]), await load([repo]));
  await assert.rejects(english([{ ...repo, created_at: '2023-02-29T00:00:00Z' }]), /GitHub response/);
  await assert.rejects(english([{ ...repo, owner: { ...repo.owner, type: 'Organization' } }]), /personal GitHub account/);
  await assert.rejects(english([]), /No public repositories/);
  await assert.rejects(english([{ ...repo, fork: true }, { ...repo, name: 'octo-cat' }],
    { Link: '<https://example.org>; rel="next"' }), /checked: 2.*Forks: 1.*named after the user: 1.*Later pages/);
});

test('English GitHub errors distinguish transport, HTTP and invalid JSON failures', async () => {
  const request = fetcher => fetchPortfolio('a', { lang: 'en', fetcher });
  for (const [status, message] of [[404, /not found/], [403, /rate limit/], [429, /rate limit/], [500, /request failed/]]) {
    await assert.rejects(request(async () => new Response(null, { status })), message);
  }
  await assert.rejects(request(async () => { throw new Error('internal'); }), /network connection/);
  await assert.rejects(request(async () => new Response('not JSON')), /GitHub response/);
});
