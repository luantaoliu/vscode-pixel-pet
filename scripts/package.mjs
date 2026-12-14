import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'
const { repository } = JSON.parse(readFileSync('package.json', 'utf8'))
const links = repository ? ['--githubBranch', process.env.GITHUB_SHA || 'main']
  : ['--allow-missing-repository', '--no-rewrite-relative-links']
const target = process.platform + '-' + process.arch
execFileSync(process.execPath, [
  'node_modules/@vscode/vsce/vsce', 'package', '--no-dependencies',
  ...links, '--target', target
], { stdio: 'inherit' })
