export const auditObjects = {
  novel: 'Truyện', chapter: 'Chương audio', account: 'Tài khoản',
  settings: 'Thiết lập', report: 'Báo lỗi chương', other: 'Khác',
} as const;
export type AuditObject = keyof typeof auditObjects;
export const auditActions = {
  'novel.create': { object:'novel', label:'Thêm truyện' },
  'novel.save': { object:'novel', label:'Sửa truyện' },
  'novel.cover': { object:'novel', label:'Đổi ảnh đại diện' },
  'novel.background': { object:'novel', label:'Đổi ảnh bìa' },
  'novel.trash': { object:'novel', label:'Chuyển vào thùng rác' },
  'novel.restore': { object:'novel', label:'Khôi phục truyện' },
  'chapter.save': { object:'chapter', label:'Lưu chương' },
  'admin.bootstrap': { object:'account', label:'Thiết lập quản trị viên' },
  'admin.grant': { object:'account', label:'Cấp quyền quản trị' },
  'admin.role': { object:'account', label:'Đổi vai trò' },
  'home.save': { object:'settings', label:'Cập nhật trang chủ' },
  'contact.save': { object:'settings', label:'Cập nhật liên hệ' },
  'report.resolve': { object:'report', label:'Xử lý báo lỗi' },
  'report.reopen': { object:'report', label:'Mở lại báo lỗi' },
} as const satisfies Record<string,{object:AuditObject;label:string}>;

export type AuditItem = {
  id:string; actor:string; time:string; object:AuditObject; action:string;
  targetId:string; reference:string; novelId:string|null; ip:string|null;
  changes:{ label:string; before?:string; after:string }[];
};
export type AuditPage = { items:AuditItem[]; page:number; pages:number; total:number };
