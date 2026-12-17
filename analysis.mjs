const DAY = 86400000
const byName = (a, b) => a.name < b.name ? -1 : a.name > b.name ? 1 : 0

export function methodFor(lang = 'ko') {
  if (lang === 'en') return `The first matching pattern wins. These patterns describe activity, not skill or personality.
First Signal · Fewer than 3 eligible repositories
Cultivator · At least half span 365 days or more from creation to last push
Maker · At least 3 repositories were created in the last 90 days, making up at least half the sample
Specialist · At least two-thirds share the same primary language
Explorer · At least 4 distinct primary languages
Open Mix · All other combinations

We count the primary language GitHub lists for each repository once. Repositories without a listed language count only toward the total. Pushes may include work by other contributors and automated tools. Dates use UTC.`
  return `위에서부터 처음 맞는 유형을 골라요. 실력이나 성격을 평가하는 기준은 아니에요.
First Signal · 분석할 저장소가 3개 미만
Cultivator · 절반 이상에서 생성일과 마지막 푸시 사이가 365일 이상
Maker · 최근 90일 안에 만든 저장소가 3개 이상이면서 전체의 절반 이상
Specialist · 같은 주 언어를 쓰는 저장소가 전체의 2/3 이상
Explorer · 주 언어가 4종 이상
Open Mix · 나머지 조합

GitHub가 저장소마다 표시하는 주 언어를 한 번씩 세요. 언어가 없으면 전체 개수에만 포함해요. 푸시에는 다른 기여자와 자동화 작업도 포함될 수 있어요. 날짜는 UTC 기준이에요.`
}

function fingerprint(login, repos) {
  const signals = [...repos].sort(byName).map(r => [r.name, r.language, r.created, r.pushed])
  let hash = 2166136261
  for (const c of JSON.stringify([login.toLowerCase(), signals])) {
    hash = Math.imul(hash ^ c.codePointAt(0), 16777619)
  }
  return hash >>> 0
}

function classify(repos, languages, now, lang) {
  const en = lang === 'en'
  const n = repos.length
  const lead = languages[0]
  const primary = r => r.language ?? (en ? 'No language listed' : '언어 미표시')
  const longLived = repos.filter(r => r.pushed && Date.parse(r.pushed) - Date.parse(r.created) >= 365 * DAY)
  const recent = repos.filter(r => {
    const elapsed = now - Date.parse(r.created)
    return elapsed >= 0 && elapsed <= 90 * DAY
  })
  if (n < 3) {
    return ['First Signal',
      en ? `Only ${n} ${n === 1 ? 'repository qualifies' : 'repositories qualify'} for analysis. That’s too few to identify a recurring pattern.`
        : `이번에 조회한 저장소 중 분석 대상은 ${n}개예요. 반복되는 패턴을 판단하기엔 아직 표본이 작아요.`, repos, primary]
  }
  if (longLived.length * 2 >= n) {
    return ['Cultivator',
      en ? `${longLived.length} of ${n} repositories had a push at least 365 days after creation.`
        : `${n}개 중 ${longLived.length}개에서 만든 지 1년이 지난 뒤에도 푸시 기록이 보여요.`, longLived,
      r => {
        const days = Math.floor((Date.parse(r.pushed) - Date.parse(r.created)) / DAY)
        return en ? `${days} days from creation to last push` : `생성부터 마지막 푸시까지 ${days}일`
      }]
  }
  if (recent.length >= 3 && recent.length * 2 >= n) {
    return ['Maker',
      en ? `${recent.length} of ${n} repositories were created in the last 90 days.`
        : `${n}개 중 ${recent.length}개가 최근 90일 사이에 생긴 저장소예요.`, recent,
      r => en ? `Created ${r.created.slice(0, 10)}` : `${r.created.slice(0, 10)} 생성`]
  }
  if (lead && lead.count * 3 >= n * 2) {
    return ['Specialist',
      en ? `${lead.name} is the primary language in ${lead.count} of ${n} repositories.`
        : `${n}개 중 ${lead.count}개의 주 언어: ${lead.name}`, repos.filter(r => r.language === lead.name), primary]
  }
  if (languages.length >= 4) {
    return ['Explorer',
      en ? `Your ${n} repositories span ${languages.length} distinct primary languages.`
        : `${n}개 저장소에서 서로 다른 주 언어 ${languages.length}종이 보여요.`,
      languages.map(({name}) => repos.find(r => r.language === name)), primary]
  }
  const known = repos.filter(r => r.language).length
  return ['Open Mix',
    en ? `GitHub lists a primary language for ${known} of ${n} repositories. ${recent.length} ${recent.length === 1 ? 'was' : 'were'} created in the last 90 days. No single pattern stands out.`
      : `${n}개 중 ${recent.length}개는 최근 90일 안에 생겼고, ${known}개에는 주 언어가 표시돼요. 아직 한 가지 패턴이 두드러지지 않아요.`, repos, primary]
}

export function analyze({login, repos, scanned, more, forks, profiles, demo = false}, now = new Date(), lang = 'ko') {
  if (!repos.length) throw new Error(lang === 'en' ? 'No original public repositories to analyze.' : '분석할 공개 원본 저장소가 없어요.')
  const counts = new Map()
  for (const {language} of repos) {
    if (language) counts.set(language, (counts.get(language) ?? 0) + 1)
  }
  const languages = Array.from(counts, ([name, count]) => ({name, count}))
    .sort((a, b) => b.count - a.count || byName(a, b))
  const [type, reason, examples, label] = classify(repos, languages, now, lang)
  const evidence = examples.slice(0, 4).map(r => ({name: r.name, fact: label(r)}))
  return {login, type, reason, count: repos.length, languages, evidence, demo, scanned, more, forks, profiles,
    date: now.toISOString().slice(0, 10), fingerprint: fingerprint(login, repos)}
}
