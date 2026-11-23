import {useState} from 'react';
import {usePrivy,useWallets} from '@privy-io/react-auth';
import {ExternalLink,Wallet} from 'lucide-react';
import type {Hex} from 'viem';
import {Button} from '../../ui';
import {PearlIcon} from '../../ui/PearlIcon';
import {ApiClientError} from '../../shared/apiClient';
import {payOrder,type OrderDto,type PackagesDto} from './giwaLedger';

type Request=<T>(path:string,init?:RequestInit)=>Promise<{data:T}>;
type Step={state:'idle'}|{state:'busy';label:string;packageId:string}|{state:'done';pearls:number;url:string}|{state:'error';message:string};
const wait=(ms:number)=>new Promise(resolve=>setTimeout(resolve,ms));

/** Buys pearls with GIWA ETH: the server issues an order, the wallet pays the contract, the server credits after reading the event. */
export function PearlShop({shop,request,onPaid}:{shop:PackagesDto;request:Request;onPaid:()=>void}){
 const {linkWallet}=usePrivy();const {wallets}=useWallets();
 const owned=wallets.filter(wallet=>wallet.type==='ethereum'&&wallet.linked);
 const wallet=owned.find(item=>!item.walletClientType.startsWith('privy'))??owned[0];
 const [step,setStep]=useState<Step>({state:'idle'});
 async function buy(packageId:string){
  if(!wallet||step.state==='busy')return;
  try{
   setStep({state:'busy',label:'주문 만드는 중…',packageId});
   const order=(await request<OrderDto>('/api/credits/orders',{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({packageId})})).data;
   setStep({state:'busy',label:'지갑에서 결제를 승인해 주세요',packageId});
   const txHash=await payOrder(wallet,order,()=>setStep({state:'busy',label:'GIWA에서 거래 확인 중…',packageId}));
   const confirmed=await confirm(order.orderId,txHash);
   setStep({state:'done',pearls:confirmed.pearls,url:`${shop.explorerUrl}/tx/${txHash}`});onPaid();
  }catch(error){
   setStep({state:'error',message:error instanceof ApiClientError?error.message:error instanceof Error&&/reject|denied|cancel/i.test(error.message)?'결제를 취소했어요.':'결제를 완료하지 못했어요. 지갑의 GIWA 잔액을 확인해 주세요.'});
  }
 }
 async function confirm(orderId:Hex,txHash:Hex){
  for(let attempt=0;;attempt++){
   try{return (await request<OrderDto>(`/api/credits/orders/${orderId}/confirm`,{method:'POST',headers:{'content-type':'application/json'},body:JSON.stringify({txHash})})).data;}
   catch(error){if(!(error instanceof ApiClientError&&error.status===409&&attempt<10))throw error;await wait(3000);}
  }
 }
 return <section className="pearl-shop" aria-labelledby="pearl-shop-title">
  <div className="pearl-shop-head"><h2 id="pearl-shop-title">펄 충전</h2><span>GIWA Sepolia 결제 · 결제 기록은 체인에 남아요</span></div>
  {!wallet?<div className="pearl-shop-wallet"><p>충전하려면 GIWA 지갑을 연결해 주세요.</p><Button variant="secondary" onClick={()=>linkWallet()}><Wallet size={16}/>지갑 연결</Button></div>:
  <ul className="pearl-packages">{shop.packages.map(item=><li key={item.id}>
   <span className="pearl-package-amount"><PearlIcon size={18}/>{item.pearls.toLocaleString('ko-KR')}</span>
   <span className="pearl-package-price">{item.label}</span>
   <Button disabled={step.state==='busy'} onClick={()=>void buy(item.id)}>{step.state==='busy'&&step.packageId===item.id?'진행 중…':'충전'}</Button>
  </li>)}</ul>}
  {step.state==='busy'&&<p role="status" className="pearl-shop-status">{step.label}</p>}
  {step.state==='done'&&<p role="status" className="pearl-shop-status pearl-shop-status--done">펄 {step.pearls.toLocaleString('ko-KR')}개를 충전했어요. <a href={step.url} target="_blank" rel="noreferrer">거래 보기<ExternalLink size={12}/></a></p>}
  {step.state==='error'&&<p role="alert" className="pearl-shop-status pearl-shop-status--error">{step.message}</p>}
  {wallet&&<p className="pearl-shop-wallet-address">결제 지갑 {wallet.address.slice(0,6)}…{wallet.address.slice(-4)}</p>}
 </section>;
}
