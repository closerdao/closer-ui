import { FormEvent, useEffect, useMemo, useState } from 'react';

import { useTranslations } from 'next-intl';

import { isReservedPageSlug } from '../../constants/reservedPageSlugs';
import type { PageSection } from '../../types/page';
import { slugify } from '../../utils/common';
import Modal from '../Modal';
import { Button, Input, Textarea } from '../ui';
import {
  sanitizePageSections,
  validatePageSections,
} from './sectionValidation';

export interface NewPageData {
  title: string;
  description: string;
  slug: string;
  customData?: Record<string, unknown>;
}

export type NewPageSubmit =
  | { mode: 'manual'; data: NewPageData }
  | { mode: 'prompt'; prompt: string };

export const buildNewPagePayload = (
  data: NewPageData,
): Record<string, unknown> => {
  const base: Record<string, unknown> = {
    title: data.title,
    slug: data.slug,
    description: data.description,
    ogImage: '',
    sections: [],
  };
  if (!data.customData) return base;
  const { _id: _ignoredId, ...rest } = data.customData;
  const merged: Record<string, unknown> = { ...base, ...rest };
  merged.slug = base.slug;
  if (Array.isArray(merged.sections)) {
    merged.sections = sanitizePageSections(merged.sections as PageSection[]);
  }
  return merged;
};

export const buildPostPayloadFromGenerateResult = (
  generated: Record<string, unknown>,
): Record<string, unknown> => {
  const { _id: _omitId, ...rest } = generated;
  const merged: Record<string, unknown> = { ...rest };
  if (typeof merged.title !== 'string')
    merged.title = String(merged.title ?? '');
  if (typeof merged.slug !== 'string') merged.slug = String(merged.slug ?? '/');
  if (merged.description != null && typeof merged.description !== 'string') {
    merged.description = String(merged.description);
  }
  if (merged.ogImage != null && typeof merged.ogImage !== 'string') {
    merged.ogImage = String(merged.ogImage);
  }
  if (!Array.isArray(merged.sections)) merged.sections = [];
  merged.sections = sanitizePageSections(merged.sections as PageSection[]);
  return merged;
};

interface Props {
  open: boolean;
  onClose: () => void;
  onCreate: (submit: NewPageSubmit) => Promise<void> | void;
  isSubmitting?: boolean;
  submitError?: string | null;
  onClearSubmitError?: () => void;
}

const TOP_LEVEL_STRING_FIELDS = [
  'title',
  'description',
  'slug',
  'ogImage',
] as const;

const toSlug = (title: string) => {
  const base = slugify(title);
  return base ? `/${base}` : '';
};

const normalizeSlug = (raw: string) => {
  const trimmed = raw.trim();
  if (!trimmed) return '';
  return trimmed.startsWith('/') ? trimmed : `/${trimmed}`;
};

type ValidationResult =
  | { ok: true; parsed: Record<string, unknown> | null }
  | { ok: false; error: string };

const validateCustomJson = (raw: string): ValidationResult => {
  const trimmed = raw.trim();
  if (!trimmed) return { ok: true, parsed: null };

  let parsed: unknown;
  try {
    parsed = JSON.parse(trimmed);
  } catch (e) {
    return { ok: false, error: (e as Error).message };
  }

  if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) {
    return { ok: false, error: 'Top-level value must be a JSON object.' };
  }

  const obj = parsed as Record<string, unknown>;

  for (const key of TOP_LEVEL_STRING_FIELDS) {
    if (key in obj && obj[key] != null && typeof obj[key] !== 'string') {
      return { ok: false, error: `Field "${key}" must be a string.` };
    }
  }

  if ('sections' in obj && obj.sections != null) {
    const sectionErrors = validatePageSections(obj.sections);
    if (sectionErrors.length > 0) {
      return {
        ok: false,
        error: sectionErrors
          .slice(0, 5)
          .map((e) => e.message)
          .join('\n'),
      };
    }
  }

  return { ok: true, parsed: obj };
};

