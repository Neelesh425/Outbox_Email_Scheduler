import 'dotenv/config';

const str = (key: string, fallback = ''): string => process.env[key] ?? fallback;
const num = (key: string, fallback: number): number => {
  const raw = process.env[key];
  if (raw === undefined || raw === '') return fallback;
  const v = Number(raw);
  return Number.isFinite(v) ? v : fallback;
};

export const env = {
  port: num('PORT', 4000),
  frontendUrl: str('FRONTEND_URL', 'http://localhost:5173'),
  backendUrl: str('BACKEND_URL', 'http://localhost:4000'),
  databaseUrl: str('DATABASE_URL', 'postgres://reachinbox:reachinbox@localhost:5432/reachinbox'),
  redisUrl: str('REDIS_URL', 'redis://localhost:6379'),
  elasticUrl: str('ELASTICSEARCH_URL', 'http://localhost:9200'),
  jwtSecret: str('JWT_SECRET', 'dev-secret-change-me'),
  google: {
    clientId: str('GOOGLE_CLIENT_ID'),
    clientSecret: str('GOOGLE_CLIENT_SECRET'),
    redirectUri: str('GOOGLE_REDIRECT_URI', 'http://localhost:4000/auth/google/callback'),
  },
  slack: {
    clientId: str('SLACK_CLIENT_ID'),
    clientSecret: str('SLACK_CLIENT_SECRET'),
    redirectUri: str('SLACK_REDIRECT_URI'),
  },
  runWorker: str('RUN_WORKER', 'true') !== 'false',
  worker: {
    concurrency: num('WORKER_CONCURRENCY', 5),
    minDelayMs: num('MIN_DELAY_BETWEEN_SENDS_MS', 2000),
    maxEmailsPerHourPerSender: num('MAX_EMAILS_PER_HOUR_PER_SENDER', 200),
    maxAttempts: num('JOB_MAX_ATTEMPTS', 3),
  },
  senderCount: num('SENDER_COUNT', 3),
  bullBoard: { user: str('BULL_BOARD_USER'), pass: str('BULL_BOARD_PASS') },
};
