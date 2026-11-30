// Construye una copia de prueba con stock agotado (Magnolia y Pavlova · Nutella) en .fixture/dist.
// No toca src/data/catalog.config.json: copia el proyecto a .fixture/ y modifica solo esa copia.
import { cpSync, mkdirSync, readFileSync, rmSync, symlinkSync, writeFileSync, existsSync } from 'node:fs'
import { execSync } from 'node:child_process'
import { resolve } from 'node:path'

const root = resolve(import.meta.dirname, '..')
const dir = resolve(root, '.fixture')
rmSync(dir, { recursive: true, force: true })
mkdirSync(dir)
for (const f of ['index.html', 'vite.config.ts', 'tsconfig.json', 'package.json', 'src', 'public']) cpSync(resolve(root, f), resolve(dir, f), { recursive: true })
if (!existsSync(resolve(dir, 'node_modules'))) symlinkSync(resolve(root, 'node_modules'), resolve(dir, 'node_modules'))
const cfgPath = resolve(dir, 'src/data/catalog.config.json')
const cfg = JSON.parse(readFileSync(cfgPath, 'utf8'))
for (const p of cfg.products) {
  if (p.id === 'magnolia') p.availability = 'out_of_stock'
  if (p.id === 'pavlova') for (const v of p.variants) if (v.id === 'nutella') v.availability = 'out_of_stock'
}
writeFileSync(cfgPath, JSON.stringify(cfg, null, 2))
execSync('npx vite build --outDir dist --logLevel error', { cwd: dir, stdio: 'inherit' })
console.log('Fixture listo en .fixture/dist (sirve con: npx vite preview --outDir .fixture/dist --port 4174)')
