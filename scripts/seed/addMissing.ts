import type {Database} from '../../server/db/index.ts';
import {attachSeedArtwork} from './attachArtwork.ts';
import {importSeedWorks,seedSlugs} from './importWorks.ts';
/** Publishes, with their artwork, only the seed works this database has never imported. Works that are already there are
 * not even compared: two of them belong to the operator's account, and others may hold an older or edited manuscript. */
export async function addMissingSeedWorks(db:Database){return db.transaction(async tx=>{
 const known=new Set((await tx.query<{slug:string}>('SELECT slug FROM studio_seed_imports')).rows.map(row=>row.slug)),missing=seedSlugs.filter(slug=>!known.has(slug));
 return {existing:known.size,created:await importSeedWorks(tx,missing),artwork:await attachSeedArtwork(tx,missing)};
});}
