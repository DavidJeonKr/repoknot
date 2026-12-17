import { sharedLanguages } from './pair.mjs'

const escapeXML = value => String(value).replace(/[^\t\n\r\u0020-\ud7ff\ue000-\ufffd\u{10000}-\u{10ffff}]/gu, '�').replace(/[&<>"']/g, c => ({
  '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&apos;'
})[c])

function weave({fingerprint, count, languages}, xCenter, yCenter, scale) {
  const languageCount = languages.length
  const phase = (fingerprint & 255) * Math.PI / 128
  const tilt = ((fingerprint >>> 8) % 60) - 30
  const lobes = 2 + ((fingerprint >>> 16) % 3)
  const hue = 176 + (fingerprint >>> 24) % 38
  const rings = 154 + count % 38
  const layers = []
  for (let i = 0; i < rings; i++) {
    const t = 2 * Math.PI * i / rings
    const twist = t * lobes + phase
    const r = 168 + 24 * Math.cos(twist)
    const x = r * Math.cos(t)
    const y = r * Math.sin(t) * .89
    const depth = Math.sin(twist) * .6 - Math.sin(t) * .4
    const rx = 92 + 29 * Math.sin(twist + 1)
    const ry = 132 + 24 * Math.cos(3 * t + languageCount)
    const angle = t * 180 / Math.PI + 48 * Math.sin(twist) + 24
    const color = hue + 53 + 60 * Math.sin(t + phase) + depth * 16
    const light = 68 + 11 * Math.cos(twist)
    const line = `<ellipse transform="translate(${x.toFixed(1)} ${y.toFixed(1)}) rotate(${angle.toFixed(1)})" rx="${rx.toFixed(1)}" ry="${ry.toFixed(1)}" stroke="hsl(${Math.round(color)},100%,${Math.round(light)}%)"/>`
    layers.push({depth, line})
  }
  return `<g transform="translate(${xCenter} ${yCenter}) rotate(${tilt}) scale(${scale})" fill="#0e1438" fill-opacity=".043" stroke-width="1.85">${layers.sort((a,b) => a.depth - b.depth).map(layer => layer.line).join('')}</g>`
}

function fitted(value, size, width) {
  const lines = Array.isArray(value) ? value : [value]
  const units = Math.max(...lines.map(line => Array.from(line).reduce((sum, c) => sum + (/[MWmw@]|[^\x00-\x7f]/.test(c) ? 1 : /[A-Z]/.test(c) ? .8 : .61), 0)))
  return `font-size="${Math.min(size, width / units).toFixed(1)}"`
}

function print(label, paired, content) {
  return `<svg xmlns="http://www.w3.org/2000/svg" width="1200" height="760" viewBox="0 0 1200 760" role="img" aria-label="${escapeXML(label)}" font-family="Helvetica Neue, Helvetica, sans-serif" fill="#f6f9ff">
    <defs>
      <radialGradient id="sky" cx="${paired ? 50 : 75}%" cy="42%" r="75%">
        <stop stop-color="#233072"/><stop offset=".52" stop-color="#111b45"/><stop offset="1" stop-color="#080d24"/>
      </radialGradient>
      <pattern id="dots" width="27" height="27" patternUnits="userSpaceOnUse"><circle cx="2" cy="2" r="1.2" fill="#9cbcff" opacity=".21"/></pattern>
    </defs>
    <rect width="1200" height="760" fill="url(#sky)"/>
    <rect width="1200" height="760" fill="url(#dots)"/>
    <g fill="none" stroke="#87eeff" stroke-width="4" transform="translate(62 ${paired ? 28 : 56}) rotate(-32 22 22)">
      <ellipse cx="13" cy="22" rx="10" ry="22"/><ellipse cx="23" cy="22" rx="10" ry="22"/><ellipse cx="33" cy="22" rx="10" ry="22"/>
    </g>
    <text x="126" y="${paired ? 62 : 90}" font-size="34" font-weight="700" letter-spacing="-1">RepoKnot<tspan dx="12" font-size="22" font-weight="400" letter-spacing="0" fill="#becae9">by ZeroJ</tspan></text>
    <path d="M64 646H1136" stroke="#9bb4fa" stroke-opacity=".35" stroke-width="2"/>
    ${content}
  </svg>`
}

