export interface User {
  id: string;
  email: string;
  name: string;
  avatar: string | null;
}

export type EmailStatus = 'scheduled' | 'processing' | 'sent' | 'failed';
export type EmailKind = 'scheduled' | 'sent';

export interface EmailItem {
  id: string;
  to: string;
  subject: string;
  status: EmailStatus;
  scheduledAt: string;
  sentAt: string | null;
  senderEmail: string | null;
  previewUrl: string | null;
  error: string | null;
}

export interface Paginated<T> {
  data: T[];
  total: number;
}

export interface ScheduleRequest {
  subject: string;
  body: string;
  recipients: string[];
  startTime: string;
  delaySeconds: number;
  hourlyLimit: number;
}

export interface ScheduleResponse {
  campaignId: string;
  scheduled: number;
  skippedInvalid: number;
  effectiveHourlyLimit: number;
  maxHourlyLimitPerSender: number;
}

export interface SlackStatus {
  connected: boolean;
  channel: string | null;
  team: string | null;
}
