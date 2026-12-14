#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Audit the docs for drift between the Polish and English halves.
 *
 * Every page carries both languages inline, paired by `data-lang`. Nothing
 * checks that the two halves say the same thing, so an edit to one side lands
 * and the other quietly keeps the old claim — which is how "macOS installer —
 * not shipping yet" survived in Polish after the English was corrected.
 *
 * Facts survive translation and are therefore checkable without reading:
 * paths, ports, commands, filenames, URLs and numbers should appear on both
 * sides of a pair. Prose should not — this deliberately says nothing about
 * wording, only about the load-bearing tokens inside it.
 *
 *   node scripts/check-docs.mjs            # report
 *   node scripts/check-docs.mjs --strict   # exit 1 when anything mismatches
 */
import { existsSync, readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const strict = process.argv.includes('--strict')

const stripTags = (h) => h.replace(/<[^>]*>/g, ' ')
const decode = (t) =>
  t
    .replace(/&amp;/g, '&')
    .replace(/&lt;/g, '<')
    .replace(/&gt;/g, '>')
    .replace(/&quot;/g, '"')
    .replace(/&nbsp;/g, ' ')
    .replace(/&mdash;/g, '—')
    .replace(/&rarr;/g, '→')

/** Tokens that must survive translation. Wording must not be compared. */
function facts(html) {
  const out = { code: [], links: [], nums: [] }
  for (const m of html.matchAll(/<code>([\s\S]*?)<\/code>/g)) {
    out.code.push(decode(stripTags(m[1])).replace(/\s+/g, ' ').trim())
  }
  for (const m of html.matchAll(/href="([^"]+)"/g)) {
    // In-page anchors and mailto differ legitimately between halves.
    if (!m[1].startsWith('#') && !m[1].startsWith('mailto:')) out.links.push(m[1])
  }
  // Versions, ports and quantities. Bare years and list ordinals are noise.
  // The comma belongs in the class because Polish writes decimals with one.
  // Without it `0,25` split into a discarded `0` and a bare `25`, and the pair
  // reported drift against an English `0.25` saying the same thing. Normalising
  // the separator compares the number rather than its typography.
  for (const m of decode(stripTags(html)).matchAll(/\b\d[\d.,_:-]{1,}\b/g)) {
    const v = m[0].replace(/,/g, '.')
    if (/^20\d\d$/.test(v)) continue
    out.nums.push(v)
  }
  return out
}

const bag = (arr) => {
  const m = new Map()
  for (const v of arr) m.set(v, (m.get(v) ?? 0) + 1)
  return m
}

/** Items in `a` that `b` does not carry as often. */
function missing(a, b) {
  const B = bag(b)
  const out = []
  for (const [v, n] of bag(a)) {
    const have = B.get(v) ?? 0
    if (have < n) out.push(v)
  }
  return out
}

/**
 * Pair the halves by document order.
 *
 * Blocks alternate en, pl, en, pl … so index i of one list answers index i of
 * the other. A length mismatch is itself a finding: one language has a block
 * the other does not.
 */
function blocks(html, lang) {
  const out = []
  const re = new RegExp(`<(\\w+)([^>]*\\sdata-lang="${lang}"[^>]*)>`, 'g')
  let m
  while ((m = re.exec(html))) {
    const tag = m[1]
    const start = m.index
    // Walk nested same-tag opens so the slice ends on the matching close.
    let depth = 1
    let i = re.lastIndex
    const open = new RegExp(`<${tag}[\\s>]`, 'g')
    const close = new RegExp(`</${tag}>`, 'g')
    while (depth > 0 && i < html.length) {
      open.lastIndex = i
      close.lastIndex = i
      const o = open.exec(html)
      const cl = close.exec(html)
      if (!cl) break
      if (o && o.index < cl.index) {
        depth++
        i = o.index + 1
      } else {
        depth--
        i = cl.index + cl[0].length
      }
    }
    out.push(html.slice(start, i))
  }
  return out
}

const dir = join(root, 'docs')
const files = [
  ...readdirSync(dir).filter((f) => f.endsWith('.html')).sort().map((f) => join('docs', f)),
  'download.html',
  'changelog.html',
]
let findings = 0

for (const file of files) {
  const html = readFileSync(join(root, file), 'utf8')
  const en = blocks(html, 'en')
  const pl = blocks(html, 'pl')
  const lines = []

  if (en.length !== pl.length) {
    lines.push(`  block count: en=${en.length} pl=${pl.length}  (one language has a block the other lacks)`)
  }

  const n = Math.min(en.length, pl.length)
  for (let i = 0; i < n; i++) {
    const a = facts(en[i])
    const b = facts(pl[i])
    const report = (label, x, y) => {
      const onlyEn = missing(x, y)
      const onlyPl = missing(y, x)
      if (onlyEn.length) lines.push(`  [${i}] ${label} only in EN: ${onlyEn.slice(0, 6).join(' · ')}`)
      if (onlyPl.length) lines.push(`  [${i}] ${label} only in PL: ${onlyPl.slice(0, 6).join(' · ')}`)
    }
    report('code', a.code, b.code)
    report('link', a.links, b.links)
    report('number', a.nums, b.nums)
  }

  if (lines.length) {
    console.log(`\n${file}`)
    for (const l of lines.slice(0, 14)) console.log(l)
    if (lines.length > 14) console.log(`  … ${lines.length - 14} more`)
    findings += lines.length
  }
}

