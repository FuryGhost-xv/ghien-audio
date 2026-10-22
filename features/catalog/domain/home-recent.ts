export type RecentConfig = { mode?: string; ids?: string[] };
export function recentPriorities(config?: RecentConfig | null): string[] {
  return config?.mode === 'auto' ? [] : config?.ids || [];
}
export function selectRecent<T extends {id:string;updatedAt?:string}>(novels:T[], config?:RecentConfig|null):T[] {
  const priorities = new Set(recentPriorities(config));
  return [...novels].sort((a,b) => Number(priorities.has(b.id))-Number(priorities.has(a.id)) ||
    (Date.parse(b.updatedAt || '') || 0)-(Date.parse(a.updatedAt || '') || 0) || a.id.localeCompare(b.id)).slice(0,8);
}