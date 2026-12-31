use std::path::PathBuf;
use std::str::FromStr;

pub const USAGE: &str = "\
Usage:
  erd-gpui-trial --tables <N> [--seed <S>] [--theme light|dark] [--size small|medium|large] [--zoom <Z>]
                 [--bench pan|zoom|drag --out <file.json>] [--ready-file <file.json>]
                 [--positions <file.json>] [--frames <file.json>]
  erd-gpui-trial --schema-stdin <schema> [--theme light|dark] [--size small|medium|large]
  erd-gpui-trial --emit-sql <file.sql> --tables <N> [--seed <S>]";

const THEMES: [(&str, UiMode); 2] = [("light", UiMode::Light), ("dark", UiMode::Dark)];
const SIZES: [(&str, UiSize); 3] = [
    ("small", UiSize::Small),
    ("medium", UiSize::Medium),
    ("large", UiSize::Large),
];
const SCENARIOS: [(&str, Scenario); 3] = [
    ("pan", Scenario::Pan),
    ("zoom", Scenario::Zoom),
    ("drag", Scenario::Drag),
];

pub const GALLERY_USAGE: &str = "\
Usage:
  erd-gpui-gallery [--section buttons|display|inputs|combobox|modals|tabs|data_grid|mongo]
                   [--open combobox|confirm|date_time|export_profile|import_password|toast|grid_menu
                           |mongo_add|mongo_edit]
                   [--theme light|dark] [--size small|medium|large] [--glass off|sample]
                   [--ready-file <file.json>] [--still]";

const GLASS_MODES: [(&str, GlassMode); 2] =
    [("off", GlassMode::Off), ("sample", GlassMode::Sample)];
const SECTIONS: [(&str, Section); 8] = [
    ("buttons", Section::Buttons),
    ("display", Section::Display),
    ("inputs", Section::Inputs),
    ("combobox", Section::Combobox),
    ("modals", Section::Modals),
    ("tabs", Section::Tabs),
    ("data_grid", Section::DataGrid),
    ("mongo", Section::Mongo),
];
const OPEN_IDS: [(&str, OpenId); 9] = [
    ("combobox", OpenId::Combobox),
    ("confirm", OpenId::Confirm),
    ("date_time", OpenId::DateTime),
    ("export_profile", OpenId::ExportProfile),
    ("import_password", OpenId::ImportPassword),
    ("toast", OpenId::Toast),
    ("grid_menu", OpenId::GridMenu),
    ("mongo_add", OpenId::MongoAdd),
    ("mongo_edit", OpenId::MongoEdit),
];

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum Section {
    Buttons,
    Display,
    Inputs,
    Combobox,
    Modals,
    Tabs,
    DataGrid,
    Mongo,
}

impl Section {
    pub fn id(self) -> &'static str {
        SECTIONS
            .iter()
            .find(|(_, section)| *section == self)
            .map_or("", |(id, _)| id)
    }
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum OpenId {
    Combobox,
    Confirm,
    DateTime,
    ExportProfile,
    ImportPassword,
    Toast,
    GridMenu,
    MongoAdd,
    MongoEdit,
}

#[derive(Debug, Clone, PartialEq)]
pub struct GalleryArgs {
    pub section: Section,
    pub open: Option<OpenId>,
    pub theme: UiMode,
    pub size: UiSize,
    pub glass: GlassMode,
    pub ready_file: Option<PathBuf>,
    /// Đứng yên mọi chuyển động của kit, để đo và chụp.
    pub still: bool,
}

/// Kiểu kính của gallery, cờ `--glass`.
#[derive(Debug, Clone, Copy, Default, PartialEq, Eq)]
pub enum GlassMode {
    #[default]
    Off,
    /// Kính trên nền màu mẫu do gallery vẽ.
    Sample,
}

