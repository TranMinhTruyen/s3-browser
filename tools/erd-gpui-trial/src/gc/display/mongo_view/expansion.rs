//! Trạng thái mở/thu, như `expansion.ts`: mặc định chung cộng các id đảo ngược.

use std::collections::HashSet;

#[derive(Debug, Clone, Default, PartialEq, Eq)]
pub struct Expansion {
    pub all: bool,
    pub ids: HashSet<String>,
}

impl Expansion {
    /// `auto` là `false` cho nút mà "mở tất cả" không được tự mở.
    pub fn is_open(&self, id: &str, auto: bool) -> bool {
        (self.all && auto) != self.ids.contains(id)
    }

    pub fn toggle(&mut self, id: &str) {
        if !self.ids.remove(id) {
            self.ids.insert(id.to_owned());
        }
    }
}
