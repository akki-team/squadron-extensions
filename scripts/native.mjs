import { execFileSync } from 'node:child_process'
import { copyFileSync, mkdirSync, mkdtempSync, readFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join, resolve } from 'node:path'
import { nativeOf } from './catalog.mjs'

const TARGETS = {
  'linux-x64': [['x86_64-unknown-linux-musl', 'linux-x64']],
  'linux-arm64': [['aarch64-unknown-linux-musl', 'linux-arm64']],
  'darwin-arm64': [['aarch64-apple-darwin', 'macos-arm64'], ['x86_64-apple-darwin', 'macos-x64']],
  'win32-x64': [['x86_64-pc-windows-msvc', 'windows-x64'], ['aarch64-pc-windows-msvc', 'windows-arm64']],
}

const { SOURCE: source, SUBDIR: subdir } = process.env
const dir = resolve(source, subdir)
if (!dir.startsWith(resolve(source))) throw new Error('path leaves the repository')
const native = nativeOf(JSON.parse(readFileSync(join(dir, 'extension.json'), 'utf8')))
if (!native) {
  console.log('extension.json has no native program')
  process.exit(0)
}
const targets = TARGETS[`${process.platform}-${process.arch}`]
if (!targets) throw new Error(`no native target for ${process.platform}-${process.arch}`)

const crate = join(dir, native.crate)
const targetDir = mkdtempSync(join(tmpdir(), 'native-'))
mkdirSync('native', { recursive: true })
for (const [target, platform] of targets) {
  const exe = target.includes('windows') ? '.exe' : ''
  const env = { ...process.env, ...(exe && { [`CARGO_TARGET_${target.toUpperCase().replaceAll('-', '_')}_RUSTFLAGS`]: '-C target-feature=+crt-static' }) }
  execFileSync('rustup', ['target', 'add', target], { cwd: crate, stdio: 'inherit' })
  execFileSync('cargo', ['build', '--release', '--locked', '--target', target, '--bin', native.bin, '--target-dir', targetDir], { cwd: crate, env, stdio: 'inherit' })
  const out = resolve('native', `${native.bin}-${platform}${exe}`)
  copyFileSync(join(targetDir, target, 'release', native.bin + exe), out)
  if (process.platform === 'darwin') {
    execFileSync('codesign', ['--force', '--sign', '-', out], { stdio: 'inherit' })
    execFileSync('codesign', ['--verify', '--strict', out], { stdio: 'inherit' })
  }
  console.log(out)
}
