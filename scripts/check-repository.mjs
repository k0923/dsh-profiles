#!/usr/bin/env bun

/**
 * Reject user-level DSH state, credentials, and common secret formats before
 * they enter the repository. This scans the Git index so the same check works
 * in a pre-commit hook and in CI without printing any matched values.
 */

import { execFileSync } from 'node:child_process'
import { basename } from 'node:path'

const root = execFileSync('git', ['rev-parse', '--show-toplevel'], { encoding: 'utf8' }).trim()
const records = execFileSync('git', ['ls-files', '-s', '-z'], {
  cwd: root,
  encoding: 'utf8',
  maxBuffer: 64 * 1024 * 1024,
}).split('\0').filter(Boolean)

const entries = records.map(record => {
  const separator = record.indexOf('\t')
  const [mode, oid, stage] = record.slice(0, separator).split(' ')
  return { mode, oid, stage, path: record.slice(separator + 1) }
})

const allowedEnvExamples = new Set(['.env.example', '.env.sample', '.env.template'])
const configName = /^(?:cordis(?:\.patch)?\.ya?ml|models(?:\.patch)?\.(?:json|ya?ml)|state\.json|registry\.json)$/
const pathRules = [
  {
    label: 'DSH user state or generated profile directory',
    matches: path => /^(?:\.dsh(?:-home|-profiles)?|profiles|storages|sessions|attachments|\.plugin-manager)(?:\/|$)/.test(path),
  },
  {
    label: 'legacy local plugin link or directory',
    matches: path => /^artifacts(?:\/|$)/.test(path),
  },
  {
    label: 'user-level DSH configuration or state file',
    matches: path => {
      const name = basename(path)
      const isPluginManifest = /^(?:packages\/[^/]+\/)?cordis\.patch\.yml$/.test(path)
      return !isPluginManifest && configName.test(name)
    },
  },
  {
    label: 'credential file',
    matches: path => {
      const name = basename(path)
      return /^\.credentials(?:\.|$)/.test(name) || /^credentials\.(?:json|ya?ml)$/i.test(name)
    },
  },
  {
    label: 'environment secret file',
    matches: path => {
      const name = basename(path)
      return /^\.env(?:\.|$)/.test(name) && !allowedEnvExamples.has(name)
    },
  },
  {
    label: 'private key file',
    matches: path => /(?:\.pem|\.key|\.p12|\.pfx)$/i.test(path) || /^(?:id_rsa|id_ed25519)$/.test(basename(path)),
  },
]

const contentRules = [
  {
    label: 'API key-like token',
    pattern: /\b(?:sk|pk)-(?:live-|proj-|ant-)?[A-Za-z0-9_-]{24,}\b/g,
  },
  {
    label: 'GitHub token',
    pattern: /\b(?:gh[pousr]_[A-Za-z0-9]{30,}|github_pat_[A-Za-z0-9_]{30,})\b/g,
  },
  {
    label: 'AWS access key',
    pattern: /\b(?:AKIA|ASIA)[A-Z0-9]{16}\b/g,
  },
  {
    label: 'private key block',
    pattern: /-----BEGIN (?:[A-Z0-9 ]+ )?PRIVATE KEY-----/g,
  },
  {
    label: 'literal credential assignment',
    pattern: /(?:api[_-]?key|access[_-]?token|auth[_-]?token|client[_-]?secret|secret[_-]?key|password)\s*[:=]\s*["']?(?!(?:\$\{|<|process\.env|os\.environ|your[_-]|example|placeholder|redacted|changeme))[A-Za-z0-9_./+=-]{24,}/gi,
  },
  {
    label: 'literal bearer token',
    pattern: /Authorization["']?\s*[:=]\s*["']?Bearer\s+[A-Za-z0-9._~+/=-]{24,}/gi,
  },
]

const issues = []
const report = (entry, label, line) => issues.push({ path: entry.path, label, line })

for (const entry of entries) {
  for (const rule of pathRules) {
    if (rule.matches(entry.path)) report(entry, rule.label)
  }

  if (entry.mode === '160000') continue
  if (entry.mode === '120000') {
    report(entry, 'tracked symbolic link requires review')
    continue
  }
  if (!entry.mode.startsWith('100')) {
    report(entry, `unrecognized tracked entry mode ${entry.mode}`)
    continue
  }

  const content = execFileSync('git', ['cat-file', 'blob', entry.oid], {
    cwd: root,
    maxBuffer: 128 * 1024 * 1024,
  })
  if (content.includes(0)) continue

  const text = content.toString('utf8')
  for (const rule of contentRules) {
    for (const match of text.matchAll(rule.pattern)) {
      report(entry, rule.label, text.slice(0, match.index).split('\n').length)
    }
  }
}

if (issues.length > 0) {
  console.error('Repository privacy check failed:')
  for (const issue of issues) {
    const location = issue.line ? `${issue.path}:${issue.line}` : issue.path
    console.error(`- ${location}: ${issue.label}`)
  }
  console.error('Remove the tracked user data or secret before committing; rotate any exposed credential.')
  process.exit(1)
}

console.log(`Repository privacy check passed (${entries.length} tracked files).`)
