import {build} from 'esbuild'
import {readFile} from 'node:fs/promises'
import {join} from 'node:path'

const license=await readFile('node_modules/undici/LICENSE','utf8')
await build({entryPoints:['lib/agents.js'],outfile:join(process.argv[2],'lib','agents.js'),
  bundle:true,platform:'node',target:'node24',format:'esm',minify:true,
  banner:{js:'/*!\n'+license+'\n*/\nimport {createRequire} from "node:module";const require=createRequire(import.meta.url);'}})
