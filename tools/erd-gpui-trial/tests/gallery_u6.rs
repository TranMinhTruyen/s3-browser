//! U6: phần thuần của `FieldInput`, `Combobox` và các modal. Kỳ vọng theo plan và component React
//! hiện tại (`frontend/src/components/{inputs,modals}`), không theo code GPUI.

use erd_gpui_trial::gc::buttons::ButtonVariant;
use erd_gpui_trial::gc::inputs::combobox::combobox::{ComboItem, dropdown_width, filter};
use erd_gpui_trial::gc::inputs::field_input::{
    FieldKind, accepts, color_text, parse_color, settle_color, settle_number, shows_error,
};
use erd_gpui_trial::gc::modals::confirm_modal::button_variants;
use erd_gpui_trial::gc::modals::date_time_picker_modal::{
    CalendarDay, DateTimeKind, DateTimeParts, format_date_time, month_grid, parse_date_time,
};
use erd_gpui_trial::gc::modals::export_profile_modal::validate_export;
use erd_gpui_trial::gc::modals::import_password_modal::{
    PasswordError, PasswordErrorLabels, validate_import,
};

// ---------- b1: FieldKind, accepts, shows_error ----------

const KINDS: [FieldKind; 12] = [
    FieldKind::Text,
    FieldKind::Email,
    FieldKind::Url,
    FieldKind::Tel,
    FieldKind::Search,
    FieldKind::TextArea,
    FieldKind::Password,
    FieldKind::Number,
    FieldKind::Json,
    FieldKind::Mask,
    FieldKind::Pin,
    FieldKind::Color,
];

#[test]
fn u6_b1_only_pin_and_color_hide_the_error() {
    for kind in KINDS {
        let expected = !matches!(kind, FieldKind::Pin | FieldKind::Color);
        assert_eq!(shows_error(kind), expected, "{kind:?}");
    }
}

#[test]
fn u6_b1_every_kind_can_be_cleared() {
    for kind in KINDS {
        assert!(accepts(kind, ""), "{kind:?}");
    }
}

#[test]
fn u6_b1_text_kinds_do_not_block_typing() {
    let free = [
        FieldKind::Text,
        FieldKind::Email,
        FieldKind::Url,
        FieldKind::Tel,
        FieldKind::Search,
        FieldKind::TextArea,
        FieldKind::Password,
        FieldKind::Json,
    ];
    for kind in free {
        for value in ["a", "-1.5", "{", "  x  ", "Đà Nẵng", "日本語", "😀"] {
            assert!(accepts(kind, value), "{kind:?} {value:?}");
        }
    }
}

#[test]
fn u6_b1_number_accepts_signed_decimals() {
    for value in ["0", "7", "5432", "-1", "-1.5", "1.5"] {
        assert!(accepts(FieldKind::Number, value), "{value:?}");
    }
}

#[test]
fn u6_b1_number_rejects_letters_and_malformed_numbers() {
    for value in [
        "a", "1a", "a1", "abc", "nan", "inf", "infinity", "--1", "1-", "1.2.3", "Đ", "日",
    ] {
        assert!(!accepts(FieldKind::Number, value), "{value:?}");
    }
}

#[test]
fn u6_b1_number_accepts_unfinished_input() {
    for value in ["-", ".", "-.", "1.", "-1.", ".5", "-.5", "007"] {
        assert!(accepts(FieldKind::Number, value), "{value:?}");
    }
}

#[test]
fn u6_b1_number_rejects_signs_exponents_separators_spaces_and_wide_digits() {
    for value in [
        "+", "+1", "1e5", "1,5", ",", "1 ", " 1", "- 1", "1\n", "１", "-１.5", "١", "-1.5.", "..",
        "-1-",
    ] {
        assert!(!accepts(FieldKind::Number, value), "{value:?}");
    }
}

#[track_caller]
fn assert_settled(cases: &[(&str, &str)]) {
    for (text, expected) in cases {
        let got = settle_number(text);
        assert_eq!(got, *expected, "{text:?}");
        assert_eq!(settle_number(&got), *expected, "{text:?}: dọn lần hai");
    }
}

#[test]
fn u6_b1_settle_number_empties_text_without_digits() {
    assert_settled(&[("", ""), ("-", ""), (".", ""), ("-.", "")]);
}

