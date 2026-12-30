// Trang mẫu React đối chiếu với `erd-gpui-gallery`; `gallery.ps1` chép vào `frontend/gallery-tmp/` rồi mới chạy.
import '../src/style.css';
import '@mantine/core/styles.css';
import '@/common/theme/design.css';

import NiceModal from '@ebay/nice-modal-react';
import { Badge, Box, Card, Group, Loader, MantineProvider } from '@mantine/core';
import { Cable, LucideProvider, Plus, Search, Unplug, ZoomIn, ZoomOut } from 'lucide-react';
import { type CSSProperties, type ReactNode, useEffect, useState } from 'react';
import { createRoot } from 'react-dom/client';
import { toast } from 'sonner';
import { getFontFamily } from '@/common/cnst/settingConst';
import { appTheme } from '@/common/theme/appTheme';
import { applySettings, settingColorSchemeManager } from '@/common/utils/settingUtils';
import ActionIcon from '@/components/buttons/ActionIcon';
import Button from '@/components/buttons/Button';
import CloseButton from '@/components/buttons/CloseButton';
import DataGrid from '@/components/display/dataGrid/DataGrid';
import type { GridEdit } from '@/components/display/dataGrid/useGridEdit';
import EmptyState from '@/components/display/EmptyState';
import MongoDocumentView from '@/components/display/mongoView/MongoDocumentView';
import profileClasses from '@/components/display/ProfileCard.module.css';
import StatusDot from '@/components/display/StatusDot';
import TruncatedText from '@/components/display/TruncatedText';
import UpdateProgress from '@/components/display/UpdateProgress';
import WarningIcon from '@/components/display/WarningIcon';
import CheckBoxInput from '@/components/inputs/CheckBoxInput';
import Combobox from '@/components/inputs/combobox/Combobox';
import FieldInput from '@/components/inputs/FieldInput';
import SearchInput from '@/components/inputs/SearchInput';
import SegmentedControl from '@/components/inputs/SegmentedControl';
import SelectInput from '@/components/inputs/SelectInput';
import SliderInput from '@/components/inputs/SliderInput';
import SwitchInput from '@/components/inputs/SwitchInput';
import TagsInput from '@/components/inputs/TagsInput';
import AppToaster from '@/components/layouts/AppToaster';
import windowClasses from '@/components/layouts/window/WindowControls.module.css';
import ConfirmModal from '@/components/modals/confirm/ConfirmModal';
import DateTimePickerModal from '@/components/modals/dateTimePicker/DateTimePickerModal';
import ExportProfileModal from '@/components/modals/profileFile/ExportProfileModal';
import ImportPasswordModal from '@/components/modals/profileFile/ImportPasswordModal';
import MotionProvider from '@/components/providers/MotionProvider';
import FixedTab from '@/components/tabs/FixedTab';
import TabFrame from '@/components/tabs/TabFrame';
import i18n from '@/locales/i18n';
import data from './gallery-data.json';

const params = new URLSearchParams(location.search);
const section = params.get('section') ?? 'buttons';
const open = params.get('open');
const theme = params.get('theme') === 'dark' ? 'dark' : 'light';

