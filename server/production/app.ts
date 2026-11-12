import {openDatabase as openDefaultDatabase,type Database} from '../db/index.ts';
import {migrateProductDatabase} from '../product/migrate.ts';
import {createProduct} from '../product/index.ts';
import {createTokenVerifier} from '../core/auth.ts';
import {createVolumeImageStorage} from '../media/localStorage.ts';
import type {ProductionConfig} from './config.ts';
import {loadPageHeaders} from './pageHeaders.ts';
import {createStaticSite} from './staticSite.ts';
/** API and built pages on one handler. No model is composed in production yet, so chat answers 503 until a
 * production model and safety policy exist. Migrations run separately (npm run db:migrate) unless migrate is set. */
export async function createProductionApp(config:ProductionConfig,{openDatabase=()=>openDefaultDatabase({databaseUrl:config.databaseUrl}),migrate=false}:{openDatabase?:()=>Promise<Database>;migrate?:boolean}={}){
 const db=await openDatabase();
 try{
  if(migrate)await migrateProductDatabase(db);
  const product=createProduct({db,imageStorage:createVolumeImageStorage(config.imageDirectory),
   verifyToken:createTokenVerifier({appId:config.privyAppId,verificationKey:config.privyVerificationKey})});
  const site=createStaticSite({root:config.staticDirectory,headers:await loadPageHeaders()});
  return {
   handler:async(request:Request)=>(await site(request))??product.handler(request),
   maintain:config.runMaintenance?()=>product.maintain():undefined,
   close:()=>db.close(),
  };
 }catch(error){await db.close();throw error;}
}