#[test]
fn u6_b1_settle_number_drops_only_redundant_zeros() {
    assert_settled(&[
        ("-1.5", "-1.5"),
        ("007", "7"),
        ("-007", "-7"),
        ("1.50", "1.5"),
        ("1.0", "1"),
        ("00.50", "0.5"),
        ("000", "0"),
        ("0", "0"),
        ("100", "100"),
        ("-100", "-100"),
        ("0.05", "0.05"),
        ("-0.5", "-0.5"),
    ]);
}

#[test]
fn u6_b1_settle_number_adds_the_leading_zero_and_keeps_the_last_dot() {
    assert_settled(&[
        (".5", "0.5"),
        ("-.5", "-0.5"),
        ("1.", "1."),
        ("-1.", "-1."),
        ("007.", "7."),
        ("100.", "100."),
    ]);
}

#[test]
fn u6_b1_settle_number_keeps_text_with_fifteen_or_more_decimals() {
    assert_settled(&[
        // 14 chữ số thập phân: còn dọn.
        ("1.50000000000000", "1.5"),
        // 15 và 16 chữ số: giữ nguyên, kể cả số 0 thừa ở đầu.
        ("1.500000000000000", "1.500000000000000"),
        ("007.500000000000000", "007.500000000000000"),
        ("0.1234567890123450", "0.1234567890123450"),
    ]);
}

#[test]
fn u6_b1_settle_number_never_loses_digits() {
    assert_settled(&[
        ("9007199254740993", "9007199254740993"),
        ("0012345678901234567890", "12345678901234567890"),
        ("0.00000001", "0.00000001"),
        ("12345678901234567.50", "12345678901234567.5"),
    ]);
}

// ---------- b1 màu: parse_color, color_text, settle_color ----------

fn rewritten(text: &str) -> Option<String> {
    parse_color(text).map(color_text)
}

#[test]
fn u6_b1_parse_color_accepts_hex_of_3_4_6_8_digits_with_an_optional_hash() {
    for text in ["#f00", "f00", "#FF0000", "ff0000", "#f00f", "#ff0000ff"] {
        assert_eq!(rewritten(text).as_deref(), Some("#ff0000"), "{text:?}");
    }
}

#[test]
fn u6_b1_parse_color_keeps_the_alpha() {
    assert_eq!(rewritten("#ff000080").as_deref(), Some("#ff000080"));
    assert_eq!(rewritten("#f008").as_deref(), Some("#ff000088"));
}

#[test]
fn u6_b1_parse_color_rejects_everything_else() {
    for text in [
        "",
        "#",
        "##f00",
        "#ff",
        "#ff000",
        "#ff00000",
        "#ff0000fff",
        "zz",
        "#+f+f+f",
        " #f00",
        "#f00 ",
        "đỏ",
        "ééé",
        "rgb(255,0,0)",
    ] {
        assert_eq!(parse_color(text), None, "{text:?}");
    }
}

#[test]
fn u6_b1_color_text_writes_back_what_was_read() {
    for text in ["#000000", "#ffffff", "#3b82f6"] {
        assert_eq!(rewritten(text).as_deref(), Some(text));
    }
    let color: gpui_kit::Rgba = parse_color("#3b82f6").expect("màu hợp lệ").into();
    let channels = [color.r, color.g, color.b, color.a].map(|c| (c * 255.0).round() as u8);
    assert_eq!(channels, [0x3b, 0x82, 0xf6, 0xff]);
}

#[test]
fn u6_b1_settle_color_keeps_valid_or_blank_text_whatever_was_picked() {
    for picked in [None, parse_color("#0000ff")] {
        for text in ["f00", "#FF0000", "", "  "] {
            assert_eq!(settle_color(text, picked), text, "{text:?} {picked:?}");
        }
    }
}

#[test]
fn u6_b1_settle_color_replaces_wrong_text_with_the_picked_color() {
    assert_eq!(settle_color("zz", parse_color("#ff0000")), "#ff0000");
    assert_eq!(settle_color("#ff", parse_color("#ff000080")), "#ff000080");
    assert_eq!(settle_color("zz", None), "");
}

// ---------- b2: Combobox ----------