/** Nhãn bên trong component lấy theo dữ liệu mẫu để hai ảnh cùng chữ. */
function applySampleLabels() {
  const { modals: m, tabs, display, mongo } = data;
  const braces = (text: string) => text.replace(/\{(\w+)\}/g, '{{$1}}');
  const l = mongo.labels;
  const bundles = {
    common: {
      button: { cancel: m.cancel, OK: m.ok, close: m.close },
      tab: { add: tabs.add, close: tabs.close, scrollLeft: tabs.scrollLeft, scrollRight: tabs.scrollRight, drag: tabs.drag },
    },
    confirmModal: { title: { info: m.info_title, warning: m.warning_title }, confirmCode: { C000001: m.message } },
    tableStructure: {
      picker: { dateTime: m.date_title, today: m.today, hours: m.hours, minutes: m.minutes, seconds: m.seconds },
      mongo: {
        view: { grid: l.grid, tree: l.tree, json: l.json },
        documentSummary: braces(l.document_summary),
        arraySummary: braces(l.array_summary),
        expand: l.expand,
        collapse: l.collapse,
        expandAll: l.expand_all,
        collapseAll: l.collapse_all,
        addField: l.add_field,
        deleteField: l.delete_field,
        fieldName: l.field_name,
        fieldValue: l.field_value,
        fieldType: l.field_type,
        cancel: l.cancel,
      },
    },
    exportProfileModal: {
      title: m.export_title,
      label: { includeSecret: m.include_secret, password: m.password, confirmPassword: m.confirm_password },
      hint: { includeSecret: m.include_hint, noSavedSecret: m.no_secret_hint },
      button: { export: m.export },
    },
    importPasswordModal: {
      title: m.import_title,
      description: m.description,
      label: { password: m.password },
      button: { import: m.import },
    },
    appUpdate: { progress: display.downloading, progressUnknown: display.unknown },
  };
  for (const [ns, bundle] of Object.entries(bundles)) i18n.addResourceBundle('en', ns, bundle, true, true);
}

const column: CSSProperties = { display: 'flex', flexDirection: 'column', gap: '0.625rem' };
const narrow: CSSProperties = { ...column, width: '18rem', minWidth: 0 };

const Block = ({ title, children }: { title: string; children: ReactNode }) => (
  <div style={{ ...column, paddingBottom: '1.5rem' }}>
    <div style={{ color: 'var(--ds-muted)' }}>{title}</div>
    {children}
  </div>
);

const Row = ({ children, className, style }: { children: ReactNode; className?: string; style?: CSSProperties }) => (
  <div
    className={className}
    style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'center', gap: '0.625rem', ...style }}
  >
    {children}
  </div>
);

const VARIANT_PROPS: Record<string, { color?: string; className?: string; 'data-danger'?: boolean }> = {
  Filled: { color: 'blue' },
  Gray: { color: 'gray' },
  Green: { color: 'green' },
  Red: { color: 'red' },
  Quiet: { className: 'ds-quiet' },
  QuietDanger: { className: 'ds-quiet', 'data-danger': true },
  Nav: { className: 'ds-quiet' },
  NavClose: { className: `ds-quiet ${windowClasses.close}` },
};

const wait = () => new Promise<void>(resolve => setTimeout(resolve, 2000));

function Buttons() {
  const d = data.buttons;
  return (
    <>
      <Block title="Button, ActionIcon">
        {d.variants.map(label => {
          const props = VARIANT_PROPS[label];
          const nav = label.startsWith('Nav');
          const icon = (extra: { disabled?: boolean; loading?: boolean }) => (
            <ActionIcon tooltip={label} {...props} {...extra}>
              <Search />
            </ActionIcon>
          );
          const button = (extra: { disabled?: boolean; loading?: boolean }, pill = false) => (
            <Button {...props} {...extra} className={`${props.className ?? ''}${pill ? ' ds-pill' : ''}`}>
              {label}
            </Button>
          );
          return (
            <Row
              key={label}
              className={nav ? 'ds-nav' : undefined}
              style={nav ? { padding: '0.25rem', background: 'var(--ds-nav)' } : undefined}
            >
              {button({})}
              {button({ disabled: true })}
              {button({ loading: true })}
              {button({}, true)}
              {icon({})}
              {icon({ disabled: true })}
              {icon({ loading: true })}
            </Row>
          );
        })}
      </Block>
      <Block title="Size">
        <Row>
          {d.sizes.map(label => (
            <Button key={label} color="blue" size={label.toLowerCase()}>
              {label}
            </Button>
          ))}
        </Row>
      </Block>
      <Block title="Async, CloseButton, Group">
        <Row>
          <Button color="blue" onClick={wait}>
            {d.async}
          </Button>
          <ActionIcon tooltip={d.action} onClick={wait}>
            <Search />
          </ActionIcon>
          <CloseButton tooltip={d.close} />
          <CloseButton tooltip={d.close} disabled />
          <ActionIcon.Group>
            <ActionIcon tooltip={d.action}>
              <ZoomIn />
            </ActionIcon>
            <ActionIcon.GroupSection size="lg" variant="default">
              {d.section}
            </ActionIcon.GroupSection>
            <ActionIcon tooltip={d.action}>
              <ZoomOut />
            </ActionIcon>
          </ActionIcon.Group>
        </Row>
      </Block>
      <Block title="Long text">
        <div style={narrow}>
          {[d.long, d.vietnamese, d.japanese].map(label => (
            <Button key={label}>{label}</Button>
          ))}
        </div>
      </Block>
    </>
  );
}

