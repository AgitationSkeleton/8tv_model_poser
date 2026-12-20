import { createHash } from 'node:crypto'
import { readFileSync, readdirSync, lstatSync } from 'node:fs'
import assert from 'node:assert/strict'
const manifest = readFileSync('assets.sha256', 'utf8').trim().split(/\r?\n/)
function inventory(root, prefix = '') {
  return readdirSync(root + '/' + prefix).flatMap(name => {
    const path = prefix + name
    const file = root + '/' + path
    const stat = lstatSync(file)
    if (stat.isDirectory()) return inventory(root, path + '/')
    assert(stat.isFile(), path)
    return [createHash('sha256').update(readFileSync(file)).digest('hex') + '  ' + path]
  })
}
for (const root of ['public/library', 'docs/library']) {
  assert.deepEqual(inventory(root).sort(), manifest.slice().sort(), root)
}
console.log('Verified', manifest.length, 'library files in source and Pages output')