// Hợp đồng không định kiểu của `name`, `value` (`String` hay `SharedString`).
#[allow(clippy::useless_conversion)]
fn items(names: &[&str]) -> Vec<ComboItem> {
    names
        .iter()
        .enumerate()
        .map(|(index, name)| ComboItem {
            name: (*name).into(),
            value: format!("v{index}").into(),
        })
        .collect()
}

const NAMES: [&str; 5] = [
    "Alpha",
    "Beta",
    "Gamma ray",
    "Đà Nẵng",
    "本番環境バックアップ",
];

#[test]
fn u6_b2_empty_or_blank_keyword_keeps_every_item_in_order() {
    let data = items(&NAMES);
    for keyword in ["", " ", "   ", "\t "] {
        assert_eq!(filter(&data, keyword), [0, 1, 2, 3, 4], "{keyword:?}");
    }
}

#[test]
fn u6_b2_filter_ignores_case_and_surrounding_spaces() {
    let data = items(&NAMES);
    let cases: [(&str, &[usize]); 9] = [
        ("  BE ", &[1]),
        ("alpha", &[0]),
        // "a" có ở mọi tên Latin, thứ tự giữ nguyên.
        ("a", &[0, 1, 2]),
        ("MMA R", &[2]),
        ("ray", &[2]),
        ("đà nẵng", &[3]),
        ("ĐÀ", &[3]),
        ("バックアップ", &[4]),
        ("zzz", &[]),
    ];
    for (keyword, expected) in cases {
        assert_eq!(filter(&data, keyword), expected, "{keyword:?}");
    }
}

#[test]
fn u6_b2_filter_matches_the_name_not_the_value() {
    let data = items(&NAMES);
    assert!(filter(&data, "v1").is_empty());
}

#[test]
fn u6_b2_filter_of_no_items_is_empty() {
    assert!(filter(&[], "").is_empty());
    assert!(filter(&[], "a").is_empty());
}

#[test]
fn u6_b2_filter_returns_every_item_with_a_repeated_name() {
    let data = items(&["same", "other", "same"]);
    assert_eq!(filter(&data, "SAME"), [0, 2]);
}

#[test]
fn u6_b2_dropdown_is_at_least_as_wide_as_the_trigger_and_the_content() {
    for (content, trigger, expected) in [
        (100.0, 200.0, 200.0),
        (320.0, 200.0, 320.0),
        (200.0, 200.0, 200.0),
        (0.0, 180.0, 180.0),
        (150.5, 0.0, 150.5),
    ] {
        let got = dropdown_width(content, trigger);
        assert!(
            (got - expected).abs() <= 0.001,
            "({content}, {trigger}): {got}, mong đợi {expected}"
        );
    }
}

// ---------- b3: ConfirmModal và hai modal mật khẩu ----------

#[test]
fn u6_b3_confirm_buttons_are_cancel_then_ok() {
    assert_eq!(
        button_variants(true),
        (ButtonVariant::Gray, ButtonVariant::Red)
    );
    assert_eq!(
        button_variants(false),
        (ButtonVariant::Red, ButtonVariant::Green)
    );
}

// So qua `Debug` để không buộc `PasswordError` nằm ở module nào.
const NONE: &str = "None";
const REQUIRED: &str = "Some(Required)";
const TOO_SHORT: &str = "Some(TooShort)";
const MISMATCH: &str = "Some(Mismatch)";

#[track_caller]
fn assert_export(include: bool, password: &str, confirm: &str, expected: (&str, &str)) {
    let got = validate_export(include, password, confirm);
    assert_eq!(
        (format!("{:?}", got.password), format!("{:?}", got.confirm)),
        (expected.0.to_string(), expected.1.to_string()),
        "include={include} {password:?} / {confirm:?}"
    );
}

#[test]
fn u6_b3_export_without_secret_has_no_errors() {
    for (password, confirm) in [("", ""), ("short", ""), ("password1", "password2")] {
        assert_export(false, password, confirm, (NONE, NONE));
    }
}

#[test]
fn u6_b3_export_password_is_required_then_at_least_eight_characters() {
    assert_export(true, "", "", (REQUIRED, NONE));
    assert_export(true, "1234567", "1234567", (TOO_SHORT, NONE));
    assert_export(true, "12345678", "12345678", (NONE, NONE));
    assert_export(true, "        ", "        ", (NONE, NONE));
}

