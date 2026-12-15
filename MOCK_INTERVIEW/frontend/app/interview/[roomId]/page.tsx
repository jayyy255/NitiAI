"use client";

import React, { useCallback, useEffect, useRef, useState, use } from 'react';
import Link from 'next/link';
import { io, Socket } from 'socket.io-client';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import InterviewNavbar from '@/components/interview/InterviewNavbar';
import Lobby from '@/components/interview/Lobby';
import CodingArena from '@/components/interview/CodingArena';
import VoiceArena from '@/components/interview/VoiceArena';
import RoomProgress from '@/components/interview/RoomProgress';
import ResultsView from '@/components/interview/ResultsView';
import InterviewLoadingScreen from '@/components/interview/InterviewLoadingScreen';
import { getPlayerId, loadRoomSetup, saveRoomSetup, Me, RoomState } from '@/lib/room-session';

const SOCKET_URL = process.env.NEXT_PUBLIC_BACKEND_URL || 'http://localhost:5000';

export default function InterviewPage({ params: paramsPromise }: { params: Promise<{ roomId: string }> }) {
  const roomId = use(paramsPromise).roomId.toUpperCase();
  const [room, setRoom] = useState<RoomState | null>(null);
  const [me, setMe] = useState<Me | null>(null);
  const [askName, setAskName] = useState(false);
  const [name, setName] = useState('');
  const [joinError, setJoinError] = useState<{ code: string; error: string } | null>(null);
  const [online, setOnline] = useState(false);
  const [timeRemaining, setTimeRemaining] = useState<number | null>(null);
  const [isDarkMode, setIsDarkMode] = useState(false);
  const socketRef = useRef<Socket | null>(null);
  const endsAt = useRef<number | null>(null);

  const receiveRoom = useCallback((next: RoomState) => {
    setRoom(next);
    endsAt.current = next.secondsLeft === null ? null : Date.now() + next.secondsLeft * 1000;
    setTimeRemaining(next.secondsLeft);
  }, []);

  const join = useCallback((username: string) => {
    const socket = socketRef.current;
    if (!socket) return;
    socket.emit('join-room', { roomId, username, playerId: getPlayerId(roomId), config: loadRoomSetup(roomId)?.config }, (res: any) => {
      if (res.ok) {
        // Remember only the name from here on, so a refresh can never re-create an ended room.
        saveRoomSetup(roomId, { name: res.you.name });
        setJoinError(null); setAskName(false); setMe(res.you); receiveRoom(res.room);
      } else if (res.code === 'name') setAskName(true);
      else setJoinError(res);
    });
  }, [roomId, receiveRoom]);

  useEffect(() => {
    const socket = io(SOCKET_URL);
    socketRef.current = socket;
    // Also runs after a dropped connection, which puts us back where we were.
    socket.on('connect', () => { setOnline(true); join(loadRoomSetup(roomId)?.name || ''); });
    socket.on('disconnect', () => setOnline(false));
    socket.on('room-update', receiveRoom);
    socket.on('you', setMe);
    socket.on('replaced', () => { setJoinError({ code: 'replaced', error: 'You opened this interview in another tab. Continue there.' }); socket.disconnect(); });
    return () => { socket.disconnect(); };
  }, [roomId, join, receiveRoom]);

  useEffect(() => {
    const timer = setInterval(() => {
      if (endsAt.current !== null) setTimeRemaining(Math.max(0, Math.round((endsAt.current - Date.now()) / 1000)));
    }, 1000);
    return () => clearInterval(timer);
  }, []);

  const send = useCallback((event: string, data: object = {}) => new Promise<any>((resolve) => {
    const socket = socketRef.current;
    if (!socket?.connected) return resolve({ ok: false, error: 'You are offline. Your work is kept; try again once you reconnect.' });
    socket.timeout(60000).emit(event, data, (err: Error | null, res: any) => resolve(err ? { ok: false, error: 'The server did not answer. Please try again.' } : res));
  }), []);

  const leave = async () => { await send('leave-room'); window.location.assign('/'); };

  if (joinError || askName) {
    return (
      <main className="grid min-h-screen place-items-center bg-white p-6 font-sans text-slate-900">
        <div className="w-full max-w-sm space-y-5">
          {joinError ? (
            <>
              <h1 className="text-2xl font-semibold">{joinError.code === 'full' ? 'Room full' : joinError.code === 'replaced' ? 'Open elsewhere' : 'Can’t join this room'}</h1>
              <p className="text-sm text-slate-600">{joinError.error}</p>
              <Button asChild className="h-11 w-full rounded-xl bg-orange-600 text-white hover:bg-orange-700"><Link href="/">Set up a new interview</Link></Button>
            </>
          ) : (
            <form className="space-y-5" onSubmit={(e) => { e.preventDefault(); if (name.trim()) { saveRoomSetup(roomId, { name: name.trim() }); join(name.trim()); } }}>
              <h1 className="text-2xl font-semibold">Join room {roomId}</h1>
              <label className="block space-y-2 text-sm text-slate-600">
                <span>Your name, as others will see it</span>
                <Input autoFocus value={name} onChange={(e) => setName(e.target.value)} maxLength={40} className="h-12 rounded-xl" />
              </label>
              <Button type="submit" disabled={!name.trim()} className="h-11 w-full rounded-xl bg-orange-600 text-white hover:bg-orange-700">Join room</Button>
            </form>
          )}
        </div>
      </main>
    );
  }
  if (!room || !me) return <InterviewLoadingScreen title="Joining the room" subtitle="Connecting you to the interview..." />;

  const dark = isDarkMode && me.stage === 'coding';
  return (
    <div className="flex min-h-screen flex-col bg-white">
      <InterviewNavbar roomId={roomId} phase={me.stage} timeRemaining={me.stage === 'coding' || me.stage === 'voice' ? timeRemaining : null} isDarkMode={dark} onLeave={leave} />
      {!online && <p role="status" className="bg-amber-100 px-4 py-2 text-center text-xs font-medium text-amber-900">Connection lost. Reconnecting; your work is kept.</p>}
      {(me.stage === 'coding' || me.stage === 'voice') && <RoomProgress room={room} meId={me.id} isDarkMode={dark} />}

      <main className="flex min-h-0 flex-1 flex-col">
        {me.stage === 'lobby' && <Lobby room={room} meId={me.id} onReady={(isReady) => send('player-ready', { isReady })} />}
        {me.stage !== 'lobby' && me.stage !== 'results' && !me.content && (
          room.contentError
            ? <div className="m-auto space-y-4 p-8 text-center"><p className="text-sm text-slate-700">{room.contentError}</p><Button onClick={() => send('retry-content')} className="rounded-xl bg-orange-600 text-white hover:bg-orange-700">Try again</Button></div>
            : <InterviewLoadingScreen title="Preparing your questions" subtitle="Each coding problem is checked before you see it. The clock starts when they are ready." />
        )}
        {me.stage === 'coding' && me.content && (
          <CodingArena
            key={me.questionIndex}
            roomId={roomId}
            problem={me.content.dsa[me.questionIndex]}
            questionIndex={me.questionIndex}
            questionCount={me.content.dsa.length}
            draft={me.drafts[me.questionIndex]}
            timeRemaining={timeRemaining}
            isDarkMode={isDarkMode}
            setIsDarkMode={setIsDarkMode}
            onDraft={(language, code) => { send('save-draft', { questionIndex: me.questionIndex, language, code }); }}
            onSubmit={(language, code, final) => send('submit-code', { questionIndex: me.questionIndex, language, code, final })}
          />
        )}
        {me.stage === 'voice' && me.content && <VoiceArena questions={me.content.voice} onFinish={(answers) => send('finish-voice', { answers })} />}
        {me.stage === 'results' && <ResultsView roomId={roomId} room={room} meId={me.id} />}
      </main>
    </div>
  );
}
