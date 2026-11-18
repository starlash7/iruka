// Vercel Routing Middleware: forwards /api/* to the Railway API with a shared secret and the caller's address.
// The API rejects requests without the secret, so its public Railway URL cannot bypass rate limits.
export const config={matcher:'/api/:path*',runtime:'nodejs'};
export default async function middleware(request:Request):Promise<Response>{
 const origin=process.env.API_ORIGIN,secret=process.env.API_PROXY_SECRET;
 if(!origin||!secret)return new Response(JSON.stringify({error:{code:'SERVICE_UNAVAILABLE',message:'서버 연결을 준비 중이에요.'}}),{status:503,headers:{'content-type':'application/json; charset=utf-8','cache-control':'no-store'}});
 const url=new URL(request.url),headers=new Headers(request.headers);
 headers.delete('host');headers.set('x-iruka-proxy',secret);
 // Vercel's edge overwrites these from the TCP connection, so a client cannot choose them.
 const first=(name:string)=>request.headers.get(name)?.split(',')[0]?.trim()||'';
 headers.set('x-iruka-client-ip',first('x-real-ip')||first('x-vercel-forwarded-for')||first('x-forwarded-for'));
 const hasBody=!['GET','HEAD'].includes(request.method);
 return fetch(origin+url.pathname+url.search,{method:request.method,headers,body:hasBody?request.body:undefined,redirect:'manual',...(hasBody?{duplex:'half'}:{})} as RequestInit);
}