console.log(`\n${findings ? `${findings} mismatch(es) across ${files.length} pages` : `no drift across ${files.length} pages`}`)

/**
 * Discovery: every indexable HTML page is listed in sitemap.xml and llms.txt,
 * docs titles say "Pomnia Docs", internal links resolve, and the versioned Mini
 * zip that 404s on the next release is gone.
 */
const sitemap = readFileSync(join(root, 'sitemap.xml'), 'utf8')
const llms = readFileSync(join(root, 'llms.txt'), 'utf8')
const htmlFiles = []
function walk(rel) {
  const abs = join(root, rel)
  for (const name of readdirSync(abs, { withFileTypes: true })) {
    if (name.name.startsWith('.')) continue
    const child = rel ? `${rel}/${name.name}` : name.name
    if (name.isDirectory()) {
      if (name.name === 'assets' || name.name === 'img' || name.name === 'scripts') continue
      walk(child)
    } else if (name.name.endsWith('.html')) htmlFiles.push(child)
  }
}
walk('')

function pageUrl(rel) {
  if (rel === 'index.html') return 'https://pomnia.ai/'
  if (rel === 'docs/index.html') return 'https://pomnia.ai/docs/'
  return `https://pomnia.ai/${rel}`
}

let extra = 0
const note = (msg) => {
  console.log(msg)
  extra++
}

let redirects = new Set()
try {
  const rules = readFileSync(join(root, '_redirects'), 'utf8')
  redirects = new Set(
    rules
      .split('\n')
      .map((line) => line.trim())
      .filter((line) => line && !line.startsWith('#'))
      .map((line) => line.split(/\s+/)[0]),
  )
} catch {
  /* no download map */
}

for (const rel of htmlFiles) {
  const html = readFileSync(join(root, rel), 'utf8')
  const noindex = /noindex/i.test(html)
  const url = pageUrl(rel)
  if (!noindex) {
    if (!sitemap.includes(`<loc>${url}</loc>`)) note(`sitemap missing ${url}`)
    if (!llms.includes(url)) note(`llms.txt missing ${url}`)
  }
  if (rel.startsWith('docs/') && rel !== 'docs/start-here.html' && !html.includes('Pomnia Docs')) {
    note(`${rel} title does not say Pomnia Docs`)
  }
  if (rel !== 'docs/where-is-my-data.html' && /· where is my data|· gdzie są moje dane/.test(html)) {
    note(`${rel} still has the copied "where is my data" breadcrumb`)
  }
  if (!noindex && (html.includes('<header') || html.includes('class="top"'))) {
    const headerAt = html.includes('<header') ? html.indexOf('<header') : html.indexOf('class="top"')
    const h1At = html.search(/<h1[\s>]/)
    const footerAt = html.indexOf('<footer')
    if (!(headerAt >= 0 && h1At > headerAt && footerAt > h1At)) {
      note(`${rel} header, title, and footer are out of order`)
    }
    const shells = html.match(/<div class="docs-shell">/g)?.length ?? 0
    if (shells > 1) note(`${rel} has ${shells} docs-shell wrappers`)
    if (shells === 1 && footerAt > html.indexOf('<div class="docs-shell">')) {
      const slice = html.slice(html.indexOf('<div class="docs-shell">'), footerAt)
      const opens = slice.match(/<div\b/g)?.length ?? 0
      const closes = slice.match(/<\/div>/g)?.length ?? 0
      if (opens !== closes) note(`${rel} footer sits inside an unclosed wrapper (${opens} divs open, ${closes} closed)`)
    }
  }
  const hrefs = [...html.matchAll(/href="([^"]+)"/g)].map((m) => m[1])
  for (const href of hrefs) {
    if (/^(https?:|mailto:|#)/.test(href)) continue
    const [pathPart] = href.split('#')
    if (!pathPart) continue
    const base = rel.includes('/') ? rel.slice(0, rel.lastIndexOf('/')) : ''
    const resolved = pathPart.startsWith('/')
      ? pathPart.slice(1)
      : (base ? `${base}/${pathPart}` : pathPart)
    const norm = resolved.split('/').filter((p) => p && p !== '.').reduce((acc, p) => {
      if (p === '..') acc.pop()
      else acc.push(p)
      return acc
    }, [])
    const target = norm.length ? join(root, ...norm) : root
    const candidates = [target, join(target, 'index.html')]
    const redirectPath = '/' + norm.join('/')
    if (redirects.has(redirectPath)) continue
    if (!candidates.some((c) => existsSync(c))) note(`${rel} broken link ${href}`)
  }
}

for (const rel of [...htmlFiles, 'llms.txt', 'README.md', 'RELEASING.md', '_redirects']) {
  let text
  try {
    text = readFileSync(join(root, rel), 'utf8')
  } catch {
    continue
  }
  if (text.includes('/releases/latest/download/')) note(`${rel} still links /releases/latest/download/ (404 when the filename is not on Latest)`)
}

if (!readFileSync(join(root, 'install.sh'), 'utf8').includes('MIRROR-OF: lobrzut/pomnia packages/brain-core/deploy/bootstrap.sh@1cfae030036de4fcca4a5dd4b1380ec0b3da7e43')) {
  note('install.sh is missing the bootstrap mirror marker')
}

console.log(extra ? `\n${extra} discovery problem(s)` : '\ndiscovery checks passed')
findings += extra
if (strict && findings) process.exit(1)
