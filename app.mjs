import { analyze, methodFor } from './analysis.mjs'
import { portfolios, comparison, shareHash } from './pair.mjs'
import { cardSVG } from './card.mjs'

const byId = id => document.getElementById(id)
const username = byId('username')
const partner = byId('partner')
const pair = byId('pair-toggle')
const locale = byId('locale')
const labels = Array.from(document.querySelectorAll('[data-ko]'), el => [el, el.textContent])
let lang = navigator.language.startsWith('ko') ? 'ko' : 'en'
const text = (ko, en) => lang === 'ko' ? ko : en
const submit = byId('analyze')
const download = byId('download')
const vector = byId('svg-download')
const copy = byId('copy')
let current
let pending

function message(text, kind = 'info') {
  byId('status').dataset.kind = kind
  byId('status').textContent = text
}

function show(data, now = new Date()) {
  const profiles = data.map(input => analyze(input, now, lang))
  const svg = cardSVG(...profiles)
  const image = new Image()
  image.alt = profiles.map(p => {
    const top = p.languages.slice(0, 2).map(item => item.name).join(', ')
    return `@${p.login} · ${p.type} · ` + text(`분석한 저장소 ${p.count}개`, `${p.count} repos sampled`) + (top ? ` · ${top}` : '')
  }).join(' / ')
  image.src = `data:image/svg+xml;charset=utf-8,${encodeURIComponent(svg)}`
  byId('card').replaceChildren(image)
  byId('sample').hidden = !profiles[0].demo
  copy.hidden = profiles[0].demo
  byId('comparison').textContent = comparison(profiles, lang)
  byId('comparison').hidden = byId('secondary').hidden = profiles.length === 1
  profiles.forEach((profile, i) => evidence(profile, i ? '2' : ''))
  current = {profiles, image, svg, data, now}
}

function evidence(profile, suffix) {
  const {login, type, reason, count, scanned, more, forks, profiles, date, demo} = profile
  byId('reason' + suffix).textContent = `@${login} · ${type} · ${reason}`
  const scope = more ? text(`최근 푸시 순으로 앞 ${scanned}개만 조회`, `Only the ${scanned} most recently pushed repos checked`)
    : text(`공개 저장소 ${scanned}개 조회`, `${scanned} public repos checked`)
  const excluded = [forks && text(`포크 ${forks}개 제외`, `Forks excluded: ${forks}`),
    profiles && text(`아이디와 이름이 같은 저장소 ${profiles}개 제외`, `Profile names excluded: ${profiles}`)]
  byId('scope' + suffix).textContent = demo ? text('가상 저장소로 만든 예시예요.', 'Illustration using fictional repositories.') :
    [`${date} UTC`, scope, ...excluded, text(`${count}개 분석`, `${count} analyzed`)].filter(Boolean).join(' · ')
  byId('evidence' + suffix).replaceChildren(...profile.evidence.map(({name, fact}) => {
    const item = document.createElement('li')
    const title = document.createElement('a')
    title.textContent = name
    if (!demo) {
      title.href = `https://github.com/${login}/${encodeURIComponent(name)}`
      title.target = '_blank'
      title.rel = 'noopener noreferrer'
    }
    const label = document.createElement('span')
    label.textContent = fact
    item.append(title, label)
    return item
  }))
}

function busy(value) {
  username.readOnly = partner.readOnly = value
  for (const button of [submit, copy, download, vector, pair, locale]) button.disabled = value
}

async function lookup() {
  pending?.abort()
  const controller = new AbortController()
  pending = controller
  const timeout = setTimeout(() => controller.abort(), 20000)
  busy(true)
  message(text('GitHub에서 공개 저장소를 확인하고 있어요.', 'Checking public repositories on GitHub…'))
  try {
    const inputs = partner.disabled ? [username.value] : [username.value, partner.value]
    const data = await portfolios(inputs, {signal: controller.signal, lang})
    if (pending !== controller) return
    show(data)
    username.value = data[0].login
    if (data[1]) partner.value = data[1].login
    if (location.hash.startsWith('#user=')) history.replaceState(null, '', shareHash(data))
    message(text('카드가 완성됐어요. 아래에서 분석 근거를 확인하세요.', 'Card ready. See the evidence below.'))
  } catch (error) {
    if (pending !== controller) return
    const detail = controller.signal.aborted ? text('응답이 늦어요. 다시 시도해 주세요.', 'Request timed out. Try again.') : error.message
    message(detail + text(' 표시된 카드는 바뀌지 않았어요.', ' The displayed card is unchanged.'), 'error')
    if (error.fieldIndex !== undefined) [username, partner][error.fieldIndex].focus()
  } finally {
    clearTimeout(timeout)
    if (pending === controller) {
      pending = null
      busy(false)
    }
  }
}

byId('lookup').addEventListener('submit', event => {
  event.preventDefault()
  if (!pending) lookup()
})

document.querySelector('a[href="#basis"]').addEventListener('click', event => {
  if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey) return
  event.preventDefault()
  const basis = byId('basis')
  basis.tabIndex = -1
  basis.focus({preventScroll: true})
  basis.scrollIntoView()
})

