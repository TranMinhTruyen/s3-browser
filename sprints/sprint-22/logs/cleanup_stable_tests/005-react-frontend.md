# 005 react-frontend: F1 (R6)

## Đã làm
- Xoá `frontend/src/App.css` (không import ở đâu).
- `frontend/knip.json`: bỏ `stylelint`, `stylelint-config-standard-scss` khỏi `ignoreDependencies`; knip vẫn sạch.
- `biome.json` (ở gốc repo, không phải `frontend/`): `$schema` 2.6.6 -> 2.6.11 (khớp bản cài).

## Key i18n: không xoá key nào
Script tạm (scratchpad) đối chiếu mọi key `locales/en/**` với `frontend/src` (trừ test, locales): theo key đầy đủ, hai segment cuối, và phần cuối trong file dùng namespace. Key không khớp tĩnh đều là ghép động, giữ:
- `ipcMessage.*`, `validateMessage.*`, `confirmCode.*`, `authType.*`, `form.button/status.*`: nhóm ghép động theo plan.
- `settingModal option.size/theme/font.*`, `update.status.*` (`t(\`status.${state}\`)` UpdateSection.tsx:43).
- `bucketDetailDrawer value.policy.*` (BucketDetailDrawer.tsx:158), `value.versioning.*`.
- `bucketPolicyModal mode.*`, `hint.*` (BucketPolicyInput.tsx:26,34); `bucket page tooltip/badge.policy.*` (PolicyBadge.tsx).
- `inputs regionCombobox.availabilityZones.*` (RegionCombobox.tsx:80).
- `dbProfileModal form.sslMode.*`, `form.dbType.*` (DbProfileModal.tsx:108,118); `sqlNavbar dbType.*`, `tree.*` (DbProfileItem.tsx:121, DbTreeRow.tsx:90,111).
- `sqlNavbar toast.noBackend`: giữ theo ràng buộc.

## CSS
- `*.module.css`: mọi class không khớp tĩnh đều dùng thật hoặc là selector global, giữ: `rowNew/rowEdited/rowDeleted/indexNew/indexEdited/indexDeleted` (DataGrid.tsx:333 động), `cellPick` (DataGrid.tsx:363, MongoGrid.tsx:426 qua `gridClasses`), `file-drop-target-active` (Wails runtime thêm, dropTargetUtils.ts), `react-flow__*` (thư viện). Không xoá class nào.
- `style.css`, `design.css`: phần không khớp chỉ là `woff2` (đuôi file), `sonner-loading-wrapper`, `mantine-*` (thư viện), `claude`/`ds-` (comment). Giữ comment "Tạm" ở design.css.

## Handler Go có trong binding mà `frontend/src` (trừ test) không gọi (chỉ ghi, không xoá)
- `buckethandler.DisconnectAll`. Các handler dbhandler, masterhandler, profilehandler, settinghandler, updatehandler: đều có nơi gọi.

## Công cụ
- tsc, oxlint, knip: PASS. biome: FAIL chỉ ở `src/test/components/display/WarningIcon.test.tsx` và test `ConnectModal.auth`/`ExportProfileModal` (react-tester đang giữ; format CRLF), không phải file của F1.

## Báo cho planner
- `biome.json` nằm ở gốc repo nên plan ghi `frontend/biome.json` lệch đường dẫn; đã sửa đúng file gốc.
- Không có test cũ cần sửa do F1.
