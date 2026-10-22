export type FollowState = { id: string; followers: number; following: boolean };
export type FollowSnapshot = { authenticated: boolean; novels: FollowState[] };
export type FollowResult = FollowState & { ok: true };
