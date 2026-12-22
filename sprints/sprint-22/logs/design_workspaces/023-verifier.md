# 023 verifier — design_workspaces (chạy lại VF-DSW-04, 05)

Lệnh: `E2E_DIR=../sprints/sprint-22/verify/design_workspaces playwright test -g "VF-DSW-0[45]"` (FE không đổi, fe=4028f7aae1de; Docker db đang chạy, healthy). Kết quả: 2 failed.

## VF-DSW-04 — KHÔNG ĐẠT
- Mở được `orders` của PostgreSQL. Lỗi ở verify.spec.mts:432 `dải kéo có màu nền`: nền `rgba(0, 0, 0, 0)`.
- Q2, số đo thật (annotation trong trace): phần tử `[role=separator][aria-orientation=horizontal]:visible` đầu tiên: rộng 325.34, cao 1, nền transparent, thumb null. Đây là dải ngang 1px, không phải dải dọc giữa sidebar và tab.
- Nhìn ảnh lỗi (VF-DSW-04-03 không được chụp vì lỗi trước đó): dải dọc giữa sidebar và vùng tab gần như không thấy, chỉ có chấm kéo nhỏ mờ ở khoảng x=336, y=563. Kết luận Q2: không thấy rõ, hiện mờ như chấm nhỏ. Chưa có số đo cho chính dải dọc.
- B1 (nền hàng mới/ô đã sửa lúc chọn so với chưa chọn, hai theme): chưa kiểm được vì case dừng trước.
- Sửa: e2e-writer (nhắm đúng dải dọc, đo bề rộng/thumb của nó; không assert nền transparent trên phần tử 1px). Nếu coi dải dọc chỉ có chấm mờ là lỗi: người dùng/planner quyết, react-frontend sửa.

## VF-DSW-05 — KHÔNG ĐẠT
- Không BLOCKED: DB Mongo `demo` có collection `orders`; cây mở đúng, grid `orders` hiện.
- Lỗi spec dòng 493: `getByRole('radio', {name:'Tree'}).check({force:true})` -> "Element is outside of the viewport" (SegmentedControl góc dưới phải). Sửa: e2e-writer (bấm label thay cho check force).

Bảng `scenario.md` đã cập nhật (04, 05, dòng ngày). Ảnh lỗi: `frontend/e2e/.run/results/verify-VF-DSW-04-.../test-failed-1.png`, `...VF-DSW-05-.../test-failed-1.png`.
