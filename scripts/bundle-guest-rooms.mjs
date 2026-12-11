// Bundles an Edge Function (guest-rooms by default, or the name given, e.g. `online`) into one file for the Supabase dashboard editor
// (for deploying without the CLI). npm packages stay as npm: imports, using the versions in deno.json.
// `--minify` gives a single line, which survives editors that auto-indent typed or pasted text.
import { readFileSync, writeFileSync, mkdirSync } from 'node:fs'
import { build } from 'rolldown'

const name = process.argv.slice(2).find((a) => !a.startsWith('--')) ?? 'guest-rooms'
const imports = JSON.parse(readFileSync(`supabase/functions/${name}/deno.json`, 'utf8')).imports
const out = `node_modules/.tmp/${name}.bundle.ts`

const result = await build({
  input: `supabase/functions/${name}/index.ts`,
  external: Object.keys(imports),
  write: false,
  output: { format: 'esm', minify: process.argv.includes('--minify') },
})
let code = result.output[0].code
for (const [name, spec] of Object.entries(imports)) code = code.replace(new RegExp(`from\\s*"${name}"`, 'g'), `from"${spec}"`)
mkdirSync('node_modules/.tmp', { recursive: true })
// In minified output the only newlines left are inside SQL template strings, where any whitespace will do.
if (process.argv.includes('--minify')) code = code.trim().replace(/\n\s*/g, ' ')
writeFileSync(out, code.trim())
console.log(`${out}: ${code.length} characters`)
