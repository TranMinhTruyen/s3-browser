//! Schema giả tất định: cùng `(tables, seed)` cho cùng kết quả.

use gpui_kit::SharedString;

use super::{Column, FkAction, ForeignKey, Schema, Table};

/// Từ số bảng này trở lên, các bảng đầu mang dạng đặc biệt cố định (đúng với mọi seed).
const SPECIAL_MIN_TABLES: usize = 10;
/// Không có quan hệ nào.
const ONE_COLUMN_TABLE: usize = 0;
const WIDE_TABLE: usize = 1;
const COMPOSITE_PARENT: usize = 2;
const COMPOSITE_CHILD: usize = 3;
const SELF_REFERENCING: usize = 4;
const LONG_NAME_TABLE: usize = 5;

const WIDE_COLUMNS: usize = 200;
/// Giới hạn định danh của PostgreSQL.
const MAX_NAME: usize = 63;

const TABLE_WORDS: [&str; 10] = [
    "users",
    "orders",
    "đơn_hàng",
    "sản_phẩm",
    "ユーザー",
    "订单",
    "заказы",
    "Größe",
    "invoices",
    "audit_log",
];
const COLUMN_WORDS: [&str; 10] = [
    "name",
    "created_at",
    "địa_chỉ",
    "ghi_chú",
    "メモ",
    "客户",
    "сумма",
    "Straße",
    "status",
    "amount",
];
const TYPES: [&str; 10] = [
    "bigint",
    "integer",
    "text",
    "character varying(255)",
    "boolean",
    "timestamptz",
    "numeric(12,2)",
    "jsonb",
    "date",
    "uuid",
];
const KEY_TYPES: [&str; 3] = ["bigint", "integer", "uuid"];
const ACTIONS: [FkAction; 5] = [
    FkAction::NoAction,
    FkAction::Restrict,
    FkAction::Cascade,
    FkAction::SetNull,
    FkAction::SetDefault,
];

/// SplitMix64: đủ cho dữ liệu giả, không cần thêm crate.
struct Rng(u64);

impl Rng {
    fn below(&mut self, bound: usize) -> usize {
        self.0 = self.0.wrapping_add(0x9E37_79B9_7F4A_7C15);
        let mut z = self.0;
        z = (z ^ (z >> 30)).wrapping_mul(0xBF58_476D_1CE4_E5B9);
        z = (z ^ (z >> 27)).wrapping_mul(0x94D0_49BB_1331_11EB);
        ((z ^ (z >> 31)) % bound as u64) as usize
    }

    fn pick<T: Copy>(&mut self, items: &[T]) -> T {
        items[self.below(items.len())]
    }
}

pub fn generate(tables: usize, seed: u64) -> Schema {
    let mut rng = Rng(seed);
    let special = tables >= SPECIAL_MIN_TABLES;
    let mut schema = Schema {
        tables: column_counts(tables, &mut rng)
            .into_iter()
            .enumerate()
            .map(|(index, count)| table(index, count, special, &mut rng))
            .collect(),
        foreign_keys: Vec::new(),
    };
    // 467 FK mỗi 1000 bảng.
    let wanted = tables * 467 / 1000;
    if special {
        add_foreign_key(&mut schema, COMPOSITE_CHILD, COMPOSITE_PARENT, &mut rng);
        add_foreign_key(&mut schema, SELF_REFERENCING, SELF_REFERENCING, &mut rng);
    }
    // Ngẫu nhiên: bỏ bảng 1 cột (không quan hệ) và bảng khoá kép (chỉ FK kép trỏ tới).
    let sources = usize::from(special)..tables;
    let targets: Vec<usize> = sources
        .clone()
        .filter(|&index| !(special && index == COMPOSITE_PARENT))
        .collect();
    while schema.foreign_keys.len() < wanted {
        let source = sources.start + rng.below(sources.len());
        let target = rng.pick(&targets);
        add_foreign_key(&mut schema, source, target, &mut rng);
    }
    schema
}

