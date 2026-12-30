//! Document, cột suy ra và các thao tác sửa, theo `useMongoDocs.ts`.
//!
//! Document chỉ được parse khi cần: quét cột và dựng dòng parse tạm rồi bỏ, phần vẽ giữ bản
//! parse của vùng nhìn thấy (`keep_parsed`). Giữ cả 10.000 bản parse tốn hàng chục MB.

use std::borrow::Cow;
use std::cell::{OnceCell, RefCell};
use std::collections::{BTreeMap, HashMap};
use std::ops::Range;
use std::rc::Rc;

use serde_json::{Map, Value};

use super::mongo_value::{
    BsonType, EDITABLE, MongoEditError, NO_VALUE_TYPES, Path, PathPart, bson_type, get_at,
    parse_input, path_json, remove_at, same_value, set_at,
};
use crate::gc::display::data_grid::edit::GridEdit;

#[derive(Debug, Clone, PartialEq, Eq)]
pub struct MongoColumn {
    pub id: String,
    pub path: Path,
    pub label: String,
    pub kind: Option<BsonType>,
    pub container: bool,
}

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum DocState {
    Loaded,
    New,
    Edited,
    Deleted,
}

/// Document phải ghi lại, theo số hàng.
pub type DocChanges = BTreeMap<usize, Option<String>>;

type Parsed = OnceCell<Option<Box<Value>>>;

pub struct MongoDocs {
    rows: Rc<Vec<Option<String>>>,
    edit: Option<GridEdit>,
    parsed: Vec<Parsed>,
    filled: RefCell<Vec<usize>>,
    /// Bản gốc của hàng đã sửa, để so khi đánh dấu và khi trả về đúng chuỗi cũ.
    originals: HashMap<usize, Parsed>,
    columns: RefCell<HashMap<Path, Rc<Vec<MongoColumn>>>>,
}

fn parse(raw: Option<&str>) -> Option<Box<Value>> {
    serde_json::from_str(raw?).ok().map(Box::new)
}

fn is_document(value: &Value) -> bool {
    bson_type(value) == BsonType::Document
}

impl MongoDocs {
    pub fn new(rows: impl Into<Rc<Vec<Option<String>>>>, edit: Option<GridEdit>) -> Self {
        let rows = rows.into();
        let count = rows.len() + edit.as_ref().map_or(0, |e| e.new_rows.len());
        let edited = edit.iter().flat_map(|e| e.edited.keys());
        Self {
            originals: edited.map(|&row| (row, OnceCell::new())).collect(),
            parsed: std::iter::repeat_with(OnceCell::new).take(count).collect(),
            rows,
            edit,
            filled: RefCell::default(),
            columns: RefCell::default(),
        }
    }

    pub fn editable(&self) -> bool {
        self.edit.is_some()
    }

    pub fn new_count(&self) -> usize {
        self.edit.as_ref().map_or(0, |e| e.new_rows.len())
    }

    pub fn count(&self) -> usize {
        self.parsed.len()
    }

    /// Chuỗi đang hiện của một hàng.
    fn raw(&self, row: usize) -> Option<&str> {
        let new_count = self.new_count();
        if row < new_count {
            let cell = self.edit.as_ref()?.new_rows[row].first()?;
            return Some(cell.as_deref().unwrap_or("{}"));
        }
        let loaded = row - new_count;
        let edited = self.edit.as_ref().and_then(|e| e.edited.get(&loaded));
        match edited.and_then(|cells| cells.get(&0)) {
            Some(value) => value.as_deref(),
            None => self.rows.get(loaded)?.as_deref(),
        }
    }

    /// Bản parse của hàng, giữ lại tới lần `keep_parsed` không gồm hàng đó.
    pub fn doc(&self, row: usize) -> Option<&Value> {
        let cell = self.parsed.get(row)?;
        cell.get_or_init(|| {
            self.filled.borrow_mut().push(row);
            parse(self.raw(row))
        })
        .as_deref()
    }

