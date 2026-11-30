import { promises as fs } from 'node:fs';
import { join, extname } from 'node:path';
import { build } from 'esbuild';

const types = {'.html':'text/html; charset=utf-8','.css':'text/css; charset=utf-8',
  '.js':'text/javascript; charset=utf-8','.svg':'image/svg+xml','.webp':'image/webp','.png':'image/png'};
const assets = {};
async function collect(path,route) {
  for (const entry of await fs.readdir(path,{withFileTypes:true})) {
    const source=join(path,entry.name);
    const url=route + '/' + entry.name;
    if (entry.isDirectory()) {
      await collect(source,url);
      continue;
    }
    const type=types[extname(entry.name)];
    if (!type) throw new Error('Unrecognized asset ' + source);
    assets[url]=[type,(await fs.readFile(source)).toString('base64')];
  }
}
await collect('public','');
await fs.mkdir('dist/server',{recursive:true});
await fs.mkdir('dist/.openai',{recursive:true});
try { await fs.copyFile('.openai/hosting.json','dist/.openai/hosting.json'); }
catch (error) { if (error.code !== 'ENOENT') throw error; }
await build({
  entryPoints:['server/worker.js'], outfile:'dist/server/index.js',
  platform:'browser', format:'esm', bundle:true, target:'es2022', minify:true,
  plugins:[{name:'auction-assets',setup(builder) {
    builder.onResolve({filter:/assets\.generated\.js$/},() => ({path:'auction-assets',namespace:'auction-assets'}));
    builder.onLoad({filter:/.*/,namespace:'auction-assets'},() => ({contents:'export default ' + JSON.stringify(assets),loader:'js'}));
  }}]
});
