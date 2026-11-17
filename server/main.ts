import {readProductionConfig} from './production/config.ts';
import {createProductionApp} from './production/app.ts';
import {startServer} from './startServer.ts';
// Production entry: any host that runs a long-lived Node process (SSE replies, background maintenance).
const config=readProductionConfig(process.env);
const app=await createProductionApp(config);
startServer({handler:app.handler,allowedOrigins:config.allowedOrigins,port:config.port,host:config.host,maintain:app.maintain,close:app.close,label:'Iruka',trustedProxyHops:config.trustedProxyHops});
console.log('Model: disabled in production until a production model and safety policy are configured.');
