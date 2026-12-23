import {openDatabase} from '../../server/db/index.ts';
import {importSeedWorks} from './importWorks.ts';
import {attachSeedArtwork} from './attachArtwork.ts';
// Adds the official works that an already migrated remote database does not have yet. Works that are already
// there are left alone: two of them belong to the operator's account, and others may be edited in the studio.
// Requires an explicit flag and a dedicated variable so a stray DATABASE_URL can never point a local seed at
// production. Without --apply everything is rolled back, so it is safe to try first.
const url=process.env.SEED_DATABASE_URL,apply=process.argv[3]==='--apply';
if(process.argv[2]!=='--production'||!url||process.env.DATABASE_URL)throw new Error('Usage: SEED_DATABASE_URL=… node scripts/seed/seed-production.ts --production [--apply] (DATABASE_URL unset)');
const db=await openDatabase({databaseUrl:url}),dryRun=new Error('dry run');
try{
 await db.transaction(async tx=>{
  const works=await importSeedWorks(tx),created=works.filter(work=>work.created);
  console.log(JSON.stringify({applied:apply,existing:works.length-created.length,created,artwork:await attachSeedArtwork(tx,created.map(work=>work.slug))},null,2));
  if(!apply)throw dryRun;
 });
}catch(error){if(error!==dryRun)throw error;}finally{await db.close();}
