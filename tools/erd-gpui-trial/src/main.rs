use std::process::ExitCode;
use std::time::Instant;

use erd_gpui_trial::assets::AppAssets;
use erd_gpui_trial::cli::{self, Args, USAGE};
use erd_gpui_trial::erd::positions::{Positions, parse_positions};
use erd_gpui_trial::erd::screen::{Screen, measure::Measure};
use erd_gpui_trial::schema::{Schema, generate::generate, metadata::from_metadata, sql::to_sql};
use erd_gpui_trial::theme::{AppTheme, set_app_theme};
use gpui_kit::component::TitleBar;
use gpui_kit::prelude::*;
use gpui_kit::{Bounds, WindowBounds, WindowOptions, px, size};

fn main() -> ExitCode {
    let started = Instant::now();
    let args: Vec<String> = std::env::args().skip(1).collect();
    let args = match cli::parse(&args) {
        Ok(args) => args,
        Err(reason) => {
            eprintln!("{reason}\n{USAGE}");
            return ExitCode::from(2);
        }
    };
    if let Err(reason) = cli::check_measure(&args, cfg!(feature = "measure")) {
        eprintln!("{reason}");
        return ExitCode::FAILURE;
    }
    let Some(path) = &args.emit_sql else {
        // Read before the window exists, so bad input only prints its reason.
        return match load(&args) {
            Ok((schema, positions)) => {
                open(args, schema, positions, started);
                ExitCode::SUCCESS
            }
            Err(reason) => {
                eprintln!("{reason}");
                ExitCode::FAILURE
            }
        };
    };
    let sql = to_sql(&generate(args.tables, args.seed));
    if let Err(error) = std::fs::write(path, sql) {
        eprintln!("cannot write {}: {error}", path.display());
        return ExitCode::FAILURE;
    }
    ExitCode::SUCCESS
}

fn load(args: &Args) -> Result<(Schema, Option<Positions>), String> {
    let schema = match &args.schema_stdin {
        Some(name) => {
            let json = std::io::read_to_string(std::io::stdin())
                .map_err(|error| format!("cannot read the schema: {error}"))?;
            from_metadata(&json, name)?
        }
        None => generate(args.tables, args.seed),
    };
    let positions = args
        .positions
        .as_ref()
        .map(|path| {
            let json = std::fs::read_to_string(path)
                .map_err(|error| format!("cannot read {}: {error}", path.display()))?;
            parse_positions(&json, &schema, args.size)
        })
        .transpose()?;
    Ok((schema, positions))
}

fn open(args: Args, schema: Schema, positions: Option<Positions>, started: Instant) {
    gpui_kit::application()
        .with_assets(AppAssets)
        .run(move |cx| {
            gpui_kit::init(cx);
            let theme = AppTheme {
                mode: args.theme,
                size: args.size,
                ..AppTheme::default()
            };
            set_app_theme(theme, cx);
            let restored = Bounds::centered(None, size(px(1280.0), px(800.0)), cx);
            let options = WindowOptions {
                window_bounds: Some(WindowBounds::Maximized(restored)),
                window_min_size: Some(size(px(1024.0), px(640.0))),
                ..TitleBar::window_options()
            };
            gpui_kit::open_window(options, cx, move |window, cx| {
                let measure = Measure {
                    started,
                    ready_file: args.ready_file,
                    bench: args.bench,
                    frames: args.frames,
                };
                cx.new(|cx| {
                    let mut screen = Screen::new(schema, args.zoom, positions, window, cx);
                    screen.set_measure(measure);
                    screen
                })
            })
            .detach_and_log_err(cx);
        });
}
