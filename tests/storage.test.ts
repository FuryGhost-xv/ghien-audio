import { describe, it, expect } from 'vitest';
import { safeStoragePath } from '@ghien-audio/storage';
import { localEndpoint } from '../apps/worker/src/providers.js';
describe('provider and storage boundaries', () => {
  it('refuses traversal and absolute keys', () => {
    for (const key of [
      '../secret',
      'novels/../../secret',
      '/etc/passwd',
      'C:\\secret',
      'a\\b',
      'a//b',
    ])
      expect(() => safeStoragePath('/storage', key)).toThrow();
    expect(safeStoragePath('/storage', 'novels/one/audio.mp3')).toContain('audio.mp3');
  });
  it('will not send a local provider call to paid or external endpoints', () => {
    for (const url of [
      'https://api.openai.com',
      'https://example.com',
      'file:///tmp/model',
      'http://user:password@localhost',
    ])
      expect(() => localEndpoint(url)).toThrow();
    expect(localEndpoint('http://127.0.0.1:11434').hostname).toBe('127.0.0.1');
  });
});