const NewPageDialog = ({
  open,
  onClose,
  onCreate,
  isSubmitting,
  submitError,
  onClearSubmitError,
}: Props) => {
  const t = useTranslations();
  const [createMode, setCreateMode] = useState<'manual' | 'prompt'>('manual');
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [slug, setSlug] = useState('');
  const [slugTouched, setSlugTouched] = useState(false);
  const [customData, setCustomData] = useState('');
  const [advancedOpen, setAdvancedOpen] = useState(false);
  const [prompt, setPrompt] = useState('');
  const [localError, setLocalError] = useState<string | null>(null);

  useEffect(() => {
    if (open) {
      setCreateMode('manual');
      setTitle('');
      setDescription('');
      setSlug('');
      setSlugTouched(false);
      setCustomData('');
      setAdvancedOpen(false);
      setPrompt('');
      setLocalError(null);
      onClearSubmitError?.();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  useEffect(() => {
    if (!slugTouched) setSlug(toSlug(title));
  }, [title, slugTouched]);

  const validation = useMemo(
    () => validateCustomJson(customData),
    [customData],
  );
  const jsonTitle =
    validation.ok &&
    validation.parsed &&
    typeof validation.parsed.title === 'string'
      ? (validation.parsed.title as string).trim()
      : '';

  if (!open) return null;

  const resolvedSlug = normalizeSlug(slug) || toSlug(title);
  const slugIsReserved =
    resolvedSlug.length > 0 && isReservedPageSlug(resolvedSlug);
  const hasTitle = title.trim().length > 0 || jsonTitle.length > 0;
  const canSubmitManual =
    hasTitle && validation.ok && !isSubmitting && !slugIsReserved;
  const canSubmitPrompt = prompt.trim().length > 0 && !isSubmitting;
  const canSubmit = createMode === 'manual' ? canSubmitManual : canSubmitPrompt;

  const handleSubmit = async (e: FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    onClearSubmitError?.();
    if (createMode === 'prompt') {
      await onCreate({ mode: 'prompt', prompt: prompt.trim() });
      return;
    }
    const finalSlug = resolvedSlug || '/';
    if (isReservedPageSlug(finalSlug)) {
      setLocalError(t('pages_editor_slug_reserved'));
      return;
    }
    setLocalError(null);
    await onCreate({
      mode: 'manual',
      data: {
        title: title.trim(),
        description: description.trim(),
        slug: finalSlug,
        customData:
          validation.ok && validation.parsed ? validation.parsed : undefined,
      },
    });
  };

  const handleClose = () => {
    if (isSubmitting) return;
    onClose();
  };

  return (
    <Modal
      closeModal={handleClose}
      className={
        advancedOpen || createMode === 'prompt'
          ? 'md:w-[760px] lg:w-[880px]'
          : undefined
      }
    >
      <form onSubmit={handleSubmit} className="flex flex-col gap-4">
        <div className="flex flex-col gap-1">
          <h2 className="text-xl font-semibold text-gray-900">
            {t('pages_editor_new_page_dialog_title')}
          </h2>
          <p className="text-sm text-gray-500">
            {createMode === 'prompt'
              ? t('pages_editor_new_page_dialog_subtitle_prompt')
              : t('pages_editor_new_page_dialog_subtitle')}
          </p>
        </div>

        <div className="flex rounded-lg border border-gray-200 p-0.5 bg-gray-50 gap-0.5">
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              createMode === 'manual'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            onClick={() => {
              setCreateMode('manual');
              onClearSubmitError?.();
            }}
          >
            {t('pages_editor_new_page_mode_manual')}
          </button>
          <button
            type="button"
            className={`flex-1 rounded-md px-3 py-2 text-sm font-medium transition-colors ${
              createMode === 'prompt'
                ? 'bg-white text-gray-900 shadow-sm'
                : 'text-gray-600 hover:text-gray-900'
            }`}
            onClick={() => {
              setCreateMode('prompt');
              onClearSubmitError?.();
            }}
          >
            {t('pages_editor_new_page_mode_prompt')}
          </button>
        </div>

        {createMode === 'prompt' ? (
          <div className="flex flex-col gap-1">
            <label className="text-sm font-medium text-gray-700">
              {t('pages_editor_new_page_prompt_label')}
              <span className="text-red-500"> *</span>
            </label>
            <Textarea
              value={prompt}
              onChange={(e) => setPrompt(e.target.value)}
              rows={8}
              autoFocus
              placeholder={t('pages_editor_new_page_prompt_placeholder')}
            />
            <span className="text-xs text-gray-500">
              {t('pages_editor_new_page_prompt_help')}
            </span>
          </div>
        ) : (
          <>
            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">
                {t('pages_editor_field_page_title')}
                <span className="text-red-500"> *</span>
              </label>
              <Input
                value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={t('pages_editor_new_page_title_placeholder')}
                autoFocus
                isRequired={jsonTitle.length === 0}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">
                {t('pages_editor_field_meta_description')}
              </label>
              <Textarea
                value={description}
                onChange={(e) => setDescription(e.target.value)}
                rows={3}
                placeholder={t('pages_editor_new_page_description_placeholder')}
              />
            </div>

            <div className="flex flex-col gap-1">
              <label className="text-sm font-medium text-gray-700">
                {t('pages_editor_field_slug')}
              </label>
              <Input
                value={slug}
                onChange={(e) => {
                  setSlugTouched(true);
                  setSlug(e.target.value);
                }}
                placeholder="/my-page"
              />
              <span
                className={`text-xs ${slugIsReserved ? 'text-red-600' : 'text-gray-500'}`}
              >
                {slugIsReserved
                  ? t('pages_editor_slug_reserved')
                  : t('pages_editor_slug_help')}
              </span>
            </div>

            <div className="border border-gray-200 rounded-lg">
              <button
                type="button"
                className="w-full flex items-center justify-between px-3 py-2 text-sm font-medium text-gray-700 hover:bg-gray-50 rounded-lg"
                onClick={() => setAdvancedOpen((v) => !v)}
                aria-expanded={advancedOpen}
              >
                <span>{t('pages_editor_new_page_advanced')}</span>
                <span
                  className={`transition-transform text-gray-400 ${advancedOpen ? 'rotate-180' : ''}`}
                  aria-hidden
                >
                  ▾
                </span>
              </button>
              {advancedOpen ? (
                <div className="flex flex-col gap-1 px-3 pb-3">
                  <label className="text-sm font-medium text-gray-700">
                    {t('pages_editor_new_page_custom_data')}
                  </label>
                  <Textarea
                    value={customData}
                    onChange={(e) => setCustomData(e.target.value)}
                    rows={20}
                    className="font-mono text-xs leading-relaxed resize-y min-h-[320px] max-h-[60vh] whitespace-pre"
                    spellCheck={false}
                    placeholder='{"sections": [{"type": "richText", "data": {"settings": {}, "content": {"html": "<p>Hello</p>"}}}]}'
                  />
                  {!validation.ok ? (
                    <div className="text-xs text-red-600 break-words whitespace-pre-line">
                      {t('pages_editor_new_page_custom_data_invalid')}:{'\n'}
                      {validation.error}
                    </div>
                  ) : (
                    <span className="text-xs text-gray-500">
                      {t('pages_editor_new_page_custom_data_help')}
                    </span>
                  )}
                </div>
              ) : null}
            </div>
          </>
        )}

        {localError || submitError ? (
          <div
            role="alert"
            className="rounded-md border border-red-200 bg-red-50 px-3 py-2 text-sm text-red-700 break-words whitespace-pre-line"
          >
            {localError || submitError}
          </div>
        ) : null}

        <div className="flex justify-end gap-2 mt-2">
          <Button
            type="button"
            variant="secondary"
            size="small"
            isFullWidth={false}
            onClick={handleClose}
            isEnabled={!isSubmitting}
          >
            {t('pages_editor_new_page_cancel')}
          </Button>
          <Button
            type="submit"
            size="small"
            isFullWidth={false}
            isLoading={isSubmitting}
            isEnabled={canSubmit}
          >
            {createMode === 'prompt'
              ? t('pages_editor_new_page_create_from_prompt')
              : t('pages_editor_new_page_create')}
          </Button>
        </div>
      </form>
    </Modal>
  );
};

export default NewPageDialog;
