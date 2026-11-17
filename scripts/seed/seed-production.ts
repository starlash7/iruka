import {openDatabase} from '../../server/db/index.ts';
import {importSeedWorks} from './importWorks.ts';
import {attachSeedArtwork} from './attachArtwork.ts';
// One-off official-work import into an already migrated remote database. Requires an explicit
// flag and a dedicated variable so a stray DATABASE_URL can never point a local seed at production.
const url=process.env.SEED_DATABASE_URL;
if(process.argv[2]!=='--production'||!url||process.env.DATABASE_URL)throw new Error('Usage: SEED_DATABASE_URL=… node scripts/seed/seed-production.ts --production (DATABASE_URL unset)');
const db=await openDatabase({databaseUrl:url});
try{console.log(JSON.stringify({works:await importSeedWorks(db),artwork:await attachSeedArtwork(db)},null,2));}finally{await db.close();}
