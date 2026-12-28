//! `env`: Docker test-env trong một lệnh.
//! - `up --profile s3,db`: service của các profile đã chạy và healthy thì bỏ qua; còn lại chạy
//!   `sh test-env/scripts/test-env.sh up <profile...>` (tạo cert nếu thiếu, `up -d --wait`, seed), rồi in bảng.
//! - `down [--profile ...]`: `docker compose ... down` (giữ volume, không `-v`).
//! - `status [--profile ...]`: chỉ in bảng.

use std::collections::BTreeMap;
use std::path::{Path, PathBuf};
use std::time::{Duration, Instant};

use serde_json::Value;

use crate::jobs::{capture, grep};
use crate::{flag_usize, flag_values, git::git, reject_unknown};

const PROFILES: &[&str] = &["s3", "oidc", "db", "mssql"];
const COMPOSE: &str = "test-env/docker-compose.yml";

pub fn run(args: &[String]) -> Result<bool, String> {
    let (cmd, rest) = args.split_first().ok_or("thiếu lệnh con: up | down | status")?;
    reject_unknown(rest, &["--profile", "--timeout"], &[])?;
    let mut profiles = flag_values(rest, "--profile")?;
    if let Some(bad) = profiles.iter().find(|p| !PROFILES.contains(&p.as_str())) {
        return Err(format!("profile lạ: {bad} (s3, oidc, db, mssql)"));
    }
    let root = PathBuf::from(git(Path::new("."), &["rev-parse", "--show-toplevel"])?.trim());
    let compose_text = std::fs::read_to_string(root.join(COMPOSE)).map_err(|e| format!("đọc {COMPOSE}: {e}"))?;
    let services = services(&compose_text);
    match cmd.as_str() {
        "up" => {
            if profiles.is_empty() {
                return Err("env up cần --profile (ví dụ --profile s3,db)".into());
            }
            let timeout = Duration::from_secs(flag_usize(rest, "--timeout", 600)? as u64);
            Ok(up(&root, &services, &profiles, timeout).unwrap_or_else(|e| print_error(&e)))
        }
        "down" => {
            if profiles.is_empty() {
                profiles = PROFILES.iter().map(|s| s.to_string()).collect();
            }
            down(&root, &profiles)
        }
        "status" => {
            if profiles.is_empty() {
                profiles = PROFILES.iter().map(|s| s.to_string()).collect();
            }
            Ok(match status(&root, &services, &profiles) {
                Ok(rows) => {
                    print_table(&rows, None);
                    rows.iter().all(|r| r.ok)
                }
                Err(e) => print_error(&e),
            })
        }
        other => Err(format!("lệnh con lạ: {other} (up | down | status)")),
    }
}

/// Service trong compose: tên → (profile, là container khởi tạo chạy một lần).
#[derive(Debug, PartialEq)]
struct Service {
    profiles: Vec<String>,
    one_shot: bool,
}

/// Đọc khối `services:` theo thụt lề (2 dấu cách là tên service, 4 là khoá của nó).
fn services(text: &str) -> BTreeMap<String, Service> {
    let mut out = BTreeMap::new();
    let mut in_services = false;
    let mut current: Option<String> = None;
    for line in text.lines() {
        if !line.starts_with(' ') && !line.trim().is_empty() && !line.starts_with('#') {
            in_services = line.trim_end() == "services:";
            current = None;
            continue;
        }
        if !in_services {
            continue;
        }
        if line.starts_with("  ")
            && !line.starts_with("   ")
            && line.trim_end().ends_with(':')
            && !line.trim().starts_with('#')
        {
            let name = line.trim().trim_end_matches(':').to_string();
            out.insert(name.clone(), Service { profiles: Vec::new(), one_shot: false });
            current = Some(name);
        } else if let Some(name) = &current {
            let t = line.trim();
            let svc = out.get_mut(name).expect("service vừa thêm");
            if let Some(v) = t.strip_prefix("profiles:") {
                svc.profiles = v
                    .trim()
                    .trim_matches(['[', ']'])
                    .split(',')
                    .map(|s| s.trim().to_string())
                    .filter(|s| !s.is_empty())
                    .collect();
            } else if t == "restart: \"no\"" || t == "restart: 'no'" || t == "restart: no" {
                svc.one_shot = true;
            }
        }
    }
    out
}

#[derive(Debug)]
struct Row {
    service: String,
    state: String,
    note: String,
    ok: bool,
}

