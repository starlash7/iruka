import type {ReactNode} from 'react';
import {ArrowRight,Mail,WalletCards} from 'lucide-react';
import {Banner} from '@astryxdesign/core/Banner';
import {Button} from '@astryxdesign/core/Button';
import {Collapsible} from '@astryxdesign/core/Collapsible';
import {Divider} from '@astryxdesign/core/Divider';
import {Heading} from '@astryxdesign/core/Heading';
import {Icon} from '@astryxdesign/core/Icon';
import {Link} from '@astryxdesign/core/Link';
import {Text} from '@astryxdesign/core/Text';
import {VStack} from '@astryxdesign/core/VStack';
import {useReader} from '../discover/ReaderProvider';
import {IrukaTheme} from '../../ui/IrukaTheme';
import './login.css';

type Props={disabled?:boolean;busy?:string|null;message?:string;error?:string;showMethods?:boolean;onGoogle?:()=>void;onEmail?:()=>void;onWallet?:()=>void;children?:ReactNode};
export function LoginCard({disabled=false,busy,message,error,showMethods=true,onGoogle,onEmail,onWallet,children}:Props){
 const {href}=useReader();
 const blocked=disabled||!!busy;
 return <IrukaTheme><section className="login-card" aria-label="Iruka 로그인">
  <div className="login-story" aria-hidden="true"><img src="/illustrations/story-portal-v1.jpg" alt="" width="1536" height="1024"/><div><span>YOUR NEXT STORY</span><p>이야기의 다음 장에,<br/>당신이 있어요.</p></div></div>
  <VStack gap={5} className="login-form-panel">
   <a className="login-brand" href={href('/')} aria-label="Iruka 홈"><img src="/brand/iruka-logomark.svg" alt="" width="38" height="38"/><img src="/brand/iruka-wordmark.png" alt="Iruka" width="112" height="35"/></a>
   <VStack gap={2}><Heading level={2}>나만의 이야기를 시작해요</Heading><Text as="p" color="secondary">마음에 든 작품을 만나고,<br/>당신의 선택으로 이야기를 이어가세요.</Text></VStack>
   {message&&<Banner status="info" title={message}/>}
   {showMethods&&<VStack gap={3} aria-busy={!!busy}>
    <Button size="lg" width="100%" isDisabled={blocked} onClick={onGoogle} label={busy==='google'?'Google로 이동 중…':'Google로 계속하기'}
     icon={<span className="login-google-letter" aria-hidden="true">G</span>} endContent={<Icon icon={ArrowRight}/>}/>
    <Divider label="또는"/>
    <Button variant="primary" size="lg" width="100%" isDisabled={blocked} onClick={onEmail} label="이메일로 계속하기" icon={<Icon icon={Mail}/>}/>
    <Collapsible defaultIsOpen={false} trigger="다른 방법으로 로그인">
     <Button variant="ghost" size="lg" width="100%" isDisabled={blocked} onClick={onWallet} label={busy==='wallet'?'지갑 연결 중…':'지갑으로 계속하기'} icon={<Icon icon={WalletCards}/>}/>
    </Collapsible>
   </VStack>}
   {children}
   {error&&<Banner status="error" title={error}/>}
   <VStack gap={1} hAlign="start">
    <Text as="p" type="supporting">처음이라면 로그인과 함께 계정이 만들어져요.</Text>
    <Link href={href('/')}>먼저 둘러보기</Link>
   </VStack>
  </VStack>
 </section></IrukaTheme>;
}
