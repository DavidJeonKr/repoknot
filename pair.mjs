import { fetchPortfolio, normalizeLogin } from './github.mjs'

export function shareHash(profiles) {
  const [first, second] = profiles
  return `#user=${first.login}` + (second ? `&with=${second.login}` : '')
}

export async function portfolios(inputs, options) {
  const logins = inputs.map((input, index) => {
    try {
      return normalizeLogin(input, options.lang)
    } catch (error) {
      const field = options.lang === 'ko' ? ['첫 번째 계정', '두 번째 계정'] : ['First account', 'Second account']
      throw Object.assign(error, {message: `${field[index]}: ${error.message}`, fieldIndex: index})
    }
  })
  if (logins[0].toLowerCase() === logins[1]?.toLowerCase()) {
    throw new Error(options.lang === 'ko' ? '서로 다른 계정 두 개를 입력해 주세요.' : 'Choose two different accounts.')
  }
  const data = []
  for (const login of logins) {
    try {
      data.push(await fetchPortfolio(login, options))
    } catch (error) {
      if (options.signal?.aborted) throw error
      throw new Error(`@${login}: ${error.message}`)
    }
  }
  return data
}

export function sharedLanguages(first, second) {
  if (!first.languages.length || !second.languages.length) return null
  const names = new Set(second.languages.map(item => item.name))
  return first.languages.map(item => item.name).filter(name => names.has(name))
}

export function comparison([first, second], lang) {
  if (!second) return ''
  const ko = lang === 'ko'
  const shared = sharedLanguages(first, second)
  if (!shared) {
    return ko ? '한쪽 이상에 주 언어 기록이 없어 비교할 수 없어요.' : 'At least one sample has no primary languages to compare.'
  }
  if (!shared.length) return ko ? '이번 표본에선 공통 주 언어가 없어요.' : 'No shared primary languages in these samples.'
  return (ko ? '두 표본의 공통 주 언어: ' : 'Shared primary languages: ') + shared.join(', ')
}
