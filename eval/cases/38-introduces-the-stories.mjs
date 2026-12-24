import {execFileSync} from 'node:child_process';
import {readFile} from 'node:fs/promises';

const root=new URL('../../',import.meta.url),read=path=>readFile(new URL(path,root),'utf8');
// Written apart so this file does not find itself. The Korean word for the first one also ends ordinary words like "이야기와".
const retired=new RegExp(['gi'+'wa','mon'+'ad','모나'+'드'].join('|'),'i');
export default {
 title:'저장소와 화면이 지금의 이루카만 소개한다',
 input:'저장소의 모든 글 파일과 파일 이름, README, 예전 네트워크가 붙은 주소로 연 작품 링크',
 expected:'떠난 네트워크의 흔적이 없고, README는 체인이 아니라 결말이 있는 이야기부터 설명한다.',
 criteria:{
  noRetiredNames:'글 파일 어디에도 떠난 두 네트워크의 이름이 없는가?',
  noRetiredFiles:'파일 이름에도 없는가?',
  noOldProduct:'지운 카드 뽑기 제품의 문서 폴더가 없고, 그곳을 가리키는 글도 없는가?',
  leadsWithEndings:'README의 첫 제목 아래에서 결말이 있는 이야기를 먼저 말하는가?',
  readsLikeAProject:'README가 기능, 기술 스택, 시작하기, 문서, 라이선스 순서이고 남과 견주는 제목이 없는가?',
  chainStaysOut:'README가 체인, 토큰, 지원 프로그램 이름을 내세우지 않는가?',
  picturesTellTheStory:'README가 자동 도식 대신 이야기 구조, 처리 과정, 스튜디오를 직접 만든 그림으로 보여 주고, 그림마다 설명이 있는가?',
  picturesExist:'README의 그림과 문서 링크가 모두 실제 파일인가?',
 },
 async run(){
  const files=execFileSync('git',['ls-files','-co','--exclude-standard','-z'],{cwd:root,encoding:'utf8',maxBuffer:1e8}).split('\0').filter(Boolean);
  // Pictures and drawings carry encoded data that can spell anything.
  const gone='archive/'+'tcg';let pointing=false;
  const named=await Promise.all(files.filter(name=>/\.(md|mdx|txt|ts|tsx|mjs|js|css|html|json|sql|sol|toml|yml|yaml|tsv|example)$/.test(name)&&name!=='package-lock.json').map(async name=>{const text=await read(name).catch(()=>'');if(text.includes(gone))pointing=true;return retired.test(text)?name:'';}));
  const left=named.filter(Boolean),readme=await read('README.md'),opening=readme.slice(0,900);
  if(process.env.EVAL_DETAIL)console.log('left',left.join('\n  '));
  const links=[...readme.matchAll(/(?:\]\(|(?:src|href)=")([^)"#]+)/g)].map(item=>item[1]).filter(link=>!/^https?:/.test(link));
  return {
   noRetiredNames:left.length===0,
   noRetiredFiles:files.every(name=>!retired.test(name)),
   noOldProduct:!pointing&&!files.some(name=>name.includes(gone)),
   leadsWithEndings:/결말/.test(opening),
   readsLikeAProject:JSON.stringify([...readme.matchAll(/^## (.+)$/gm)].map(item=>item[1]).filter(title=>/기능|기술 스택|시작하기|문서|라이선스|다른 점|차별|비교/.test(title)))===JSON.stringify(['기능','기술 스택','시작하기','문서','라이선스']),
   chainStaysOut:!/bnb|flap|binance|yzi|테스트넷|블록체인|토큰/i.test(readme),
   picturesTellTheStory:!readme.includes('```mermaid')&&['screens','story','engine','studio'].every(name=>new RegExp(`readme-${name}\\.webp" alt="[^"]{10,}"`).test(readme)),
   picturesExist:links.length>0&&links.every(link=>files.includes(decodeURI(link).replace(/^\.\//,''))),
  };
 }};
