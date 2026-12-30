//! What a `--ready-file` or `--bench` run needs. The run itself is in `measure_run`, built only
//! with the `measure` feature.

use std::{path::PathBuf, process, time::Instant};

use crate::cli::Bench;

pub struct Measure {
    /// When the process started.
    pub started: Instant,
    pub ready_file: Option<PathBuf>,
    pub bench: Option<Bench>,
    /// Trace of the bench run, one entry per frame.
    pub frames: Option<PathBuf>,
}

pub fn fail(reason: &str) -> ! {
    eprintln!("{reason}");
    process::exit(1);
}
