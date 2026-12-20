import type { Novel } from '../novels/types';

export type StoryComment={id:string;novelId:string;parentId?:string|null;deleted?:boolean;replyCount?:number;comment:string;createdAt:string;updatedAt:string;author:{id:string;name:string;role?:string;memberBadge?:string;avatarUrl?:string|null};novel?:Novel};
export type CommentsData={items:StoryComment[];total:number;commentTotal?:number;page:number;pages:number;pageSize:number};
