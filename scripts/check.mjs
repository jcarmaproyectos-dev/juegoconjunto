import {readdirSync} from 'node:fs';
import {execFileSync} from 'node:child_process';
for(const directory of ['docs/v2.2','docs/v3.1','server','scripts','tests']){
  for(const entry of readdirSync(directory,{recursive:true})){
    if(/\.(?:mjs|js)$/.test(entry))execFileSync(process.execPath,['--check',directory+'/'+entry],{stdio:'inherit'});
  }
}