/// `args` không gồm tên exe; `Err` là một dòng lý do.
pub fn parse_gallery(args: &[String]) -> Result<GalleryArgs, String> {
    let mut parsed = GalleryArgs {
        section: Section::Buttons,
        open: None,
        theme: UiMode::Light,
        size: UiSize::Medium,
        glass: GlassMode::Off,
        ready_file: None,
        still: false,
    };
    let mut section = None;
    let mut rest = args.iter();
    while let Some(flag) = rest.next() {
        let mut value = || rest.next().ok_or_else(|| format!("{flag}: missing value"));
        match flag.as_str() {
            "--section" => section = Some(choice(flag, value()?, &SECTIONS)?),
            "--open" => parsed.open = Some(choice(flag, value()?, &OPEN_IDS)?),
            "--theme" => parsed.theme = choice(flag, value()?, &THEMES)?,
            "--size" => parsed.size = choice(flag, value()?, &SIZES)?,
            "--glass" => parsed.glass = choice(flag, value()?, &GLASS_MODES)?,
            "--ready-file" => parsed.ready_file = Some(PathBuf::from(value()?)),
            "--still" => parsed.still = true,
            _ => return Err(format!("unknown flag: {flag:?}")),
        }
    }
    parsed.section = section.unwrap_or(match parsed.open {
        None => Section::Buttons,
        Some(OpenId::Combobox) => Section::Combobox,
        Some(OpenId::GridMenu) => Section::DataGrid,
        Some(OpenId::MongoAdd | OpenId::MongoEdit) => Section::Mongo,
        Some(_) => Section::Modals,
    });
    Ok(parsed)
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UiMode {
    Light,
    Dark,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum UiSize {
    Small,
    Medium,
    Large,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum Scenario {
    Pan,
    Zoom,
    Drag,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Bench {
    pub scenario: Scenario,
    pub out: PathBuf,
}

#[derive(Debug, Clone, PartialEq)]
pub struct Args {
    pub tables: usize,
    pub seed: u64,
    pub theme: UiMode,
    pub size: UiSize,
    /// `None` = vừa toàn sơ đồ.
    pub zoom: Option<f32>,
    pub bench: Option<Bench>,
    pub ready_file: Option<PathBuf>,
    pub emit_sql: Option<PathBuf>,
    /// Table rects and view size taken from the React ERD.
    pub positions: Option<PathBuf>,
    /// Per-frame trace of the bench run.
    pub frames: Option<PathBuf>,
    /// Draw this schema of the metadata JSON on stdin instead of a generated one.
    pub schema_stdin: Option<String>,
}

/// `args` không gồm tên exe; `Err` là một dòng lý do.
pub fn parse(args: &[String]) -> Result<Args, String> {
    let mut parsed = Args {
        tables: 1000,
        seed: 1,
        theme: UiMode::Light,
        size: UiSize::Medium,
        zoom: None,
        bench: None,
        ready_file: None,
        emit_sql: None,
        positions: None,
        frames: None,
        schema_stdin: None,
    };
    let (mut scenario, mut out) = (None, None);
    let mut rest = args.iter();
    while let Some(flag) = rest.next() {
        let mut value = || rest.next().ok_or_else(|| format!("{flag}: missing value"));
        match flag.as_str() {
            "--tables" => parsed.tables = number(flag, value()?)?,
            "--seed" => parsed.seed = number(flag, value()?)?,
            "--zoom" => parsed.zoom = Some(number(flag, value()?)?),
            "--theme" => parsed.theme = choice(flag, value()?, &THEMES)?,
            "--size" => parsed.size = choice(flag, value()?, &SIZES)?,
            "--bench" => scenario = Some(choice(flag, value()?, &SCENARIOS)?),
            "--out" => out = Some(PathBuf::from(value()?)),
            "--ready-file" => parsed.ready_file = Some(PathBuf::from(value()?)),
            "--emit-sql" => parsed.emit_sql = Some(PathBuf::from(value()?)),
            "--positions" => parsed.positions = Some(PathBuf::from(value()?)),
            "--frames" => parsed.frames = Some(PathBuf::from(value()?)),
            "--schema-stdin" => parsed.schema_stdin = Some(value()?.clone()),
            _ => return Err(format!("unknown flag: {flag:?}")),
        }
    }
    if parsed.tables == 0 {
        return Err("--tables must be at least 1".into());
    }
    if parsed.zoom.is_some_and(|zoom| !zoom.is_finite()) {
        return Err("--zoom must be a finite number".into());
    }
    parsed.bench = match (scenario, out) {
        (Some(scenario), Some(out)) => Some(Bench { scenario, out }),
        (None, None) => None,
        _ => return Err("--bench and --out must be used together".into()),
    };
    check_flag_pairs(&parsed)?;
    Ok(parsed)
}

/// `--bench` and `--ready-file` are timed by the profiler of the `measure` build.
pub fn check_measure(args: &Args, can_measure: bool) -> Result<(), String> {
    if !can_measure && (args.bench.is_some() || args.ready_file.is_some()) {
        return Err("This build cannot measure. Rebuild with --features measure.".into());
    }
    Ok(())
}

fn check_flag_pairs(args: &Args) -> Result<(), String> {
    if args.frames.is_some() && args.bench.is_none() {
        return Err("--frames needs --bench".into());
    }
    if args.schema_stdin.is_some() && args.emit_sql.is_some() {
        return Err("--schema-stdin cannot be used with --emit-sql".into());
    }
    Ok(())
}

fn number<T: FromStr>(flag: &str, value: &str) -> Result<T, String> {
    value
        .parse()
        .map_err(|_| format!("{flag}: invalid number {value:?}"))
}

fn choice<T: Copy>(flag: &str, value: &str, choices: &[(&str, T)]) -> Result<T, String> {
    choices
        .iter()
        .find(|(name, _)| *name == value)
        .map(|(_, variant)| *variant)
        .ok_or_else(|| format!("{flag}: unknown value {value:?}"))
}
