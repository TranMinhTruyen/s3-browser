//! Hàng đã tải của `DataGrid`, gói gọn để bớt RAM.

/// Bit cao nhất của một vị trí cuối đánh dấu ô NULL.
const NULL_BIT: u32 = 1 << (u32::BITS - 1);

/// Mọi ô nằm nối tiếp trong một bộ đệm chữ, chỉ đọc sau khi dựng.
pub struct GridRows {
    cols: usize,
    len: usize,
    text: String,
    /// `ends[row * cols + col]` là vị trí cuối của ô trong `text`.
    ends: Vec<u32>,
}

impl GridRows {
    /// Đọc từng hàng rồi bỏ; hàng thiếu ô thì bù NULL, thừa ô thì bỏ phần thừa.
    pub fn new(cols: usize, rows: impl IntoIterator<Item = Vec<Option<String>>>) -> Self {
        let (mut len, mut text, mut ends) = (0, String::new(), Vec::new());
        for row in rows {
            let mut cells = row.into_iter();
            for _ in 0..cols {
                match cells.next().flatten() {
                    Some(value) => {
                        text.push_str(&value);
                        ends.push(text.len() as u32);
                    }
                    None => ends.push(text.len() as u32 | NULL_BIT),
                }
            }
            len += 1;
        }
        // Độ dài chỉ tăng nên kiểm một lần là đủ cho mọi vị trí đã ghi.
        assert!(
            text.len() < NULL_BIT as usize,
            "grid text must stay under 2 GiB"
        );
        text.shrink_to_fit();
        ends.shrink_to_fit();
        Self {
            cols,
            len,
            text,
            ends,
        }
    }

    pub fn len(&self) -> usize {
        self.len
    }

    pub fn is_empty(&self) -> bool {
        self.len == 0
    }

    /// Ô NULL hay ngoài lưới là `None`.
    pub fn get(&self, row: usize, col: usize) -> Option<&str> {
        if row >= self.len || col >= self.cols {
            return None;
        }
        let at = row * self.cols + col;
        let end = self.ends[at];
        if end & NULL_BIT != 0 {
            return None;
        }
        let start = at
            .checked_sub(1)
            .map_or(0, |before| self.ends[before] & !NULL_BIT);
        Some(&self.text[start as usize..end as usize])
    }
}
