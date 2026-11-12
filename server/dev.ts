import {openDatabase} from './db/index.ts';
import {migrateProductDatabase} from './product/migrate.ts';
import {createProduct} from './product/index.ts';
import {getLocalModelRuntime} from './product/modelRuntime.ts';
import {createTokenVerifier} from './core/auth.ts';
import {createLocalImageStorage} from './media/localStorage.ts';
import {startServer} from './startServer.ts';
const modelRuntime=await getLocalModelRuntime(process.env);
const db=await openDatabase(process.env.DATABASE_URL?{databaseUrl:process.env.DATABASE_URL}:{dataDir:process.env.LOCAL_DATABASE_DIR??'.context/local-db'});
await migrateProductDatabase(db);
const imageStorage=createLocalImageStorage(process.env.LOCAL_IMAGE_DIRECTORY??'.context/studio-images');
const product=createProduct({...modelRuntime,db,imageStorage,verifyToken:createTokenVerifier({appId:process.env.PRIVY_APP_ID,verificationKey:process.env.PRIVY_VERIFICATION_KEY})});
startServer({handler:product.handler,allowedOrigins:(process.env.API_ALLOWED_ORIGINS??'http://127.0.0.1:5173,http://localhost:5173').split(',').map(value=>value.trim()).filter(Boolean),
 port:Number(process.env.API_PORT??8787),host:'127.0.0.1',maintain:()=>product.maintain(),close:()=>db.close(),label:'Local API'});