    /// Đọc một lần, không thêm vào bộ nhớ đệm.
    pub fn read(&self, row: usize) -> Option<Cow<'_, Value>> {
        match self.parsed.get(row)?.get() {
            Some(cached) => cached.as_deref().map(Cow::Borrowed),
            None => parse(self.raw(row)).map(|doc| Cow::Owned(*doc)),
        }
    }

    pub fn keep_parsed(&mut self, keep: Range<usize>) {
        let parsed = &mut self.parsed;
        self.filled.get_mut().retain(|&row| {
            let kept = keep.contains(&row);
            if !kept {
                parsed[row].take();
            }
            kept
        });
    }

    pub fn original(&self, row: usize) -> Option<&Value> {
        let loaded = row.checked_sub(self.new_count())?;
        match self.originals.get(&loaded) {
            Some(cell) => cell
                .get_or_init(|| parse(self.rows.get(loaded)?.as_deref()))
                .as_deref(),
            None => self.doc(row),
        }
    }

    pub fn state(&self, row: usize) -> DocState {
        let Some(edit) = &self.edit else {
            return DocState::Loaded;
        };
        match row.checked_sub(edit.new_rows.len()) {
            None => DocState::New,
            Some(loaded) if edit.deleted.contains(&loaded) => DocState::Deleted,
            Some(loaded) if edit.edited.contains_key(&loaded) => DocState::Edited,
            Some(_) => DocState::Loaded,
        }
    }

    /// Cột dưới `path`, theo thứ tự xuất hiện; quét một lần rồi nhớ.
    pub fn columns_at(&self, path: &Path) -> Rc<Vec<MongoColumn>> {
        if let Some(found) = self.columns.borrow().get(path) {
            return found.clone();
        }
        let found = Rc::new(self.scan_columns(path));
        self.columns
            .borrow_mut()
            .insert(path.clone(), found.clone());
        found
    }

    pub fn children_of(&self, path: &Path) -> Vec<MongoColumn> {
        self.columns_at(path).to_vec()
    }

    fn scan_columns(&self, path: &Path) -> Vec<MongoColumn> {
        let mut scan = ColumnScan {
            path,
            columns: Vec::new(),
            seen: HashMap::new(),
        };
        for raw in self.rows.iter() {
            if let Some(doc) = parse(raw.as_deref()) {
                scan.add(&doc);
            }
        }
        let new_count = self.new_count();
        let edited = (new_count..self.count()).filter(|&row| self.state(row) != DocState::Loaded);
        for row in (0..new_count).chain(edited) {
            if let Some(doc) = self.read(row) {
                scan.add(&doc);
            }
        }
        let mut columns = scan.columns;
        if path.is_empty()
            && let Some(at) = columns.iter().position(|c| c.label == "_id")
        {
            columns[..=at].rotate_right(1);
        }
        columns
    }

    fn column_kind(&self, path: &[PathPart]) -> Option<BsonType> {
        let (_, parent) = path.split_last()?;
        let id = path_json(path);
        let columns = self.columns_at(&parent.to_vec());
        columns.iter().find(|c| c.id == id)?.kind
    }

    fn column_edit_type(&self, path: &[PathPart]) -> Option<BsonType> {
        match self.column_kind(path) {
            None | Some(BsonType::Null) => Some(BsonType::String),
            Some(kind) => EDITABLE.contains(&kind).then_some(kind),
        }
    }

    fn deleted(&self, row: usize) -> bool {
        self.state(row) == DocState::Deleted
    }

    fn locked_id(&self, row: usize, path: &[PathPart]) -> bool {
        row >= self.new_count() && matches!(path.first(), Some(PathPart::Key(key)) if key == "_id")
    }

    fn writable(&self, row: usize, path: &[PathPart]) -> bool {
        self.editable() && !self.deleted(row) && !self.locked_id(row, path)
    }

    /// Kiểu dùng để sửa giá trị tại `path`; `None` là không sửa được.
    pub fn edit_type(&self, row: usize, path: &Path) -> Option<BsonType> {
        if !self.writable(row, path) {
            return None;
        }
        let doc = self.read(row)?;
        self.edit_type_in(&doc, path)
    }

    fn edit_type_in(&self, doc: &Value, path: &[PathPart]) -> Option<BsonType> {
        let mut current = doc;
        for (depth, part) in path.iter().enumerate() {
            current = match (current, part) {
                (Value::Object(map), PathPart::Key(key)) if is_document(current) => {
                    match map.get(key) {
                        Some(next) => next,
                        None => return self.missing_edit_type(path, depth),
                    }
                }
                (Value::Array(items), PathPart::Index(index)) => items.get(*index)?,
                _ => return None,
            };
        }
        match bson_type(current) {
            BsonType::Null => self.column_edit_type(path),
            kind => EDITABLE.contains(&kind).then_some(kind),
        }
    }

    /// Ô thiếu từ tầng `depth`: mọi tầng cha còn thiếu phải là cột Document.
    fn missing_edit_type(&self, path: &[PathPart], depth: usize) -> Option<BsonType> {
        let parents_ok = (depth..path.len() - 1)
            .all(|j| self.column_kind(&path[..=j]) == Some(BsonType::Document));
        parents_ok.then(|| self.column_edit_type(path))?
    }

    fn commit(&self, row: usize, next: Value, current: &Value, changes: &mut DocChanges) {
        if same_value(&next, current) {
            return;
        }
        let loaded = row.checked_sub(self.new_count());
        let reverted = loaded.is_some() && self.original(row).is_some_and(|o| same_value(&next, o));
        let raw = match loaded.filter(|_| reverted) {
            Some(loaded) => self.rows[loaded].clone(),
            None => Some(next.to_string()),
        };
        changes.insert(row, raw);
    }

    /// Ghi `text` (`None` = null) vào mọi đích; trả lỗi đầu tiên, các ô hợp lệ vẫn được ghi.
    pub fn apply(
        &self,
        targets: &[(usize, Path)],
        text: Option<&str>,
    ) -> (DocChanges, Option<MongoEditError>) {
        let mut changes = DocChanges::new();
        let mut error = None;
        for (row, paths) in group_by_row(targets) {
            let Some(current) = self.read(row) else {
                continue;
            };
            let mut next = current.clone().into_owned();
            for path in paths {
                let Some(kind) = self.edit_type(row, path) else {
                    continue;
                };
                let value = match text {
                    None => Value::Null,
                    Some("") if kind != BsonType::String => continue,
                    Some(text) => match parse_input(text, kind) {
                        Some(value) => value,
                        None => {
                            let value = text.to_owned();
                            error.get_or_insert(MongoEditError::Value { value, kind });
                            continue;
                        }
                    },
                };
                next = set_at(&next, path, value);
            }
            self.commit(row, next, &current, &mut changes);
        }
        (changes, error)
    }

    pub fn can_add_field(&self, row: usize, path: &Path) -> bool {
        self.writable(row, path)
            && self
                .read(row)
                .is_some_and(|doc| get_at(&doc, path).is_some_and(is_document))
    }

    pub fn can_remove_field(&self, row: usize, path: &Path) -> bool {
        let Some((PathPart::Key(key), parent)) = path.split_last() else {
            return false;
        };
        self.writable(row, path)
            && self.read(row).is_some_and(|doc| {
                get_at(&doc, parent)
                    .filter(|p| is_document(p))
                    .is_some_and(|p| p.get(key).is_some())
            })
    }

    pub fn add_field(
        &self,
        row: usize,
        path: &Path,
        name: &str,
        kind: BsonType,
        text: &str,
    ) -> Result<DocChanges, MongoEditError> {
        let mut changes = DocChanges::new();
        let Some(current) = self.read(row).filter(|_| self.can_add_field(row, path)) else {
            return Ok(changes);
        };
        if name.trim().is_empty() || name.starts_with('$') {
            return Err(MongoEditError::Name);
        }
        if get_at(&current, path).is_some_and(|parent| parent.get(name).is_some()) {
            let name = name.to_owned();
            return Err(MongoEditError::Exists { name });
        }
        let value = if NO_VALUE_TYPES.contains(&kind) {
            match kind {
                BsonType::Document => Value::Object(Map::new()),
                BsonType::Array => Value::Array(Vec::new()),
                _ => Value::Null,
            }
        } else {
            parse_input(text, kind).ok_or_else(|| MongoEditError::Value {
                value: text.to_owned(),
                kind,
            })?
        };
        let mut target = path.clone();
        target.push(PathPart::Key(name.to_owned()));
        let next = set_at(&current, &target, value);
        self.commit(row, next, &current, &mut changes);
        Ok(changes)
    }

    pub fn remove_fields(&self, targets: &[(usize, Path)]) -> DocChanges {
        let mut changes = DocChanges::new();
        for (row, paths) in group_by_row(targets) {
            let Some(current) = self.read(row) else {
                continue;
            };
            let mut next = current.clone().into_owned();
            for path in paths {
                if self.can_remove_field(row, path) {
                    next = remove_at(&next, path);
                }
            }
            self.commit(row, next, &current, &mut changes);
        }
        changes
    }
}

