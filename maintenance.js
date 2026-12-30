import {resolve} from 'node:path'
import {existsSync} from 'node:fs'
import {purge} from './lib/location.js'
import {prepare} from './lib/tools.js'

if(process.argv[2]==='--purge-confirmed') {
  if(existsSync('.data'))await purge(resolve('.data'))
} else if(process.argv[2]==='--prepare')await prepare()
else throw Error('Use the F2W installer or uninstaller')