/** Cùng markup với thẻ trong `ConnectionProfileItem` (component đó đọc store nên không dùng lại được). */
function ProfileCard({ profile }: { profile: (typeof data.display.profiles)[number] }) {
  const connected = profile.state === 'connected';
  const tone = connected ? 'green' : 'red';
  return (
    <Box h={68}>
      <Card
        padding="0.5rem"
        withBorder
        orientation="horizontal"
        h="100%"
        c="var(--ds-ink)"
        className={profileClasses.card}
        style={{ '--profile-color': profile.color } as CSSProperties}
      >
        <Card.Section
          inheritPadding
          style={{
            flexShrink: 0,
            display: 'flex',
            alignItems: 'center',
            minWidth: '2.5rem',
            justifyContent: 'center',
            color: `var(--mantine-color-${tone}-light-color)`,
            backgroundColor: `var(--mantine-color-${tone}-light)`,
            borderRight: '1px solid var(--mantine-color-default-border)',
          }}
        >
          {profile.state === 'connecting' ? (
            <Loader color="var(--mantine-color-blue-filled)" size="sm" />
          ) : connected ? (
            <Cable />
          ) : (
            <Unplug />
          )}
        </Card.Section>
        <Card.Section px="xs" inheritPadding style={{ flex: 1, minWidth: 0, display: 'flex', alignItems: 'center' }}>
          <Box flex={1} miw={0}>
            <TruncatedText c="inherit">{profile.name}</TruncatedText>
            <Group gap="xs" wrap="nowrap">
              <TruncatedText className={profileClasses.provider}>{profile.provider}</TruncatedText>
              <Badge size="xs" variant="outline" className={profileClasses.badge}>
                {profile.auth}
              </Badge>
            </Group>
          </Box>
        </Card.Section>
      </Card>
    </Box>
  );
}

function Display() {
  const d = data.display;
  return (
    <>
      <Block title="EmptyState">
        <EmptyState text={d.empty} />
        <EmptyState text={d.error} kind="error" />
      </Block>
      <Block title="StatusDot, WarningIcon">
        <Row>
          <StatusDot connected />
          <StatusDot connected={false} />
          <WarningIcon label={d.warning} />
          <WarningIcon label={d.warning} size={24} />
        </Row>
      </Block>
      <Block title="UpdateProgress">
        <div style={narrow}>
          <UpdateProgress written={37} total={100} />
          <UpdateProgress written={1} total={0} />
        </div>
      </Block>
      <Block title="ProfileCard">
        <div style={narrow}>
          {d.profiles.map(profile => (
            <ProfileCard key={profile.name} profile={profile} />
          ))}
        </div>
      </Block>
    </>
  );
}

function Inputs() {
  const d = data.inputs;
  const marks = d.marks.map((label, value) => ({ value, label }));
  const slider = { label: d.slider, defaultValue: 1, min: 0, max: marks.length - 1, step: 1, marks };
  const search = { placeholder: d.search_placeholder, searchLabel: d.search, clearLabel: d.clear };
  return (
    <>
      <Block title="CheckBoxInput, SwitchInput">
        <div style={narrow}>
          <CheckBoxInput label={d.check} defaultChecked />
          <CheckBoxInput label={d.check} checked disabled readOnly />
          <CheckBoxInput label={d.long} />
          <SwitchInput label={d.switch} />
          <SwitchInput label={d.switch} checked disabled readOnly />
          <SwitchInput label={d.long} />
        </div>
      </Block>
      <Block title="SearchInput, SelectInput, TagsInput">
        <div style={narrow}>
          <SearchInput {...search} onSearch={() => {}} onClear={() => {}} />
          <div>onSearch: ""</div>
          <SelectInput placeholder={d.select_placeholder} data={d.options} />
          <SelectInput placeholder={d.select_placeholder} data={d.options} error />
          <SelectInput placeholder={d.select_placeholder} data={d.options} disabled />
          <TagsInput placeholder={d.tags_placeholder} defaultValue={d.tags} />
          <TagsInput placeholder={d.tags_placeholder} defaultValue={d.tags} disabled />
          <TagsInput placeholder={d.tags_placeholder} defaultValue={d.tags} error />
        </div>
      </Block>
      <Block title="SegmentedControl, SliderInput">
        <div style={narrow}>
          <Row>
            <SegmentedControl data={d.segments} />
          </Row>
          <Row>
            <SegmentedControl data={d.segments} disabled />
          </Row>
          <SliderInput {...slider} />
          <SliderInput {...slider} disabled />
        </div>
      </Block>
    </>
  );
}