#[test]
fn u6_b3_export_length_counts_characters_not_bytes_or_utf16_units() {
    for (password, expected) in [
        ("パスワードです", TOO_SHORT),
        ("パスワードですね", NONE),
        ("mậtkhẩu", TOO_SHORT),
    ] {
        assert_export(true, password, password, (expected, NONE));
    }
    for (count, expected) in [(4, TOO_SHORT), (7, TOO_SHORT), (8, NONE)] {
        let emoji = "😀".repeat(count);
        assert_export(true, &emoji, &emoji, (expected, NONE));
    }
}

#[test]
fn u6_b3_export_checks_the_two_fields_independently() {
    assert_export(true, "password1", "password2", (NONE, MISMATCH));
    assert_export(true, "password1", "", (NONE, MISMATCH));
    assert_export(true, "password1", "password1 ", (NONE, MISMATCH));
    assert_export(true, "Password1", "password1", (NONE, MISMATCH));
    assert_export(true, "short", "other", (TOO_SHORT, MISMATCH));
    assert_export(true, "", "x", (REQUIRED, MISMATCH));
}

#[test]
fn u6_b3_import_password_is_required_then_at_least_eight_characters() {
    let emoji7 = "😀".repeat(7);
    let emoji8 = "😀".repeat(8);
    for (password, expected) in [
        ("", REQUIRED),
        ("a", TOO_SHORT),
        ("seven77", TOO_SHORT),
        ("eight888", NONE),
        ("        ", NONE),
        ("パスワードですね", NONE),
        (emoji7.as_str(), TOO_SHORT),
        (emoji8.as_str(), NONE),
    ] {
        assert_eq!(
            format!("{:?}", validate_import(password)),
            expected,
            "{password:?}"
        );
    }
}

// ---------- b4: month_grid ----------

const SUNDAY: u32 = 0;
const MONDAY: u32 = 1;

/// Số ngày tính từ 1970-01-01 (thuật toán `days_from_civil`), làm chuẩn độc lập cho lưới.
fn day_number(year: i32, month: u32, day: u32) -> i64 {
    let y = i64::from(if month <= 2 { year - 1 } else { year });
    let era = y.div_euclid(400);
    let yoe = y.rem_euclid(400);
    let mp = i64::from((month + 9) % 12);
    let doy = (153 * mp + 2) / 5 + i64::from(day) - 1;
    let doe = yoe * 365 + yoe / 4 - yoe / 100 + doy;
    era * 146_097 + doe - 719_468
}

#[track_caller]
fn assert_day(cell: &CalendarDay, date: (i32, u32, u32), in_month: bool) {
    assert_eq!(
        (cell.year, cell.month, cell.day, cell.in_month),
        (date.0, date.1, date.2, in_month)
    );
}

#[test]
fn u6_b4_month_grid_of_a_leap_february_starting_on_monday() {
    let grid = month_grid(2028, 2, MONDAY);
    assert_day(&grid[0], (2028, 1, 31), false);
    assert_day(&grid[1], (2028, 2, 1), true);
    assert_day(&grid[29], (2028, 2, 29), true);
    assert_day(&grid[30], (2028, 3, 1), false);
    assert_day(&grid[41], (2028, 3, 12), false);
    assert_eq!(grid.iter().filter(|cell| cell.in_month).count(), 29);
}

#[test]
fn u6_b4_month_grid_follows_the_first_weekday() {
    assert_day(&month_grid(2028, 2, SUNDAY)[0], (2028, 1, 30), false);
    // 2027-02-01 là thứ hai: bắt đầu đúng ngày 1, không lùi thêm một tuần.
    assert_day(&month_grid(2027, 2, MONDAY)[0], (2027, 2, 1), true);
    assert_day(&month_grid(2027, 2, SUNDAY)[0], (2027, 1, 31), false);
}

#[test]
fn u6_b4_month_grid_crosses_into_the_neighbouring_years() {
    let january = month_grid(2028, 1, MONDAY);
    assert_day(&january[0], (2027, 12, 27), false);
    assert_day(&january[5], (2028, 1, 1), true);
    let december = month_grid(2027, 12, MONDAY);
    assert_day(&december[0], (2027, 11, 29), false);
    assert_day(&december[41], (2028, 1, 9), false);
}

