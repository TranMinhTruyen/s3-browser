# Script đo bản thử ERD

Chạy từ thư mục `tools/erd-gpui-trial/`. `--bench`, `--ready-file`, `--frames` chỉ có ở bản đo (`--features measure`); bản thường từ chối các cờ này.

```powershell
cargo build --release --locked --features measure --target x86_64-pc-windows-msvc
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure.ps1 -CleanBuild
```

- Kết quả: `out/runs.csv` (từng lần), `out/median.csv` (trung vị của 3 lần). `out/` không commit.
- Tham số: `-Tables 1000,2000`, `-Zooms '0.1','1'`, `-Runs 3`, `-SettleSeconds 5`, `-CleanBuild`.
- Trong lúc đo không che, thu nhỏ hay chuyển khỏi cửa sổ bản thử: cửa sổ không hoạt động sẽ hoãn vẽ.
- Script chỉ dừng process do chính nó mở (theo id).
- `privateMb`: Private Working Set; `gpuDedMb`, `gpuSharedMb`: bộ đếm `GPU Process Memory`.
- `startToReadyMs`: từ lúc vào `main` tới khi khung hình đầu có sơ đồ được đưa lên màn hình.

## Đo ERD hiện tại (`measure-react.ps1`)

Cần: Docker, Node, `playwright` đã cài trong `docs/`, bản thử đã build release (để sinh SQL).

```powershell
# Ở gốc repo
tools\s3b-check\target\release\s3b-check.exe env up --profile db
go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench
# Ở tools/erd-gpui-trial/
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-react.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-react.ps1 -Shots
```

- Script tự tạo database `erd<N>` (schema `erd_trial`, seed 1) trong container `s3b-test-postgres` nếu chưa có.
- App chạy với `APPDATA` riêng; có `S3Browser.exe` khác đang chạy thì script báo `BLOCKED` và không tắt nó.
- Tham số: `-Tables 2000,1000`, `-Zooms '0.1','1'`, `-Runs 3`, `-Exe`; `-Shots` chỉ chụp ảnh vào `report-images/react-*.png` (`-ShotTables 200`).
- Kết quả: `out/react-runs.csv`, `out/react-median.csv`; lỗi có ảnh `out/react-error.png`.
- Mỗi lần mở app, trước khi đo, script ghi `out/positions-<N>.json` (vị trí mọi bảng theo store của React Flow, `center`, cỡ khung sơ đồ). Bản thử đọc file này qua `--positions`. Hai lần mở cho file giống nhau từng byte (2000 bảng, đã kiểm).
- Bản thử báo lệch chiều cao bảng thì database `erd<N>` đã cũ: xoá đúng database đó rồi chạy lại.
- `startToReadyMs`: từ lúc bấm "View ERD" tới khi thấy bảng đầu tiên (gồm đọc schema từ Postgres), khác cách tính của bản thử.
- `before.*`, `after.*`, `added.*`: cả cây process trước, sau khi mở ERD và phần tăng thêm; `goMb` là process Go và DLL, `webviewMb` là các process WebView2.
- Khung hình lấy `performance.now()` trong callback `requestAnimationFrame`; chuyển động như bảng dưới, riêng `drag` dùng sự kiện chuột.

## So độ mượt (`measure-smooth.ps1`)

