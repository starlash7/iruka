import type {Database} from '../db/index.ts';
import {ApiError} from '../core/errors.ts';
import {notify} from './notify.ts';

export interface CommentDto {id:string;body:string;authorName:string;createdAt:string;mine:boolean;canHide:boolean}
export interface NotificationDto {id:string;kind:string;workId:string|null;body:string;createdAt:string;read:boolean}
const publicWork="w.visibility='public' AND EXISTS(SELECT 1 FROM work_versions v WHERE v.work_id=w.id AND v.published_at IS NOT NULL)";
const commentGapSeconds=15;

export function createCommunityService(db:Database){
 return {
  async listComments(workId:string,viewerId:string|null,offset=0):Promise<{comments:CommentDto[];total:number}>{
   const work=(await db.query<{owner_id:string}>(`SELECT owner_id FROM works w WHERE id=$1 AND ${publicWork}`,[workId])).rows[0];
   if(!work)throw new ApiError('NOT_FOUND','작품을 찾을 수 없어요.');
   const visible='c.work_id=$1 AND c.deleted_at IS NULL AND c.hidden_at IS NULL';
   const {rows}=await db.query<{id:string;body:string;nickname:string|null;created_at:Date;user_id:string}>(`SELECT c.id,c.body,p.nickname,c.created_at,c.user_id FROM work_comments c
    LEFT JOIN user_profiles p ON p.user_id=c.user_id WHERE ${visible} ORDER BY c.created_at DESC,c.id DESC LIMIT 30 OFFSET $2`,[workId,offset]);
   const total=Number((await db.query<{n:string}>(`SELECT count(*)::text AS n FROM work_comments c WHERE ${visible}`,[workId])).rows[0].n);
   return {total,comments:rows.map(row=>({id:row.id,body:row.body,authorName:row.nickname??'익명 독자',createdAt:new Date(row.created_at).toISOString(),mine:row.user_id===viewerId,canHide:!!viewerId&&work.owner_id===viewerId}))};
  },
  async addComment(workId:string,userId:string,input:Record<string,unknown>):Promise<CommentDto>{
   if(Object.keys(input).some(key=>key!=='body')||typeof input.body!=='string')throw new ApiError('INVALID_REQUEST','댓글 내용을 확인해 주세요.');
   const body=input.body.trim();
   if(!body||body.length>300)throw new ApiError('INVALID_REQUEST','댓글은 1~300자로 적어 주세요.');
   return db.transaction(async tx=>{
    const work=(await tx.query<{owner_id:string;title:string}>(`SELECT owner_id,title FROM works w WHERE id=$1 AND ${publicWork}`,[workId])).rows[0];
    if(!work)throw new ApiError('NOT_FOUND','작품을 찾을 수 없어요.');
    await tx.query('SELECT id FROM users WHERE id=$1 FOR UPDATE',[userId]);
    const recent=await tx.query(`SELECT 1 FROM work_comments WHERE user_id=$1 AND created_at>now()-interval '${commentGapSeconds} seconds' LIMIT 1`,[userId]);
    if(recent.rows.length)throw new ApiError('RATE_LIMITED','잠시 후 다시 댓글을 남겨 주세요.');
    const row=(await tx.query<{id:string;created_at:Date}>('INSERT INTO work_comments(work_id,user_id,body) VALUES($1,$2,$3) RETURNING id,created_at',[workId,userId,body])).rows[0];
    const name=(await tx.query<{nickname:string}>('SELECT nickname FROM user_profiles WHERE user_id=$1',[userId])).rows[0]?.nickname??'익명 독자';
    await notify(tx,{userId:work.owner_id,actorId:userId,kind:'comment',workId,body:`${name}님이 「${work.title}」에 댓글을 남겼어요: ${body.slice(0,60)}`});
    return {id:row.id,body,authorName:name,createdAt:new Date(row.created_at).toISOString(),mine:true,canHide:work.owner_id===userId};
   });
  },
  /** The author deletes their own comment; the work's creator hides any comment on it. */
  async removeComment(workId:string,commentId:string,userId:string){
   const {rows}=await db.query<{user_id:string;owner_id:string}>('SELECT c.user_id,w.owner_id FROM work_comments c JOIN works w ON w.id=c.work_id WHERE c.id=$1 AND c.work_id=$2 AND c.deleted_at IS NULL AND c.hidden_at IS NULL',[commentId,workId]);
   const row=rows[0];if(!row)throw new ApiError('NOT_FOUND','댓글을 찾을 수 없어요.');
   if(row.user_id===userId)await db.query('UPDATE work_comments SET deleted_at=now() WHERE id=$1',[commentId]);
   else if(row.owner_id===userId)await db.query('UPDATE work_comments SET hidden_at=now() WHERE id=$1',[commentId]);
   else throw new ApiError('FORBIDDEN','이 댓글을 지울 수 없어요.');
  },
  async listNotifications(userId:string):Promise<{items:NotificationDto[];unread:number}>{
   const {rows}=await db.query<{id:string;kind:string;work_id:string|null;body:string;created_at:Date;read_at:Date|null}>('SELECT id,kind,work_id,body,created_at,read_at FROM notifications WHERE user_id=$1 ORDER BY created_at DESC,id DESC LIMIT 50',[userId]);
   const unread=Number((await db.query<{n:string}>('SELECT count(*)::text AS n FROM notifications WHERE user_id=$1 AND read_at IS NULL',[userId])).rows[0].n);
   return {unread,items:rows.map(row=>({id:row.id,kind:row.kind,workId:row.work_id,body:row.body,createdAt:new Date(row.created_at).toISOString(),read:!!row.read_at}))};
  },
  async readNotifications(userId:string){await db.query('UPDATE notifications SET read_at=now() WHERE user_id=$1 AND read_at IS NULL',[userId]);return {unread:0};},
 };
}
