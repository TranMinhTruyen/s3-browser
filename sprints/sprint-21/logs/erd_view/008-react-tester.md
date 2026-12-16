# react-tester — SP-21/erd_view — F13, F26, F14, F27, F28, F15 — vòng 1 — 2026-12-15
- Trạng thái: XONG
- Phản hồi log: sprints/sprint-21/logs/erd_view/006-react-frontend.md, 007-main-session.md
## Cần xử lý
- Lỗi cho react-frontend: không có lỗi chặn (mọi kịch bản plan đều khớp code).
- [Thấp, cần hỏi] CreateForeignKeyModal.tsx:96-114 và :130-145: `setError` chỉ được xoá trong `onClickCreate`. Lỗi của lượt xem trước (dryRun) hoặc của lượt Create trước vẫn hiện sau khi người dùng sửa tên/hành động và lượt xem trước mới thành công, tới khi bấm Create lần nữa. Plan không nêu khi nào xoá lỗi nên test không khẳng định hành vi này; nếu muốn xoá thì thêm `setError(null)` khi xem trước thành công.
- [Rất thấp] ErdPropertyPanel.tsx:88: `${sourceTable?.table}.${column}` in "undefined.col" nếu bảng nguồn không còn trong tab; hiện không xảy ra vì bảng nguồn của FK luôn nằm trong `tables`.
- Cần refactor để test được: không có. Không test được: nhánh `getScrollElement` của virtualizer (ErdObjectList.tsx:76, DbProfiles.tsx:265) vì test mock `@tanstack/react-virtual` (jsdom không có layout); hai file vẫn >= 97% dòng, C1 100%/99.5%.
- Cần hỏi người dùng: không có.
## Kết quả
- s3b-check verify --only fe (24 file coverage): ĐẠT. tsc, oxlint, biome, knip PASS; vitest 236 file / 5420 test PASS; console sạch; i18n PASS.
- Coverage (Branches / Lines), mọi file >= 95%: erdGraph 100/100, erdLayout 100/100, foreignKey 100/100, erdStore 98.07/100, ErdApp 100/100, ErdTabs 100/100, ErdWorkspace 100/100, ErdCanvas 100/100, ErdTableNode 100/100, ErdToolbar 100/100, ErdConnectLine 100/100, ErdObjectList 100/97.67, ErdPropertyPanel 100/100, useErdEvents 100/100, useFkPicker 100/100, CreateForeignKeyModal 100/100, useSettingBroadcast 100/100, settingStore 100/100, AppToaster 100/100, MainLayout 100/100, App 100/100, SqlWorkspace 100/100, DbProfiles 99.48/99.46, DbTreeRow 100/100.
- RG: RG-F26-01 PASS (test/main.test.tsx + test/pages/s3/utils/startup.test.ts cũ), RG-F26-02 PASS (settingStoreSync.test.ts + settingStore.test.ts cũ), RG-F15-01 PASS (DbProfilesErd.test.tsx mục "profile card menu"), RG-F15-02 PASS (SqlWorkspaceErd.test.tsx), RG-F15-03 PASS (SqlWorkspaceFiles.test.tsx cũ nguyên trạng + SqlWorkspace đăng ký thêm 2 listener).
- File test mới: test/_helpers/{xyflowMock.tsx,erd.ts}; test/main.test.tsx; test/AppBroadcast.test.tsx; test/common/hooks/useSettingBroadcast.test.tsx; test/common/stores/settingStoreSync.test.ts; test/components/layouts/{AppToaster,MainLayoutErd}.test.tsx; test/pages/erd/{ErdApp.test.tsx, utils/{erdGraph,erdLayout,foreignKey}.test.ts, stores/erdStore.test.ts, hooks/{useErdEvents,useFkPicker}.test.tsx, components/{ErdCanvas,ErdConnectLine,ErdObjectList,ErdPropertyPanel,ErdTableNode,ErdTabs,ErdToolbar,ErdWorkspace}.test.tsx, modals/CreateForeignKeyModal.test.tsx}; test/pages/sql/{SqlWorkspaceErd.test.tsx, navbar/{DbProfilesErd,DbTreeRowErd}.test.tsx}. Không sửa test cũ.
## Tiến độ
- F13 xong: test/pages/erd/utils/{erdGraph,erdLayout,foreignKey}.test.ts (41 test PASS, 100% dòng, C1 >= 93% -> sửa 97%+).
- F26 phần store/hook xong: test/pages/erd/stores/erdStore.test.ts (31 PASS), hooks/useErdEvents.test.tsx, common/hooks/useSettingBroadcast.test.tsx, common/stores/settingStoreSync.test.ts (RG-F26-02 + sync).
- F14/F27/F28 xong (helper mới: test/_helpers/xyflowMock.tsx, test/_helpers/erd.ts): components/{ErdTableNode,ErdToolbar,ErdConnectLine,ErdCanvas,ErdObjectList,ErdPropertyPanel,ErdTabs,ErdWorkspace}.test.tsx, hooks/useFkPicker.test.tsx, modals/CreateForeignKeyModal.test.tsx, pages/erd/ErdApp.test.tsx: tất cả PASS, C1 100% (ErdObjectList lines 97.67%).
- F15 xong: test/pages/sql/navbar/{DbTreeRowErd,DbProfilesErd}.test.tsx, test/pages/sql/SqlWorkspaceErd.test.tsx, test/components/layouts/{MainLayoutErd,AppToaster}.test.tsx, test/AppBroadcast.test.tsx; RG-F26-01: test/main.test.tsx. DbProfiles/MainLayout/SqlWorkspace/App/AppToaster/DbTreeRow >= 99%.
- Đã biome check --write các file test mới. Tiếp: chạy s3b-check verify.
## Bổ sung (sau báo cáo 008)
- Font mặc định `sf-pro`: sửa `settingUtils.test.ts` (dùng `DEFAULT_SETTINGS.font`, thêm case stack `sf-pro` đứng trước phông CJK); thêm `test/locales/fontLabels.test.ts` (mọi key trong FONTS có nhãn ở settingModal.json đủ 7 ngôn ngữ). Không còn nơi nào khác giả định nunito là mặc định.
- `CreateForeignKeyModal.test.tsx`: thêm mục "clearing the error" (lỗi xem trước mất khi sửa tên hoặc hành động; lỗi Create mất khi sửa, KHÔNG mất khi chưa sửa gì). Ghi chú [Thấp] ở trên đã được xử lý.
- ErdApp/ErdTabs thêm className: test vẫn PASS.
- tsc, oxlint, biome (src/test) sạch. vitest toàn bộ: 5431/5432 PASS; 1 test `DbProfileModal.test.tsx` "saves a PostgreSQL profile..." quá 5000ms khi máy bận (flake), chạy riêng 96/96 PASS, không liên quan thay đổi này. Không chạy build/e2e.
<!-- end -->