#[test]
fn u6_b4_month_grid_is_42_consecutive_days_for_every_month() {
    for year in 1896..=2104 {
        for month in 1..=12 {
            for first_weekday in [SUNDAY, MONDAY] {
                let label = format!("{year}-{month} first={first_weekday}");
                let next = if month == 12 {
                    day_number(year + 1, 1, 1)
                } else {
                    day_number(year, month + 1, 1)
                };
                let first = day_number(year, month, 1);
                let grid = month_grid(year, month, first_weekday);
                let start = day_number(grid[0].year, grid[0].month, grid[0].day);
                // 1970-01-01 là thứ năm (4 khi chủ nhật là 0).
                assert_eq!(
                    (start + 4).rem_euclid(7),
                    i64::from(first_weekday),
                    "{label}: thứ của ô đầu"
                );
                assert!(
                    (0..7).contains(&(first - start)),
                    "{label}: ngày 1 ở tuần đầu"
                );
                for (cell, expected) in grid.iter().zip(start..) {
                    assert_eq!(
                        day_number(cell.year, cell.month, cell.day),
                        expected,
                        "{label}: ngày không liên tiếp"
                    );
                    assert!((1..=12).contains(&cell.month), "{label}");
                    assert_eq!(
                        cell.in_month,
                        (first..next).contains(&expected),
                        "{label}: in_month của ngày {}/{}",
                        cell.day,
                        cell.month
                    );
                }
                let in_month = grid.iter().filter(|cell| cell.in_month).count();
                assert_eq!(in_month as i64, next - first, "{label}: số ngày của tháng");
            }
        }
    }
}

// ---------- b4: parse_date_time, format_date_time ----------

#[track_caller]
fn assert_parsed(kind: DateTimeKind, text: &str, date: &str, time: &str, sep: char, tail: &str) {
    let parts: DateTimeParts =
        parse_date_time(text, kind).unwrap_or_else(|| panic!("{kind:?} {text:?}: không đọc được"));
    assert_eq!(
        (
            parts.date.as_str(),
            parts.time.as_str(),
            parts.sep,
            parts.tail.as_str()
        ),
        (date, time, sep, tail),
        "{kind:?} {text:?}"
    );
}

#[test]
fn u6_b4_reads_dates_and_times() {
    use DateTimeKind::{Date, Time};
    assert_parsed(Date, "2024-01-02", "2024-01-02", "", ' ', "");
    assert_parsed(Date, "1000-01-01", "1000-01-01", "", ' ', "");
    assert_parsed(Date, "9999-12-31", "9999-12-31", "", ' ', "");
    assert_parsed(Date, "2000-02-29", "2000-02-29", "", ' ', "");
    for (text, time, tail) in [
        ("03:04:05", "03:04:05", ""),
        ("03:04", "03:04:00", ""),
        ("00:00:00", "00:00:00", ""),
        ("23:59:59", "23:59:59", ""),
        ("03:04:05.123456+07", "03:04:05", ".123456+07"),
        ("03:04:05-0530", "03:04:05", "-0530"),
        ("03:04:05.5", "03:04:05", ".5"),
        ("03:04+07", "03:04:00", "+07"),
    ] {
        assert_parsed(Time, text, "", time, ' ', tail);
    }
}

#[test]
fn u6_b4_reads_datetimes_keeping_separator_fraction_and_offset() {
    for (text, date, time, sep, tail) in [
        ("2024-01-02", "2024-01-02", "00:00:00", ' ', ""),
        ("2024-01-02 03:04:05", "2024-01-02", "03:04:05", ' ', ""),
        ("2024-01-02 03:04", "2024-01-02", "03:04:00", ' ', ""),
        ("2024-01-02 03:04:05.5", "2024-01-02", "03:04:05", ' ', ".5"),
        (
            "2024-01-02T03:04:05.678Z",
            "2024-01-02",
            "03:04:05",
            'T',
            ".678Z",
        ),
        (
            "2024-01-02 03:04:05 +00:00",
            "2024-01-02",
            "03:04:05",
            ' ',
            " +00:00",
        ),
        (
            "2024-01-02 03:04:05+07",
            "2024-01-02",
            "03:04:05",
            ' ',
            "+07",
        ),
        (
            "2024-01-02T03:04:05-0530",
            "2024-01-02",
            "03:04:05",
            'T',
            "-0530",
        ),
        ("2024-02-29 23:59:59", "2024-02-29", "23:59:59", ' ', ""),
    ] {
        assert_parsed(DateTimeKind::DateTime, text, date, time, sep, tail);
    }
}

