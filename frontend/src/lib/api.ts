import type {
  EmailItem, EmailKind, Paginated, ScheduleRequest, ScheduleResponse, SlackStatus, User,
} from '../types';

const BASE = import.meta.env.VITE_API_URL ?? 'http://localhost:4000';

export class ApiError extends Error {
  constructor(message: string, public status: number) {
    super(message);
  }
}

async function request<T>(path: string, init: RequestInit = {}): Promise<T> {
  const res = await fetch(`${BASE}${path}`, {
    credentials: 'include',
    headers: { 'Content-Type': 'application/json' },
    ...init,
  });
  if (!res.ok) {
    const body = await res.json().catch(() => ({}));
    throw new ApiError(body.error ?? `Request failed (${res.status})`, res.status);
  }
  return res.json() as Promise<T>;
}

export const loginUrl = `${BASE}/auth/google`;
export const slackConnectUrl = `${BASE}/api/slack/connect`;
export const queueDashboardUrl = `${BASE}/admin/queues`;

export const api = {
  me: () => request<User>('/auth/me'),
  logout: () => request<{ ok: boolean }>('/auth/logout', { method: 'POST' }),
  schedule: (payload: ScheduleRequest) =>
    request<ScheduleResponse>('/api/emails/schedule', { method: 'POST', body: JSON.stringify(payload) }),
  list: (kind: EmailKind, page = 1, limit = 20) =>
    request<Paginated<EmailItem>>(`/api/emails/${kind}?page=${page}&limit=${limit}`),
  search: (kind: EmailKind, q: string) =>
    request<Paginated<EmailItem>>(`/api/emails/search?kind=${kind}&q=${encodeURIComponent(q)}`),
  slackStatus: () => request<SlackStatus>('/api/slack/status'),
  slackDisconnect: () => request<{ ok: boolean }>('/api/slack', { method: 'DELETE' }),
  slackTest: () => request<{ ok: boolean }>('/api/slack/test', { method: 'POST' }),
};
