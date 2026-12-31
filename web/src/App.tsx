import { useEffect, useState } from 'react';
import { Route, Routes, useLocation } from 'react-router';
import { api } from './lib/api';
import { useScreenMotion } from './lib/motion';
import { useOfflineCopy } from './lib/offlineCopy';
import { forgetSaved, hasSavedAnswers } from './lib/saved';
import { useScreenScroll } from './lib/scroll';
import { SignIn } from './screens/SignIn';
import { Activities } from './screens/Activities';
import { Calendar } from './screens/Calendar';
import { Chats } from './screens/Chats';
import { Goals } from './screens/Goals';
import { SleepGoals } from './screens/SleepGoals';
import { Progress } from './screens/Progress';
import { MemoryScreen } from './screens/Memory';
import { Settings } from './screens/Settings';
import { Sleep } from './screens/Sleep';
import { NewThread, Thread } from './screens/Thread';
import { Today } from './screens/Today';
import { Widgets } from './screens/Widgets';
import { TabBar } from './ui/TabBar';
import { ToastProvider } from './ui/Toast';

type Access = { signedIn: boolean; passkey: boolean };

/** Saved answers mean there was a session: the app opens with them while the server confirms it, or without signal. */
const ASSUMED: Access = { signedIn: true, passkey: false };

function useAccess(): [Access | null, () => void] {
  const [access, setAccess] = useState<Access | null>(() => (hasSavedAnswers() ? ASSUMED : null));
  useEffect(() => {
    const ask = () => api<Access>('/auth/me');
    ask().then((answer) => {
      if (!answer.signedIn) forgetSaved();
      setAccess(answer);
    }, () => setAccess(ASSUMED));
    const signedOut = () => {
      forgetSaved();
      return ask();
    };
    const out = () => void signedOut().then(({ passkey }) => setAccess({ signedIn: false, passkey }), () => setAccess({ signedIn: false, passkey: false }));
    window.addEventListener('panel:signed-out', out);
    return () => window.removeEventListener('panel:signed-out', out);
  }, []);
  return [access, () => setAccess((a) => ({ passkey: a?.passkey ?? false, signedIn: true }))];
}

export function App() {
  const [access, markSignedIn] = useAccess();
  if (access === null) return null;
  if (!access.signedIn) {
    return (
      <>
        <div className="glow" aria-hidden="true"><i /><i /><i /></div>
        <main><SignIn passkey={access.passkey} onSignedIn={markSignedIn} /></main>
      </>
    );
  }
  return <SignedInApp />;
}

function SignedInApp() {
  useScreenScroll();
  useOfflineCopy();
  const { pathname } = useLocation();
  const motion = useScreenMotion();
  return (
    <ToastProvider>
      <div className="glow" aria-hidden="true"><i /><i /><i /></div>
      <main>
        {/* A new key per screen replays its entrance animation. */}
        <div key={pathname} className={motion}>
        <Routes>
          <Route path="/" element={<Today />} />
          <Route path="/calendario" element={<Calendar />} />
          <Route path="/chat" element={<Chats />} />
          <Route path="/chat/nueva" element={<NewThread />} />
          <Route path="/chat/semana/:week" element={<NewThread />} />
          <Route path="/chat/:id" element={<Thread />} />
          <Route path="/progreso" element={<Progress />} />
          <Route path="/sueno" element={<Sleep />} />
          <Route path="/ajustes" element={<Settings />} />
          <Route path="/ajustes/metas" element={<Goals />} />
          <Route path="/ajustes/memoria" element={<MemoryScreen />} />
          <Route path="/ajustes/metas-sueno" element={<SleepGoals />} />
          <Route path="/ajustes/widgets" element={<Widgets />} />
          <Route path="/actividades" element={<Activities />} />
          <Route path="*" element={<Today />} />
        </Routes>
        </div>
      </main>
      <TabBar />
    </ToastProvider>
  );
}
