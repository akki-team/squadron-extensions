import { execFileSync } from 'node:child_process'
import { readFileSync } from 'node:fs'

export const KEPT = 10

export const categories = JSON.parse(readFileSync(new URL('../categories.json', import.meta.url), 'utf8'))
if (!Array.isArray(categories) || !categories.length) throw new Error('categories.json must be a non-empty array')
for (const [i, c] of categories.entries()) {
  if (!/^[a-z0-9][a-z0-9-]*$/.test(c?.id ?? '')) throw new Error(`categories.json: the id of entry ${i} takes lowercase letters, digits and dashes`)
  if (categories.findIndex((o) => o.id === c.id) !== i) throw new Error(`categories.json: ${c.id} is listed twice`)
  if (typeof c.name?.en !== 'string' || !c.name.en.trim()) throw new Error(`categories.json: ${c.id} needs a name with en`)
}

export const categoryOf = (manifest) => {
  if (manifest.category !== undefined) return manifest.category
  const c = manifest.contributes ?? {}
  return c.theme || c.overlay ? 'theme' : c.forge ? 'forge' : 'tools'
}

export const newer = (a, b) => {
  const [x, y] = [a, b].map((v) => v.split('.').map(Number))
  for (let i = 0; i < 3; i++) if (x[i] !== y[i]) return x[i] > y[i]
  return false
}

export const logoOf = (path, manifest) => {
  const file = manifest.logo
  if (typeof file !== 'string' || !file.endsWith('.svg') || file.startsWith('/') || file.split(/[\\/]/).some((p) => !p || p.startsWith('.'))) return undefined
  try {
    const svg = execFileSync('tar', ['--extract', '--gzip', '--to-stdout', '--file', path, file], { maxBuffer: 1 << 20 })
    return svg.length <= 65536 && svg.toString('utf8').includes('<svg') ? `data:image/svg+xml;base64,${svg.toString('base64')}` : undefined
  } catch {
    return undefined
  }
}

const RELEASE = ['version', 'commit', 'archive', 'sha256', 'squadron', 'permissions', 'forge', 'changelog']
export const releaseOf = (e) => Object.fromEntries(RELEASE.filter((k) => e[k] !== undefined).map((k) => [k, e[k]]))

export const buildRelease = ({ version, commit, archive, sha256, manifest, changelog }) =>
  releaseOf({
    version,
    commit,
    archive,
    sha256,
    squadron: manifest.squadron,
    permissions: manifest.permissions ?? {},
    forge: Array.isArray(manifest.contributes?.forge?.remotes) ? { remotes: manifest.contributes.forge.remotes } : undefined,
    changelog,
  })

export const entryOf = ({ id, name, description, logo, category, repository, versions }) => ({ id, name, description, logo, category, repository, ...versions[0], versions })
