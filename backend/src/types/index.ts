export type EmailStatus = 'scheduled' | 'processing' | 'sent' | 'failed';

export interface EmailRow {
  id: string;
  campaign_id: string;
  user_id: string;
  sender_id: number;
  to_email: string;
  subject: string;
  body: string;
  seq: number;
  status: EmailStatus;
  scheduled_at: Date;
  claimed_at: Date | null;
  sent_at: Date | null;
  message_id: string | null;
  preview_url: string | null;
  error: string | null;
  hourly_limit?: number;
}

export interface SenderRow {
  id: number;
  email: string;
  smtp_user: string;
  smtp_pass: string;
}

export interface EmailJobData {
  emailId: string;
  /** Position inside the campaign – used to keep ordering when jobs are rescheduled. */
  seq: number;
}

export interface AuthUser {
  id: string;
}

declare global {
  // eslint-disable-next-line @typescript-eslint/no-namespace
  namespace Express {
    interface Request {
      user?: AuthUser;
    }
  }
}
