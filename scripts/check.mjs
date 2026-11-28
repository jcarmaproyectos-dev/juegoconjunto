import {readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
for(const d of ['docs','server','scripts','tests'])for(const f of readdirSync(d))if(f.endsWith('.mjs'))execFileSync(process.execPath,['--check',d+'/'+f],{stdio:'inherit'});
