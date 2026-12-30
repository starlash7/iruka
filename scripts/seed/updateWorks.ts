import {readFile} from 'node:fs/promises';
import {createHash} from 'node:crypto';
import {isDeepStrictEqual} from 'node:util';
import type {Database} from '../../server/db/index.ts';
import {createStudioService} from '../../server/studio/index.ts';
import {validateDraft} from '../../server/studio/validate.ts';
import {ApiError} from '../../server/core/errors.ts';
import type {StudioDraft} from '../../src/features/studio/types.ts';
import {applySeedPresentation,writing} from './attachArtwork.ts';
import {storiesRoot} from './stories.ts';
const digest=(text:string)=>createHash('sha256').update(text).digest('hex');
/** Publishes a rewritten seed manuscript as a new version of the already imported work. `previous` returns the
 * manuscript that was imported; anything edited since then is refused, never overwritten. Existing chats keep
 * the version they started on, and every bound image stays bound. */
export async function updateSeedWorks(db:Database,slugs:readonly string[],previous:(slug:string)=>Promise<string>){return db.transaction(async tx=>{
 await tx.query('SELECT pg_advisory_xact_lock(2026101404)');const result=[];
 for(const slug of slugs){
  const read=(file:string)=>readFile(new URL(`${slug}/${file}`,storiesRoot),'utf8');
  const source=await read('work.json'),hash=digest(source);
  const row=(await tx.query<{work_id:string;source_hash:string;owner_id:string}>('SELECT i.work_id,i.source_hash,w.owner_id FROM studio_seed_imports i JOIN works w ON w.id=i.work_id WHERE i.slug=$1',[slug])).rows[0];
  if(!row)throw new ApiError('NOT_FOUND',`${slug}: 가져온 적이 없는 시드 작품이에요.`);
  if(row.source_hash===hash){result.push({slug,id:row.work_id,changed:false});continue;}
  const old=await previous(slug);
  if(digest(old)!==row.source_hash)throw new ApiError('CONFLICT',`${slug}: 이전 원고가 가져온 원고와 달라요.`);
  const service=createStudioService({db:tx,officialUserIds:[row.owner_id]}),work=await service.getWork(row.owner_id,row.work_id);
  if(!isDeepStrictEqual(writing(work.draft),writing(JSON.parse(old) as StudioDraft)))throw new ApiError('CONFLICT',`${slug}: 스튜디오에서 고친 원고라 덮어쓰지 않아요.`);
  const draft=applySeedPresentation(validateDraft(JSON.parse(source),true),JSON.parse(await read('presentation.json')));
  const saved=await service.saveDraft(row.owner_id,{...draft,assets:work.draft.assets,id:row.work_id,revision:work.revision});
  await service.publishVersion(row.owner_id,row.work_id,saved.revision);
  await tx.query('UPDATE studio_seed_imports SET source_hash=$2 WHERE slug=$1',[slug,hash]);
  result.push({slug,id:row.work_id,changed:true});
 }return result;
});}
