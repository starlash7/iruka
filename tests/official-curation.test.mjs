import test from 'node:test';
import assert from 'node:assert/strict';
import {openDatabase} from '../server/db/index.ts';
import {migrateProductDatabase} from '../server/product/migrate.ts';
import {createStudioService} from '../server/studio/index.ts';
import {createDiscoveryService} from '../server/discover/index.ts';
import {makeDraft} from '../src/features/studio/draft.ts';

const draft=(title,tags=[],endings=[])=>{const d=makeDraft();d.title=title;d.tags=tags;d.privateConfig.endings=endings;d.privateConfig.systemPrompt='비공개 원고';
 d.publicSnapshot.openings=[{id:'start',title:'시작',prologue:'도서관',firstMessage:'안녕하세요',suggestedReplies:[]}];return d;};
const ending=(id)=>({id,title:`비밀 엔딩 ${id}`,condition:'PRIVATE_ENDING_CONDITION',text:'PRIVATE_ENDING_TEXT',imageUrl:null});
async function setup(){
 const db=await openDatabase();await migrateProductDatabase(db);
 const user=async did=>(await db.query('INSERT INTO users(privy_did) VALUES ($1) RETURNING id',[did])).rows[0].id;
 return {db,creator:await user('did:privy:creator'),official:await user('did:privy:official')};
}
const publish=async(service,userId,input)=>{const saved=await service.saveDraft(userId,input);await service.publishVersion(userId,saved.work.id,saved.revision);return saved.work.id;};

test('only designated official accounts can tag works Iruka ONLY',async()=>{
 const {db,creator,official}=await setup();try{
  const studio=createStudioService({db,officialUserIds:[official]});
  for(const tag of ['Iruka ONLY','iruka only','IRUKA  ONLY',' Iruka ONLY '])
   await assert.rejects(studio.saveDraft(creator,draft('제작자 작품',[tag])),{code:'INVALID_REQUEST'},tag);
  await assert.rejects(createStudioService({db}).saveDraft(official,draft('지정 없음',['Iruka ONLY'])),{code:'INVALID_REQUEST'});
  const id=await publish(studio,official,draft('공식 작품',['Iruka ONLY','판타지']));
  const only=await createDiscoveryService({db}).searchWorks({tag:'Iruka ONLY'});
  assert.deepEqual(only.map(work=>work.id),[id]);
  await publish(studio,creator,draft('일반 작품',['판타지']));
 }finally{await db.close();}
});

test('public lists expose only how many endings a work has, never ending content',async()=>{
 const {db,creator}=await setup();try{
  const studio=createStudioService({db});
  const withEndings=await publish(studio,creator,draft('결말 있음',[],[ending('a'),ending('b')]));
  const without=await publish(studio,creator,draft('결말 없음'));
  const discovery=createDiscoveryService({db});
  const list=await discovery.listWorks();
  assert.deepEqual(Object.fromEntries(list.map(work=>[work.id,work.endingCount])),{[withEndings]:2,[without]:0});
  const detail=await discovery.getWork(withEndings);assert.equal(detail.endingCount,2);
  const exposed=JSON.stringify([list,detail]);
  for(const secret of ['PRIVATE_ENDING_CONDITION','PRIVATE_ENDING_TEXT','비밀 엔딩'])assert.ok(!exposed.includes(secret),secret);
 }finally{await db.close();}
});
