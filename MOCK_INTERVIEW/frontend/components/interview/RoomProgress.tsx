"use client";

import React from 'react';
import { Participant, RoomState } from '@/lib/room-session';

const label = (p: Participant, questions: number) =>
  p.stage === 'results' ? 'Finished'
    : p.stage === 'voice' ? 'Voice round'
      : questions > 1 ? `Question ${Math.min(p.submitted + 1, questions)} of ${questions}` : 'Coding';

/** Who else is in the room and how far they are. Code is never shared. */
export default function RoomProgress({ room, meId, isDarkMode = false }: { room: RoomState; meId: string; isDarkMode?: boolean }) {
  if (room.participants.length < 2) return null;
  return (
    <ul aria-label="Participants" className={`flex gap-2 overflow-x-auto px-4 sm:px-8 py-2 border-b text-xs ${isDarkMode ? 'border-slate-800 bg-slate-950 text-slate-300' : 'border-slate-200 bg-slate-50 text-slate-600'}`}>
      {room.participants.map((p) => (
        <li key={p.id} className={`flex shrink-0 items-center gap-2 rounded-lg border px-3 py-1.5 ${isDarkMode ? 'border-slate-800 bg-slate-900' : 'border-slate-200 bg-white'} ${p.connected ? '' : 'opacity-60'}`}>
          <span className={`font-semibold ${isDarkMode ? 'text-white' : 'text-slate-900'}`}>{p.name}{p.id === meId ? ' (you)' : ''}</span>
          <span>{p.connected || p.stage === 'results' ? label(p, room.config.dsaCount) : 'Disconnected'}</span>
        </li>
      ))}
    </ul>
  );
}
