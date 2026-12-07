import { execFileSync } from 'node:child_process'
import { chmodSync, copyFileSync, existsSync, mkdirSync, readFileSync, rmSync, statSync, writeFileSync } from 'node:fs'
import { basename, join, resolve } from 'node:path'
import { PLATFORMS, categories, nativeOf, newer } from './catalog.mjs'
import { read } from './changelog.mjs'

const { ID: id, VERSION: version, COMMIT: commit, SOURCE: source, SUBDIR: subdir, KEEP_GOING: keepGoing, LATE: late = '' } = process.env
const RANGE = /^>=\d+\.\d+\.\d+( <\d+\.\d+\.\d+)?$/
mkdirSync('out', { recursive: true })

try {
  pack()
} catch (e) {
  if (!keepGoing) throw e
  console.error(e.message)
  writeFileSync(`out/${id}-${version}.rejected.json`, JSON.stringify({ id, version, commit, error: e.message.slice(0, 2000) }))
}

function pack() {
  const dir = resolve(source, subdir)
  if (!dir.startsWith(resolve(source))) throw new Error('path leaves the repository')

  const manifest = JSON.parse(readFileSync(join(dir, 'extension.json'), 'utf8'))
  if (manifest.id !== id) throw new Error(`extension.json says id ${manifest.id}, the registry says ${id}`)
  if (manifest.version !== version) throw new Error(`extension.json says version ${manifest.version}, the tag says ${version}`)
  if (manifest.squadron !== undefined && !RANGE.test(manifest.squadron)) throw new Error(`squadron must look like ">=0.45.0" or ">=0.45.0 <0.50.0", not ${JSON.stringify(manifest.squadron)}`)
  if (manifest.category !== undefined && !categories.some((c) => c.id === manifest.category)) throw new Error(`category must be one of ${categories.map((c) => c.id).join(', ')}, not ${JSON.stringify(manifest.category)}`)
  const exec = manifest.permissions?.exec
  const min = /^>=(\S+)/.exec(manifest.squadron ?? '')?.[1]
  if (Array.isArray(exec) && exec.some((e) => typeof e === 'object' && e !== null) && (!min || newer('0.64.0', min))) throw new Error(`permissions.exec has an object entry, which Squadron reads since 0.64.0: declare "squadron": ">=0.64.0"`)
  const native = nativeOf(manifest)
  if (native && (!min || newer('0.80.0', min))) throw new Error(`native programs need Squadron 0.80.0, which gives host::platform() and keeps them executable: declare "squadron": ">=0.80.0"`)

  const { changelog, problems } = read(dir, version)
  if (problems.length) throw new Error(problems.join('\n'))

  if (existsSync(join(dir, 'Cargo.toml'))) execFileSync('cargo', ['build', '--release', '--locked', '--target', 'wasm32-wasip2'], { cwd: dir, stdio: 'inherit' })

  const rust = /^(src\/|Cargo\.(toml|lock)$|build\.rs$|\.gitignore$|\.cargo\/)/
  const files = execFileSync('git', ['ls-files', '-z', '.'], { cwd: dir, encoding: 'utf8' })
    .split('\0')
    .filter((f) => f && !rust.test(f) && !(native && f.startsWith(`${native.crate}/`) && rust.test(f.slice(native.crate.length + 1))))
  if (manifest.wasm) {
    if (!existsSync(join(dir, manifest.wasm))) throw new Error(`${manifest.wasm} was not built`)
    files.push(manifest.wasm)
  }
  const missing = []
  if (native) {
    const committed = files.filter((f) => f.startsWith(`bin/${native.bin}-`))
    if (committed.length) throw new Error(`${committed.join(', ')}: the registry builds the native program itself, remove it from the repository`)
    mkdirSync(join(dir, 'bin'), { recursive: true })
    for (const [i, f] of native.files.entries()) {
      const built = resolve('native', basename(f))
      if (!existsSync(built) && late.split(',').includes(PLATFORMS[i])) {
        missing.push(PLATFORMS[i])
        continue
      }
      if (!existsSync(built)) throw new Error(`${f} was not built, see the native jobs of the run`)
      copyFileSync(built, join(dir, f))
      chmodSync(join(dir, f), 0o755)
      files.push(f)
    }
  }
  for (const program of (Array.isArray(exec) ? exec : []).map((e) => (typeof e === 'string' ? e : e?.program))) {
    const f = typeof program === 'string' && program.startsWith('./') && program.slice(2)
    if (f && !native?.files.includes(f) && files.includes(f) && readFileSync(join(dir, f)).subarray(0, 2).toString() !== '#!') throw new Error(`permissions.exec lists ${program}, a committed binary: the registry ships only scripts and the programs it builds from "native"`)
  }
  if (files.length > 2000) throw new Error(`the archive would hold ${files.length} files, 2,000 at most`)
  const unpacked = files.reduce((total, f) => total + statSync(join(dir, f)).size, 0)
  if (unpacked > 200 << 20) throw new Error(`the archive would unpack to ${Math.ceil(unpacked / (1 << 20))} MB, 200 MB at most`)

  writeFileSync(`out/${id}-${version}.meta.json`, JSON.stringify({ commit, changelog, ...(missing.length && { missing }) }))
  writeFileSync('out/files', files.join('\n'))
  const archive = resolve('out', `${id}-${version}.tar.gz`)
  execFileSync('tar', ['--create', '--gzip', '--file', archive, '--owner=0', '--group=0', '--numeric-owner', '--no-recursion', '--directory', dir, '--files-from', resolve('out/files')], { stdio: 'inherit' })
  const size = statSync(archive).size
  if (size > 50 << 20) {
    rmSync(archive)
    throw new Error(`the archive weighs ${Math.ceil(size / (1 << 20))} MB, 50 MB at most`)
  }
  console.log(files.join('\n'))
}