function ComboboxSection() {
  const d = data.combobox;
  const items = d.items.map(name => ({ name, value: name }));
  const common = {
    label: d.label,
    placeholder: d.placeholder,
    searchPlaceholder: d.search_placeholder,
    emptyText: d.empty,
    data: items,
  };
  return (
    <>
      <Block title="Combobox">
        <div style={narrow} data-shot="combobox">
          <Combobox {...common} />
          <Combobox {...common} withAsterisk error={d.error} />
          <Combobox {...common} defaultValue={d.long} disabled />
          <Combobox {...common} defaultValue={d.long} clearable={false} />
        </div>
      </Block>
      <Block title="FieldInput">
        <div style={{ display: 'flex', flexWrap: 'wrap', alignItems: 'flex-start', gap: '0.625rem' }}>
          <div style={narrow}>
            {(['text', 'email', 'url', 'tel', 'search', 'password', 'number', 'mask'] as const).map(type => {
              const label = type[0].toUpperCase() + type.slice(1);
              return type === 'mask' ? (
                <FieldInput key={type} type={type} label={label} mask="99-99" />
              ) : (
                <FieldInput key={type} type={type} label={label} />
              );
            })}
            <FieldInput type="textarea" label="TextArea" rows={3} defaultValue={d.long} />
            <FieldInput type="json" label="Json" rows={3} defaultValue={d.json} />
            <div>
              <div>Pin</div>
              <FieldInput type="pin" />
            </div>
            <FieldInput type="color" label="Color" />
          </div>
          <div style={narrow}>
            <FieldInput leftSection={<Search />} label={d.vietnamese} withAsterisk error={d.error} />
            <FieldInput label={d.japanese} radius="xl" disabled />
            <FieldInput type="textarea" rows={3} defaultValue={d.long} error={d.error} />
            <FieldInput type="color" label={d.vietnamese} defaultValue="#3b82f6" disabled />
          </div>
        </div>
      </Block>
    </>
  );
}

const DATE_TARGET = { kind: 'datetime', sep: ' ', tail: '', utc: false } as const;

const showConfirm = (type: 'info' | 'warning', danger = false) =>
  void ConfirmModal.show({ type, confirmCode: 'C000001', danger });
const showDate = (kind: 'date' | 'time' | 'datetime') =>
  void DateTimePickerModal.show({
    target: { ...DATE_TARGET, kind },
    text: kind === 'time' ? '14:05:09' : kind === 'date' ? '2026-12-30' : '2026-12-30 14:05:09',
  });
const showExport = (hasSecret: boolean) =>
  void ExportProfileModal.show({ profile: { id: '1', name: 'MinIO local' }, hasSecret, onExport: async () => null });
const showImport = () =>
  void ImportPasswordModal.show({ path: 'profile.s3bprofile', name: 'MinIO local', onImport: async () => null });
const TOASTS = ['info', 'success', 'warning', 'error'] as const;
const showToast = (kind: (typeof TOASTS)[number]) => void toast[kind](data.modals.toast, { duration: Infinity });

const OPENERS: Record<string, () => void> = {
  confirm: () => showConfirm('info'),
  date_time: () => showDate('datetime'),
  export_profile: () => showExport(true),
  import_password: showImport,
  toast: () => TOASTS.forEach(showToast),
};

