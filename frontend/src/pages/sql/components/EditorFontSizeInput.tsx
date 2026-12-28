import { Autocomplete, type OptionsFilter, Tooltip } from '@mantine/core';
import { type FocusEvent, type KeyboardEvent, useCallback, useEffect, useState } from 'react';
import { useTranslation } from 'react-i18next';
import { SQL_EDITOR_DEFAULT_PX } from '@/common/cnst/settingConst';
import { useSettingStore } from '@/common/stores/settingStore';

const SIZES = ['8', '9', '10', '11', '12', '14', '16', '18', '20', '22', '24', '26', '28', '32'];

/** Luôn hiện đủ danh sách: chữ trong ô là cỡ đang dùng, không phải từ khoá lọc. */
const showAll: OptionsFilter = ({ options }) => options;

/** Ô cỡ chữ SQL editor: chọn trong danh sách hoặc gõ số rồi Enter/rời ô. */
export default function EditorFontSizeInput() {
  const { t } = useTranslation('sqlTab');
  const px = useSettingStore(s => s.sqlEditorFontSize || SQL_EDITOR_DEFAULT_PX[s.applied.size]);
  const setFontSize = useSettingStore(s => s.setSqlEditorFontSize);
  // Chữ đang gõ dở; null thì hiện cỡ đang dùng.
  const [draft, setDraft] = useState<string | null>(null);

  // Bỏ chữ gõ dở khi cỡ đổi (phím tắt, lăn chuột); cũng cần vì onChange chạy sau onOptionSubmit.
  // oxlint-disable-next-line react/set-state-in-effect
  useEffect(() => setDraft(null), [px]);

  const commit = useCallback(
    (text: string) => {
      const value = text.trim();
      if (/^\d+$/.test(value)) setFontSize(Number(value));
      setDraft(null);
    },
    [setFontSize]
  );

  const onBlurInput = useCallback((e: FocusEvent<HTMLInputElement>) => commit(e.currentTarget.value), [commit]);
  const onKeyDownInput = useCallback(
    (e: KeyboardEvent<HTMLInputElement>) => {
      if (e.key === 'Enter') commit(e.currentTarget.value);
      else if (e.key === 'Escape') setDraft(null);
    },
    [commit]
  );

  return (
    <Tooltip label={t('tooltip.fontSize')} openDelay={300}>
      <Autocomplete
        data={SIZES}
        filter={showAll}
        value={draft ?? String(px)}
        onChange={setDraft}
        onOptionSubmit={commit}
        onBlur={onBlurInput}
        onKeyDown={onKeyDownInput}
        comboboxProps={{ keepMounted: false }}
        aria-label={t('tooltip.fontSize')}
        inputMode="numeric"
        w="4.5rem"
        style={{ flexShrink: 0 }}
        styles={{ input: { height: '2.125rem', minHeight: '2.125rem' } }}
      />
    </Tooltip>
  );
}
