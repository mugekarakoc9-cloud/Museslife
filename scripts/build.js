import { readdir, readFile, mkdir, writeFile } from 'node:fs/promises';
import { createHash } from 'node:crypto';
const assets={};
for(const file of (await readdir('public')).sort()) assets['/'+file]=await readFile('public/'+file,file.endsWith('.png')?'base64':'utf8');
const version=createHash('sha256').update(JSON.stringify(assets)).digest('hex').slice(0,14);
assets['/sw.js']=assets['/sw.js'].replaceAll('__BUILD__',version).replace('__ASSET_LIST__',JSON.stringify(Object.keys(assets).filter(x=>!['/sw.js','/index.html'].includes(x)).concat('/')));
await mkdir('dist',{recursive:true});
await writeFile('dist/worker.mjs','const STATIC = '+JSON.stringify(assets)+';\n'+(await readFile('legacy.js','utf8')).replaceAll('export async function','async function')+'\n'+(await readFile('worker.js','utf8')).replace("import { importOwner } from './legacy.js';",''));
console.log('Museslife '+version);
