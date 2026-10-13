export type ProfileUser={id:string;name:string;email:string;role?:string;memberBadge?:string;createdAt:string;bio?:string;avatarUrl?:string|null;bannerUrl?:string|null};
export type Account = {id:string;email:string;name:string;createdAt:string;role:'ADMIN'|'LISTENER';memberBadge?:string;avatarUrl?:string|null;bannerUrl?:string|null;bio?:string};