function handle(login, x, y, size) {
  const name = `@${login}`
  const lines = name.length > 22 ? [name.slice(0, 20), name.slice(20)] : [name]
  return `<text ${fitted(lines, lines.length === 1 ? size : 31, 505)} fill="#97ebff">${lines.map((line, i) => `<tspan x="${x}" y="${y - (lines.length - i - 1) * 35}">${escapeXML(line)}</tspan>`).join('')}</text>`
}

function portrait(profile, x) {
  const {login, type, count} = profile
  return `${weave(profile, x, 254, .55)}
    <g text-anchor="middle">
      ${handle(login, x, 495, 38)}
      <text x="${x}" y="562" ${fitted(type, 66, 515)} font-weight="700" letter-spacing="-2">${escapeXML(type)}</text>
      <text x="${x}" y="610" font-size="30" fill="#becae9">${escapeXML(count)} ${count === 1 ? 'repo' : 'repos'} sampled</text>
    </g>`
}

function pairedPrint(first, second) {
  const shared = sharedLanguages(first, second) ?? ['Not enough data']
  const describe = p => `@${p.login}, ${p.type}, ${p.count} repos sampled`
  const sample = first.demo || second.demo ? 'Sample  /  ' : ''
  const label = `${sample}${describe(first)}; ${describe(second)}. Shared primary languages: ${shared.join(', ') || 'None'}`
  let shown = Math.min(shared.length, 4)
  while (shown > 1 && shared.slice(0, shown).join(' / ').length > 33) shown--
  const languages = (shared.slice(0, shown).join(' / ') || 'None') + (shown < shared.length ? `  +${shared.length - shown}` : '')
  return print(label, true, `
    <text x="1136" y="62" text-anchor="end" font-size="26" fill="#becae9">${sample}${escapeXML(first.date)}</text>
    <path d="M600 100V600" stroke="#9bb4fa" stroke-opacity=".35" stroke-width="2"/>
    ${portrait(first, 304)}
    ${portrait(second, 896)}
    <text x="64" y="713" font-size="28" fill="#becae9">Shared primary languages</text>
    <text x="1136" y="713" text-anchor="end" ${fitted(languages, 36, 700)} font-weight="600" fill="#97ebff">${escapeXML(languages)}</text>`)
}

export function cardSVG(profile, partner = null) {
  if (partner) return pairedPrint(profile, partner)
  const {login, type, count, languages, date, demo} = profile
  const top = languages.slice(0, 2).map(item => item.name)
  const language = top.join(' / ').length > 21 ? top[0] : top.join(' / ') || '—'
  const label = `${demo ? 'Sample, ' : ''}@${login}, ${type}, ${count} repos sampled, top languages: ${language}`
  return print(label, false, `
    ${weave(profile, 871, 338, .93)}
    ${handle(login, 62, 256, 44)}
    <text x="57" y="368" ${fitted(type, 106, 565)} font-weight="700" letter-spacing="-3">${escapeXML(type)}</text>
    <g font-size="27" fill="#b7c3e3">
      <text x="64" y="500">Repos sampled</text><text x="292" y="500">Top languages</text>
    </g>
    <g font-weight="600">
      <text x="63" y="562" font-size="50">${escapeXML(count)}</text>
      <text x="292" y="559" ${fitted(language, 38, 340)}>${escapeXML(language)}</text>
    </g>
    <text x="64" y="713" font-size="26" fill="#becae9">${demo ? 'Sample  /  ' : ''}${escapeXML(date)}</text>
    <text x="1136" y="713" text-anchor="end" font-size="30" fill="#becae9">Public GitHub repositories</text>`)
}
