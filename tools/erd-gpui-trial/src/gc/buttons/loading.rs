/// Cờ đang chạy của nút có việc bất đồng bộ.
#[derive(Debug, Clone, PartialEq, Default)]
pub struct LoadingState {
    running: bool,
}

impl LoadingState {
    pub fn new() -> Self {
        Self::default()
    }

    /// `false` khi việc trước chưa xong.
    pub fn start(&mut self) -> bool {
        !std::mem::replace(&mut self.running, true)
    }

    pub fn finish(&mut self) {
        self.running = false;
    }

    pub fn is_loading(&self) -> bool {
        self.running
    }
}
