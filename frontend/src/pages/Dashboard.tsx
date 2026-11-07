import { useState } from 'react';
import { Header } from '../components/Header';
import { Tabs } from '../components/ui/Tabs';
import { Button } from '../components/ui/Button';
import { Input } from '../components/ui/Input';
import { EmailTable } from '../components/EmailTable';
import { ComposeModal } from '../components/ComposeModal';
import { useEmails } from '../hooks/useEmails';
import type { EmailKind } from '../types';

export default function Dashboard() {
  const [tab, setTab] = useState<EmailKind>('scheduled');
  const [query, setQuery] = useState('');
  const [composeOpen, setComposeOpen] = useState(false);
  const [refreshKey, setRefreshKey] = useState(0);
  const { items, total, loading, error } = useEmails(tab, query, refreshKey);

  const openCompose = () => setComposeOpen(true);

  return (
    <>
      <Header />
      <main className="mx-auto max-w-6xl px-6 py-8">
        <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
          <h1 className="text-2xl font-extrabold">Emails</h1>
          <Button onClick={openCompose}>Compose new email</Button>
        </div>

        <div className="rounded-2xl border border-line bg-white">
          <div className="flex flex-wrap items-end justify-between gap-4 px-5 pt-4">
            <Tabs
              tabs={[
                { id: 'scheduled', label: 'Scheduled emails' },
                { id: 'sent', label: 'Sent emails' },
              ]}
              active={tab}
              onChange={(t) => { setTab(t); setQuery(''); }}
            />
            <div className="mb-3 w-full sm:w-64">
              <Input value={query} onChange={(e) => setQuery(e.target.value)} placeholder="Search recipient, subject, body" aria-label="Search emails" />
            </div>
          </div>
          <EmailTable
            kind={tab}
            items={items}
            loading={loading}
            error={error}
            searching={!!query.trim()}
            emptyAction={<Button onClick={openCompose}>Compose new email</Button>}
          />
          {!loading && !error && items.length > 0 && (
            <p className="border-t border-line px-5 py-3 text-xs text-ink-faint">
              Showing {items.length} of {total}
            </p>
          )}
        </div>
      </main>
      <ComposeModal open={composeOpen} onClose={() => setComposeOpen(false)} onScheduled={() => { setTab('scheduled'); setRefreshKey((k) => k + 1); }} />
    </>
  );
}
