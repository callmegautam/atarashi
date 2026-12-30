import type { Generated } from 'kysely';

export interface Database {
  users: {
    id: Generated<number>;
    email: string;
    created_at: Generated<Date>;
  };
}