struct ColumnScan<'a> {
    path: &'a Path,
    columns: Vec<MongoColumn>,
    seen: HashMap<String, usize>,
}

impl ColumnScan<'_> {
    fn add(&mut self, doc: &Value) {
        match get_at(doc, self.path) {
            Some(Value::Array(items)) => {
                for (index, item) in items.iter().enumerate() {
                    self.merge(&index.to_string(), PathPart::Index(index), item);
                }
            }
            Some(value @ Value::Object(map)) if is_document(value) => {
                for (key, item) in map {
                    self.merge(key, PathPart::Key(key.clone()), item);
                }
            }
            _ => {}
        }
    }

    fn merge(&mut self, segment: &str, part: PathPart, value: &Value) {
        let at = match self.seen.get(segment) {
            Some(&at) => at,
            None => {
                let mut path = self.path.clone();
                path.push(part);
                let labels = path.iter().map(|p| match p {
                    PathPart::Key(key) => key.clone(),
                    PathPart::Index(index) => index.to_string(),
                });
                self.columns.push(MongoColumn {
                    id: path_json(&path),
                    label: labels.collect::<Vec<_>>().join("."),
                    path,
                    kind: None,
                    container: false,
                });
                self.seen.insert(segment.to_owned(), self.columns.len() - 1);
                self.columns.len() - 1
            }
        };
        let kind = bson_type(value);
        let column = &mut self.columns[at];
        if column.kind.is_none() && kind != BsonType::Null {
            column.kind = Some(kind);
        }
        column.container |= matches!(kind, BsonType::Document | BsonType::Array);
    }
}

/// Gom ô theo hàng, giữ thứ tự xuất hiện để lỗi trả về là của ô đứng trước.
fn group_by_row(targets: &[(usize, Path)]) -> Vec<(usize, Vec<&Path>)> {
    let mut at = HashMap::new();
    let mut groups: Vec<(usize, Vec<&Path>)> = Vec::new();
    for (row, path) in targets {
        let index = *at.entry(*row).or_insert_with(|| {
            groups.push((*row, Vec::new()));
            groups.len() - 1
        });
        groups[index].1.push(path);
    }
    groups
}