function save(profiles, blob, format) {
  const link = document.createElement('a')
  link.download = `repoknot-${profiles.map(p => p.login).join('-')}-${profiles[0].date}.${format}`
  link.href = URL.createObjectURL(blob)
  link.click()
  setTimeout(() => URL.revokeObjectURL(link.href), 30000)
}

vector.addEventListener('click', () => {
  save(current.profiles, new Blob([current.svg], {type: 'image/svg+xml;charset=utf-8'}), 'svg')
})

download.addEventListener('click', async () => {
  const {profiles, image} = current
  try {
    await image.decode()
    const canvas = document.createElement('canvas')
    canvas.width = 1800
    canvas.height = Math.round(canvas.width * image.naturalHeight / image.naturalWidth)
    canvas.getContext('2d').drawImage(image, 0, 0, canvas.width, canvas.height)
    const blob = await new Promise(resolve => canvas.toBlob(resolve, 'image/png'))
    save(profiles, blob, 'png')
  } catch {
    message(text('이미지를 저장하지 못했어요. SVG 저장을 시도해 주세요.', 'Could not save the image. Try saving an SVG.'), 'error')
  }
})

copy.addEventListener('click', async () => {
  const link = new URL(location.pathname, location.origin)
  link.hash = shareHash(current.profiles)
  try {
    await navigator.clipboard.writeText(link.href)
    message(['127.0.0.1', 'localhost', '[::1]'].includes(location.hostname)
      ? text('로컬 링크를 복사했어요.', 'Local link copied.') : text('링크를 복사했어요. 열 때 다시 분석해요.', 'Link copied. Opening it refreshes the data.'))
  } catch {
    message(text('직접 복사해 주세요: ', 'Copy this link: ') + link.href)
  }
})

function translate() {
  document.documentElement.lang = lang
  for (const [el, english] of labels) el.textContent = text(el.dataset.ko, english)
  byId('rules').textContent = methodFor(lang) + '\n\n' + text(
    `브라우저가 GitHub에 사용자 이름을 보내 최근 푸시 순으로 개인 소유 공개 저장소를 계정당 최대 100개 조회해요. 포크와 아이디와 같은 이름의 저장소는 제외해요. 후자는 프로필용으로 간주하지만 README 유무는 확인하지 않아요. 비공개 작업과 조직 저장소 기여는 포함하지 않아요. 두 계정의 공통 주 언어는 협업 적합도 점수가 아니에요.

사용자 이름과 저장소 이름, 주 언어, 생성·푸시 시각으로 무늬를 그려요. PNG와 SVG는 지금 결과를 저장해요. 링크에는 사용자 이름만 담기며, 열 때 다시 분석해요.`,
    `Your browser sends each username to GitHub and checks up to 100 personally owned public repositories in order of latest push. We exclude forks and assume a repo named after the account is a profile, without checking its README. Private work and contributions to organization repos are not included. Shared primary languages do not measure compatibility.

The knot uses the username, repo names, primary languages, creation times and last pushes. PNG and SVG capture this moment. Shared links contain usernames and fetch fresh public data when opened.`)
}
locale.addEventListener('click', () => {
  lang = lang === 'ko' ? 'en' : 'ko'
  translate()
  show(current.data, current.now)
  message('')
})
const samples = [
  ['orbit-notes', 'TypeScript'], ['paper-trail', 'Rust'], ['rain-map', 'Python'],
  ['tiny-synth', 'JavaScript'], ['lamp', 'TypeScript'], ['parcel-kit', 'Rust'],
  ['halftone', 'TypeScript'], ['glider', 'Swift'], ['grain', 'Go'], ['mint', 'Python']
]
const demo = {login: 'orbit.demo', demo: true, scanned: samples.length, more: false,
  repos: samples.map(([name, language]) => ({name, language, created: '2024-01-01', pushed: '2024-06-01'}))}
const peer = {...demo, login: 'loom.demo', scanned: 3, repos: [demo.repos[1], demo.repos[2], demo.repos[5]]}

function setPair(on) {
  pair.setAttribute('aria-pressed', String(on))
  partner.disabled = byId('partner-field').hidden = !on
  if (!current || current.profiles[0].demo) show(on ? [demo, peer] : [demo])
}
pair.addEventListener('click', () => {
  setPair(partner.disabled)
  message('')
  if (partner.disabled && current.data.length === 2) {
    show(current.data.slice(0, 1), current.now)
    if (location.hash.startsWith('#user=')) history.replaceState(null, '', shareHash(current.profiles))
  }
  if (!partner.disabled && !current.profiles[0].demo) {
    message(text('두 번째 계정을 입력하고 카드 만들기를 눌러 비교하세요.', 'Enter a second account and select Make card to compare.'))
  }
  if (!partner.disabled && username.value) partner.focus()
})

function openShared() {
  if (!location.hash.startsWith('#user=')) return
  const params = new URLSearchParams(location.hash.slice(1))
  setPair(params.has('with'))
  username.value = params.get('user')
  partner.value = params.get('with') ?? ''
  lookup()
}
translate()
setPair(false)
window.addEventListener('hashchange', openShared)
openShared()
