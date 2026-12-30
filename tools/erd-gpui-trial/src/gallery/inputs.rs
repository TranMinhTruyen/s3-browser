use gpui_kit::component::IndexPath;
use gpui_kit::component::input::InputState;
use gpui_kit::component::select::SelectState;
use gpui_kit::{
    AppContext, Context, Div, Entity, IntoElement, ParentElement, Render, SharedString, Window, div,
};
use serde_json::Value;

use super::{block, list, narrow, row, text};
use crate::gc::inputs::check_box_input::CheckBoxInput;
use crate::gc::inputs::search_input::SearchInput;
use crate::gc::inputs::segmented_control::SegmentedControl;
use crate::gc::inputs::select_input::SelectInput;
use crate::gc::inputs::slider_input::SliderInput;
use crate::gc::inputs::switch_input::SwitchInput;
use crate::gc::inputs::tags_input::TagsInput;
use crate::theme::AppTheme;

pub struct InputsSection {
    data: Value,
    checked: bool,
    switched: bool,
    segment: usize,
    slider: f64,
    keyword: SharedString,
    // Mỗi ô một state: danh sách mở neo theo state.
    selects: [Entity<SelectState<Vec<SharedString>>>; 3],
    search: Entity<InputState>,
    tags: [Entity<TagsInput>; 3],
}

impl InputsSection {
    pub fn new(data: Value, window: &mut Window, cx: &mut Context<Self>) -> Self {
        let options = list(&data, "options");
        let selects = std::array::from_fn(|_| {
            cx.new(|cx| SelectState::new(options.clone(), None::<IndexPath>, window, cx))
        });
        let placeholder = text(&data, "search_placeholder");
        let search = cx.new(|cx| InputState::new(window, cx).placeholder(placeholder));
        let placeholder = text(&data, "tags_placeholder");
        let tags: Vec<String> = list(&data, "tags").iter().map(|t| t.to_string()).collect();
        let tags = [(false, false), (true, false), (false, true)].map(|(disabled, error)| {
            cx.new(|cx| {
                TagsInput::new(placeholder.clone(), tags.clone(), window, cx)
                    .disabled(disabled)
                    .error(error)
            })
        });
        Self {
            data,
            checked: true,
            switched: false,
            segment: 0,
            slider: 1.0,
            keyword: SharedString::default(),
            selects,
            search,
            tags,
        }
    }

    fn toggles(&self, theme: &AppTheme, cx: &mut Context<Self>) -> Div {
        let check = text(&self.data, "check");
        let switch = text(&self.data, "switch");
        let long = text(&self.data, "long");
        let on_check = cx.listener(|this, value: &bool, _, cx| {
            this.checked = *value;
            cx.notify();
        });
        let on_switch = cx.listener(|this, value: &bool, _, cx| {
            this.switched = *value;
            cx.notify();
        });
        narrow(theme)
            .child(
                CheckBoxInput::new("check", check.clone(), self.checked)
                    .on_change(move |value, window, cx| on_check(&value, window, cx)),
            )
            .child(CheckBoxInput::new("check-off", check, true).disabled(true))
            .child(CheckBoxInput::new("check-long", long.clone(), false))
            .child(
                SwitchInput::new("switch", switch.clone(), self.switched)
                    .on_change(move |value, window, cx| on_switch(&value, window, cx)),
            )
            .child(SwitchInput::new("switch-off", switch, true).disabled(true))
            .child(SwitchInput::new("switch-long", long, false))
    }

    fn fields(&self, theme: &AppTheme, cx: &mut Context<Self>) -> Div {
        let placeholder = text(&self.data, "select_placeholder");
        let on_search = cx.listener(|this, keyword: &SharedString, _, cx| {
            this.keyword = keyword.clone();
            cx.notify();
        });
        let on_clear = cx.listener(|this, _: &(), _, cx| {
            this.keyword = SharedString::default();
            cx.notify();
        });
        let search = SearchInput::new(
            "search",
            &self.search,
            text(&self.data, "search"),
            text(&self.data, "clear"),
        )
        .on_search(move |keyword, window, cx| on_search(&keyword, window, cx))
        .on_clear(move |window, cx| on_clear(&(), window, cx));
        narrow(theme)
            .child(search)
            .child(div().child(format!("onSearch: \"{}\"", self.keyword)))
            .child(SelectInput::new(&self.selects[0], placeholder.clone()))
            .child(SelectInput::new(&self.selects[1], placeholder.clone()).error(true))
            .child(SelectInput::new(&self.selects[2], placeholder).disabled(true))
            .children(self.tags.clone())
    }

    fn pickers(&self, theme: &AppTheme, cx: &mut Context<Self>) -> Div {
        let segments = list(&self.data, "segments");
        let label = text(&self.data, "slider");
        let marks: Vec<_> = (0u32..)
            .map(f64::from)
            .zip(list(&self.data, "marks"))
            .collect();
        let max = marks.len().saturating_sub(1) as f64;
        let on_segment = cx.listener(|this, index: &usize, _, cx| {
            this.segment = *index;
            cx.notify();
        });
        let on_slide = cx.listener(|this, value: &f64, _, cx| {
            this.slider = *value;
            cx.notify();
        });
        let slider = |id: &'static str| {
            SliderInput::new(id, label.clone(), self.slider)
                .range(0.0, max, 1.0)
                .marks(marks.clone())
        };
        narrow(theme)
            .child(
                row(theme).child(
                    SegmentedControl::new("segments", segments.clone(), self.segment)
                        .on_change(move |index, window, cx| on_segment(&index, window, cx)),
                ),
            )
            .child(row(theme).child(
                SegmentedControl::new("segments-off", segments, self.segment).disabled(true),
            ))
            .child(
                slider("slider").on_change(move |value, window, cx| on_slide(&value, window, cx)),
            )
            .child(slider("slider-off").disabled(true))
    }
}

impl Render for InputsSection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let toggles = self.toggles(&theme, cx);
        let fields = self.fields(&theme, cx);
        let pickers = self.pickers(&theme, cx);
        div()
            .child(block("CheckBoxInput, SwitchInput", &theme).child(toggles))
            .child(block("SearchInput, SelectInput, TagsInput", &theme).child(fields))
            .child(block("SegmentedControl, SliderInput", &theme).child(pickers))
    }
}
