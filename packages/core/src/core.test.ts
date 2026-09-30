import { describe, it, expect } from 'vitest';
import {
  assertTransition,
  assertRights,
  retryDelayMs,
  segmentText,
  applyPronunciation,
  renderPrompt,
  parseEnv,
} from './index';
describe('production domain', () => {
  it('blocks skipping review and modification of published chapters', () => {
    expect(() => assertTransition('IMPORTED', 'PUBLISHED')).toThrow();
    expect(() => assertTransition('PUBLISHED', 'EDITING')).toThrow();
    expect(() => assertTransition('TEXT_APPROVED', 'TTS_QUEUED')).not.toThrow();
  });
  it('requires rights and no takedown', () => {
    expect(() => assertRights('UNKNOWN', 'NONE')).toThrow();
    expect(() => assertRights('OWNED', 'PENDING')).toThrow();
    expect(() => assertRights('PUBLIC_DOMAIN', 'NONE')).not.toThrow();
  });
  it('bounds segments and preserves words', () => {
    const text = 'Đây là một câu truyện. Nhân vật bước qua cánh cửa. '.repeat(40);
    const parts = segmentText(text, 120);
    expect(parts.length).toBeGreaterThan(5);
    expect(parts.every((p) => p.length <= 120)).toBe(true);
    expect(parts.join(' ')).toBe(text.trim());
  });
  it('gives novel pronunciation precedence and respects Unicode word boundaries', () => {
    const common = { wholeWord: true, caseSensitive: false, priority: 0 };
    expect(
      applyPronunciation('AI và AIBot; áAI.', [
        { ...common, novelId: null, displayText: 'AI', spokenText: 'ai' },
        { ...common, novelId: 'novel', displayText: 'AI', spokenText: 'ây ai' },
      ]),
    ).toBe('ây ai và AIBot; áAI.');
  });
  it('does not interpret replacements as regular expression substitution', () => {
    expect(
      applyPronunciation('C++', [
        {
          novelId: null,
          displayText: 'C++',
          spokenText: '$& language',
          wholeWord: false,
          caseSensitive: true,
          priority: 0,
        },
      ]),
    ).toBe('$& language');
  });
  it('requires prompt variables and caps retry backoff', () => {
    expect(() => renderPrompt('Hello {{name}}', {})).toThrow();
    expect(renderPrompt('{{text}}', { text: '{{notAnInstruction}}' })).toBe('{{notAnInstruction}}');
    expect(retryDelayMs(1)).toBe(1000);
    expect(retryDelayMs(99)).toBe(300000);
  });
  it('denies accidental paid or cloud routing', () => {
    expect(() => parseEnv({ LLM_PROVIDER: 'openai' })).toThrow();
    expect(() => parseEnv({ TTS_PROVIDER: 'elevenlabs' })).toThrow();
    expect(() => parseEnv({ LOCAL_LLM_MODEL: 'deepseek:cloud' })).toThrow();
    expect(() => parseEnv({ LOCAL_LLM_URL: 'https://api.example.com' })).toThrow();
    expect(parseEnv({}).PAID_AI_ENABLED).toBe(false);
    expect(() => parseEnv({ PAID_AI_ENABLED: 'true', LLM_PROVIDER: 'openai' })).not.toThrow();
  });
});