/// Trạng thái từng service của các profile, từ `docker compose ps -a --format json`.
fn status(root: &Path, services: &BTreeMap<String, Service>, profiles: &[String]) -> Result<Vec<Row>, String> {
    let mut args = vec!["compose", "-f", COMPOSE];
    for p in profiles {
        args.extend(["--profile", p.as_str()]);
    }
    args.extend(["ps", "-a", "--format", "json"]);
    let c = capture(&docker(), &args, root, Duration::from_secs(60));
    if !c.ok() {
        let mut why = grep(&c.text, &["error", "Error", "Cannot connect", "not found"], 3).join(" / ");
        if why.is_empty() {
            why = c.text.lines().rev().find(|l| !l.trim().is_empty()).unwrap_or("").chars().take(160).collect();
        }
        return Err(format!("docker compose ps lỗi (Docker Desktop đã chạy chưa?) {why}"));
    }
    let containers = parse_ps(&c.text);
    let mut rows = Vec::new();
    for (name, svc) in services.iter().filter(|(_, s)| s.profiles.iter().any(|p| profiles.contains(p))) {
        rows.push(match containers.get(name) {
            None => Row { service: name.clone(), state: "chưa tạo".into(), note: String::new(), ok: false },
            Some(c) => judge(name, svc, c),
        });
    }
    Ok(rows)
}

/// Container của mỗi service: (State, Health, ExitCode, Publishers). Hỗ trợ cả mảng JSON lẫn mỗi dòng một object.
fn parse_ps(text: &str) -> BTreeMap<String, Value> {
    let items: Vec<Value> = match serde_json::from_str::<Value>(text.trim()) {
        Ok(Value::Array(a)) => a,
        Ok(v @ Value::Object(_)) => vec![v],
        _ => text.lines().filter_map(|l| serde_json::from_str(l.trim()).ok()).collect(),
    };
    items.into_iter().filter_map(|v| Some((v["Service"].as_str()?.to_string(), v))).collect()
}

fn judge(name: &str, svc: &Service, c: &Value) -> Row {
    let state = c["State"].as_str().unwrap_or("?").to_string();
    let health = c["Health"].as_str().unwrap_or("").to_string();
    let exit = c["ExitCode"].as_i64().unwrap_or(-1);
    let ports: Vec<String> = c["Publishers"]
        .as_array()
        .map(|a| {
            a.iter().filter_map(|p| p["PublishedPort"].as_u64().filter(|n| *n > 0)).map(|n| n.to_string()).collect()
        })
        .unwrap_or_default();
    let mut ports = ports;
    ports.dedup();
    let ok = if svc.one_shot && name != "ready" {
        state == "exited" && exit == 0
    } else {
        state == "running" && (health.is_empty() || health == "healthy")
    };
    let shown = if health.is_empty() { state } else { format!("{state} ({health})") };
    let shown = if svc.one_shot && state_is_exited(&shown) { format!("{shown}, exit {exit}") } else { shown };
    Row {
        service: name.to_string(),
        state: shown,
        note: if ports.is_empty() { String::new() } else { format!("cổng {}", ports.join(", ")) },
        ok,
    }
}

fn state_is_exited(s: &str) -> bool {
    s.starts_with("exited")
}

fn up(
    root: &Path,
    services: &BTreeMap<String, Service>,
    profiles: &[String],
    timeout: Duration,
) -> Result<bool, String> {
    let before = status(root, services, profiles)?;
    if !before.is_empty() && before.iter().all(|r| r.ok) {
        print_table(&before, Some("đã sẵn sàng, không khởi động lại"));
        return Ok(true);
    }
    let start = Instant::now();
    let mut args = vec!["test-env/scripts/test-env.sh", "up"];
    args.extend(profiles.iter().map(String::as_str));
    let c = capture(Path::new("sh"), &args, root, timeout);
    let secs = start.elapsed().as_secs();
    let rows = status(root, services, profiles)?;
    let ok = c.ok() && rows.iter().all(|r| r.ok);
    let note = if c.timed_out {
        format!("hết giờ sau {secs}s (lần đầu tải nhiều image: tăng --timeout)")
    } else if c.ok() && ok {
        format!("đã khởi động, {secs}s")
    } else if c.ok() {
        format!(
            "script xong sau {secs}s nhưng còn service chưa sẵn sàng; xem `docker compose -f {COMPOSE} logs <service>`"
        )
    } else {
        let lines = grep(&c.text, &["error", "Error", "unhealthy", "exited", "dependency failed"], 6).join(" / ");
        format!("script lỗi sau {secs}s: {lines}")
    };
    print_table(&rows, Some(&note));
    Ok(ok)
}

