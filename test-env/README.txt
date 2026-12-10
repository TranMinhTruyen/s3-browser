S3Browser - môi trường test dùng chung (dựng ở sprint-11), dựng bằng Docker Compose
=====================================================================================

Thư mục này dựng sẵn bằng MỘT file docker-compose.yml: MinIO + LDAP, Floci (AWS giả lập), Keycloak và MinIO bật
TLS (OIDC, mTLS) để test các phương thức đăng nhập, cùng 6 DB cho chế độ SQL và driver Rust (MySQL, MariaDB,
PostgreSQL, SQL Server, MongoDB, Redis). Dùng cho cả dev lẫn test.
Danh sách profile cần tạo trong app và kết quả mong đợi: test-profiles.txt.

Yêu cầu: Docker Desktop (hoặc Docker Engine + compose plugin). Không cần cài AWS CLI hay mc.


1. Nội dung
-----------

  docker-compose.yml         Mọi service (project s3b-test), bảng service ở mục 2
  ldap/s3browser.ldif        User và group LDAP, nạp khi OpenLDAP khởi động lần đầu
  scripts/test-env.sh        Script duy nhất, theo lệnh con:
                               up         chạy trên máy: sinh cert nếu chưa có, rồi bật mọi container (mục 2)
                               certs      sinh CA, cert server và cert client vào certs/ (chạy trên máy, cần openssl)
                               seed       chạy trên máy: nạp dữ liệu mẫu (database demo) vào các DB đang chạy và tạo
                                          generated/demo.sqlite (mục 7a)
                               minio      (container minio-init) bật LDAP cho MinIO, gắn policy, tạo access key, bucket
                                          (kể cả s3b-mem-10k 10.000 object cho mem-bench)
                               minio-tls  (container minio-tls-init) tạo bucket s3b-tls cho MinIO TLS
                               floci      (container floci-init) tạo IAM user/role/policy, bucket, file profile AWS CLI
  keycloak/s3browser-realm.json   Realm s3browser: client public s3browser (PKCE), user mẫu, claim policy
  db/db.env                       Cổng, user, mật khẩu test của 6 DB (dùng chung cho compose, test, bench)
  db/mssql.conf                   Bật TLS tuỳ chọn cho SQL Server
  db/seed/                        Dữ liệu mẫu database demo: mysql.sql (MySQL + MariaDB), postgres.sql, mssql.sql,
                                  sqlite.sql, mongo.js, redis.txt
  db-bench.ps1                    Bài đo hiệu năng driver Rust (mục 7b)
  mem-bench-all.ps1, mem-bench.ps1  Đo RAM của app (mục 10)
  test-profiles.txt               Profile cần tạo trong app và kết quả mong đợi
  certs/                          (sinh ra bởi `sh scripts/test-env.sh certs`) Đã nằm trong .gitignore, không commit.
  generated/                      (sinh ra) floci-config, floci-credentials (Floci), demo.sqlite (seed).
                                  Đã nằm trong .gitignore, không commit.

Container init chạy một lần rồi dừng; script chạy lại nhiều lần cũng không lỗi.



2. Dựng tất cả bằng một lệnh
----------------------------

