// Per-tab identity for shared interview rooms. sessionStorage survives a refresh but is not shared
// with other tabs or people, and nothing personal goes into the link you send to friends.
const read = (key: string) => { try { return sessionStorage.getItem(key); } catch { return null; } };
const write = (key: string, value: string) => { try { sessionStorage.setItem(key, value); } catch { /* private mode: works until refresh */ } };

const memory = new Map<string, string>();

/** Private id that proves "this is still me" to the server. Never shown or shared. */
export function getPlayerId(roomId: string): string {
  const key = `niti-player-${roomId}`;
  let id = read(key) || memory.get(key);
  if (!id) {
    id = Array.from(crypto.getRandomValues(new Uint8Array(18)), (b) => b.toString(16).padStart(2, "0")).join("");
    write(key, id);
  }
  memory.set(key, id);
  return id;
}

export interface RoomSetup { name: string; config?: Record<string, unknown> }

export function saveRoomSetup(roomId: string, setup: RoomSetup) {
  memory.set(`niti-setup-${roomId}`, JSON.stringify(setup));
  write(`niti-setup-${roomId}`, JSON.stringify(setup));
}

export function loadRoomSetup(roomId: string): RoomSetup | null {
  try { return JSON.parse(read(`niti-setup-${roomId}`) || memory.get(`niti-setup-${roomId}`) || "null"); } catch { return null; }
}

export const inviteLink = (roomId: string) => `${window.location.origin}/interview/${roomId}`;

export interface Participant {
  id: string; name: string; isReady: boolean; connected: boolean; stage: Stage;
  submitted: number; solved: number; points: number; finishedAt: number | null;
}
export type Stage = "lobby" | "coding" | "voice" | "results";
export interface RoomState {
  id: string; started: boolean; stages: Stage[]; contentReady: boolean; contentError: string | null; secondsLeft: number | null;
  config: { type: string; rounds: string[]; dsaCount: number; difficulty: string; capacity: number; seconds: number };
  participants: Participant[];
}
export type Language = "javascript" | "python" | "cpp";
export type Draft = { language?: Language } & Partial<Record<Language, string>>;
export interface Me {
  id: string; name: string; stage: Stage; questionIndex: number; drafts: Record<number, Draft>;
  content: { dsa: any[]; voice: any[] } | null;
}
