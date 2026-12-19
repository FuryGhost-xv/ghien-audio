export type ProfileUser={id:string;name:string;email:string;role?:string;memberBadge?:string;createdAt:string;bio?:string;avatarUrl?:string|null;bannerUrl?:string|null};
export const accountRoles = ['LISTENER', 'CONTRIBUTOR', 'ADMIN'] as const;
export type AccountRole = typeof accountRoles[number];
export const roleLabels: Record<AccountRole, string> = {
  LISTENER: 'Thành viên', CONTRIBUTOR: 'Cộng tác viên', ADMIN: 'Quản trị viên',
};
export type Account = {id:string;email:string;name:string;createdAt:string;role:AccountRole;memberBadge?:string;avatarUrl?:string|null;bannerUrl?:string|null;bio?:string};
