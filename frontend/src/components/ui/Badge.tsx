import type { EmailStatus } from '../../types';

const styles: Record<EmailStatus, string> = {
  scheduled: 'bg-amber-50 text-amber-800',
  processing: 'bg-sky-50 text-sky-800',
  sent: 'bg-brand-tint text-brand-dark',
  failed: 'bg-red-50 text-red-700',
};

export function StatusBadge({ status }: { status: EmailStatus }) {
  return (
    <span className={`inline-flex rounded-full px-2.5 py-0.5 text-xs font-semibold capitalize ${styles[status]}`}>
      {status}
    </span>
  );
}