function Modals() {
  const group = (title: string, items: [string, () => void][]) => (
    <Block title={title}>
      <Row>
        {items.map(([label, onClick]) => (
          <Button key={label} onClick={onClick}>
            {label}
          </Button>
        ))}
      </Row>
    </Block>
  );
  return (
    <>
      {group('ConfirmModal', [
        ['Info', () => showConfirm('info')],
        ['Warning', () => showConfirm('warning')],
        ['Danger', () => showConfirm('warning', true)],
      ])}
      {group('DateTimePickerModal', [
        ['Date', () => showDate('date')],
        ['Time', () => showDate('time')],
        ['DateTime', () => showDate('datetime')],
      ])}
      {group('Profile modals', [
        ['Export', () => showExport(true)],
        ['Export (no secret)', () => showExport(false)],
        ['Import', showImport],
      ])}
      {group(
        'Toast',
        TOASTS.map(kind => [kind[0].toUpperCase() + kind.slice(1), () => showToast(kind)])
      )}
    </>
  );
}

function TabSample({ count, isNarrow }: { count: number; isNarrow?: boolean }) {
  const { names, fixed, content } = data.tabs;
  const [tabIds] = useState(() => Array.from({ length: count }, (_, i) => `tab-${i}`));
  const [active, setActive] = useState('tab-0');
  const label = (id: string) => {
    const i = Number(id.slice(4));
    return `${names[i % names.length]} ${i + 1}`;
  };
  return (
    <div style={{ height: '8rem', width: isNarrow ? '18rem' : undefined }}>
      <TabFrame
        tabIds={tabIds}
        activeTab={active}
        closable
        renderLabel={label}
        getTabIds={() => tabIds}
        onChangeTab={id => id && setActive(id)}
        addTab={() => {}}
        closeTab={() => {}}
        moveTab={() => {}}
        leading={count === 30 ? <FixedTab id="fixed" label={fixed} /> : undefined}
      >
        <Box p="1rem">{`${content}: ${label(active)}`}</Box>
      </TabFrame>
    </div>
  );
}

function Tabs() {
  return (
    <>
      <Block title="TabFrame, FixedTab, 30 tab">
        <TabSample count={30} />
      </Block>
      <Block title="TabFrame, 3 tab">
        <TabSample count={3} />
      </Block>
      <Block title="TabFrame, 1 tab">
        <TabSample count={1} isNarrow />
      </Block>
    </>
  );
}

const noop = () => {};

/** Trạng thái sửa chỉ để hiện; `picker` chỉ ở lưới bảng. */
function gridEdit(
  labels: typeof data.mongo.labels | typeof data.data_grid,
  changes: Pick<GridEdit, 'newRows' | 'edited' | 'deleted'>
): GridEdit {
  return {
    ...changes,
    labels: {
      setNull: labels.set_null,
      deleteRows: labels.delete_rows,
      restoreRows: labels.restore_rows,
      rowNew: 'state_new' in labels ? labels.state_new : '',
      rowEdited: 'state_edited' in labels ? labels.state_edited : '',
      rowDeleted: 'state_deleted' in labels ? labels.state_deleted : '',
    },
    onSetCell: noop,
    onSetCells: noop,
    onToggleDeleteRows: noop,
    onSelectionChange: noop,
  };
}

function Toolbar({ labels }: { labels: string[] }) {
  return (
    <Row>
      {labels.map(label => (
        <Button key={label}>{label}</Button>
      ))}
    </Row>
  );
}

