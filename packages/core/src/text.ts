import { createHash } from 'node:crypto';
import { DomainError } from './state';
export function hashText(text: string): string {
  return createHash('sha256').update(text).digest('hex');
}
export function normalizeText(text: string): string {
  return text
    .normalize('NFC')
    .replace(/\r\n?/g, '\n')
    .replace(/[\t ]+/g, ' ')
    .trim();
}
export function segmentText(text: string, maxLength = 600): string[] {
  if (maxLength < 40)
    throw new DomainError('INVALID_SEGMENT_SIZE', 'Segment size must be at least 40 characters.');
  const units = normalizeText(text)
      .split(/(?<=[.!?。！？…])\s+|\n+/u)
      .filter(Boolean),
    result: string[] = [];
  let current = '';
  for (const unit of units) {
    const words = unit.split(/\s+/u);
    for (let word of words) {
      while (word.length > maxLength) {
        if (current) {
          result.push(current);
          current = '';
        }
        result.push(word.slice(0, maxLength));
        word = word.slice(maxLength);
      }
      if (!word) continue;
      if (current.length + word.length + 1 > maxLength) {
        result.push(current);
        current = word;
      } else current = current ? `${current} ${word}` : word;
    }
    if (current.length > maxLength * 0.7) {
      result.push(current);
      current = '';
    }
  }
  if (current) result.push(current);
  return result;
}
export interface PronunciationRule {
  novelId: string | null;
  displayText: string;
  spokenText: string;
  wholeWord: boolean;
  caseSensitive: boolean;
  priority: number;
}
export function applyPronunciation(text: string, rules: PronunciationRule[]): string {
  const chosen = new Map<string, PronunciationRule>();
  for (const rule of [...rules].sort(
    (a, b) => Number(Boolean(a.novelId)) - Number(Boolean(b.novelId)) || a.priority - b.priority,
  ))
    chosen.set(rule.displayText.toLocaleLowerCase(), rule);
  let result = text;
  for (const rule of [...chosen.values()].sort(
    (a, b) => b.priority - a.priority || b.displayText.length - a.displayText.length,
  )) {
    const escaped = rule.displayText.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
    const pattern = rule.wholeWord ? `(?<![\\p{L}\\p{N}_])${escaped}(?![\\p{L}\\p{N}_])` : escaped;
    result = result.replace(
      new RegExp(pattern, rule.caseSensitive ? 'gu' : 'giu'),
      () => rule.spokenText,
    );
  }
  return result;
}
export function renderPrompt(body: string, variables: Record<string, string>): string {
  return body.replace(/\{\{(\w+)\}\}/g, (_all, key: string) => {
    const value = variables[key];
    if (value === undefined)
      throw new DomainError('PROMPT_VARIABLE_MISSING', `Missing prompt variable ${key}`);
    return value;
  });
}
