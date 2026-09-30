import { z } from 'zod';
import {
  renderPrompt,
  type TranslationContext,
  type LLMProvider,
  type JobResult,
} from '@ghien-audio/core';
const entitySchema = z.object({
  entities: z
    .array(
      z.object({
        sourceText: z.string().min(1),
        vietnameseText: z.string().min(1),
        entityType: z.enum([
          'CHARACTER',
          'LOCATION',
          'ORGANIZATION',
          'ITEM',
          'SKILL',
          'TITLE',
          'RANK',
          'CULTIVATION_LEVEL',
          'TERM',
          'OTHER',
        ]),
      }),
    )
    .max(200),
});
export async function translate(
  context: TranslationContext,
  llm: LLMProvider,
  progress: (value: number) => Promise<void>,
): Promise<JobResult> {
  const variables = {
    sourceText: context.rawText,
    translatedText: '',
    glossary: JSON.stringify(context.glossary),
    entities: JSON.stringify(context.entities),
    recentSummaries: context.recentSummaries.join('\n'),
    style: context.novel.translationStyle,
  };
  const prompt = (type: string) => {
    const template = context.prompts[type];
    if (!template) throw new Error(`No active prompt: ${type}`);
    return renderPrompt(template.body, variables);
  };
  const extracted = await llm.structuredOutput(
    { prompt: prompt('ENTITY_EXTRACTION') },
    entitySchema,
  );
  variables.entities = JSON.stringify([...context.entities, ...extracted.entities]);
  await progress(15);
  const translationType =
    context.novel.sourceLanguage === 'en'
      ? 'TRANSLATE_EN_TO_VI'
      : context.novel.sourceLanguage === 'zh'
        ? 'TRANSLATE_ZH_TO_VI'
        : null;
  if (!translationType) throw new Error('No translation prompt configured for source language');
  let tokensIn = 0,
    tokensOut = 0,
    cost = 0,
    model = '';
  for (const [type, percent] of [
    [translationType, 45],
    ['TRANSLATION_REVIEW', 70],
    ['STYLE_EDITOR', 85],
  ] as const) {
    const result = await llm.generate({ prompt: prompt(type) });
    variables.translatedText = result.text;
    tokensIn += result.inputTokens;
    tokensOut += result.outputTokens;
    cost += result.costUsd;
    model = result.model;
    await progress(percent);
  }
  const summary = await llm.generate({ prompt: prompt('CHAPTER_SUMMARY') });
  return {
    kind: 'TRANSLATE',
    text: variables.translatedText,
    summary: summary.text,
    entities: extracted.entities,
    provider: llm.name,
    model,
    inputTokens: tokensIn + summary.inputTokens,
    outputTokens: tokensOut + summary.outputTokens,
    costUsd: cost + summary.costUsd,
  };
}
