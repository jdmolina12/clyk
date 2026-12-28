import {readFileSync,writeFileSync} from 'node:fs';
import {openCopy} from '../lib/backup.mjs';
const [, ,input,output]=process.argv;
if(!input||!output)throw Error('Expected backup and new output path');
const copy=openCopy(readFileSync(input),readFileSync(0,'utf8').trim());
writeFileSync(output,JSON.stringify(copy,null,2),{flag:'wx',mode:0o600});
console.log('Copia verificada y recuperada en un archivo nuevo.');
