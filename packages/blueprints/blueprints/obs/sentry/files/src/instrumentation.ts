import * as Sentry from '@sentry/node';
import { config } from 'dotenv';

config({ quiet: true });

Sentry.init({ dsn: process.env.SENTRY_DSN, environment: process.env.NODE_ENV });
