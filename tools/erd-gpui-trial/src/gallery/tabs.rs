use gpui_kit::{
    Context, Div, IntoElement, ParentElement, Render, SharedString, Styled, Window, div, px,
};
use serde_json::Value;

use super::{block, list, narrow, text};
use crate::gc::tabs::fixed_tab::FixedTab;
use crate::gc::tabs::tab_frame::{TabFrame, TabItem, TabLabels};
use crate::theme::{AppTheme, rem};

/// Id của tab cố định; không trùng id nào trong danh sách.
const FIXED: &str = "fixed";

/// Một dải tab mẫu giữ danh sách của nó.
struct Sample {
    tabs: Vec<TabItem>,
    active: SharedString,
    next: usize,
}

impl Sample {
    fn new(names: &[SharedString], count: usize) -> Self {
        let mut sample = Self {
            tabs: Vec::new(),
            active: FIXED.into(),
            next: 0,
        };
        for _ in 0..count {
            sample.add(names);
        }
        sample.active = sample
            .tabs
            .first()
            .map_or(FIXED.into(), |tab| tab.id.clone());
        sample
    }

    fn add(&mut self, names: &[SharedString]) {
        let name = names.get(self.next % names.len().max(1));
        let label = format!("{} {}", name.map_or("", |name| name), self.next + 1);
        let id: SharedString = format!("tab-{}", self.next).into();
        self.next += 1;
        self.active = id.clone();
        self.tabs.push(TabItem {
            id,
            label: label.into(),
        });
    }

    /// Đóng tab đang chọn thì chọn tab thế chỗ nó.
    fn close(&mut self, id: &SharedString) {
        let Some(index) = self.tabs.iter().position(|tab| tab.id == *id) else {
            return;
        };
        self.tabs.remove(index);
        if self.active == *id {
            let next = self.tabs.get(index).or(self.tabs.last());
            self.active = next.map_or(FIXED.into(), |tab| tab.id.clone());
        }
    }

    fn reorder(&mut self, from: usize, to: usize) {
        if from < self.tabs.len() && to < self.tabs.len() {
            let tab = self.tabs.remove(from);
            self.tabs.insert(to, tab);
        }
    }
}

pub struct TabsSection {
    data: Value,
    /// Có tab cố định, ít tab không tab cố định, một tab.
    samples: [Sample; 3],
}

impl TabsSection {
    pub fn new(data: Value) -> Self {
        let names = list(&data, "names");
        let samples = [30, 3, 1].map(|count| Sample::new(&names, count));
        Self { data, samples }
    }

    fn change(&mut self, sample: usize, cx: &mut Context<Self>, run: impl FnOnce(&mut Sample)) {
        run(&mut self.samples[sample]);
        cx.notify();
    }

    fn frame(&self, index: usize, fixed: bool, cx: &mut Context<Self>) -> TabFrame {
        let sample = &self.samples[index];
        let names = list(&self.data, "names");
        let view = cx.entity();
        let (select, add, close, reorder) = (view.clone(), view.clone(), view.clone(), view);
        let content = format!("{}: {}", text(&self.data, "content"), sample.active);
        let frame = TabFrame::new(
            ("tabs", index),
            sample.tabs.clone(),
            sample.active.clone(),
            self.labels(),
        )
        .content(
            div()
                .p(px(rem(cx.global::<AppTheme>().size, 1.0)))
                .child(content),
        )
        .on_select(move |id, _, cx| {
            select.update(cx, |this, cx| {
                this.change(index, cx, |sample| sample.active = id.clone())
            });
        })
        .on_add(move |_, cx| {
            add.update(cx, |this, cx| {
                this.change(index, cx, |sample| sample.add(&names))
            });
        })
        .on_close(move |id, _, cx| {
            close.update(cx, |this, cx| {
                this.change(index, cx, |sample| sample.close(id))
            });
        })
        .on_move(move |from, to, _, cx| {
            reorder.update(cx, |this, cx| {
                this.change(index, cx, |sample| sample.reorder(from, to))
            });
        });
        if !fixed {
            return frame;
        }
        frame.leading(self.fixed_tab(index, cx))
    }

    fn fixed_tab(&self, index: usize, cx: &mut Context<Self>) -> FixedTab {
        let view = cx.entity();
        FixedTab::new("fixed-tab", text(&self.data, "fixed"))
            .selected(self.samples[index].active.as_ref() == FIXED)
            .on_click(move |_, _, cx| {
                view.update(cx, |this, cx| {
                    this.change(index, cx, |sample| sample.active = FIXED.into())
                });
            })
    }

    fn labels(&self) -> TabLabels {
        TabLabels {
            add: text(&self.data, "add"),
            close: text(&self.data, "close"),
            scroll_left: text(&self.data, "scrollLeft"),
            scroll_right: text(&self.data, "scrollRight"),
            drag: text(&self.data, "drag"),
        }
    }
}

impl Render for TabsSection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let boxed = |frame: TabFrame| -> Div { div().h(px(rem(theme.size, 8.0))).child(frame) };
        let [fixed, plain, single] =
            [(0, true), (1, false), (2, false)].map(|(index, fixed)| self.frame(index, fixed, cx));
        div()
            .child(block("TabFrame, FixedTab, 30 tab", &theme).child(boxed(fixed)))
            .child(block("TabFrame, 3 tab", &theme).child(boxed(plain)))
            .child(block("TabFrame, 1 tab", &theme).child(narrow(&theme).child(boxed(single))))
    }
}
