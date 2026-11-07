import nodemailer, { Transporter } from 'nodemailer';
import { SenderRow } from '../types';

const transporters = new Map<number, Transporter>();

function transporterFor(sender: SenderRow): Transporter {
  let t = transporters.get(sender.id);
  if (!t) {
    t = nodemailer.createTransport({
      host: 'smtp.ethereal.email',
      port: 587,
      secure: false,
      auth: { user: sender.smtp_user, pass: sender.smtp_pass },
    });
    transporters.set(sender.id, t);
  }
  return t;
}

export async function sendEmail(
  sender: SenderRow,
  msg: { to: string; subject: string; body: string },
): Promise<{ messageId: string; previewUrl: string | null }> {
  const info = await transporterFor(sender).sendMail({
    from: `"ReachInbox Scheduler" <${sender.email}>`,
    to: msg.to,
    subject: msg.subject,
    text: msg.body,
    html: `<div style="white-space:pre-wrap;font-family:sans-serif">${escapeHtml(msg.body)}</div>`,
  });
  return { messageId: info.messageId, previewUrl: nodemailer.getTestMessageUrl(info) || null };
}

const escapeHtml = (s: string) =>
  s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;');
