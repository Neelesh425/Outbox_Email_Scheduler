import { useAuth } from '../context/AuthContext';
import { queueDashboardUrl } from '../lib/api';
import { Button } from './ui/Button';
import { SlackConnect } from './SlackConnect';

export function Header() {
  const { user, logout } = useAuth();
  if (!user) return null;
  const initial = user.name.charAt(0).toUpperCase();

  return (
    <header className="border-b border-line bg-white">
      <div className="mx-auto flex max-w-6xl items-center justify-between gap-4 px-6 py-3.5">
        <div className="flex items-center gap-2.5 text-lg font-extrabold">
          <span className="flex h-8 w-8 items-center justify-center rounded-lg bg-brand text-white">R</span>
          ReachInbox
        </div>
        <div className="flex items-center gap-3">
          <a href={queueDashboardUrl} target="_blank" rel="noreferrer" className="hidden text-sm font-semibold text-ink-soft hover:text-ink sm:block">
            Queue monitor
          </a>
          <SlackConnect />
          <div className="flex items-center gap-3 border-l border-line pl-4">
            {user.avatar ? (
              <img src={user.avatar} alt="" referrerPolicy="no-referrer" className="h-9 w-9 rounded-full object-cover" />
            ) : (
              <span className="flex h-9 w-9 items-center justify-center rounded-full bg-brand-tint font-bold text-brand">{initial}</span>
            )}
            <div className="hidden leading-tight sm:block">
              <div className="text-sm font-bold">{user.name}</div>
              <div className="text-xs text-ink-faint">{user.email}</div>
            </div>
            <Button variant="secondary" onClick={() => void logout()}>Log out</Button>
          </div>
        </div>
      </div>
    </header>
  );
}
