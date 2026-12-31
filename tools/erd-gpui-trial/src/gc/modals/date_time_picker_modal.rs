use std::rc::Rc;

use gpui_kit::component::{IconName, WindowExt};
use gpui_kit::prelude::FluentBuilder;
use gpui_kit::{
    App, AppContext, Context, Div, Entity, InteractiveElement, IntoElement, ParentElement, Render,
    SharedString, StatefulInteractiveElement, Styled, Subscription, Window, div, px,
};

use super::header::modal_header::ModalHeader;
use super::{divider, footer, frame, paper};
use crate::gc::ControlSize;
use crate::gc::buttons::ButtonVariant;
use crate::gc::buttons::action_icon::ActionIcon;
use crate::gc::buttons::button::Button;
use crate::gc::inputs::combobox::combobox::{ComboItem, Combobox, ComboboxChange};
use crate::theme::{AppTheme, rem, tokens};

/// Lịch bắt đầu từ thứ Hai.
const FIRST_WEEKDAY: u32 = 1;

#[derive(Debug, Clone, PartialEq)]
pub struct CalendarDay {
    pub year: i32,
    pub month: u32,
    pub day: u32,
    pub in_month: bool,
}

impl CalendarDay {
    fn iso(&self) -> String {
        format!("{:04}-{:02}-{:02}", self.year, self.month, self.day)
    }
}

