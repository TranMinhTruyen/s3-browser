use std::process::ExitCode;

use erd_gpui_trial::assets::AppAssets;
use erd_gpui_trial::cli::{GALLERY_USAGE, GalleryArgs, parse_gallery};
use erd_gpui_trial::gallery::Gallery;
use erd_gpui_trial::gallery::look::set_look;
use erd_gpui_trial::theme::AppTheme;
use gpui_kit::base::{ReduceMotionPreference, set_reduce_motion_preference};
use gpui_kit::{AppContext, Bounds, TaskExt, WindowBounds, WindowOptions, px, size};

fn main() -> ExitCode {
    let args: Vec<String> = std::env::args_os()
        .skip(1)
        .map(|arg| arg.to_string_lossy().into_owned())
        .collect();
    match parse_gallery(&args) {
        Ok(args) => {
            open(args);
            ExitCode::SUCCESS
        }
        Err(error) => {
            eprintln!("{error}\n{GALLERY_USAGE}");
            ExitCode::from(2)
        }
    }
}

fn open(args: GalleryArgs) {
    gpui_kit::application()
        .with_assets(AppAssets)
        .run(move |cx| {
            gpui_kit::init(cx);
            let theme = AppTheme {
                mode: args.theme,
                size: args.size,
                ..AppTheme::default()
            };
            set_look(theme, args.glass, cx);
            if args.still {
                set_reduce_motion_preference(ReduceMotionPreference::Reduce, cx);
            }
            let bounds = Bounds::centered(None, size(px(1280.0), px(800.0)), cx);
            let options = WindowOptions {
                window_bounds: Some(WindowBounds::Windowed(bounds)),
                ..WindowOptions::default()
            };
            gpui_kit::open_window(options, cx, move |window, cx| {
                let gallery = cx.new(|cx| Gallery::new(args.section, args.ready_file, window, cx));
                if let Some(id) = args.open {
                    // Hộp thoại và toast cần `Root`, có sau khi cửa sổ dựng xong.
                    let target = gallery.clone();
                    window.on_next_frame(move |window, cx| {
                        target.update(cx, |gallery, cx| gallery.open(id, window, cx));
                    });
                }
                gallery
            })
            .detach_and_log_err(cx);
        });
}