Cần thêm bản console của [PresentMon](https://github.com/GameTechDev/PresentMon/releases) ở `out/tools/PresentMon.exe` (không commit). Chuẩn bị như `measure-react.ps1` (Docker, app bản devtools), và bản thử bản đo (`cargo build --release --locked --features measure --target x86_64-pc-windows-msvc`). Đóng mọi `S3Browser.exe`, `S3Browser-dev.exe`, `erd-gpui-trial.exe`; không che cửa sổ đang đo.

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-smooth.ps1
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-smooth.ps1 -Analyze out/smooth/<thư mục>
```

- Tham số: `-PresentMon`, `-Runs 5`, `-Zooms '0.1','1'`, `-Scenarios pan,zoom,drag`, `-Tables 2000`, `-TrialOnly` (dùng `out/positions-<N>.json` đã có), `-Analyze <thư mục>`.
- Mỗi lần chạy đo bản thử rồi React cùng ô. Dữ liệu thô, `runs.csv`, `summary.csv` ở `out/smooth/<thời điểm>/`.
- Màn hình phải ở 60 Hz (khác → `BLOCKED`). Đã chạy với PresentMon 2.6.1; mốc thời gian lấy ở cột `CPUStartQPCTimeInMs`.
- Khung lỡ: khoảng cách `MsBetweenDisplayChange` > 25 ms tính `round(khoảng / 16,67) - 1`. Trung bình, chậm nhất là trung vị các lần; `drawMs` là lớn nhất.
- Lần có dòng `NA` > 50% (cột `naPct`, cùng ngưỡng hai bên) là không hợp lệ: cửa sổ bị che hay màn hình tắt. Script chuyển file của cặp vào `invalid/` và đo lại cả cặp một lần. `-Analyze` không đọc `invalid/`; ô còn lần không hợp lệ ghi `KHÔNG CHẤM`.
- Trong lúc đo script giữ màn hình sáng (`SetThreadExecutionState`), không đổi cài đặt nguồn điện. Trình bảo vệ màn hình và khoá máy vẫn có thể che cửa sổ.
- `BLOCKED` (mã thoát 2): thiếu PresentMon, bị từ chối quyền, màn hình không ở 60 Hz, có process không do script mở, hay đo lại cặp vẫn không hợp lệ.

## Đo RAM (`measure-ram.ps1`)

```powershell
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-ram.ps1 -Label u19
# Bản đo, làm mốc so sánh
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/measure-ram.ps1 -Label before -Features measure
```

- Script tự build release (thêm `-Features` nếu có) rồi mở exe vừa build với `--seed 1`; chỉ đo và dừng process do nó mở. Đặt `CARGO_TARGET_DIR` nếu exe ở `target/` đang bị giữ.
- Số đo là Private Working Set (MB). Ca `fit`, `zoom <z>`: đọc sau 15 s. `pan`: kéo nền 10 lượt 300 px trong 5 s. `zoom-through`: lăn `-Notches` nấc phóng to rồi gấp đôi thu nhỏ. Hai ca sau ghi thêm đỉnh (mẫu mỗi 200 ms) và PWS 5 s sau khi xong.
- Tham số: `-Label` (bắt buộc), `-Zooms '0.3','1'`, `-Tables 2000`, `-Runs 3`, `-Features`, `-Notches 20`.
- Kết quả: `out/ram-<Label>.csv` (từng lần), bảng trung vị in ra màn hình, ảnh `out/ram-<Label>-pan.png` (giữa lúc kéo) và `-zoom-through.png` (nấc phóng to cuối). So trước/sau dùng cùng `-Notches`.
- Màn hình khoá hay cửa sổ không mở được thì thoát mã 1 kèm lý do. Không thu nhỏ cửa sổ đang đo.

## Kịch bản khung hình (600 khoảng cách, mỗi khung một bước)

Trước khi đo, bảng gần giữa sơ đồ nhất được đưa vào giữa khung nhìn. Bên React là bảng `center` của file vị trí (gần giữa khung nhìn lúc vừa mở); bản thử có `--positions` cũng dùng bảng đó.

| Kịch bản | Chuyển động |
|---|---|
| `pan` | 8 px ngang, 4 px dọc mỗi khung; đổi chiều sau mỗi 100 khung |
| `zoom` | từ zoom đầu tới 1,5 lần rồi về, chu kỳ 200 khung |
| `drag` | bảng giữa đi ngang 200 px trên màn hình rồi về, chu kỳ 200 khung; dời bằng lệnh của store, không qua chuột |

`visibleTables` là số bảng chạm khung nhìn lúc bắt đầu đo.

`openedBlank=1`: sơ đồ mở ra vùng trống, script bấm một bảng trong danh sách rồi mới đo, không ghi `startToReadyMs`.

## Ảnh cặp đôi component (`gallery.ps1`)

```powershell
cargo build --release --locked --target x86_64-pc-windows-msvc
powershell -NoProfile -ExecutionPolicy Bypass -File scripts/gallery.ps1
```

- Phần React: chép `react-gallery/` và `gallery-data.json` vào `frontend/gallery-tmp/`, chạy Vite của `frontend/` ở cổng 5199, `shot.mjs` chụp bằng Playwright 1280x800 theo DPI máy; xong thì dừng Vite và xoá thư mục tạm. Thư mục đã có sẵn hay cổng bận thì dừng.
- Phần GPUI: mở `erd-gpui-gallery.exe` từng mục, chụp vùng vẽ bằng `PrintWindow`. Màn hình không được khoá.
- Kết quả: `report-images/components/<id>-<theme>-<react|gpui>.png` (cỡ medium, 30 cặp), `out/gallery/` (GPUI cỡ small, large).
- `-SkipReact`, `-SkipGpui`: chỉ chạy một phía.
- `-Glass sample`: chụp gallery kiểu kính, chỉ cỡ medium, vào `out/gallery-glass/<id>-<theme>-<glass>.png`; không chụp React, không ghi vào `report-images/` (ảnh đưa vào báo cáo được chép tay sang `report-images/glass/`).
- `-Ram -Label <tên> [-Glass off|sample] [-Runs 3] [-Sections a,b]`: đo Private Working Set của từng mục (theme sáng, medium, đọc 15 s sau khi cửa sổ sẵn sàng), in bảng trung vị, ghi `out/gallery-ram-<tên>-<glass>.csv`. Đo thêm CPU lúc đứng yên trong 10 giây ngay sau khi đọc PWS (cột `cpuPct` trong CSV, % của một nhân), để thấy kính có làm app vẽ lại liên tục không.
- `-Exe before|u24|u25|u26|u27` (đi với `-Ram`, `-TabDrag`, `-MongoRow`): chạy exe mốc `out/glass/<tên>.exe` thay cho bản build release, để so giữa các bản.
- Script luôn mở gallery với `--still` (chuyển động của kit đứng yên) để spinner không làm số đo và ảnh thay đổi; trừ `-Exe before`, `-Exe u24` (hai bản không biết cờ). Gallery mở tay không có cờ thì chuyển động theo công tắc "Giảm chuyển động", không theo "Animation effects" của Windows.
- `-Motion` (chỉ đi với `-Ram`): không truyền `--still`, đo khi chuyển động đang chạy; ghi `out/gallery-ram-<tên>-<glass>-motion.csv`.
- `-TabDrag`: chỉ kéo tab đầu của hai dải ở mục `tabs` bằng `PostMessage` (không di chuyển con trỏ thật), ảnh vào `out/tab-drag/`, in số điểm ảnh khác giữa lúc đang kéo và lúc chưa bấm ở vùng chân trái và nút đóng.
- `-MongoRow`: chỉ mở `--open mongo_add`, `--open mongo_edit` ở hai theme, ba cỡ, ảnh vào `out/mongo-row/`; mỗi cửa sổ `mongo_add` được bấm thêm một lần vào dòng `_id` để chụp `mongo_add_selected` (dòng thêm trường ở hàng đang chọn). In số điểm ảnh hở trên và hở dưới của từng ô, nút so với hai đường kẻ của dòng, và độ lệch màu của nền ô, viền ba ô so với nền hàng; không đo được hoặc không chọn được hàng thì dừng.
