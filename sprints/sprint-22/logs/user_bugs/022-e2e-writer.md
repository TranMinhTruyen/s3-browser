# 022-e2e-writer (sửa VF-UBG-04 theo planner 021)
- verify.spec.mts case 04: kỳ vọng đổi thành ≤ 1 toast lỗi; 0 toast thì phải thấy `erd.disconnected` ("The connection is closed..."). Ảnh chụp toast hoặc dòng báo. Đổi tên test cho khớp.
- scenario.md: sửa mô tả kết quả phải thấy case 04; mục Cần xử lý bỏ "Báo cho planner" đã giải quyết.
- 01, 05 giữ nguyên như log 020.
- biome, oxlint: sạch. Chạy thử -g "VF-UBG-04": ĐẠT (10.3s).
