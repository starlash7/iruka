import {useRef,useState} from 'react';
import {BookOpen,MessageCircle,Users,Heart,Pencil} from 'lucide-react';
import {Button} from '../../../ui';
import {PearlIcon} from '../../../ui/PearlIcon';
import {ReaderAvatar} from '../../discover/ReaderIdentity';
import {useReader} from '../../discover/ReaderProvider';
import {useProfile} from './useProfile';
import {useResource} from '../../discover/useResource';
import {HomeShelves} from '../../discover/HomeShelves';
import {ChatList} from '../../chat/ChatList';
import {ProfileEditor} from './ProfileEditor';
import {getDisplayName} from './displayName';
import './profile.css';

export function MyProfile({identity,googleName}:{identity:string;googleName?:string|null}){
 const {data,error,loading,save,reload}=useProfile(identity);const {href,api}=useReader();
 const balance=useResource(()=>api.getBalance(),[api,identity]);const favorites=useResource(()=>api.listFavorites(),[api,identity]);
 const [editing,setEditing]=useState(false);const [saved,setSaved]=useState(false);const editButton=useRef<HTMLButtonElement>(null);
 function closeEditor(){setEditing(false);requestAnimationFrame(()=>editButton.current?.focus());}
 return <>
  <section className="my-profile" aria-label="내 프로필"><div className="my-profile-cover" aria-hidden="true"/>
   {!data?<div className="profile-load-state"><p role={error?'alert':'status'}>{error||'프로필을 불러오는 중…'}</p>{error&&<Button variant="secondary" onClick={reload}>다시 시도</Button>}</div>:editing?<ProfileEditor profile={{...data,nickname:getDisplayName(data.nickname,googleName)}} identity={identity} onCancel={closeEditor} onSave={async value=>{await save(value);setSaved(true);closeEditor();}}/>:<>
    <div className="profile-heading"><ReaderAvatar identity={identity} image={data.avatar}/><div className="profile-copy"><h2>{getDisplayName(data.nickname,googleName)}</h2><p>{data.bio||'자기소개를 추가해 보세요.'}</p></div><button ref={editButton} className="ui-button ui-button--secondary" onClick={()=>{setEditing(true);setSaved(false);}}><Pencil size={16}/>프로필 수정</button></div>
    <div className="my-profile-stats">
     <a href={href('/credits')}><PearlIcon size={16}/><b>{balance.data?.available??'–'}</b><span>보유 펄</span></a>
     <a href={href('/favorites')}><Heart size={16}/><b>{favorites.data?.length??'–'}</b><span>찜한 작품</span></a>
    </div>
    {saved&&<p role="status">프로필을 저장했어요.</p>}
   </>}
   {data&&error&&<div className="profile-load-state"><p role="alert">{error}</p><Button variant="secondary" onClick={reload}>다시 시도</Button></div>}
   {loading&&data&&<span className="profile-refresh" role="status">프로필 동기화 중…</span>}
  </section>
  <nav className="profile-quick" aria-label="내 메뉴">
   {[{path:'/chats',label:'내 대화',note:'이어서 플레이',Icon:MessageCircle,tone:'chat'},{path:'/favorites',label:'찜한 작품',note:favorites.data?`${favorites.data.length}개`:'모아보기',Icon:Heart,tone:'heart'},{path:'/credits',label:'내 펄',note:balance.data?`${balance.data.available} 펄`:'잔액 확인',Icon:PearlIcon,tone:'pearl'},{path:'/personas',label:'페르소나',note:'이야기 속 나',Icon:Users,tone:'persona'},{path:'/studio',label:'내 작품',note:'스튜디오',Icon:BookOpen,tone:'studio'}].map(({path,label,note,Icon,tone})=><a key={path} href={href(path)} className={`profile-quick-card profile-quick-card--${tone}`}><span className="profile-quick-icon"><Icon size={22} strokeWidth={2.2}/></span><span className="profile-quick-text"><b>{label}</b><small>{note}</small></span></a>)}
  </nav>
  <div className="home-continue"><ChatList hideWhenSignedOut/></div>
  {!!favorites.data?.length&&<HomeShelves shelves={[{id:'favorites',title:'찜한 작품',works:favorites.data,moreHref:'/favorites'}]}/>}
 </>;
}
