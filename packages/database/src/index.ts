import type { User, Voice } from '@ghien-audio/core';
import { JobDatabase } from './jobs';
import { voiceColumns } from './base';
export { LeaseLostError } from './jobs';
export class Database extends JobDatabase {
  async getUserByEmail(email: string): Promise<User | null> {
    return (
      (
        await this.query<User>(
          'SELECT id,email,password_hash AS "passwordHash",role,disabled FROM users WHERE lower(email)=lower($1)',
          [email],
        )
      ).rows[0] ?? null
    );
  }
  async createUser(input: {
    email: string;
    passwordHash: string;
    role?: User['role'];
  }): Promise<User> {
    return (
      await this.query<User>(
        'INSERT INTO users(email,password_hash,role) VALUES(lower($1),$2,$3) RETURNING id,email,password_hash AS "passwordHash",role,disabled',
        [input.email, input.passwordHash, input.role ?? 'ADMIN'],
      )
    ).rows[0]!;
  }
  async createSession(tokenHash: string, userId: string, expiresAt: Date): Promise<void> {
    await this.query('INSERT INTO sessions(token_hash,user_id,expires_at) VALUES($1,$2,$3)', [
      tokenHash,
      userId,
      expiresAt,
    ]);
  }
  async getSession(tokenHash: string): Promise<User | null> {
    return (
      (
        await this.query<User>(
          'SELECT u.id,u.email,u.password_hash AS "passwordHash",u.role,u.disabled FROM sessions s JOIN users u ON u.id=s.user_id WHERE s.token_hash=$1 AND s.expires_at>now() AND u.disabled=false',
          [tokenHash],
        )
      ).rows[0] ?? null
    );
  }
  async deleteSession(tokenHash: string): Promise<void> {
    await this.query('DELETE FROM sessions WHERE token_hash=$1', [tokenHash]);
  }
  async createVoice(input: {
    name: string;
    provider: string;
    providerVoiceId: string;
    language?: string;
    description?: string;
    defaultSpeed?: number;
  }): Promise<Voice> {
    return (
      await this.query<Voice>(
        `INSERT INTO voices(name,provider,provider_voice_id,language,description,default_speed) VALUES($1,$2,$3,$4,$5,$6) ON CONFLICT(provider,provider_voice_id) DO UPDATE SET name=EXCLUDED.name,language=EXCLUDED.language,description=EXCLUDED.description,default_speed=EXCLUDED.default_speed,enabled=true,updated_at=now() RETURNING ${voiceColumns}`,
        [
          input.name,
          input.provider,
          input.providerVoiceId,
          input.language ?? 'vi',
          input.description ?? '',
          input.defaultSpeed ?? 1,
        ],
      )
    ).rows[0]!;
  }
  async getProgress(listenerId: string) {
    return (await this.getLibrary(listenerId)).progress;
  }
}
