import { defineConfig } from 'vite'
import { readFileSync } from 'node:fs'

export default defineConfig({
  build: { license:{fileName:'licenses/dependencies.md'} },
  plugins:[{
    name:'distribute-font-licenses',
    generateBundle(){
      for(const name of ['barlow','barlow-condensed']) this.emitFile({
        type:'asset',fileName:`licenses/${name}.txt`,
        source:readFileSync(`node_modules/@fontsource/${name}/LICENSE`,'utf8'),
      })
    },
  }],
})