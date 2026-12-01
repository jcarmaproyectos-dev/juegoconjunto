import {readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
for(const d of ['docs/v2.2','server','scripts','tests'])for(const f of readdirSync(d))if(/\.(?:mjs|js)$/.test(f))execFileSync(process.execPath,['--check',d+'/'+f],{stdio:'inherit'});
