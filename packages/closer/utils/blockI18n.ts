import {
  type BlockI18nTranslate,
  type BlockI18nValues,
  resolveEditorI18nText,
} from './blockI18nText';
import { sanitizeBlockHtml } from './sanitizeBlockHtml';
import { linkifyMarkdownInHtml } from './simpleFormattedText';

export {
  BLOCK_I18N_PREFIX,
  type BlockI18nTranslate,
  type BlockI18nValues,
  extractBlockI18nKey,
  materializeI18nValue,
  materializePageI18n,
  resolveBlockText,
  resolveEditorI18nText,
} from './blockI18nText';

export function resolveBlockHtml(
  value: string | undefined | null,
  t: BlockI18nTranslate,
  values?: BlockI18nValues,
): string {
  return sanitizeBlockHtml(resolveEditorI18nText(value, t, values));
}

/** resolveBlockHtml that also turns `[label](https://...)` into links. */
export function resolveBlockHtmlWithLinks(
  value: string | undefined | null,
  t: BlockI18nTranslate,
  values?: BlockI18nValues,
): string {
  return sanitizeBlockHtml(
    linkifyMarkdownInHtml(resolveEditorI18nText(value, t, values)),
  );
}