// Số ngày tính từ 1970-01-01 theo lịch Gregory (thuật toán của H. Hinnant).
fn days_from_civil(year: i64, month: u32, day: u32) -> i64 {
    let year = if month <= 2 { year - 1 } else { year };
    let era = year.div_euclid(400);
    let yoe = year - era * 400;
    let march_month = (i64::from(month) + 9) % 12;
    let doy = (153 * march_month + 2) / 5 + i64::from(day) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

fn civil_from_days(days: i64) -> (i32, u32, u32) {
    let days = days + 719_468;
    let era = days.div_euclid(146_097);
    let doe = days - era * 146_097;
    let yoe = (doe - doe / 1460 + doe / 36_524 - doe / 146_096) / 365;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let march_month = (5 * doy + 2) / 153;
    let day = (doy - (153 * march_month + 2) / 5 + 1) as u32;
    let month = if march_month < 10 {
        march_month + 3
    } else {
        march_month - 9
    } as u32;
    let year = yoe + era * 400 + i64::from(month <= 2);
    (year as i32, month, day)
}

fn next_month(year: i32, month: u32) -> (i32, u32) {
    if month == 12 {
        (year + 1, 1)
    } else {
        (year, month + 1)
    }
}

fn previous_month(year: i32, month: u32) -> (i32, u32) {
    if month == 1 {
        (year - 1, 12)
    } else {
        (year, month - 1)
    }
}

/// Sáu tuần phủ tháng đã cho; `first_weekday`: 0 là Chủ nhật, 1 là thứ Hai.
pub fn month_grid(year: i32, month: u32, first_weekday: u32) -> [CalendarDay; 42] {
    let first = days_from_civil(i64::from(year), month, 1);
    // 1970-01-01 là thứ Năm.
    let weekday = (first + 4).rem_euclid(7);
    let start = first - (weekday + 7 - i64::from(first_weekday)) % 7;
    std::array::from_fn(|index| {
        let (year_of, month_of, day) = civil_from_days(start + index as i64);
        CalendarDay {
            year: year_of,
            month: month_of,
            day,
            in_month: month_of == month,
        }
    })
}

#[derive(Debug, Clone, Copy, PartialEq, Eq, Hash)]
pub enum DateTimeKind {
    Date,
    Time,
    DateTime,
}

#[derive(Debug, Clone, PartialEq)]
pub struct DateTimeParts {
    pub date: String,
    pub time: String,
    pub sep: char,
    /// Phần lẻ giây và múi giờ, giữ nguyên để ghi lại.
    pub tail: String,
}

/// Lấy đúng `count` chữ số ở đầu.
fn number(text: &str, count: usize) -> Option<(u32, &str)> {
    let digits = text.get(..count)?;
    if !digits.bytes().all(|b| b.is_ascii_digit()) {
        return None;
    }
    Some((digits.parse().ok()?, &text[count..]))
}

/// `YYYY-MM-DD` có thật, năm từ 1000; trả (ngày, phần còn lại).
fn parse_date(text: &str) -> Option<(&str, &str)> {
    let (year, rest) = number(text, 4)?;
    let (month, rest) = number(rest.strip_prefix('-')?, 2)?;
    let (day, rest) = number(rest.strip_prefix('-')?, 2)?;
    if year < 1000 || !(1..=12).contains(&month) {
        return None;
    }
    let year = year as i32;
    let (next_year, next) = next_month(year, month);
    let length =
        days_from_civil(next_year.into(), next, 1) - days_from_civil(year.into(), month, 1);
    (day >= 1 && i64::from(day) <= length).then_some((&text[..10], rest))
}

/// `HH:MM` hoặc `HH:MM:SS`; trả (giờ đủ giây, phần còn lại).
fn parse_clock(text: &str) -> Option<(String, &str)> {
    let (hour, rest) = number(text, 2)?;
    let (minute, rest) = number(rest.strip_prefix(':')?, 2)?;
    let (second, rest) = match rest.strip_prefix(':') {
        Some(rest) => number(rest, 2)?,
        None => (0, rest),
    };
    (hour <= 23 && minute <= 59 && second <= 59)
        .then(|| (format!("{hour:02}:{minute:02}:{second:02}"), rest))
}

/// Phần sau phần lẻ giây (nếu có).
fn after_fraction(text: &str) -> &str {
    match text.strip_prefix('.') {
        Some(rest) if rest.starts_with(|c: char| c.is_ascii_digit()) => {
            rest.trim_start_matches(|c: char| c.is_ascii_digit())
        }
        _ => text,
    }
}

/// `±HH`, tiếp theo tối đa hai cặp số, có hoặc không có `:`.
fn is_offset(text: &str) -> bool {
    let Some(mut rest) = text.strip_prefix(['+', '-']) else {
        return false;
    };
    for pair in 0..3 {
        if pair > 0 {
            if rest.is_empty() {
                break;
            }
            rest = rest.strip_prefix(':').unwrap_or(rest);
        }
        match number(rest, 2) {
            Some((_, left)) => rest = left,
            None => return false,
        }
    }
    rest.is_empty()
}

fn parse_time(text: &str) -> Option<DateTimeParts> {
    let (time, tail) = parse_clock(text)?;
    let offset = after_fraction(tail);
    (offset.is_empty() || is_offset(offset)).then(|| DateTimeParts {
        date: String::new(),
        time,
        sep: ' ',
        tail: tail.to_owned(),
    })
}

fn parse_full(text: &str) -> Option<DateTimeParts> {
    let (date, rest) = parse_date(text)?;
    let mut parts = DateTimeParts {
        date: date.to_owned(),
        time: "00:00:00".to_owned(),
        sep: ' ',
        tail: String::new(),
    };
    if rest.is_empty() {
        return Some(parts);
    }
    let sep = rest.chars().next().filter(|c| matches!(c, ' ' | 'T'))?;
    let (time, tail) = parse_clock(&rest[1..])?;
    let zone = after_fraction(tail);
    let offset = zone.strip_prefix(' ').unwrap_or(zone);
    if !(zone.is_empty() || zone == "Z" || is_offset(offset)) {
        return None;
    }
    parts.sep = sep;
    parts.time = time;
    parts.tail = tail.to_owned();
    Some(parts)
}

/// Như `parseDateTime` của `dateTimeValue.ts`; `None` khi chuỗi không đúng dạng của `kind`.
pub fn parse_date_time(text: &str, kind: DateTimeKind) -> Option<DateTimeParts> {
    match kind {
        DateTimeKind::Date => {
            let (date, rest) = parse_date(text)?;
            rest.is_empty().then(|| DateTimeParts {
                date: date.to_owned(),
                time: String::new(),
                sep: ' ',
                tail: String::new(),
            })
        }
        DateTimeKind::Time => parse_time(text),
        DateTimeKind::DateTime => parse_full(text),
    }
}

pub fn format_date_time(parts: &DateTimeParts, kind: DateTimeKind) -> String {
    let DateTimeParts {
        date,
        time,
        sep,
        tail,
    } = parts;
    match kind {
        DateTimeKind::Date => date.clone(),
        DateTimeKind::Time => format!("{time}{tail}"),
        DateTimeKind::DateTime => format!("{date}{sep}{time}{tail}"),
    }
}

#[derive(Clone)]
pub struct DateTimeLabels {
    pub title: SharedString,
    pub close: SharedString,
    pub previous_month: SharedString,
    pub next_month: SharedString,
    pub months: [SharedString; 12],
    /// Theo thứ tự từ Chủ nhật.
    pub weekdays: [SharedString; 7],
    pub today: SharedString,
    pub hours: SharedString,
    pub minutes: SharedString,
    pub seconds: SharedString,
    pub cancel: SharedString,
    pub ok: SharedString,
}

/// Nhận chuỗi đã chọn khi bấm OK.
pub type PickDateTime = Rc<dyn Fn(String, &mut Window, &mut App)>;

pub struct DateTimePickerModal {
    labels: DateTimeLabels,
    kind: DateTimeKind,
    now: DateTimeParts,
    parts: DateTimeParts,
    /// Tháng đang xem.
    month: (i32, u32),
    /// Giờ, phút, giây; rỗng khi chỉ chọn ngày.
    clock: Vec<Entity<Combobox>>,
    on_ok: PickDateTime,
    _subscriptions: Vec<Subscription>,
}

/// Năm, tháng của chuỗi `YYYY-MM-DD`.
fn month_of(date: &str) -> (i32, u32) {
    let year = date.get(..4).and_then(|year| year.parse().ok());
    let month = date.get(5..7).and_then(|month| month.parse().ok());
    (year.unwrap_or(1970), month.unwrap_or(1))
}

fn clock_box(
    count: u32,
    label: &SharedString,
    value: Option<&str>,
    cx: &mut Context<Combobox>,
) -> Combobox {
    let items = (0..count)
        .map(|number| {
            let text: SharedString = format!("{number:02}").into();
            ComboItem {
                name: text.clone(),
                value: text,
            }
        })
        .collect();
    // Không xoá và không tìm: hai chữ rỗng không bao giờ hiện.
    let combobox = Combobox::new(items, "", "", cx)
        .label(label.clone())
        .placeholder("--")
        .not_clearable();
    match value {
        Some(value) => combobox.value(value.to_owned()),
        None => combobox,
    }
}

impl DateTimePickerModal {
    /// `value` không đọc được thì mở với `now`.
    pub fn open(
        labels: DateTimeLabels,
        kind: DateTimeKind,
        value: &str,
        now: DateTimeParts,
        on_ok: PickDateTime,
        window: &mut Window,
        cx: &mut App,
    ) {
        let parts = parse_date_time(value, kind).unwrap_or_else(|| now.clone());
        let view = cx.new(|cx| Self::new(labels, kind, parts, now, on_ok, cx));
        window.open_dialog(cx, move |dialog, _, cx| {
            let theme = *cx.global::<AppTheme>();
            frame(dialog, 19.0, &theme, cx)
                .on_ok(|_, _, _| false)
                .child(view.clone())
        });
    }

    fn new(
        labels: DateTimeLabels,
        kind: DateTimeKind,
        parts: DateTimeParts,
        now: DateTimeParts,
        on_ok: PickDateTime,
        cx: &mut Context<Self>,
    ) -> Self {
        let mut clock = Vec::new();
        if kind != DateTimeKind::Date {
            let mut split = parts.time.split(':').filter(|part| !part.is_empty());
            for (count, label) in [
                (24, &labels.hours),
                (60, &labels.minutes),
                (60, &labels.seconds),
            ] {
                let value = split.next();
                clock.push(cx.new(|cx| clock_box(count, label, value, cx)));
            }
        }
        let subscriptions = clock
            .iter()
            .map(|combobox| {
                cx.subscribe(combobox, |this: &mut Self, _, _: &ComboboxChange, cx| {
                    this.read_clock(cx);
                })
            })
            .collect();
        Self {
            month: month_of(&parts.date),
            labels,
            kind,
            now,
            parts,
            clock,
            on_ok,
            _subscriptions: subscriptions,
        }
    }

    /// Ghép lại giờ; ô chưa chọn tính là `00`.
    fn read_clock(&mut self, cx: &mut Context<Self>) {
        let values: Vec<&str> = self
            .clock
            .iter()
            .map(|combobox| combobox.read(cx).selected().map_or("00", |value| value))
            .collect();
        self.parts.time = values.join(":");
        cx.notify();
    }

    fn pick_today(&mut self, cx: &mut Context<Self>) {
        self.parts.date = self.now.date.clone();
        self.month = month_of(&self.now.date);
        cx.notify();
    }

    fn confirm(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        let text = format_date_time(&self.parts, self.kind);
        window.close_dialog(cx);
        (self.on_ok)(text, window, cx);
    }

    fn month_bar(&self, theme: &AppTheme, cx: &mut Context<Self>) -> Div {
        let (year, month) = self.month;
        let name = &self.labels.months[(month as usize).clamp(1, 12) - 1];
        let previous = ActionIcon::new(
            "previous-month",
            IconName::ChevronLeft,
            self.labels.previous_month.clone(),
            ButtonVariant::Quiet,
        )
        .size(ControlSize::Md)
        .on_click(cx.listener(|this, _, _, cx| {
            this.month = previous_month(this.month.0, this.month.1);
            cx.notify();
        }));
        let next = ActionIcon::new(
            "next-month",
            IconName::ChevronRight,
            self.labels.next_month.clone(),
            ButtonVariant::Quiet,
        )
        .size(ControlSize::Md)
        .on_click(cx.listener(|this, _, _, cx| {
            this.month = next_month(this.month.0, this.month.1);
            cx.notify();
        }));
        div()
            .flex()
            .items_center()
            .justify_between()
            .gap(px(rem(theme.size, 0.5)))
            .child(previous)
            .child(format!("{name} {year}"))
            .child(next)
    }

    fn calendar(&self, theme: &AppTheme, cx: &mut Context<Self>) -> Div {
        let p = tokens::palette(theme.mode);
        let cell = px(rem(theme.size, 2.25));
        let row = || div().flex().justify_center();
        let square = || div().flex().items_center().justify_center().size(cell);
        let names = (0..7).map(|column| {
            let weekday = (column + FIRST_WEEKDAY as usize) % 7;
            square()
                .text_color(p.muted)
                .child(self.labels.weekdays[weekday].clone())
        });
        let days = month_grid(self.month.0, self.month.1, FIRST_WEEKDAY);
        let mut weeks = Vec::new();
        for (week, days) in days.chunks(7).enumerate() {
            weeks.push(row().children(days.iter().enumerate().map(|(column, day)| {
                let iso = day.iso();
                let selected = iso == self.parts.date;
                // Thứ Bảy, Chủ nhật là hai cột cuối.
                let color = match (selected, day.in_month, column >= 5) {
                    (true, ..) => p.on_dark,
                    (false, false, _) => p.muted,
                    (false, true, true) => p.danger,
                    (false, true, false) => p.ink,
                };
                square()
                    .id(("day", week * 7 + column))
                    .rounded(px(tokens::radii(theme.size).sm))
                    .cursor_pointer()
                    .text_color(color)
                    .map(|this| {
                        if selected {
                            this.bg(p.accent_fill)
                        } else {
                            this.hover(|style| style.bg(p.fill))
                        }
                    })
                    .child(day.day.to_string())
                    .on_click(cx.listener(move |this, _, _, cx| {
                        this.parts.date = iso.clone();
                        cx.notify();
                    }))
            })));
        }
        let today = Button::new("today", self.labels.today.clone(), ButtonVariant::Gray)
            .size(ControlSize::Xs)
            .pill()
            .on_click(cx.listener(|this, _, _, cx| this.pick_today(cx)));
        div()
            .flex()
            .flex_col()
            .gap(px(rem(theme.size, 0.5)))
            .child(self.month_bar(theme, cx))
            .child(div().child(row().children(names)).children(weeks))
            .child(div().flex().justify_center().child(today))
    }
}

impl Render for DateTimePickerModal {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let calendar = (self.kind != DateTimeKind::Time).then(|| self.calendar(&theme, cx));
        let clock = (!self.clock.is_empty()).then(|| {
            div()
                .flex()
                .gap(px(rem(theme.size, 0.5)))
                .children(self.clock.iter().map(|c| div().flex_1().child(c.clone())))
        });
        let cancel = Button::new("cancel", self.labels.cancel.clone(), ButtonVariant::Red)
            .size(ControlSize::Sm)
            .pill()
            .on_click(|_, window, cx| window.close_dialog(cx));
        let ok = Button::new("ok", self.labels.ok.clone(), ButtonVariant::Green)
            .size(ControlSize::Sm)
            .pill()
            .disabled(self.kind != DateTimeKind::Date && self.parts.time.is_empty())
            .on_click(cx.listener(|this, _, window, cx| this.confirm(window, cx)));
        div()
            .w_full()
            .child(
                ModalHeader::new(self.labels.title.clone())
                    .close(self.labels.close.clone(), |window, cx| {
                        window.close_dialog(cx)
                    }),
            )
            .child(divider(&theme))
            .child(paper(
                &theme,
                div()
                    .when_some(calendar, |this, c| this.child(c))
                    .children(clock),
            ))
            .child(divider(&theme))
            .child(footer(&theme).child(cancel).child(ok))
    }
}