function DataGridSection() {
  const d = data.data_grid;
  const [samples] = useState(() => {
    const source = d.rows as (string | null)[][];
    const rows = Array.from({ length: 100_000 }, (_, i) => [String(i + 1), ...source[i % source.length].slice(1)]);
    const columns = Array.from({ length: 100 }, (_, i) => `column_${i + 1}`);
    const wide = Array.from({ length: 200 }, (_, row) => {
      const values = source[row % source.length];
      return columns.map((_, col) => values[col % values.length]);
    });
    return { rows, columns, wide };
  });
  const copyLabels = { copy: d.copy, copyWithHeaders: d.copy_with_headers };
  const edit: GridEdit = {
    ...gridEdit(d, { newRows: [], edited: new Map(), deleted: new Set() }),
    picker: { label: d.pick, canPick: (_, col) => col === 2, onPick: noop },
  };
  return (
    <>
      <Block title="DataGrid">
        <div>{d.editable_title}</div>
        <Toolbar labels={[d.add_row, d.remove_new_row, d.fit_columns]} />
        <div style={{ height: '24rem' }} data-shot="grid">
          <DataGrid columns={d.columns} rows={samples.rows} nullText={d.null} copyLabels={copyLabels} edit={edit} />
        </div>
      </Block>
      <Block title="DataGrid (rộng)">
        <div>{d.wide_title}</div>
        <div style={{ height: '16rem' }}>
          <DataGrid columns={samples.columns} rows={samples.wide} nullText={d.null} copyLabels={copyLabels} />
        </div>
      </Block>
    </>
  );
}

function Mongo() {
  const d = data.mongo;
  const toRow = (doc: unknown) => [doc === null ? null : JSON.stringify(doc)];
  const edit = gridEdit(d.labels, {
    newRows: d.new_rows.map(toRow),
    edited: new Map(Object.entries(d.edited).map(([row, doc]) => [Number(row), new Map([[0, toRow(doc)[0]]])])),
    deleted: new Set(d.deleted),
  });
  return (
    <div style={column}>
      <Toolbar labels={[d.many, d.clear]} />
      <div style={{ height: '30rem' }}>
        <MongoDocumentView
          rows={d.rows.map(toRow)}
          nullText={d.labels.null}
          copyLabels={{ copy: d.labels.copy, copyWithHeaders: d.labels.copy_with_headers }}
          edit={edit}
          onSetDocs={noop}
        />
      </div>
    </div>
  );
}

const SECTIONS: Record<string, () => ReactNode> = {
  buttons: Buttons,
  display: Display,
  inputs: Inputs,
  combobox: ComboboxSection,
  modals: Modals,
  tabs: Tabs,
  data_grid: DataGridSection,
  mongo: Mongo,
};

function Gallery() {
  const Section = SECTIONS[section];
  useEffect(() => {
    // Đợi NiceModal.Provider mount xong rồi mới mở lớp nổi.
    const timer = setTimeout(() => open && OPENERS[open]?.(), 0);
    return () => clearTimeout(timer);
  }, []);
  return (
    <div
      style={{
        height: '100%',
        display: 'flex',
        flexDirection: 'column',
        background: 'var(--ds-surface)',
        color: 'var(--ds-ink)',
        fontSize: 'var(--mantine-font-size-sm)',
      }}
    >
      <Row style={{ gap: '1rem', padding: '0.625rem', borderBottom: '1px solid var(--ds-hairline)' }}>
        <SegmentedControl data={Object.keys(SECTIONS)} value={section} />
        <SegmentedControl data={['light', 'dark']} value={theme} />
        <SegmentedControl data={['small', 'medium', 'large']} value="medium" />
        <SwitchInput label="Giảm chuyển động" />
      </Row>
      <div style={{ flex: 1, minHeight: 0, overflowY: 'auto', padding: '1rem' }}>
        <Section />
      </div>
    </div>
  );
}

applySampleLabels();
await applySettings({
  theme,
  font: 'segoe-ui',
  size: 'medium',
  language: 'en',
  launchOnStartup: false,
  autoUpdate: false,
  betaUpdate: false,
});
document.documentElement.style.setProperty('--mantine-font-family', getFontFamily('segoe-ui', 'en'));

createRoot(document.getElementById('root') as HTMLElement).render(
  <MantineProvider theme={appTheme} colorSchemeManager={settingColorSchemeManager} forceColorScheme={theme}>
    <LucideProvider size={'1.5rem' as unknown as number}>
      <NiceModal.Provider>
        <MotionProvider>
          <Gallery />
          <AppToaster />
        </MotionProvider>
      </NiceModal.Provider>
    </LucideProvider>
  </MantineProvider>
);
