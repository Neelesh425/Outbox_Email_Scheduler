import { useCallback, useEffect, useState } from 'react';
import { api } from '../lib/api';
import type { EmailItem, EmailKind } from '../types';

const POLL_MS = 10_000;

/** Loads a list (or Elasticsearch results when `query` is set), polling for live status updates. */
export function useEmails(kind: EmailKind, query: string, refreshKey: number) {
  const [items, setItems] = useState<EmailItem[]>([]);
  const [total, setTotal] = useState(0);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const load = useCallback(
    async (showSpinner: boolean) => {
      if (showSpinner) setLoading(true);
      try {
        const res = query.trim() ? await api.search(kind, query.trim()) : await api.list(kind);
        setItems(res.data);
        setTotal(res.total);
        setError(null);
      } catch (e) {
        setError((e as Error).message);
      } finally {
        setLoading(false);
      }
    },
    [kind, query],
  );

  useEffect(() => {
    const debounce = setTimeout(() => void load(true), query ? 300 : 0);
    const poll = setInterval(() => void load(false), POLL_MS);
    return () => {
      clearTimeout(debounce);
      clearInterval(poll);
    };
  }, [load, query, refreshKey]);

  return { items, total, loading, error, reload: () => load(true) };
}
