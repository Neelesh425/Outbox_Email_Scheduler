import { migrate } from './db/migrate';
import { ensureSenders } from './services/senderService';
import { ensureIndex } from './services/elastic';

export async function bootstrap() {
  await migrate();
  await ensureSenders();
  await ensureIndex();
}