fn down(root: &Path, profiles: &[String]) -> Result<bool, String> {
    let mut args = vec!["compose", "-f", COMPOSE];
    for p in profiles {
        args.extend(["--profile", p.as_str()]);
    }
    args.push("down");
    let c = capture(&docker(), &args, root, Duration::from_secs(180));
    if c.ok() {
        println!("Đã tắt test-env (profile {}), volume dữ liệu được giữ", profiles.join(", "));
    } else {
        println!("docker compose down lỗi: {}", grep(&c.text, &["error", "Error"], 4).join(" / "));
    }
    Ok(c.ok())
}

/// Lỗi môi trường (Docker chưa chạy...) in gọn, không in cách dùng; trả `false` cho exit 1.
fn print_error(e: &str) -> bool {
    println!("## Kết quả s3b-check env\n\n- {e}\n\nKết luận tool: CÓ FAIL");
    false
}

fn docker() -> PathBuf {
    PathBuf::from(if cfg!(windows) { "docker.exe" } else { "docker" })
}

fn print_table(rows: &[Row], note: Option<&str>) {
    println!("## Kết quả s3b-check env\n");
    if let Some(n) = note {
        println!("- {n}\n");
    }
    println!("| Service | Trạng thái | Kết quả | Ghi chú |\n|---|---|---|---|");
    for r in rows {
        println!("| {} | {} | {} | {} |", r.service, r.state, if r.ok { "PASS" } else { "FAIL" }, r.note);
    }
    println!("\nKết luận tool: {}", if rows.iter().all(|r| r.ok) && !rows.is_empty() { "ĐẠT" } else { "CÓ FAIL" });
}

#[cfg(test)]
mod tests {
    use super::*;

    const COMPOSE_SAMPLE: &str = "name: s3b-test\nservices:\n  minio:\n    profiles: [s3]\n    image: x\n    healthcheck:\n      test: [a]\n\
        \x20   restart: unless-stopped\n\n  minio-init:\n    profiles: [s3]\n    restart: \"no\"\n  # chú thích:\n  ready:\n    profiles: [s3, oidc]\n\
        \x20   restart: \"no\"\n  mysql:\n    profiles: [db]\nvolumes:\n  minio-data:\n";

    #[test]
    fn reads_services_and_profiles() {
        let s = services(COMPOSE_SAMPLE);
        assert_eq!(s.keys().collect::<Vec<_>>(), ["minio", "minio-init", "mysql", "ready"]);
        assert_eq!(s["ready"], Service { profiles: vec!["s3".into(), "oidc".into()], one_shot: true });
        assert!(s["minio-init"].one_shot && !s["minio"].one_shot);
        assert!(!s.contains_key("minio-data"));
    }

    #[test]
    fn judges_containers() {
        let s = services(COMPOSE_SAMPLE);
        let ps = "{\"Service\":\"minio\",\"State\":\"running\",\"Health\":\"healthy\",\"ExitCode\":0,\"Publishers\":[{\"PublishedPort\":10010},{\"PublishedPort\":10010},{\"PublishedPort\":0}]}\n\
                  {\"Service\":\"minio-init\",\"State\":\"exited\",\"Health\":\"\",\"ExitCode\":0}\n\
                  {\"Service\":\"ready\",\"State\":\"running\",\"Health\":\"\",\"ExitCode\":0}\n\
                  {\"Service\":\"mysql\",\"State\":\"running\",\"Health\":\"starting\",\"ExitCode\":0}";
        let c = parse_ps(ps);
        let minio = judge("minio", &s["minio"], &c["minio"]);
        assert!(minio.ok);
        assert_eq!((minio.state.as_str(), minio.note.as_str()), ("running (healthy)", "cổng 10010"));
        assert!(judge("minio-init", &s["minio-init"], &c["minio-init"]).ok);
        assert!(judge("ready", &s["ready"], &c["ready"]).ok);
        assert!(!judge("mysql", &s["mysql"], &c["mysql"]).ok);
        let failed: Value =
            serde_json::from_str("{\"Service\":\"minio-init\",\"State\":\"exited\",\"ExitCode\":1}").unwrap();
        let row = judge("minio-init", &s["minio-init"], &failed);
        assert!(!row.ok);
        assert_eq!(row.state, "exited, exit 1");
    }

    #[test]
    fn parses_array_format_too() {
        let c = parse_ps("[{\"Service\":\"a\",\"State\":\"running\"},{\"Service\":\"b\",\"State\":\"exited\"}]");
        assert_eq!(c.keys().collect::<Vec<_>>(), ["a", "b"]);
    }
}
