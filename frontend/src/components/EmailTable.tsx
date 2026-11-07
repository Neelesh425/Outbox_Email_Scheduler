import { formatDateTime } from '../lib/format';
import type { EmailItem, EmailKind } from '../types';
import { StatusBadge } from './ui/Badge';
import { Spinner } from './ui/Spinner';
import { EmptyState } from './EmptyState';
import { ReactNode } from 'react';

interface Props {
  kind: EmailKind;
  items: EmailItem[];
  loading: boolean;
  error: string | null;
  emptyAction?: ReactNode;
  searching: boolean;
}

export function EmailTable({ kind, items, loading, error, emptyAction, searching }: Props) {
  if (loading) {
    return (
      <div className="flex items-center justify-center gap-3 py-20 text-ink-soft">
        <Spinner /> Loading emails…
      </div>
    );
  }
  if (error) {
    return <EmptyState title="Couldn't load emails" description={error} />;
  }
  if (items.length === 0) {
    return searching ? (
      <EmptyState title="No matches" description="Try a different recipient, subject, or keyword." />
    ) : kind === 'scheduled' ? (
      <EmptyState
        title="Nothing scheduled yet"
        description="Upload a list of leads and pick a start time. Scheduled emails show up here."
        action={emptyAction}
      />
    ) : (
      <EmptyState title="No sent emails yet" description="Emails appear here as soon as they are delivered." />
    );
  }

  const timeLabel = kind === 'scheduled' ? 'Scheduled time' : 'Sent time';
  return (
    <div className="overflow-x-auto">
      <table className="w-full min-w-[640px] text-left text-sm">
        <thead className="text-xs text-ink-faint">
          <tr className="border-b border-line">
            <th className="px-5 py-3 font-semibold">Email</th>
            <th className="px-5 py-3 font-semibold">Subject</th>
            <th className="px-5 py-3 font-semibold">{timeLabel}</th>
            <th className="px-5 py-3 font-semibold">Status</th>
          </tr>
        </thead>
        <tbody>
          {items.map((e) => (
            <tr key={e.id} className="border-b border-line/70 last:border-0 hover:bg-canvas/60">
              <td className="px-5 py-3.5 font-semibold">{e.to}</td>
              <td className="max-w-xs truncate px-5 py-3.5 text-ink-soft">{e.subject}</td>
              <td className="whitespace-nowrap px-5 py-3.5 text-ink-soft">
                {formatDateTime(kind === 'scheduled' ? e.scheduledAt : e.sentAt ?? e.scheduledAt)}
              </td>
              <td className="px-5 py-3.5">
                <div className="flex items-center gap-2">
                  <StatusBadge status={e.status} />
                  {e.previewUrl && (
                    <a href={e.previewUrl} target="_blank" rel="noreferrer" className="text-xs font-semibold text-brand hover:underline">
                      Preview
                    </a>
                  )}
                </div>
              </td>
            </tr>
          ))}
        </tbody>
      </table>
    </div>
  );
}
