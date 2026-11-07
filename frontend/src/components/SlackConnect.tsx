import { useCallback, useEffect, useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { api, slackConnectUrl } from '../lib/api';
import { useToast } from '../context/ToastContext';
import type { SlackStatus } from '../types';
import { Button } from './ui/Button';

export function SlackConnect() {
  const { notify } = useToast();
  const [status, setStatus] = useState<SlackStatus | null>(null);
  const [busy, setBusy] = useState(false);
  const [params, setParams] = useSearchParams();

  const refresh = useCallback(() => api.slackStatus().then(setStatus).catch(() => setStatus(null)), []);
  useEffect(() => void refresh(), [refresh]);

  // Result of the OAuth round-trip comes back as ?slack=connected|error
  useEffect(() => {
    const result = params.get('slack');
    if (!result) return;
    notify(result === 'connected' ? 'Slack connected.' : 'Slack connection failed. Try again.', result === 'connected' ? 'success' : 'error');
    params.delete('slack');
    setParams(params, { replace: true });
    void refresh();
  }, [params, setParams, notify, refresh]);

  const run = async (fn: () => Promise<unknown>, ok: string) => {
    setBusy(true);
    try {
      await fn();
      notify(ok, 'success');
      await refresh();
    } catch (e) {
      notify((e as Error).message, 'error');
    } finally {
      setBusy(false);
    }
  };

  if (!status) return null;
  if (!status.connected) {
    return (
      <Button variant="secondary" onClick={() => (window.location.href = slackConnectUrl)}>
        Connect Slack
      </Button>
    );
  }
  return (
    <div className="flex items-center gap-1">
      <span className="hidden text-xs font-semibold text-brand-dark md:inline">
        Slack {status.channel ?? 'connected'}
      </span>
      <Button variant="ghost" loading={busy} onClick={() => void run(api.slackTest, 'Test message sent to Slack.')}>
        Send test
      </Button>
      <Button variant="ghost" disabled={busy} onClick={() => void run(api.slackDisconnect, 'Slack disconnected.')}>
        Disconnect
      </Button>
    </div>
  );
}
