import { readFile,writeFile } from 'node:fs/promises';
import path from 'node:path';

const output=path.resolve('dist');
let html=await readFile(path.join(output,'index.html'),'utf8');
const script=html.match(/<script type="module" crossorigin src="([^"]+)"><\/script>/);
const style=html.match(/<link rel="stylesheet" crossorigin href="([^"]+)">/);
if(!script||!style)throw new Error('Expected the built JavaScript and CSS assets.');
const js=await readFile(path.join(output,script[1]),'utf8');
const css=await readFile(path.join(output,style[1]),'utf8');
html=html.replace(script[0],()=>`<script type="module">${js.replace(/<\/script/gi,'<\\/script')}</script>`);
html=html.replace(style[0],()=>`<style>${css}</style>`);
await writeFile(path.join(output,'The Lamplighter.html'),html);
console.log('Created dist/The Lamplighter.html — the complete game in one browser-ready file.');