Mở terminal trong thư mục này:

  sh scripts/test-env.sh up        # MỘT lệnh (Git Bash, cần openssl): chưa có cert thì sinh, bật mọi service,
                                   # rồi nạp dữ liệu mẫu database demo vào 6 DB và SQLite (mục 7a)

  Lệnh trên tương đương ba bước:
  sh scripts/test-env.sh certs     # một lần: cert cho MinIO TLS, mTLS và 6 DB (mục 5, 7)
  docker compose --profile "*" up -d --wait   # mọi service; lần đầu kéo ~7 GB image, mất vài phút
  sh scripts/test-env.sh seed      # dữ liệu mẫu, bỏ qua DB đã có (khoảng 10 giây)

  Lệnh trả về khi mọi server healthy và các container init đã chạy xong (service "ready" chờ chúng, log:
  "S3Browser test environment is ready."). Docker cần >= 2 GB RAM trống cho SQL Server.

  Chỉ bật nhóm cần dùng (tiết kiệm đĩa và RAM): mỗi service thuộc một nhóm (profile của compose), image của nhóm
  không bật thì không tải.
    Nhóm   Service                                         Image (ước lượng)
    s3     minio, openldap, floci + 2 init (mục 3, 4)      ~1,8 GB
    oidc   keycloak, minio-tls + init (mục 5)              ~0,9 GB
    db     mysql, mariadb, postgres, mongo, redis (mục 7)  ~3,7 GB
    mssql  SQL Server (mục 7)                              ~2,2 GB, cần >= 2 GB RAM
  Ghi nhóm sau `up`, không ghi thì bật mọi nhóm:
    sh scripts/test-env.sh up db             5 DB + mongo-rs, không SQL Server
    sh scripts/test-env.sh up db mssql       đủ 6 DB (test Rust, db-bench)
    sh scripts/test-env.sh up s3             MinIO + LDAP + Floci
  Lệnh compose tương ứng: `docker compose --profile db --profile mssql up -d --wait`.
  stop, down, rm không kèm --profile chỉ thấy service không thuộc nhóm nào, tức là không làm gì: luôn thêm
  --profile "*" (mục 8). `docker compose ps` vẫn liệt kê container đang chạy.
  Giải phóng RAM mà không phải tải lại image: `docker compose --profile "*" down` (giữ image và volume). Đừng dùng
  `docker image prune -a` / `docker system prune -a` khi còn cần test: lệnh đó xoá image test, lần sau phải tải lại.

  Chỉ bật vài service: ghi tên service (không cần --profile), các service nó phụ thuộc tự bật theo.
    docker compose up -d minio-init                          MinIO + LDAP (mục 3)
    docker compose up -d floci-init                          Floci (mục 4)
    docker compose up -d minio-tls-init                      Keycloak + MinIO TLS (mục 5)
    docker compose up -d --wait mysql postgres               chỉ vài DB (mục 7)
  Không dùng --wait khi danh sách có container init mà không có "ready": compose coi container đã dừng
  (kể cả exit 0) là lỗi. Theo dõi init bằng `docker logs -f s3b-test-<tên>-init`.

  Service           Container                 Cổng trên máy
  ----------------  ------------------------  -----------------------------------------------
  minio             s3b-test-minio            10010 (S3 API), 10011 (console)
  openldap          s3b-test-openldap         10389
  minio-init        s3b-test-minio-init       (chạy một lần)
  floci             s3b-test-floci            4566
  floci-init        s3b-test-floci-init       (chạy một lần, ghi generated/)
  keycloak          s3b-test-keycloak         8180
  minio-tls         s3b-test-minio-tls        10020 (https S3 API), 10021 (console)
  minio-tls-init    s3b-test-minio-tls-init   (chạy một lần)
  mysql             s3b-test-mysql            127.0.0.1:10030
  mariadb           s3b-test-mariadb          127.0.0.1:10031
  postgres          s3b-test-postgres         127.0.0.1:10032
  mssql             s3b-test-mssql            127.0.0.1:10033
  mongo             s3b-test-mongo            127.0.0.1:10034
  mongo-rs          s3b-test-mongo-rs         127.0.0.1:10037
  redis             s3b-test-redis            127.0.0.1:10035, 10036 (TLS)
  ready             s3b-test-ready            (chờ 3 container init, cho `up --wait`)

  Dừng, xoá: mục 8.



3. Dựng MinIO + LDAP
--------------------

Mở terminal trong thư mục này:

  docker compose up -d minio-init
  docker logs -f s3b-test-minio-init      # chờ dòng "MinIO test environment is ready."

  Thành phần       Container            Cổng trên máy
  ---------------  -------------------  ------------------------------------------
  MinIO S3 API     s3b-test-minio       localhost:10010  <- Endpoint nhập vào app
  MinIO Console    s3b-test-minio       localhost:10011  (web, đăng nhập admin)
  OpenLDAP         s3b-test-openldap    localhost:10389

  Root MinIO: admin / MinioRoot#2026. Các tài khoản còn lại: test-profiles.txt mục 1.



