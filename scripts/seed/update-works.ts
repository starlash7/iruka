import {execFileSync} from 'node:child_process';
import {openDatabase} from '../../server/db/index.ts';
import {updateSeedWorks} from './updateWorks.ts';
import {requireStories} from './stories.ts';
// Publishes rewritten manuscripts from the private repository. <ref> is its commit whose manuscripts are currently in the database.
// Without --apply everything runs in a transaction that is rolled back, so it is safe to try first.
const [target,ref,...rest]=process.argv.slice(2),apply=rest.includes('--apply'),slugs=rest.filter(item=>item!=='--apply');
const production=target==='--production',url=process.env.SEED_DATABASE_URL;
if(process.env.DATABASE_URL||!['--production','--development'].includes(target)||production&&!url||!/^[\w./-]+$/.test(ref??'')||ref.startsWith('-')||!slugs.length||slugs.some(slug=>!/^[a-z0-9-]+$/.test(slug)))
 throw new Error('Usage: IRUKA_STORIES=… [SEED_DATABASE_URL=…] node scripts/seed/update-works.ts --production|--development <git ref> <slug>… [--apply] (DATABASE_URL unset)');
const stories=requireStories();
const db=await openDatabase(production?{databaseUrl:url!}:{dataDir:process.env.LOCAL_DATABASE_DIR??'.context/local-db'});
const dryRun=new Error('dry run');
try{
 await db.transaction(async tx=>{
  const result=await updateSeedWorks(tx,slugs,async slug=>execFileSync('git',['-C',stories,'show',`${ref}:works/${slug}/work.json`],{encoding:'utf8',maxBuffer:16e6}));
  console.log(JSON.stringify({applied:apply,result},null,2));
  if(!apply)throw dryRun;
 });
}catch(error){if(error!==dryRun)throw error;}finally{await db.close();}
