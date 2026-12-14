#!/usr/bin/env node
// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HEAD every Pomnia GitHub Releases *download* URL in the site and fail on 404.
 *
 *   node scripts/check-links.mjs
 *
 * Covers HTML, Markdown, llms.txt, and the Cloudflare `_redirects` map.
 * A URL under /releases/latest (the release page, no /download/) is not a file
 * and is not fetched. Tag URLs in `_redirects` are.
 */
import { readFileSync, readdirSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = join(dirname(fileURLToPath(import.meta.url)), '..')
const urlRe = /https:\/\/github\.com\/lobrzut\/pomnia\/releases\/(?:latest\/)?download\/[^\s"'<>`)]+/g

function files(rel, out = []) {
  for (const name of readdirSync(join(root, rel || '.'), { withFileTypes: true })) {
    if (name.name.startsWith('.') || name.name === 'node_modules' || name.name === 'scripts') continue
    const child = rel ? `${rel}/${name.name}` : name.name
    if (name.isDirectory()) files(child, out)
    else if (/\.(html|md|txt)$/.test(name.name) || name.name === '_redirects') out.push(child)
  }
  return out
}

const found = new Map()
for (const rel of files('')) {
  const text = readFileSync(join(root, rel), 'utf8')
  for (const m of text.matchAll(urlRe)) {
    const url = m[0].replace(/[.,;]+$/, '')
    if (!found.has(url)) found.set(url, [])
    found.get(url).push(rel)
  }
}

if (!found.size) {
  console.error('no GitHub release download URLs found (expected them in _redirects)')
  process.exit(1)
}

let failed = 0
for (const [url, where] of [...found.entries()].sort(([a], [b]) => a.localeCompare(b))) {
  let status = 0
  try {
    const res = await fetch(url, { method: 'HEAD', redirect: 'follow' })
    status = res.status
  } catch (err) {
    console.error(`ERR  ${url}\n     ${where.join(', ')}\n     ${err.message}`)
    failed++
    continue
  }
  const mark = status === 200 ? 'ok ' : 'BAD'
  console.log(`${mark} ${status}  ${url}\n     ${where.join(', ')}`)
  if (status === 404 || status >= 400) failed++
}

console.log(`\n${found.size} download URL(s), ${failed} failure(s)`)
if (failed) process.exit(1)
