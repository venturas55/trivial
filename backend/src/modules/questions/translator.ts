import { createHash } from 'node:crypto';
import { AccessKey, Translator } from '@translated/lara';
import type { QuestionProvider } from '@prisma/client';
import { env } from '../../config/env.js';
import { prisma } from '../../db/prisma.js';
import type { NormalizedQuestion } from './types.js';

export type TranslatedQuestion = {
  prompt: string;
  options: string[];
  language: string;
  translated: boolean;
};

async function callLibreTranslate(texts: string[], targetLang: string): Promise<string[]> {
  const body: Record<string, unknown> = {
    q: texts,
    source: 'auto',
    target: targetLang,
    format: 'text',
  };
  if (env.TRANSLATION_API_KEY) body.api_key = env.TRANSLATION_API_KEY;

  const response = await fetch(`${env.LIBRETRANSLATE_URL.replace(/\/$/, '')}/translate`, {
    method: 'POST',
    headers: { 'Content-Type': 'application/json' },
    body: JSON.stringify(body),
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`LibreTranslate HTTP ${response.status}`);
  const data = (await response.json()) as { translatedText?: string | string[] };
  const translated = Array.isArray(data.translatedText)
    ? data.translatedText
    : typeof data.translatedText === 'string'
      ? [data.translatedText]
      : [];
  if (translated.length !== texts.length) throw new Error('Traducción incompleta');
  return translated.map((text, i) => text?.trim() || texts[i]);
}

async function callDeepL(texts: string[], targetLang: string): Promise<string[]> {
  if (!env.TRANSLATION_API_KEY) throw new Error('DeepL requiere TRANSLATION_API_KEY');
  const params = new URLSearchParams();
  for (const text of texts) params.append('text', text);
  params.set('target_lang', targetLang.toUpperCase());

  const response = await fetch('https://api-free.deepl.com/v2/translate', {
    method: 'POST',
    headers: {
      Authorization: `DeepL-Auth-Key ${env.TRANSLATION_API_KEY}`,
      'Content-Type': 'application/x-www-form-urlencoded',
    },
    body: params,
    signal: AbortSignal.timeout(12_000),
  });
  if (!response.ok) throw new Error(`DeepL HTTP ${response.status}`);
  const data = (await response.json()) as { translations?: Array<{ text?: string }> };
  const translated = (data.translations ?? []).map((t) => t.text?.trim() ?? '');
  if (translated.length !== texts.length || translated.some((t) => !t)) {
    throw new Error('Traducción incompleta');
  }
  return translated;
}

let lara: Translator | undefined;

async function callLara(texts: string[], targetLang: string): Promise<string[]> {
  lara ??= new Translator(new AccessKey(env.LARA_ACCESS_KEY_ID, env.LARA_ACCESS_KEY_SECRET), {
    connectionTimeoutMs: 12_000,
  });
  const target = targetLang === 'es' ? 'es-ES' : targetLang;
  const { translation } = await lara.translate(texts, 'en-US', target);
  if (!Array.isArray(translation) || translation.length !== texts.length ||
      translation.some((text) => typeof text !== 'string' || !text.trim())) {
    throw new Error('Traducción incompleta');
  }
  return translation.map((text) => text.trim());
}

const translators = { deepl: callDeepL, libretranslate: callLibreTranslate, lara: callLara };

/**
 * Traduce prompt + opciones al vuelo con caché persistente por
 * (proveedor, hash normalizado, idioma destino). Si falla, devuelve el original.
 */
export async function translateQuestion(
  question: NormalizedQuestion,
  targetLang: string = env.TRANSLATION_TARGET_LANG,
): Promise<TranslatedQuestion> {
  const original = {
    prompt: question.prompt,
    options: question.options,
    language: 'en',
    translated: false,
  };
  if (env.TRANSLATION_PROVIDER === 'none') return original;

  // Guardar en orden estable y restaurar el orden del turno al leer.
  const sortedOptions = [...question.options].sort();
  const restoreOrder = (options: string[]) =>
    question.options.map((option) => options[sortedOptions.indexOf(option)]);
  const normalizedHash = createHash('sha256')
    .update(JSON.stringify([env.TRANSLATION_PROVIDER, question.normalizedHash, sortedOptions]))
    .digest('hex');
  const cached = await prisma.questionTranslation.findUnique({
    where: {
      provider_normalizedHash_targetLang: {
        provider: question.provider as QuestionProvider,
        normalizedHash,
        targetLang,
      },
    },
  });
  if (cached) {
    const options = cached.translatedOptionsJson;
    if (Array.isArray(options) && options.length === question.options.length) {
      return {
        prompt: cached.translatedPrompt,
        options: restoreOrder(options.map(String)),
        language: targetLang,
        translated: true,
      };
    }
  }

  try {
    const texts = [question.prompt, ...sortedOptions];
    const translated = await translators[env.TRANSLATION_PROVIDER](texts, targetLang);

    const prompt = translated[0];
    const options = translated.slice(1);
    await prisma.questionTranslation.upsert({
      where: {
        provider_normalizedHash_targetLang: {
          provider: question.provider as QuestionProvider,
          normalizedHash,
          targetLang,
        },
      },
      create: {
        provider: question.provider,
        providerQuestionId: question.providerQuestionId,
        normalizedHash,
        targetLang,
        translatedPrompt: prompt,
        translatedOptionsJson: options,
      },
      update: {
        translatedPrompt: prompt,
        translatedOptionsJson: options,
      },
    });

    return { prompt, options: restoreOrder(options), language: targetLang, translated: true };
  } catch (err) {
    console.warn(
      `[translation] fallback a inglés (${env.TRANSLATION_PROVIDER}): ${
        env.TRANSLATION_PROVIDER !== 'lara' && err instanceof Error ? err.message : 'error'
      }`,
    );
    return original;
  }
}
