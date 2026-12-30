import {copyFile,mkdir,readFile,rm,writeFile} from 'node:fs/promises';
import type {StudioDraft} from '../../src/features/studio/types.ts';
import {seedSlugs} from './importWorks.ts';
import {requireStories,storiesRoot} from './stories.ts';
import {makeStandIn} from './standIn.ts';
// Rewrites seed/works from the private manuscripts: `IRUKA_STORIES=… node --experimental-strip-types scripts/seed/make-stand-ins.ts`.
requireStories();
const target=new URL('../../seed/works/',import.meta.url);
await rm(target,{recursive:true,force:true});
for(const slug of seedSlugs){
 const from=new URL(`${slug}/`,storiesRoot),to=new URL(`${slug}/`,target);
 await mkdir(to,{recursive:true});
 const work=JSON.parse(await readFile(new URL('work.json',from),'utf8')) as StudioDraft;
 await writeFile(new URL('work.json',to),`${JSON.stringify(makeStandIn(work),null,2)}\n`);
 for(const file of ['presentation.json','assets.csv'])await copyFile(new URL(file,from),new URL(file,to));
}
console.log(`${seedSlugs.length} stand-ins written`);
