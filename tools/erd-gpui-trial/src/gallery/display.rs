use gpui_kit::{Context, IntoElement, ParentElement, Render, Rgba, Window, div};
use serde_json::Value;

use super::{block, narrow, row, text};
use crate::gc::display::empty_state::EmptyState;
use crate::gc::display::profile_card::ProfileCard;
use crate::gc::display::status_dot::StatusDot;
use crate::gc::display::update_progress::{UpdateProgress, progress_view};
use crate::gc::display::warning_icon::WarningIcon;
use crate::theme::AppTheme;

pub struct DisplaySection {
    data: Value,
}

impl DisplaySection {
    pub fn new(data: Value) -> Self {
        Self { data }
    }

    fn profiles(&self) -> impl Iterator<Item = ProfileCard> {
        let profiles = self.data["profiles"].as_array().into_iter().flatten();
        profiles.enumerate().map(|(index, profile)| {
            let color = Rgba::try_from(text(profile, "color").as_ref()).unwrap_or_default();
            let state = text(profile, "state");
            ProfileCard::new(("profile", index), text(profile, "name"), color.into())
                .details(text(profile, "provider"), text(profile, "auth"))
                .connected(state == "connected")
                .connecting(state == "connecting")
                .on_double_click(|_, _, _| {})
        })
    }
}

impl Render for DisplaySection {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let warning = text(&self.data, "warning");
        let icons = row(&theme)
            .child(StatusDot::new(true))
            .child(StatusDot::new(false))
            .child(WarningIcon::new("warning", warning.clone()))
            .child(WarningIcon::new("warning-large", warning).size(24.0));
        let progress = narrow(&theme)
            .child(UpdateProgress::new(
                "progress",
                progress_view(37, 100),
                text(&self.data, "downloading"),
            ))
            .child(UpdateProgress::new(
                "progress-unknown",
                progress_view(1, 0),
                text(&self.data, "unknown"),
            ));
        div()
            .child(
                block("EmptyState", &theme)
                    .child(EmptyState::new(text(&self.data, "empty")))
                    .child(EmptyState::new(text(&self.data, "error")).error()),
            )
            .child(block("StatusDot, WarningIcon", &theme).child(icons))
            .child(block("UpdateProgress", &theme).child(progress))
            .child(block("ProfileCard", &theme).child(narrow(&theme).children(self.profiles())))
    }
}