#[test]
fn u6_b4_rejects_unreadable_text() {
    use DateTimeKind::{Date, DateTime, Time};
    let cases: [(DateTimeKind, &[&str]); 3] = [
        (
            Date,
            &[
                "",
                "infinity",
                "0000-00-00",
                "0999-01-01",
                "2023-02-29",
                "1900-02-29",
                "2024-13-01",
                "2024-00-10",
                "2024-01-00",
                "2024-04-31",
                "2024-01-02 03:04:05",
                "2024-01-32",
                "2024-1-2",
                " 2024-01-02",
                "2024-01-02 ",
                "2024-01-02\n",
                "+2024-01-02",
                "２０２４-０１-０２",
                "ngày 2 tháng 1",
                "日付ではありません",
            ],
        ),
        (
            Time,
            &[
                "",
                "-12:00:00",
                "838:59:59",
                "24:00:00",
                "03:60:00",
                "03:04:60",
                "not-a-date",
                "3:04:05",
                "03",
                "03:04:05.",
                "03:04:05Z",
                "03:04:05 ",
                "０３:０４",
                "日日日日日",
            ],
        ),
        (
            DateTime,
            &[
                "1704164645",
                "not-a-date",
                "",
                "2024-01-02 BC",
                "0000-00-00 00:00:00",
                "2024-02-31 03:04:05",
                "2024-01-02 24:04:05",
                "2024-01-02 03:60:05",
                "2024-01-02 03:04:60",
                "2024-01-02T",
                "2024-01-02 03",
                "2024-01-02_03:04:05",
                "2024-01-02 03:04:05 Z",
                "2024-01-02 03:04:05 x",
                "2024-01-0２ 03:04:05",
                "Thứ Ba, ngày 2 tháng 1",
                "2024年01月02日 03:04:05",
            ],
        ),
    ];
    for (kind, texts) in cases {
        for text in texts {
            assert!(
                parse_date_time(text, kind).is_none(),
                "{kind:?} {text:?}: phải bị từ chối"
            );
        }
    }
}

#[test]
fn u6_b4_formats_only_the_parts_of_the_kind() {
    let parts = DateTimeParts {
        date: "2024-01-09".into(),
        time: "03:04:05".into(),
        sep: 'T',
        tail: ".5Z".into(),
    };
    for (kind, expected) in [
        (DateTimeKind::Date, "2024-01-09"),
        (DateTimeKind::Time, "03:04:05.5Z"),
        (DateTimeKind::DateTime, "2024-01-09T03:04:05.5Z"),
    ] {
        assert_eq!(format_date_time(&parts, kind), expected, "{kind:?}");
    }
}

#[test]
fn u6_b4_editing_the_date_keeps_separator_fraction_and_offset() {
    for (text, expected) in [
        (
            "2024-01-02 03:04:05.5 +07:00",
            "2025-12-31 03:04:05.5 +07:00",
        ),
        ("2024-01-02T03:04:05.678Z", "2025-12-31T03:04:05.678Z"),
        (
            "2024-01-02 03:04:05.123456+07",
            "2025-12-31 03:04:05.123456+07",
        ),
    ] {
        let mut parts = parse_date_time(text, DateTimeKind::DateTime).expect("đọc được");
        assert_eq!(format_date_time(&parts, DateTimeKind::DateTime), text);
        parts.date = "2025-12-31".into();
        assert_eq!(format_date_time(&parts, DateTimeKind::DateTime), expected);
    }
}

// ---------- gallery ----------

fn strings(value: &serde_json::Value, out: &mut Vec<String>) {
    match value {
        serde_json::Value::String(text) => out.push(text.clone()),
        serde_json::Value::Array(values) => values.iter().for_each(|v| strings(v, out)),
        serde_json::Value::Object(map) => map.values().for_each(|v| strings(v, out)),
        _ => {}
    }
}

