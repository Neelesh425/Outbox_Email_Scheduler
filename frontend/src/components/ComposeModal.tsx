import { ChangeEvent, FormEvent, useMemo, useState } from 'react';
import { api } from '../lib/api';
import { extractEmails } from '../lib/csv';
import { toLocalInputValue } from '../lib/format';
import { useToast } from '../context/ToastContext';
import { Button } from './ui/Button';
import { Input, Textarea } from './ui/Input';
import { Modal } from './ui/Modal';

interface Props {
  open: boolean;
  onClose: () => void;
  onScheduled: () => void;
}

const initialStart = () => toLocalInputValue(new Date(Date.now() + 5 * 60_000));

export function ComposeModal({ open, onClose, onScheduled }: Props) {
  const { notify } = useToast();
  const [subject, setSubject] = useState('');
  const [body, setBody] = useState('');
  const [fileName, setFileName] = useState('');
  const [recipients, setRecipients] = useState<string[]>([]);
  const [startTime, setStartTime] = useState(initialStart);
  const [delaySeconds, setDelaySeconds] = useState(2);
  const [hourlyLimit, setHourlyLimit] = useState(100);
  const [submitting, setSubmitting] = useState(false);

  const errors = useMemo(() => {
    const list: string[] = [];
    if (!subject.trim()) list.push('Add a subject.');
    if (!body.trim()) list.push('Write the email body.');
    if (recipients.length === 0) list.push('Upload a CSV or text file with at least one email address.');
    if (!startTime) list.push('Pick a start time.');
    return list;
  }, [subject, body, recipients, startTime]);

  const onFile = async (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setFileName(file.name);
    setRecipients(extractEmails(await file.text()));
  };

  const reset = () => {
    setSubject(''); setBody(''); setFileName(''); setRecipients([]);
    setStartTime(initialStart()); setDelaySeconds(2); setHourlyLimit(100);
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (errors.length) return notify(errors[0], 'error');
    setSubmitting(true);
    try {
      const res = await api.schedule({
        subject: subject.trim(),
        body,
        recipients,
        startTime: new Date(startTime).toISOString(),
        delaySeconds,
        hourlyLimit,
      });
      notify(`Scheduled ${res.scheduled} emails (hourly limit ${res.effectiveHourlyLimit} per sender).`, 'success');
      reset();
      onScheduled();
      onClose();
    } catch (err) {
      notify((err as Error).message, 'error');
    } finally {
      setSubmitting(false);
    }
  };

  return (
    <Modal open={open} onClose={onClose} title="Compose new email">
      <form onSubmit={submit} className="space-y-4">
        <Input label="Subject" value={subject} onChange={(e) => setSubject(e.target.value)} placeholder="Quick question about your pipeline" />
        <Textarea label="Body" rows={5} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Hi there, …" />

        <div>
          <span className="mb-1.5 block text-sm font-semibold">Leads</span>
          <label className="flex cursor-pointer items-center justify-between gap-3 rounded-lg border border-dashed border-line bg-canvas px-4 py-3 hover:border-brand">
            <span className="truncate text-sm text-ink-soft">{fileName || 'Upload a CSV or .txt file'}</span>
            <span className="rounded-md bg-white px-3 py-1 text-xs font-semibold shadow-sm">Browse</span>
            <input type="file" accept=".csv,.txt,text/csv,text/plain" className="sr-only" onChange={onFile} />
          </label>
          {fileName && (
            <p className={`mt-1.5 text-xs font-semibold ${recipients.length ? 'text-brand-dark' : 'text-red-600'}`}>
              {recipients.length
                ? `${recipients.length} email address${recipients.length === 1 ? '' : 'es'} detected`
                : 'No email addresses found in this file'}
            </p>
          )}
        </div>

        <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
          <Input label="Start time" type="datetime-local" value={startTime} onChange={(e) => setStartTime(e.target.value)} />
          <Input label="Delay between emails (s)" type="number" min={0} value={delaySeconds} onChange={(e) => setDelaySeconds(Math.max(0, Number(e.target.value)))} />
          <Input label="Hourly limit" type="number" min={1} value={hourlyLimit} onChange={(e) => setHourlyLimit(Math.max(1, Number(e.target.value)))} hint="Per sender" />
        </div>

        <div className="flex justify-end gap-2 pt-2">
          <Button type="button" variant="secondary" onClick={onClose}>Cancel</Button>
          <Button type="submit" loading={submitting}>Schedule</Button>
        </div>
      </form>
    </Modal>
  );
}
