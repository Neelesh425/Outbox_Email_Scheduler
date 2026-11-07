import { Client } from '@elastic/elasticsearch';
import { env } from '../config/env';

export const INDEX = 'emails';
const es = new Client({ node: env.elasticUrl });

export interface EmailDoc {
  id: string;
  userId: string;
  to: string;
  subject: string;
  body: string;
  status: string;
  senderEmail?: string;
  scheduledAt: string;
  sentAt?: string | null;
}

/** Elasticsearch is a secondary read-model: failures are logged, never fatal to sending. */
const safe = async <T>(label: string, fn: () => Promise<T>): Promise<T | undefined> => {
  try {
    return await fn();
  } catch (err) {
    console.error(`[elastic] ${label} failed:`, (err as Error).message);
    return undefined;
  }
};

export const ensureIndex = () =>
  safe('ensureIndex', async () => {
    const exists = await es.indices.exists({ index: INDEX });
    if (!exists) {
      await es.indices.create({
        index: INDEX,
        mappings: {
          properties: {
            id: { type: 'keyword' },
            userId: { type: 'keyword' },
            to: { type: 'text', fields: { raw: { type: 'keyword' } } },
            subject: { type: 'text' },
            body: { type: 'text' },
            status: { type: 'keyword' },
            senderEmail: { type: 'keyword' },
            scheduledAt: { type: 'date' },
            sentAt: { type: 'date' },
          },
        },
      });
    }
  });

export const indexEmails = (docs: EmailDoc[]) =>
  safe('bulk index', async () => {
    for (let i = 0; i < docs.length; i += 1000) {
      const chunk = docs.slice(i, i + 1000);
      await es.bulk({
        refresh: false,
        operations: chunk.flatMap((d) => [{ index: { _index: INDEX, _id: d.id } }, d]),
      });
    }
  });

export const updateEmailDoc = (id: string, doc: Partial<EmailDoc>) =>
  safe('update', () => es.update({ index: INDEX, id, doc, doc_as_upsert: false }));

export async function searchEmails(userId: string, q: string, statuses: string[], size = 50) {
  const res = await safe('search', () =>
    es.search<EmailDoc>({
      index: INDEX,
      size,
      sort: [{ scheduledAt: 'desc' }],
      query: {
        bool: {
          filter: [{ term: { userId } }, { terms: { status: statuses } }],
          must: [
            {
              multi_match: {
                query: q,
                fields: ['to^2', 'subject^2', 'body'],
                fuzziness: 'AUTO',
              },
            },
          ],
        },
      },
    }),
  );
  if (!res) return { total: 0, hits: [] as EmailDoc[] };
  const total = typeof res.hits.total === 'number' ? res.hits.total : res.hits.total?.value ?? 0;
  return { total, hits: res.hits.hits.map((h) => h._source!).filter(Boolean) };
}
