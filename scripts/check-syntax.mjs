#!/usr/bin/env bun

/**
 * Parse every JavaScript source file with Bun so syntax errors fail CI
 * without requiring a Node.js installation.
 */

import { readdir, readFile } from 'node:fs/promises'
import { join, relative } from 'node:path'
import { fileURLToPath } from 'node:url'

const root = fileURLToPath(new URL('..', import.meta.url))
const ignoredDirectories = new Set(['.git', '.cache', 'coverage', 'dist', 'node_modules', 'out'])
const files = []

async function collect(directory) {
  for (const entry of await readdir(directory, { withFileTypes: true })) {
    const path = join(directory, entry.name)
    if (entry.isDirectory()) {
      if (!ignoredDirectories.has(entry.name)) await collect(path)
    } else if (entry.isFile() && /\.(?:js|mjs)$/u.test(entry.name)) {
      files.push(path)
    }
  }
}

await collect(root)

const transpiler = new Bun.Transpiler({ loader: 'js' })
let failed = false

for (const file of files) {
  try {
    transpiler.transformSync(await readFile(file, 'utf8'))
  } catch (error) {
    failed = true
    const message = error instanceof Error ? error.message : String(error)
    console.error(`${relative(root, file)}: ${message}`)
  }
}

if (failed) process.exit(1)

console.log(`JavaScript syntax check passed (${files.length} files).`)
