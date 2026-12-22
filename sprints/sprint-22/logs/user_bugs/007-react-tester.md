# 007 react-tester (bổ sung, user_bugs)

- Sửa test cũ được phép theo plan: `frontend/src/test/pages/erd/components/ErdPickers.test.tsx` dòng 101 đổi thành `loadSchemaNames` được gọi với `(erdTabId(), false)`.
- biome: sạch.
- vitest file này: 33 PASS, 3 FAIL (đỏ do code F2 chưa đổi):
  - loads the databases of a connected multi-database profile, and the schemas when unknown
  - asks the schema load to stay silent when loadDatabases also runs
  - lets the schema load report when the profile is not in the connected list
- Test khác không đổi.
