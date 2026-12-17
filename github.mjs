const loginPattern = /^[a-zA-Z0-9]+(?:-[a-zA-Z0-9]+)*$/;

function validLogin(value) {
  return typeof value === 'string' && value.length <= 39 && loginPattern.test(value);
}

export function normalizeLogin(input, lang = 'ko') {
  const login = typeof input === 'string' ? input.trim().replace(/^@/, '') : '';
  if (!validLogin(login)) throw new Error(lang === 'en'
    ? 'Enter a valid GitHub username.'
    : '올바른 GitHub 사용자명을 입력해 주세요.');
  return login;
}

function malformed(lang) {
  return new Error(lang === 'en'
    ? 'Could not verify the GitHub response. Please try again.'
    : 'GitHub 응답을 확인할 수 없어요. 다시 시도해 주세요.');
}

function timestamp(value, lang) {
  if (typeof value !== 'string' || !/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}:\d{2}(?:\.\d+)?Z$/.test(value)) {
    throw malformed(lang);
  }
  const date = new Date(value);
  if (!Number.isFinite(date.getTime()) || date.toISOString().slice(0, 19) !== value.slice(0, 19)) {
    throw malformed(lang);
  }
  return value;
}

function normalizeRepos(rows, requested, more, lang) {
  if (!Array.isArray(rows) || rows.length > 100) throw malformed(lang);
  const en = lang === 'en';
  const pageNote = !more ? '' : en
    ? ' We checked up to 100 repositories on the first page only. Later pages were not checked.'
    : ' 최대 100개만 조회했고 이후 페이지는 확인하지 않았어요.';
  if (!rows.length) throw new Error((en ? 'No public repositories on the first page.' : '첫 페이지에 공개 저장소가 없어요.') + pageNote);

  const login = rows[0]?.owner?.login;
  if (!validLogin(login) || login.toLowerCase() !== requested.toLowerCase()) throw malformed(lang);
  const repos = [];
  let forks = 0;
  let profiles = 0;
  for (const row of rows) {
    if (row?.owner?.login !== login) throw malformed(lang);
    if (row.owner.type === 'Organization') throw new Error(en
      ? 'Enter a personal GitHub account, not an organization.'
      : '조직 대신 개인 GitHub 계정을 입력해 주세요.');
    if (row.owner.type !== 'User' || typeof row.fork !== 'boolean' || typeof row.private !== 'boolean') {
      throw malformed(lang);
    }
    if (row.private) continue;
    if (row.fork) {
      forks++;
      continue;
    }

    const { name, language, created_at, pushed_at } = row;
    if (typeof name !== 'string' || !/^[a-zA-Z0-9_.-]{1,100}$/.test(name) || name === '.' || name === '..') {
      throw malformed(lang);
    }
    if (language !== null && (typeof language !== 'string' || !language.trim() || language.length > 100 || /[\p{Cc}\p{Cf}<>]/u.test(language))) {
      throw malformed(lang);
    }
    const created = timestamp(created_at, lang);
    const pushed = pushed_at == null ? null : timestamp(pushed_at, lang);
    if (name.toLowerCase() === login.toLowerCase()) {
      profiles++;
      continue;
    }
    repos.push({ name, language, created, pushed });
  }
  if (!repos.length) {
    const excluded = [];
    if (forks) excluded.push(en ? `Forks: ${forks}` : `포크 ${forks}개`);
    if (profiles) excluded.push(en ? `Repositories named after the user: ${profiles}` : `사용자명과 이름이 같은 저장소 ${profiles}개`);
    if (en) {
      const reason = excluded.length ? ` Excluded: ${excluded.join(', ')}.` : '';
      throw new Error(`No eligible public repositories found. Repositories checked: ${rows.length}.${reason}${pageNote}`);
    }
    const reason = excluded.length ? `${excluded.join(', ')}를 제외하면 ` : '';
    throw new Error(`조회한 ${rows.length}개 중 ${reason}분석할 공개 저장소가 없어요.${pageNote}`);
  }
  return { login, scanned: rows.length, more, forks, profiles, repos };
}

export async function fetchPortfolio(input, { signal, fetcher = fetch, lang = 'ko' } = {}) {
  const requested = normalizeLogin(input, lang);
  const url = `https://api.github.com/users/${requested}/repos?type=owner&sort=pushed&direction=desc&per_page=100`;
  let response;
  try {
    response = await fetcher(url, { signal, credentials: 'omit', referrerPolicy: 'no-referrer', redirect: 'error' });
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw error;
    throw new Error(lang === 'en'
      ? 'Could not connect to GitHub. Check your network connection.'
      : 'GitHub에 연결할 수 없어요. 네트워크를 확인해 주세요.');
  }
  if (response?.status === 404) throw new Error(lang === 'en'
    ? 'GitHub user not found.'
    : 'GitHub 사용자를 찾을 수 없어요.');
  if (response?.status === 403 || response?.status === 429) {
    throw new Error(lang === 'en'
      ? 'GitHub rate limit reached. Please try again later.'
      : 'GitHub 요청 한도에 도달했어요. 잠시 후 다시 시도해 주세요.');
  }
  if (!response?.ok) throw new Error(lang === 'en'
    ? 'GitHub request failed. Please try again later.'
    : 'GitHub 요청에 실패했어요. 잠시 후 다시 시도해 주세요.');

  let rows, link;
  try {
    rows = await response.json();
    link = response.headers.get('Link');
  } catch (error) {
    if (signal?.aborted || error?.name === 'AbortError') throw error;
    throw malformed(lang);
  }
  return normalizeRepos(rows, requested, /;\s*rel="next"/i.test(link ?? ''), lang);
}
