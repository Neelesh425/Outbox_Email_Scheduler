import nodemailer from 'nodemailer';
import { env } from '../config/env';
import { query } from '../db/pool';
import { SenderRow } from '../types';

/** Small delay to avoid Ethereal returning the same test account back-to-back. */
const sleep = (ms: number) => new Promise((r) => setTimeout(r, ms));

/** Provision Ethereal (fake SMTP) accounts until we have SENDER_COUNT of them. */
export async function ensureSenders(): Promise<void> {
  const existing = await query<{ count: string }>('SELECT COUNT(*)::text AS count FROM senders');
  let have = Number(existing[0].count);
  const want = env.senderCount;
  let consecutiveDupes = 0;

  while (have < want && consecutiveDupes < 4) {
    // Delay between requests so Ethereal generates distinct accounts
    await sleep(2000);
    try {
      const acc = await nodemailer.createTestAccount();
      const res = await query(
        'INSERT INTO senders (email, smtp_user, smtp_pass) VALUES ($1,$2,$3) ON CONFLICT (email) DO NOTHING RETURNING id',
        [acc.user, acc.user, acc.pass],
      );
      if (res.length > 0) {
        have++;
        consecutiveDupes = 0;
        console.log(`[senders] created Ethereal sender ${acc.user} (${have}/${want})`);
      } else {
        consecutiveDupes++;
        console.log(`[senders] duplicate Ethereal account ${acc.user}, retrying… (${consecutiveDupes}/4)`);
      }
    } catch (err) {
      console.error('[senders] failed to create test account:', (err as Error).message);
      consecutiveDupes++;
    }
  }

  if (have < want) {
    console.warn(
      `[senders] only ${have}/${want} senders provisioned. ` +
      `Ethereal may be rate-limiting. The system works with any number ≥ 1.`
    );
  }
  console.log(`[senders] ${have} Ethereal sender(s) ready`);
}

export const listSenders = () => query<SenderRow>('SELECT * FROM senders ORDER BY id ASC');

export const getSender = async (id: number): Promise<SenderRow | undefined> =>
  (await query<SenderRow>('SELECT * FROM senders WHERE id = $1', [id]))[0];