#[test]
fn u6_b5_gallery_data_has_combobox_and_modals_with_long_vietnamese_and_japanese_text() {
    let data: serde_json::Value =
        serde_json::from_str(include_str!("../gallery-data.json")).expect("JSON hợp lệ");
    for section in ["combobox", "modals"] {
        let mut texts = Vec::new();
        strings(&data[section], &mut texts);
        assert!(!texts.is_empty(), "thiếu mục {section}");
        assert!(
            texts.iter().any(|t| t.chars().count() >= 40),
            "{section}: thiếu chuỗi dài"
        );
        let has = |wanted: fn(char) -> bool| texts.iter().any(|t| t.chars().any(wanted));
        assert!(
            has(|c| matches!(c, '\u{3040}'..='\u{30ff}' | '\u{4e00}'..='\u{9fff}')),
            "{section}: thiếu chữ Nhật"
        );
        assert!(
            has(|c| matches!(c, 'đ' | 'Đ' | 'ơ' | 'ư' | '\u{1ea0}'..='\u{1ef9}')),
            "{section}: thiếu chữ Việt"
        );
    }
}

#[test]
fn u6_b3_each_password_error_shows_its_own_label() {
    let labels = PasswordErrorLabels {
        required: "Bắt buộc".into(),
        too_short: "Quá ngắn".into(),
        mismatch: "Không khớp".into(),
    };
    assert_eq!(labels.text(PasswordError::Required).as_ref(), "Bắt buộc");
    assert_eq!(labels.text(PasswordError::TooShort).as_ref(), "Quá ngắn");
    assert_eq!(labels.text(PasswordError::Mismatch).as_ref(), "Không khớp");
}

/// Key của mọi lời gọi `text(data, ..)` / `list(data, ..)`, kể cả khi key chọn bằng `if`.
fn data_keys(source: &str) -> Vec<(bool, String)> {
    let mut keys = Vec::new();
    for (call, is_list) in [("text(", false), ("list(", true)] {
        for (start, _) in source.match_indices(call) {
            let before = source[..start].chars().next_back();
            if before.is_some_and(|c| c.is_alphanumeric() || c == '_' || c == '.') {
                continue;
            }
            let rest = &source[start + call.len()..];
            let mut depth = 0;
            let end = rest.find(|c| {
                match c {
                    '(' => depth += 1,
                    ')' if depth == 0 => return true,
                    ')' => depth -= 1,
                    _ => {}
                }
                false
            });
            let Some((owner, key)) = rest[..end.unwrap_or(0)].split_once(',') else {
                continue;
            };
            if !["data", "&data", "&self.data", "&this.data"].contains(&owner.trim()) {
                continue;
            }
            let literals = key.split('"').skip(1).step_by(2);
            keys.extend(literals.map(|key| (is_list, key.to_owned())));
        }
    }
    keys
}

#[test]
fn u6_b5_gallery_sources_read_only_keys_present_in_the_data() {
    let data: serde_json::Value =
        serde_json::from_str(include_str!("../gallery-data.json")).expect("JSON hợp lệ");
    let sources = [
        ("combobox", include_str!("../src/gallery/combobox.rs")),
        ("modals", include_str!("../src/gallery/modals.rs")),
    ];
    let mut read = Vec::new();
    for (section, source) in sources {
        for (is_list, key) in data_keys(source) {
            let value = &data[section][&key];
            let filled = |v: &serde_json::Value| v.as_str().is_some_and(|text| !text.is_empty());
            if is_list {
                assert!(
                    value
                        .as_array()
                        .is_some_and(|items| !items.is_empty() && items.iter().all(filled)),
                    "{section}.{key} phải là mảng chuỗi"
                );
            } else {
                assert!(filled(value), "{section}.{key} phải là chuỗi");
            }
            read.push(format!("{section}.{key}"));
        }
    }
    // Bộ quét phải thấy cả key chọn bằng `if` và key trải nhiều dòng.
    for key in [
        "combobox.items",
        "combobox.json",
        "combobox.long",
        "modals.months",
        "modals.weekdays",
        "modals.info_title",
        "modals.warning_title",
        "modals.toast",
    ] {
        assert!(read.iter().any(|k| k == key), "không thấy chỗ đọc {key}");
    }
    assert_eq!(data["modals"]["months"].as_array().map(Vec::len), Some(12));
    // `DateTimeLabels::weekdays` xếp từ Chủ nhật.
    assert_eq!(
        data["modals"]["weekdays"],
        serde_json::json!(["CN", "T2", "T3", "T4", "T5", "T6", "T7"])
    );
}