4. Dựng Floci
-------------

  docker compose up -d floci-init
  docker logs -f s3b-test-floci-init      # chờ dòng "Floci test environment is ready."

  Endpoint: http://localhost:4566, region ap-southeast-1. Key quản trị: test / test.

  Access key của các IAM user do Floci sinh ngẫu nhiên và được ghi vào generated/:
    generated/floci-config        profile floci-rw, floci-ro, floci-assumer, floci-role-rw, floci-role-ro
    generated/floci-credentials   access key / secret key

  Copy 2 file này vào thư mục ~/.aws của máy test (KHÔNG ghi đè config/credentials mặc định):
    Windows (PowerShell):
      Copy-Item generated\floci-config, generated\floci-credentials "$HOME\.aws\"
    macOS/Linux:
      mkdir -p ~/.aws && cp generated/floci-* ~/.aws/
  Sau đó tạo profile trong app theo test-profiles.txt mục 2.



5. Dựng MinIO TLS, Keycloak (OIDC) và mTLS
------------------------------------------

Chạy trong thư mục này. Keycloak có healthcheck, MinIO TLS chờ Keycloak healthy rồi mới khởi động.

  (a) Sinh chứng chỉ vào certs/ (Git Bash trên Windows, hoặc terminal macOS/Linux, cần openssl):
        sh scripts/test-env.sh certs
      Kết quả: certs/ca.pem (CA tự ký, chọn làm "CA certificate file"), certs/client/client.crt,
      client.key (không mật khẩu, PKCS#8), client-enc.key (PKCS#8 có mật khẩu), client-legacy.key (PEM
      mã hoá kiểu cũ, app phải từ chối). Mật khẩu của hai key mã hoá: ClientKey#2026.
      CN của cert client là "readwrite": MinIO lấy CN làm tên policy. Cùng lệnh này sinh cert cho 6 DB (mục 7).
      Chạy lại sẽ sinh CA mới: container đang chạy giữ file cũ, phải tạo lại bằng
      `docker compose --profile "*" up -d --wait --force-recreate` (hoặc chỉ nhóm đang chạy, ví dụ --profile db).

  (b) Keycloak + MinIO TLS (Keycloak tự bật trước, MinIO TLS chờ nó healthy):
        docker compose up -d minio-tls-init
        docker logs -f s3b-test-minio-tls-init     # chờ "MinIO TLS test environment is ready."

      Nếu vẫn thấy "Unable to initialize OpenID" (ví dụ Keycloak bị restart riêng): chạy
      `docker restart s3b-test-minio-tls`.

  Thành phần       Container            Địa chỉ trên máy
  ---------------  -------------------  ------------------------------------------
  MinIO TLS        s3b-test-minio-tls   https://localhost:10020  <- Endpoint nhập vào app
  MinIO Console    s3b-test-minio-tls   https://localhost:10021
  Keycloak         s3b-test-keycloak    http://localhost:8180

  Tài khoản (chỉ để test):
    MinIO root         admin / MinioRoot#2026
    Keycloak admin     admin / KeycloakAdmin#2026
    Keycloak user      oidc-user / OidcUser#2026   (realm s3browser)

  Cấu hình OIDC trong app: Issuer URL = http://localhost:8180/realms/s3browser, Client ID = s3browser,
  Callback port = 48765 (redirect http://127.0.0.1:48765/callback đã khai báo trong realm). Keycloak chạy
  http vì app không áp CA cho IdP. Claim "policy" luôn là readwrite (hardcoded claim mapper).

  Profile cần tạo và kết quả mong đợi: test-profiles.txt mục 3.

  Đã kiểm khi viết: Keycloak lên, MinIO nạp được identity_openid, và app kết nối mTLS thành công với
  client.crt + client.key / client-enc.key + CA. Luồng OIDC đầy đủ (cần trình duyệt) chưa được kiểm.



6. Đổi cổng khi bị trùng
------------------------

Cổng mặc định có thể đổi bằng biến môi trường khi chạy `up`:

  MINIO_API_PORT (10010), MINIO_CONSOLE_PORT (10011), LDAP_PORT (10389), FLOCI_PORT (4566),
  KEYCLOAK_PORT (8180), MINIO_TLS_API_PORT (10020), MINIO_TLS_CONSOLE_PORT (10021)
  DB (mục 7): MYSQL_PORT (10030), MARIADB_PORT (10031), POSTGRES_PORT (10032), MSSQL_PORT (10033),
  MONGO_PORT (10034), REDIS_PORT (10035), REDIS_TLS_PORT (10036), MONGO_RS_PORT (10037) - đặt trong db/db.env và chạy compose với
  `--env-file db/db.env` (mặc định trong docker-compose.yml bằng db/db.env, sửa thì sửa cả hai).
  Đổi KEYCLOAK_PORT thì Issuer URL trong app đổi theo (http://localhost:<port>/realms/s3browser).

  PowerShell:  $env:FLOCI_PORT = "24566"; docker compose up -d floci-init
  Bash:        FLOCI_PORT=24566 docker compose up -d floci-init

Đổi FLOCI_PORT thì endpoint_url trong generated/floci-config cũng đổi theo. Nhớ dùng cổng
mới làm Endpoint trong app.



7. Sáu DB cho chế độ SQL và driver Rust (MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB, Redis)
-----------------------------------------------------------------------------------------------

Dùng cho test tích hợp, bài đo hiệu năng của driver Rust (rust/) và thử chế độ SQL bằng tay. Image ghim tag patch để
số đo lặp lại được: mysql:8.4.13, mariadb:11.4.13, postgres:17.12, mssql/server:2022-CU27-ubuntu-22.04, mongo:8.0.38,
redis:7.4.12. Dựng: mục 2 (`up db mssql` bật cả 6 DB; chỉ vài DB: `docker compose up -d --wait mysql postgres`). Cert server
dùng chung ở certs/db/ (SAN: localhost, 127.0.0.1, ::1, tên service), CA là certs/ca.pem (mục 5a).

  Các cổng DB chỉ mở trên loopback (127.0.0.1), máy khác trong mạng không kết nối được.

  DB          Container           Cổng máy   Tài khoản (mật khẩu chung DB_PASSWORD trong db/db.env)
  ----------  ------------------  ---------  -----------------------------------------------------
  MySQL       s3b-test-mysql      10030      root, database s3b
  MariaDB     s3b-test-mariadb    10031      root, database s3b
  PostgreSQL  s3b-test-postgres   10032      postgres, database s3b
  SQL Server  s3b-test-mssql      10033      sa (tạo database khi cần)
  MongoDB     s3b-test-mongo      10034      root, authSource admin
  MongoDB RS  s3b-test-mongo-rs   10037      không xác thực, replica set rs0 1 node (test transaction Commit)
  Redis       s3b-test-redis      10035      chỉ mật khẩu (requirepass), DEBUG command bật
  Redis TLS   s3b-test-redis      10036      cổng TLS, cùng mật khẩu

  TLS bật tuỳ chọn trên cả 6 DB: client không TLS vẫn nối được, client TLS kiểm bằng certs/ca.pem
  (hostname localhost hoặc 127.0.0.1). PostgreSQL copy key vào container và chmod 0600 khi khởi động;
  SQL Server dùng cert qua db/mssql.conf (forceencryption=0); MongoDB `allowTLS` không đòi cert client;
  Redis chạy cổng thường 6379 và cổng TLS 6380 song song.

  Yêu cầu: SQL Server cần >= 2 GB RAM trống cho Docker (đã giới hạn MSSQL_MEMORY_LIMIT_MB=2048, thực đo ~0,7 GB
  khi rảnh); image chỉ có x86_64. Cả 6 DB rảnh dùng khoảng 1,4 GB RAM (đo trước khi thu nhỏ cấu hình bên dưới, chưa tính mongo-rs).
  SQL Server thuộc nhóm riêng mssql (mục 2): `up db` không bật nó.

  Cấu hình nhỏ cho máy dev (từ 2026-12-04): MySQL tắt performance_schema và binlog, buffer pool 64 MB, redo log 8 MB;
  MariaDB buffer pool 64 MB, log 16 MB; MongoDB cache WiredTiger 0,25 GB, tắt FTDC (diagnostic.data). Số benchmark
  đo trước ngày này dùng cấu hình mặc định nên không so trực tiếp được.

  Test Rust (trong rust/): khi các DB đang chạy, `cargo test --target x86_64-pc-windows-msvc` tự nối vào các cổng trên;
  DB không chạy hoặc chưa sinh cert thì test in `SKIP ...` rồi bỏ qua.

  (a) Dữ liệu mẫu để thử chế độ SQL bằng tay (`sh scripts/test-env.sh seed`, `up` tự chạy):
      database demo trên MySQL, MariaDB, PostgreSQL, SQL Server, MongoDB và file SQLite generated/demo.sqlite
      (sinh bằng sqlite3 trong container alpine:3.22, máy không cần cài sqlite3; mở file này trong app). Test Rust
      chỉ dùng database s3b nên không bị ảnh hưởng. Cùng dữ liệu ở mọi DB, sinh tất định:
        customers 200, products 50 (JSON, nhị phân, NULL), orders 2.000, order_items 4.001 (khoá chính kép,
        khoá ngoại), events 10.000 (thử phân trang), view v_order_summary.
      Bảng quan hệ (thử cây object, khoá ngoại, sơ đồ quan hệ):
        1-1          customer_profiles 134 (khoá chính cũng là khoá ngoại, khách hàng chia hết cho 3 không có),
                     shipments 500 (order_id UNIQUE, mỗi đơn shipped một lần giao)
        1-n          addresses 300 (khách hàng chẵn có 2 địa chỉ), reviews 300
        n-n          product_categories 66 (bảng nối), inventory 120 (bảng nối có cột qty, khoá chính kép)
        tự tham chiếu categories 20 (cây 3 tầng), departments 6 (parent_id), employees 40 (manager_id)
        vòng         departments.head_employee_id <-> employees.department_id (khoá ngoại thêm bằng ALTER)
        khoá ngoại kép stock_movements 480 (warehouse_id, product_id) -> inventory; warehouses 3
        ON DELETE    CASCADE (categories, addresses, shipments, inventory...), SET NULL (shipments.address_id,
                     employees.manager_id, reviews.customer_id...), RESTRICT (departments, inventory.product_id)
        schema khác  audit.order_status_history 4.000 (PostgreSQL, SQL Server; MySQL, MariaDB, SQLite: bảng
                     order_status_history trong demo)
        view         v_product_stock (đếm/tổng/trung bình từ 3 bảng), v_employees (tự nối employees 3 lần)
      Khác biệt theo DB: SQL Server không cho CASCADE/SET NULL trên khoá ngoại tự tham chiếu nên categories.parent_id,
      departments.parent_id, employees.manager_id dùng NO ACTION (RESTRICT ở DB khác cũng là NO ACTION). MongoDB:
      order_items nằm trong orders.items (mảng), không có v_order_summary, v_product_stock; collection quan hệ tham
      chiếu nhau bằng _id (dùng với $lookup), product_categories và inventory có _id ghép, view v_employees viết
      bằng $lookup; tham chiếu bị "SET NULL" để null.
      Redis: database 1, key demo:* (string, hash demo:customer:1..100, list, set, zset, stream, 1.000 key
      demo:item:NNNN, một key có TTL 30 ngày).
      DB đã có demo thì bỏ qua (giữ thay đổi bạn làm trong app); muốn nạp lại thì xoá database demo (SQLite: xoá
      generated/demo.sqlite) rồi chạy seed. Redis không lưu xuống đĩa nên được nạp lại sau mỗi lần khởi động lại
      container.

  (b) Chạy lại bài đo hiệu năng (PowerShell, trong thư mục này; bản release, không chạy dưới debugger, không chạy
      cùng lúc với cargo test):
        .\db-bench.ps1
      Script tự `docker compose up -d --wait` các DB cần, build DLL release, chạy rust/examples/db_bench (feature
      bench-timing) rồi in đường dẫn db/report/db_bench_<ngày>_<giờ>.xlsx (thư mục report đã gitignore). Sheet Summary
      có SQLite + 6 DB x 1.000/10.000/100.000 dòng (min/trung vị/p95/max của elapsedMs và callMs, trung vị từng pha,
      đạt < 40 ms / nhắm < 20 ms cho 10.000 dòng), sheet Runs có mọi lần đo, sheet Env có máy, phiên bản DB/crate/image.
      Mất vài phút (nạp tới 100.000 dòng mỗi DB). Dữ liệu bench (bảng/collection/list tiền tố s3b_bench_) tự dọn sau khi đo.
      Rút gọn: -Dbs sqlite,postgres  -Rows 10000  -Runs 5  -Warmup 1  -NoDocker (DB đã chạy sẵn).
      DB nào không tới được thì ghi SKIP trong báo cáo, bài đo vẫn ra file.
      Lưu ý: Docker Desktop (WSL2) có sàn mạng ~24 ms cho 2,5 MB, nên mục tiêu 40 ms chỉ công bằng cho DB cài trực
      tiếp trên máy host; số đo qua Docker dùng để so sánh các driver với nhau và theo dõi hồi quy.

  Thử tay trong container (ví dụ):
    docker exec -e PGPASSWORD=S3bTest2026 s3b-test-postgres psql "host=localhost user=postgres dbname=s3b sslmode=verify-full sslrootcert=/certs/ca.pem"
    docker exec s3b-test-redis redis-cli -p 6380 --tls --cacert /certs/ca.pem --sni localhost ping


8. Chạy lại, dừng và xoá
------------------------

  Chạy lại bước cấu hình (ví dụ sau khi lỡ xoá bucket):
    docker start -a s3b-test-minio-init
    docker start -a s3b-test-floci-init
    docker start -a s3b-test-minio-tls-init

  Lệnh dưới đây có --profile "*" để thấy mọi service (mục 2); thiếu nó thì compose không dừng/xoá gì.
  Dừng nhưng giữ dữ liệu (một phần: thêm tên service, ví dụ `docker compose stop minio openldap floci`):
    docker compose --profile "*" stop
  Xoá container, giữ image và dữ liệu (giải phóng RAM; `sh scripts/test-env.sh up` dựng lại):
    docker compose --profile "*" down

  Xoá hết (container, network, dữ liệu của mọi service):
    docker compose --profile "*" down -v
  Xoá thêm generated/ (Floci sinh access key mới ở lần dựng sau, seed tạo lại demo.sqlite), 2 file ~/.aws/floci-*
  nếu đã copy, và certs/ nếu muốn làm lại từ đầu.

  Chỉ xoá một phần: `docker compose rm -sf <service...>` rồi `docker volume rm s3b-test_<volume>`, ví dụ:
    Floci:                 docker compose rm -sf floci floci-init
                           docker volume rm s3b-test_floci-data
    MinIO TLS, Keycloak:   docker compose rm -sf minio-tls minio-tls-init keycloak
                           docker volume rm s3b-test_minio-tls-data
    6 DB:                  docker compose rm -sf mysql mariadb postgres mssql mongo mongo-rs redis
                           docker volume rm s3b-test_mysql-data s3b-test_mariadb-data s3b-test_postgres-data \
                             s3b-test_mssql-data s3b-test_mongo-data s3b-test_redis-data


9. Xử lý sự cố
--------------

  - "port is already allocated": cổng đang bị dùng (ví dụ đã có Floci khác ở 4566).
    Đổi cổng theo mục 6, hoặc dừng container đang chiếm cổng.
  - Init dừng ở "LDAP is not reachable" hoặc "Floci is not reachable": xem log của
    s3b-test-openldap / s3b-test-floci, rồi chạy lại init theo mục 8.
  - App báo lỗi "... but have <html>": Endpoint đang trỏ vào cổng Console (10011),
    hãy dùng cổng S3 API (10010).
  - Đổi nội dung ldap/s3browser.ldif không có tác dụng: LDIF chỉ được nạp lần đầu. Chạy
    `down -v` rồi `up -d` lại.



10. Đo RAM (mem-bench.ps1)
--------------------------

Đo Private Working Set của cả cây process (app Go + msedgewebview2.exe), tách Go runtime/heap (probe), DLL Rust,
WebView2 và JS heap, theo kịch bản a-f và i1-i4 (sprints/sprint-20/plan.md). Kết quả ghi vào mem/report/<ngày>_<giờ>/
(đã gitignore): summary.md, samples.csv, timings.csv, probe-*.jsonl.

Một lệnh, chạy từ đầu tới cuối (ở gốc repo, cần Docker Desktop đang chạy và không có S3Browser.exe nào đang mở):

  powershell -ExecutionPolicy Bypass -File test-env/mem-bench-all.ps1 -Runs 3

  Script làm lần lượt: kiểm Docker -> bật MinIO (docker compose up -d minio-init, chờ init xong và MinIO
  healthy) -> lấy khoá admin từ container vào env S3B_BENCH_* của process script (không in, không ghi file;
  đã đặt sẵn env thì giữ nguyên) -> tạo bucket s3b-mem-10k đủ 10.000 object -> build bản release và bản đo (devtools,
  kiểm tag) -> mem-bench.ps1 -> dọn prefix a*-g* trong bucket. Lỗi một bước ghi FAIL rồi chạy tiếp bước độc lập;
  exit code 1 nếu có FAIL. Tham số: -Runs (mặc định 3), -Scenario (a-f, i4, all; mặc định all), -OutDir (mặc định
  test-env/mem/report/<ngày>_<giờ>), -SkipBuild (dùng bản build sẵn). Chỉ cần đọc <OutDir>/summary.md; cuối lệnh in
  đường dẫn summary.md, samples.csv, timings.csv và danh sách FAIL. Các bước (a)-(d) dưới đây là cách làm từng bước tay.

Từng bước tay, chạy trong thư mục này:

  (a) Build hai bản (ở gốc repo; tắt app đang chạy trước):
        go tool wails3 task windows:build
        go tool wails3 task windows:build EXTRA_TAGS=devtools OUT_DIR=build/bin/bench
      Bản đầu (build/bin/S3Browser.exe) là bản release thuần; bản sau (build/bin/bench/S3Browser.exe) có tag devtools,
      cần cho cổng CDP của kịch bản b-f.
      Cổng CDP do script mở bằng env `S3B_BENCH_CDP_PORT` (chỉ bản đo đọc, qua `Options.Windows.AdditionalBrowserArgs`,
      file `main_devtools.go`); bản release bỏ qua env này. `WEBVIEW2_ADDITIONAL_BROWSER_ARGUMENTS` không dùng được vì
      Wails xoá nó trong process app.
      Cách truyền biến KEY=value qua `wails3 task` chưa kiểm chứng; không được thì
      chạy `task` trực tiếp hoặc đặt biến môi trường EXTRA_TAGS và OUT_DIR.
  (b) Cài thư viện cho script UI (một lần): `bun install --cwd docs` (playwright đã có trong docs/package.json).
  (c) Dữ liệu cho b, c, e-s3: container minio-init (`sh scripts/test-env.sh up` hoặc docker compose up -d minio-init)
      đã tự tạo bucket s3b-mem-10k đủ 10.000 object (bỏ qua nếu đã đủ). Tạo lại bằng tay khi cần:
        $env:S3B_BENCH_ACCESS_KEY='admin'; $env:S3B_BENCH_SECRET_KEY='<mật khẩu admin của service minio trong docker-compose.yml>'
        $env:S3B_BENCH_ENDPOINT='http://localhost:10010'      # mặc định
        .\mem-bench.ps1 -PrepareData
      tạo bucket s3b-mem-10k với 10.000 object (obj-00001.bin ... obj-10000.bin). Kịch bản d không cần MinIO (SQLite).
      Secret của MinIO test-env không được chứa dấu cách hay ký tự glob (*, ?, [): script trong container không bọc nháy
      (PowerShell 5.1 nuốt dấu nháy kép trong đối số lệnh native).
  (d) Chạy đo (không mở S3Browser khác, không chạy dưới debugger, máy rảnh):
        .\mem-bench.ps1 -Scenario a -Runs 1 -NoCdp      # chỉ a-release, không cần node/MinIO
        .\mem-bench.ps1 -Scenario a -Runs 3 -NoCdp -SkipI1   # việc CI làm: chỉ a@30s, bỏ i1@6m (khoảng 2 phút)
        .\mem-bench.ps1 -Scenario d -Runs 1             # SQLite, không cần Docker
        .\mem-bench.ps1 -Scenario all -Runs 3           # đủ a-f, i1-i4: khoảng 4,7 giờ
      Script tự mở app với APPDATA riêng (không đụng dữ liệu thật), thao tác UI qua docs/scripts/mem-ui.mjs, rồi đóng app.
      Download của kịch bản c cần điền hộp thoại chọn thư mục native bằng UI Automation; lỗi thì c chỉ còn số upload
      (ghi trong summary.md), phiên vẫn chạy tiếp.
  (e) App so sánh (A5:SQL Mk-2, Navicat), bán tự động (a, d, e-sql, f; b, c không áp dụng):
        .\mem-bench.ps1 -ProcessName Navicat -Scenario d    # đang chạy sẵn; hoặc thêm -CompareExe <đường dẫn> để tự mở
      Script in hướng dẫn từng bước rồi chờ Enter; d dùng cùng file SQLite với S3Browser (-SqliteFile).
  (g) Đo đối chứng và chẩn đoán (giai đoạn 3, plan "Thiết kế giai đoạn 3"):
        .\mem-bench.ps1 -Scenario b,d,e,i4,f -Runs 3     # danh sách ngăn bằng dấu phẩy: phiên đối chứng không có c
        .\mem-bench.ps1 -Scenario g -Runs 3             # Fetch all 100.000 dòng (SQLite), phiên riêng, không nằm trong all
        .\mem-bench.ps1 -Summarize <OutDir cũ>          # tính lại bảng từ samples.csv/timings.csv, ghi summary-recalc.md
        .\mem-bench.ps1 -Scenario a -BrowserArgs '--js-flags=--expose-gc' -DisableFeatures 'FeatureA,FeatureB'
      g: điểm g-pre, g-peak, g-loaded, g-closed và thời gian fetch-all (timings.csv); cần node, không cần MinIO.
      summary.md có thêm cột total_nogpu (total - gpu), mức GPU L/H từng lượt (ngưỡng 160 MiB), số process theo loại và
      cột js_heap_total, dom_nodes, dom_documents, js_listeners. Mọi điểm đã có giữ nguyên cách lấy.
      c ghi thêm c-peak-download-dialog / c-peak-download-transfer (trước/sau lúc UIA bấm OK) và download-series-<run>.csv.
      restore đo bằng so ảnh màn hình (không CDP): cửa sổ phải ở trên cùng và không bị che trong lúc đo; sai số là chu kỳ
      chụp ghi trong Ghi chú. Tắt khoá màn hình/screensaver khi đo: máy khoá thì chụp màn hình lỗi, restore ghi FAIL
      (phiên vẫn chạy tiếp). Có i4 thì cuối phiên (sau f và -Diagnose) script tự thu nhỏ/khôi phục lần nữa và ghi
      visibilityState không CDP vào Ghi chú; giữa i4@6m và f không còn thu nhỏ cửa sổ nào.
      -Diagnose (cần f trong -Scenario, không dùng với -NoCdp; mem-bench-all.ps1 cũng nhận): sau mẫu f, cuối phiên, chạy
      diag-gc (HeapProfiler.collectGarbage, chờ 30 s, điểm f+gc), diag-pressure (Memory.simulatePressureNotification
      critical, chờ 30 s, f+pressure), diag-reload (Page.reload, chờ 60 s, f+reload), mỗi điểm kèm heap và dom_nodes. Các
      điểm cộng dồn theo thứ tự đó; summary.md ghi hiệu số renderer, gpu, total_nogpu so với f. Chỉ để chẩn đoán (reload
      không phải biện pháp), không đổi các mẫu trước f:
        .\mem-bench.ps1 -Scenario b,d,e,i4,f -Runs 1 -Diagnose
      -BrowserArgs/-DisableFeatures chỉ có tác dụng ở bản đo (env S3B_BENCH_BROWSER_ARGS, S3B_BENCH_DISABLE_FEATURES do
      main_devtools.go đọc; bản release bỏ qua). Cờ phải bắt đầu bằng --; nhiều --js-flags= được gộp thành một; không nhận
      --remote-debugging-*, --user-data-dir*, --disable-features (dùng -DisableFeatures). Script ghi cờ vào summary.md và kiểm
      cờ có trong CommandLine của browser/renderer/gpu (Ghi chú). Số đo có cờ không so trực tiếp với nền không cờ.
  (f) Số đo trước/sau tối ưu luôn so cùng cách đo (bản đo + CDP). Sai số build và CDP nằm trong summary.md.
      Công thức các cột Go (cũng ghi trong summary.md): go_runtime = probe.total - probe.heapReleased; go_private = PrivateBytes
      của process Go; native_other = go_private - go_runtime (DLL Rust, tokio, native khác; âm = probe lớn hơn PrivateBytes).
      Các cột còn lại là Private WS từng loại process. Nối CDP rồi ngắt trước mỗi mẫu.

  Probe Go (không phải bước chuẩn bị riêng): đặt S3B_MEMPROBE=<file> khi chạy app thì mỗi 2 giây app ghi một dòng JSON
  (total, heapObjects, heapReleased, heapStacks, gcGoal, dllLoaded); không đặt thì app không làm gì thêm.
