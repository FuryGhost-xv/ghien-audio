export const MEMBER_BADGES = [
  {id:'newbie',label:'Gà mờ',tone:'neutral'},
  {id:'bookworm',label:'Mọt truyện',tone:'green'},
  {id:'listener',label:'Mê audio',tone:'green'},
  {id:'nightowl',label:'Cú đêm',tone:'purple'},
  {id:'xianxia',label:'Mê tiên hiệp',tone:'gold'},
  {id:'romance',label:'Mê ngôn tình',tone:'rose'},
  {id:'wuxia',label:'Mê kiếm hiệp',tone:'gold'},
  {id:'fantasy',label:'Mê huyền huyễn',tone:'purple'},
  {id:'mystery',label:'Mê trinh thám',tone:'blue'},
  {id:'horror',label:'Mê kinh dị',tone:'rose'},
  {id:'scifi',label:'Mê khoa học viễn tưởng',tone:'blue'},
  {id:'adventure',label:'Mê phiêu lưu',tone:'gold'},
  {id:'comedy',label:'Mê hài hước',tone:'green'},
  {id:'none',label:'Không dùng nhãn cá nhân',tone:'neutral'},
] as const;
export type MemberBadgeId = typeof MEMBER_BADGES[number]['id'];
export function memberBadge(value?:string|null) {return MEMBER_BADGES.find(item=>item.id===value)||MEMBER_BADGES[0];}