/// Đúng 36.500 cột cho 1000 bảng, 75.000 cột cho 2000 bảng.
fn column_counts(tables: usize, rng: &mut Rng) -> Vec<usize> {
    let total = if tables >= 2000 {
        tables * 75 / 2
    } else {
        tables * 73 / 2
    };
    let mut counts = vec![0; tables];
    let mut fixed = 0;
    if tables >= SPECIAL_MIN_TABLES {
        counts[ONE_COLUMN_TABLE] = 1;
        counts[WIDE_TABLE] = WIDE_COLUMNS;
        fixed = 2;
    }
    let free = &mut counts[fixed..];
    let rest = total - if fixed > 0 { 1 + WIDE_COLUMNS } else { 0 };
    let (base, extra) = (rest / free.len(), rest % free.len());
    for (index, count) in free.iter_mut().enumerate() {
        *count = base + usize::from(index < extra);
    }
    // Chuyển cột giữa từng cặp: tổng giữ nguyên, mỗi bảng còn ít nhất 4 cột.
    for pair in free.as_chunks_mut::<2>().0 {
        let moved = rng.below(pair[1].saturating_sub(3).max(1));
        pair[0] += moved;
        pair[1] -= moved;
    }
    counts
}

fn table(index: usize, count: usize, special: bool, rng: &mut Rng) -> Table {
    let word = TABLE_WORDS[index % TABLE_WORDS.len()];
    let mut name = format!("{word}_{index}");
    if special && index == LONG_NAME_TABLE {
        name = format!("{:x<MAX_NAME$}", "long_table_name_");
    }
    let composite = special && index == COMPOSITE_PARENT;
    let columns = (0..count)
        .map(|position| {
            let is_pk = position == 0 || (composite && position == 1);
            let (name, data_type) = match position {
                0 => (SharedString::new_static("id"), rng.pick(&KEY_TYPES)),
                _ => {
                    let word = rng.pick(&COLUMN_WORDS);
                    (format!("{word}_{position}").into(), rng.pick(&TYPES))
                }
            };
            Column {
                name,
                data_type: SharedString::new_static(data_type),
                not_null: is_pk || rng.below(2) == 0,
                is_pk,
                is_fk: false,
            }
        })
        .collect();
    Table {
        name: name.into(),
        columns,
    }
}

/// Biến các cột thường còn trống của `source` thành FK trỏ tới khoá chính của `target`;
/// không đủ cột thì bỏ qua.
fn add_foreign_key(schema: &mut Schema, source: usize, target: usize, rng: &mut Rng) {
    let parent = &schema.tables[target];
    let (target_table, key): (SharedString, Vec<(SharedString, SharedString)>) = (
        parent.name.clone(),
        parent
            .columns
            .iter()
            .filter(|column| column.is_pk)
            .map(|column| (column.name.clone(), column.data_type.clone()))
            .collect(),
    );
    let child = &mut schema.tables[source];
    let free: Vec<usize> = (0..child.columns.len())
        .filter(|&i| !child.columns[i].is_pk && !child.columns[i].is_fk)
        .take(key.len())
        .collect();
    if free.len() < key.len() {
        return;
    }
    let mut source_columns = Vec::with_capacity(key.len());
    for (&position, (_, data_type)) in free.iter().zip(&key) {
        let column = &mut child.columns[position];
        column.name = format!("ref_{target}_{position}").into();
        column.data_type.clone_from(data_type);
        column.is_fk = true;
        source_columns.push(column.name.clone());
    }
    schema.foreign_keys.push(ForeignKey {
        name: format!("fk_{}", schema.foreign_keys.len()).into(),
        source_table: child.name.clone(),
        source_columns,
        target_table,
        target_columns: key.into_iter().map(|(name, _)| name).collect(),
        on_delete: rng.pick(&ACTIONS),
        on_update: rng.pick(&ACTIONS),
    });
}
