//! Cửa sổ ERD: thanh công cụ, danh sách đối tượng và sơ đồ.

use std::{
    cell::Cell,
    collections::{BTreeSet, HashMap},
    rc::Rc,
    sync::Arc,
    time::Instant,
};

use gpui_kit::assets::IconName as FullIcon;
use gpui_kit::component::{
    IconName, VirtualListScrollHandle, input::InputState, scroll::ScrollableElement as _,
    v_virtual_list,
};
use gpui_kit::prelude::*;
use gpui_kit::{
    AnyElement, App, Bounds, Context, Entity, Pixels, Size, Subscription, Task, Window, div, fill,
    point, px, relative, size,
};
use jellyflow::{
    CanvasEvent, CanvasPaintLayer, CanvasPoint, CanvasSize, EdgeAnchor, EdgeId, EdgeMarkerKind,
    EdgeRoute, EdgeStyleTarget, GraphStore, HandlePosition, NodeId, SceneSettings, ViewPoint,
    ViewSize, ViewportTransition, ZoomRange,
};
use jellyflow_gpui_kit::{
    BackgroundPattern, CanvasAppearance, CanvasBackground, CanvasTheme, EdgeStyle, FlowCanvas,
    FlowCanvasEvent, canvas_layer_painter, edge_label_renderer, edge_style_resolver, jellyflow,
    node_renderer,
};

use super::{
    Extent, Point, Rect,
    canvas::{MAX_ZOOM, MIN_ZOOM, minimap_size, shows_minor_grid, zoom_in, zoom_out},
    edge::edge_style,
    graph::{Graph, build_graph},
    layout::{LAYOUT_ENGINE, bounds, layout_graph, node_size, row_center},
    positions::Positions,
    search::{ListRow as SearchRow, SearchIndex},
    selection::{Focus, Selection, fit, focus_foreign_key, focus_table},
    table_node::{column_view, node_style, quantize_font, visible_rows},
};
use crate::{
    gc::ControlSize,
    gc::{
        buttons::{ButtonVariant, action_icon::ActionIcon, button::Button},
        display::list_row::ListRow,
        inputs::field_input::{FieldInput, on_committed_change},
        layouts::window::{title_bar::TitleBar, window_controls::WindowLabels},
    },
    schema::Schema,
    theme::{
        AppTheme, UiMode, UiSize, rem, set_app_theme,
        tokens::{font_sizes, palette, radii},
    },
};

pub mod measure;

const FIT_MARGIN: f32 = 0.05;
const GRID_MINOR: f32 = 20.0;
const GRID_MAJOR: f32 = 100.0;
const SIDEBAR_WIDTH: f32 = 0.18;
const MOVE_MS: u32 = 300;

type Store = GraphStore<usize, (), ()>;

struct Diagram {
    canvas: Entity<FlowCanvas<Store>>,
    store: Entity<Store>,
    nodes: Rc<Vec<NodeId>>,
    /// Canvas edge of each `Graph::edges` item.
    edges: Vec<EdgeId>,
    edge_index: Rc<HashMap<EdgeId, usize>>,
    _events: Subscription,
}

pub struct Screen {
    schema: Rc<Schema>,
    graph: Arc<Graph>,
    index: SearchIndex,
    rows: Rc<Vec<SearchRow>>,
    row_sizes: Rc<Vec<Size<Pixels>>>,
    list_scroll: VirtualListScrollHandle,
    query: Entity<InputState>,
    /// Shared with the canvas renderers.
    selection: Rc<Cell<Selection>>,
    diagram: Option<Diagram>,
    error: Option<String>,
    /// `--zoom`, applied once after the first fit.
    start_zoom: Option<f32>,
    /// `--positions`: replaces the layout and fixes the diagram size.
    positions: Option<Positions>,
    layout_task: Task<()>,
    layout_ms: f64,
    /// Taken when the first diagram is ready.
    measure: Option<measure::Measure>,
    _query_changes: Subscription,
}

impl Screen {
    pub fn new(
        schema: Schema,
        start_zoom: Option<f32>,
        positions: Option<Positions>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) -> Self {
        let query =
            cx.new(|cx| InputState::new(window, cx).placeholder("Search tables and foreign keys"));
        let query_changes = on_committed_change(&query, cx, |screen: &mut Self, value, cx| {
            screen.set_rows(screen.index.search(&value), cx);
        });
        let graph = Arc::new(build_graph(&schema));
        let index = SearchIndex::new(&schema);
        let rows = index.search("");
        let mut screen = Screen {
            schema: Rc::new(schema),
            graph,
            index,
            rows: Rc::default(),
            row_sizes: Rc::default(),
            list_scroll: VirtualListScrollHandle::new(),
            query,
            selection: Rc::default(),
            diagram: None,
            error: None,
            start_zoom,
            positions,
            layout_task: Task::ready(()),
            layout_ms: 0.0,
            measure: None,
            _query_changes: query_changes,
        };
        screen.set_rows(rows, cx);
        screen.relayout(window, cx);
        screen
    }

    pub fn set_measure(&mut self, measure: measure::Measure) {
        self.measure = Some(measure);
    }

    fn set_rows(&mut self, rows: Vec<SearchRow>, cx: &mut Context<Self>) {
        let height = px(rem(cx.global::<AppTheme>().size, 2.0));
        self.row_sizes = Rc::new(vec![size(px(0.0), height); rows.len()]);
        self.rows = Rc::new(rows);
        cx.notify();
    }

    fn relayout(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        self.diagram = None;
        self.error = None;
        let graph = self.graph.clone();
        let ui_size = cx.global::<AppTheme>().size;
        let given = self.positions.as_ref().map(|given| given.rects.clone());
        let layout = cx.background_executor().spawn(async move {
            let started = Instant::now();
            let rects = given.map_or_else(|| layout_graph(&graph, ui_size, LAYOUT_ENGINE), Ok);
            (rects, started.elapsed())
        });
        self.layout_task = cx.spawn_in(window, async move |screen, cx| {
            let (result, elapsed) = layout.await;
            screen
                .update_in(cx, |screen, window, cx| {
                    screen.layout_ms = elapsed.as_secs_f64() * 1000.0;
                    match result {
                        Ok(rects) => screen.build_diagram(&rects, ui_size, window, cx),
                        Err(error) if screen.measure.is_some() => measure::fail(&error),
                        Err(error) => screen.error = Some(error),
                    }
                    cx.notify();
                })
                .ok();
        });
        cx.notify();
    }

    fn build_diagram(
        &mut self,
        rects: &[Rect],
        ui_size: UiSize,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let (source, nodes, edges) = canvas_graph(&self.graph, rects, ui_size);
        let store = cx.new(|_| GraphStore::new(source));
        let nodes = Rc::new(nodes);
        let node_index: HashMap<NodeId, usize> =
            nodes.iter().enumerate().map(|(i, &id)| (id, i)).collect();
        let edge_index: Rc<HashMap<EdgeId, usize>> =
            Rc::new(edges.iter().enumerate().map(|(i, &id)| (id, i)).collect());
        let renderer = self.node_renderer(node_index, ui_size);
        let labels = self.label_renderer(edge_index.clone(), ui_size);
        let styles = self.style_resolver(edge_index.clone());
        let appearance = appearance(cx.global::<AppTheme>().mode);
        let minimap = minimap_size(ui_size);
        let mut scene = SceneSettings::default();
        scene.minimap.size = ViewSize::new(minimap.width, minimap.height);
        let canvas = cx.new(|cx| {
            FlowCanvas::new("erd", store.clone(), renderer, cx)
                .with_appearance(appearance)
                .with_scene_settings(scene)
                .with_zoom_range(ZoomRange::new(MIN_ZOOM, MAX_ZOOM))
                .with_edge_label_renderer(labels)
                .with_edge_style_resolver(styles)
                .with_layer_painter(grid_painter())
        });
        let events = cx.subscribe_in(&canvas, window, Self::on_canvas_event);
        self.diagram = Some(Diagram {
            canvas,
            store,
            nodes,
            edges,
            edge_index,
            _events: events,
        });
        self.after_first_paint(window, cx);
    }

    /// The canvas has no size until it was painted once.
    fn after_first_paint(&mut self, window: &mut Window, cx: &mut Context<Self>) {
        cx.on_next_frame(window, |screen, window, cx| {
            let Some(diagram) = &screen.diagram else {
                return;
            };
            if diagram.canvas.read(cx).viewport_size().width <= 0.0 {
                cx.notify();
                screen.after_first_paint(window, cx);
                return;
            }
            // A smaller diagram than the React one would measure less work.
            if let Some(given) = &screen.positions {
                let corner = diagram.canvas.read(cx).view_to_window(ViewPoint {
                    x: given.view_width,
                    y: given.view_height,
                });
                let available = window.viewport_size();
                if corner.x > available.width + px(0.5) || corner.y > available.height + px(0.5) {
                    measure::fail("--positions: the view does not fit in the window");
                }
            }
            screen.fit_all(None, window, cx);
            if let Some(zoom) = screen.start_zoom.take()
                && let Some(diagram) = &screen.diagram
            {
                diagram
                    .canvas
                    .update(cx, |canvas, cx| canvas.set_zoom(zoom, None, window, cx));
            }
            let selection = screen.selection.get();
            if selection != Selection::None {
                screen.select(selection, true, window, cx);
            }
            screen.start_measure(window, cx);
        });
    }

    fn node_renderer(
        &self,
        node_index: HashMap<NodeId, usize>,
        ui_size: UiSize,
    ) -> jellyflow_gpui_kit::NodeRenderer<Store> {
        let schema = self.schema.clone();
        let selection = self.selection.clone();
        node_renderer(move |_, ctx, window, cx: &mut App| {
            let table = node_index[&ctx.id()];
            let selected = selection.get() == Selection::Table(table);
            let palette = palette(cx.global::<AppTheme>().mode);
            let style = node_style(ctx.zoom, selected, &palette);
            let zoom = ctx.zoom;
            let scaled = move |value: f32| px(value * zoom);
            let text_px = move |font: f32| px(quantize_font(font * zoom));
            let extent = node_size(schema.tables[table].columns.len(), ui_size);
            let font = font_sizes(ui_size);
            let radius = scaled(radii(ui_size).md);
            ctx.set_corner_radius(radii(ui_size).md * zoom);
            let header = div()
                .flex()
                .items_center()
                .h(scaled(rem(ui_size, 2.0)))
                .px(scaled(rem(ui_size, 0.5)))
                .bg(style.header_bg)
                .border_b(px(1.0))
                .border_color(style.header_border)
                .text_size(text_px(font.sm))
                .font_weight(gpui_kit::FontWeight::SEMIBOLD)
                .child(
                    div()
                        .flex_1()
                        .min_w_0()
                        .truncate()
                        .child(schema.tables[table].name.clone()),
                );
            // Only the rows the window can show are built.
            let visible = (!style.compact).then(|| {
                visible_rows(
                    ctx.item.screen_top_left.y,
                    zoom,
                    f32::from(window.viewport_size().height),
                    schema.tables[table].columns.len(),
                    ui_size,
                )
            });
            let above = visible
                .as_ref()
                .map(|visible| div().h(scaled(rem(ui_size, 1.5) * visible.start as f32)));
            let rows = visible.map(|visible| {
                schema.tables[table].columns[visible].iter().map(|column| {
                    let view = column_view(column, &palette);
                    div()
                        .flex()
                        .items_center()
                        .gap(scaled(rem(ui_size, 0.375)))
                        .h(scaled(rem(ui_size, 1.5)))
                        .px(scaled(rem(ui_size, 0.5)))
                        .text_size(text_px(font.xs))
                        .child(
                            div()
                                .w(scaled(rem(ui_size, 1.5)))
                                .flex_none()
                                .text_size(text_px(font.micro))
                                .text_color(view.key_color)
                                .child(view.key),
                        )
                        .child(
                            div()
                                .flex_1()
                                .min_w_0()
                                .truncate()
                                .font_weight(gpui_kit::FontWeight(f32::from(view.name_weight)))
                                .child(view.name),
                        )
                        .child(
                            div()
                                .max_w(relative(0.4))
                                .truncate()
                                .text_color(view.type_color)
                                .child(column.data_type.clone()),
                        )
                })
            });
            div()
                .relative()
                .w(scaled(extent.width))
                .h(scaled(extent.height))
                .overflow_hidden()
                .rounded(radius)
                .bg(style.bg)
                .text_color(palette.ink)
                .child(header)
                .children(above)
                .children(rows.into_iter().flatten())
                // An overlay, so the border never pushes rows away from their edges.
                .child(
                    div()
                        .absolute()
                        .inset_0()
                        .rounded(radius)
                        .border(scaled(style.border_width))
                        .border_color(style.border),
                )
        })
    }

    fn label_renderer(
        &self,
        edge_index: Rc<HashMap<EdgeId, usize>>,
        ui_size: UiSize,
    ) -> jellyflow_gpui_kit::EdgeLabelRenderer<Store> {
        let graph = self.graph.clone();
        let selection = self.selection.clone();
        edge_label_renderer(move |_, ctx, _, cx: &mut App| {
            let palette = palette(cx.global::<AppTheme>().mode);
            let edge = &graph.edges[edge_index[&ctx.item.edge]];
            let style = edge_style(edge, selection.get(), &palette);
            let label = edge.label.clone().filter(|_| style.show_label);
            div().children(label.map(|label| {
                div()
                    .px(px(rem(ui_size, 0.375)))
                    .rounded(px(radii(ui_size).sm))
                    .bg(palette.surface)
                    .text_size(px(font_sizes(ui_size).xs))
                    .text_color(style.label_color)
                    .child(label)
            }))
        })
    }

    fn style_resolver(
        &self,
        edge_index: Rc<HashMap<EdgeId, usize>>,
    ) -> jellyflow_gpui_kit::EdgeStyleResolver<Store> {
        let graph = self.graph.clone();
        let selection = self.selection.clone();
        edge_style_resolver(move |_, target, cx: &App| {
            let mut paint = EdgeStyle::default();
            if let EdgeStyleTarget::Edge { item, .. } = target
                && let Some(index) = item
                    .view_edge
                    .authored_edge()
                    .and_then(|id| edge_index.get(&id))
            {
                let palette = palette(cx.global::<AppTheme>().mode);
                let style = edge_style(&graph.edges[*index], selection.get(), &palette);
                paint.color = Some(style.color);
                paint.width = Some(style.width);
            }
            paint
        })
    }

    fn on_canvas_event(
        &mut self,
        _: &Entity<FlowCanvas<Store>>,
        event: &FlowCanvasEvent,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let FlowCanvasEvent::Engine(CanvasEvent::SelectionChanged { selection, .. }) = event else {
            return;
        };
        let Some(diagram) = &self.diagram else {
            return;
        };
        let picked = if let Some(edge) = selection
            .edges
            .iter()
            .find_map(|id| diagram.edge_index.get(id))
        {
            Selection::ForeignKey(self.graph.edges[*edge].foreign_key)
        } else if let Some(table) = selection
            .nodes
            .iter()
            .find_map(|id| diagram.nodes.iter().position(|node| node == id))
        {
            Selection::Table(table)
        } else {
            Selection::None
        };
        if picked != self.selection.get() {
            self.select(picked, false, window, cx);
        }
    }

    /// `reveal` also brings the object into view.
    fn select(
        &mut self,
        selection: Selection,
        reveal: bool,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        self.selection.set(selection);
        cx.notify();
        let Some(diagram) = &self.diagram else {
            return;
        };
        let mut picked = jellyflow::Selection::default();
        match selection {
            Selection::None => {}
            Selection::Table(table) => picked.nodes = BTreeSet::from([diagram.nodes[table]]),
            Selection::ForeignKey(key) => {
                picked.edges = (self.graph.edges.iter().zip(&diagram.edges))
                    .filter(|(edge, _)| edge.foreign_key == key)
                    .map(|(_, &id)| id)
                    .collect();
            }
        }
        diagram.canvas.update(cx, |canvas, cx| {
            canvas.set_selection(picked, cx);
            cx.notify();
        });
        if !reveal {
            return;
        }
        let canvas = diagram.canvas.read(cx);
        let zoom = canvas.viewport().zoom;
        let viewport = canvas.viewport_size();
        let viewport = Extent {
            width: viewport.width,
            height: viewport.height,
        };
        let focus = match selection {
            Selection::None => None,
            Selection::Table(table) => Some(focus_table(self.node_rect(table, cx), zoom)),
            Selection::ForeignKey(key) => self
                .graph
                .edges
                .iter()
                .find(|edge| edge.foreign_key == key)
                .map(|edge| {
                    focus_foreign_key(
                        self.node_rect(edge.source, cx),
                        self.node_rect(edge.target, cx),
                        viewport,
                        zoom,
                    )
                }),
        };
        if let Some(focus) = focus {
            let reduced = cx.global::<AppTheme>().reduced_motion || cx.reduce_motion();
            let transition = (!reduced).then(|| ViewportTransition::millis(MOVE_MS));
            self.move_to(focus, transition, window, cx);
        }
    }

    /// Current place of a table, including drags.
    fn node_rect(&self, table: usize, cx: &App) -> Rect {
        let ui_size = cx.global::<AppTheme>().size;
        let extent = node_size(self.graph.column_counts[table], ui_size);
        let origin = self
            .diagram
            .as_ref()
            .and_then(|d| {
                d.store
                    .read(cx)
                    .graph()
                    .nodes
                    .get(&d.nodes[table])
                    .map(|node| Point {
                        x: node.pos.x,
                        y: node.pos.y,
                    })
            })
            .unwrap_or(Point { x: 0.0, y: 0.0 });
        Rect {
            x: origin.x,
            y: origin.y,
            width: extent.width,
            height: extent.height,
        }
    }

    fn move_to(
        &self,
        focus: Focus,
        transition: Option<ViewportTransition>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(diagram) = &self.diagram else {
            return;
        };
        let center = CanvasPoint {
            x: focus.center.x,
            y: focus.center.y,
        };
        diagram.canvas.update(cx, |canvas, cx| {
            canvas.center_on(center, focus.zoom, transition, window, cx);
        });
    }

    fn fit_all(
        &self,
        transition: Option<ViewportTransition>,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let Some(diagram) = &self.diagram else {
            return;
        };
        let rects: Vec<_> = (0..diagram.nodes.len())
            .map(|table| self.node_rect(table, cx))
            .collect();
        let Some(all) = bounds(&rects) else {
            return;
        };
        let viewport = diagram.canvas.read(cx).viewport_size();
        let viewport = Extent {
            width: viewport.width,
            height: viewport.height,
        };
        self.move_to(fit(all, viewport, FIT_MARGIN, 1.0), transition, window, cx);
    }

    fn step_zoom(&mut self, step: fn(f32) -> f32, window: &mut Window, cx: &mut Context<Self>) {
        let Some(diagram) = &self.diagram else {
            return;
        };
        diagram.canvas.update(cx, |canvas, cx| {
            let zoom = step(canvas.viewport().zoom);
            canvas.set_zoom(zoom, None, window, cx);
        });
    }

    fn set_theme(
        &mut self,
        mode: UiMode,
        ui_size: UiSize,
        window: &mut Window,
        cx: &mut Context<Self>,
    ) {
        let mut theme = *cx.global::<AppTheme>();
        let resized = theme.size != ui_size;
        theme.mode = mode;
        theme.size = ui_size;
        set_app_theme(theme, cx);
        if resized {
            self.set_rows(self.rows.to_vec(), cx);
            self.relayout(window, cx);
        } else if let Some(diagram) = &self.diagram {
            diagram.canvas.update(cx, |canvas, cx| {
                canvas.set_appearance(appearance(mode), cx);
            });
        }
        window.refresh();
    }

    fn toolbar(&self, theme: AppTheme, cx: &mut Context<Self>) -> impl IntoElement {
        let AppTheme { mode, size, .. } = theme;
        let p = palette(mode);
        let (icon, label, other) = match mode {
            UiMode::Light => (IconName::Moon, "Dark theme", UiMode::Dark),
            UiMode::Dark => (IconName::Sun, "Light theme", UiMode::Light),
        };
        let sizes = [
            ("Small", UiSize::Small),
            ("Medium", UiSize::Medium),
            ("Large", UiSize::Large),
        ]
        .map(|(name, value)| {
            let variant = if value == size {
                ButtonVariant::Filled
            } else {
                ButtonVariant::Quiet
            };
            Button::new(name, name, variant)
                .size(ControlSize::Sm)
                .on_click(cx.listener(move |screen, _, window, cx| {
                    screen.set_theme(mode, value, window, cx)
                }))
        });
        div()
            .flex()
            .items_center()
            .justify_end()
            .gap(px(rem(size, 0.5)))
            .p(px(rem(size, 0.5)))
            .bg(p.chrome)
            .border_b_1()
            .border_color(p.hairline)
            .children(sizes)
            .child(
                ActionIcon::new("theme", icon, label, ButtonVariant::Quiet).on_click(cx.listener(
                    move |screen, _, window, cx| screen.set_theme(other, size, window, cx),
                )),
            )
    }

    fn sidebar(&self, theme: AppTheme, cx: &mut Context<Self>) -> impl IntoElement {
        let size = theme.size;
        let p = palette(theme.mode);
        let list = v_virtual_list(
            cx.entity().clone(),
            "objects",
            self.row_sizes.clone(),
            |screen, range, _, cx| {
                range
                    .map(|index| screen.list_row(screen.rows[index], cx))
                    .collect::<Vec<_>>()
            },
        )
        .track_scroll(&self.list_scroll);
        div()
            .flex()
            .flex_col()
            .flex_none()
            .w(relative(SIDEBAR_WIDTH))
            .h_full()
            .gap(px(rem(size, 0.5)))
            .pt(px(rem(size, 0.75)))
            .bg(p.chrome)
            .border_r_1()
            .border_color(p.hairline)
            .child(
                div().px(px(rem(size, 0.75))).child(
                    FieldInput::new(&self.query, IconName::Search)
                        .pill()
                        .cleanable("Clear"),
                ),
            )
            .child(
                div()
                    .relative()
                    .flex_1()
                    .min_h_0()
                    .child(list)
                    .vertical_scrollbar(&self.list_scroll),
            )
    }

    fn list_row(&self, row: SearchRow, cx: &mut Context<Self>) -> AnyElement {
        let theme = *cx.global::<AppTheme>();
        let group = |label: &str, count: usize| {
            div()
                .flex()
                .items_center()
                .h(px(rem(theme.size, 2.0)))
                .px(px(rem(theme.size, 0.75)))
                .text_size(px(font_sizes(theme.size).xs))
                .font_weight(gpui_kit::FontWeight::SEMIBOLD)
                .text_color(palette(theme.mode).muted)
                .child(format!("{label} ({count})"))
                .into_any_element()
        };
        let (id, icon, name, selection): (_, FullIcon, _, _) = match row {
            SearchRow::TableGroup { count } => return group("Tables", count),
            SearchRow::ForeignKeyGroup { count } => return group("Foreign keys", count),
            SearchRow::Table(i) => (
                ("table", i),
                FullIcon::Table2,
                self.schema.tables[i].name.clone(),
                Selection::Table(i),
            ),
            SearchRow::ForeignKey(i) => (
                ("foreign-key", i),
                FullIcon::Spline,
                self.schema.foreign_keys[i].name.clone(),
                Selection::ForeignKey(i),
            ),
        };
        ListRow::new(id, icon, name)
            .selected(self.selection.get() == selection)
            .on_click(
                cx.listener(move |screen, _, window, cx| {
                    screen.select(selection, true, window, cx)
                }),
            )
            .into_any_element()
    }

    fn zoom_buttons(&self, size: UiSize, cx: &mut Context<Self>) -> impl IntoElement {
        div()
            .absolute()
            .left(px(rem(size, 0.75)))
            .bottom(px(rem(size, 0.75)))
            .flex()
            .flex_col()
            .gap(px(rem(size, 0.25)))
            .occlude()
            .child(
                ActionIcon::new("zoom-in", FullIcon::ZoomIn, "Zoom in", ButtonVariant::Quiet)
                    .on_click(
                        cx.listener(|screen, _, window, cx| screen.step_zoom(zoom_in, window, cx)),
                    ),
            )
            .child(
                ActionIcon::new(
                    "zoom-out",
                    FullIcon::ZoomOut,
                    "Zoom out",
                    ButtonVariant::Quiet,
                )
                .on_click(
                    cx.listener(|screen, _, window, cx| screen.step_zoom(zoom_out, window, cx)),
                ),
            )
            .child(
                ActionIcon::new("fit", IconName::Maximize, "Fit view", ButtonVariant::Quiet)
                    .on_click(
                        cx.listener(|screen, _, window, cx| screen.fit_all(None, window, cx)),
                    ),
            )
    }
}

impl Render for Screen {
    fn render(&mut self, _: &mut Window, cx: &mut Context<Self>) -> impl IntoElement {
        let theme = *cx.global::<AppTheme>();
        let p = palette(theme.mode);
        let content = match (&self.diagram, &self.error) {
            (Some(diagram), _) => div().size_full().child(diagram.canvas.clone()),
            (None, error) => div()
                .size_full()
                .flex()
                .items_center()
                .justify_center()
                .text_color(p.muted)
                .child(match error {
                    Some(error) => format!("Cannot lay out the diagram: {error}"),
                    None => "Laying out the diagram...".to_string(),
                }),
        };
        let frame = div()
            .relative()
            .child(content)
            .child(self.zoom_buttons(theme.size, cx));
        let frame = match &self.positions {
            Some(given) => frame
                .flex_none()
                .w(px(given.view_width))
                .h(px(given.view_height)),
            None => frame.flex_1().min_w_0().h_full(),
        };
        div()
            .flex()
            .flex_col()
            .size_full()
            .bg(p.page)
            .text_color(p.ink)
            .text_size(px(font_sizes(theme.size).sm))
            .child(TitleBar::new(WindowLabels {
                minimize: "Minimize".into(),
                maximize: "Maximize".into(),
                restore: "Restore".into(),
                close: "Close".into(),
            }))
            .child(self.toolbar(theme, cx))
            .child(
                div()
                    .flex()
                    .flex_1()
                    .min_h_0()
                    .child(self.sidebar(theme, cx))
                    .child(frame),
            )
    }
}

/// Canvas document, the node of each table and the edge of each `Graph::edges` item.
fn canvas_graph(
    graph: &Graph,
    rects: &[Rect],
    ui_size: UiSize,
) -> (jellyflow::Graph<usize, (), ()>, Vec<NodeId>, Vec<EdgeId>) {
    let mut source = jellyflow::Graph::new();
    let nodes: Vec<_> = rects
        .iter()
        .enumerate()
        .map(|(table, rect)| {
            let pos = CanvasPoint {
                x: rect.x,
                y: rect.y,
            };
            let mut node = jellyflow::Node::new("table", pos, table)
                .with_fixed_size(CanvasSize::new(rect.width, rect.height));
            node.deletable = Some(false);
            node.resizable = Some(false);
            source.add_node(node)
        })
        .collect();
    let edges = graph
        .edges
        .iter()
        .map(|edge| {
            let mut link = jellyflow::Edge::between_nodes(nodes[edge.source], nodes[edge.target]);
            let anchor = |side, table: usize, column| EdgeAnchor::NodeSide {
                side,
                ratio: row_center(column, ui_size) / rects[table].height,
            };
            link.source_anchor = anchor(HandlePosition::Right, edge.source, edge.source_column);
            link.target_anchor = anchor(HandlePosition::Left, edge.target, edge.target_column);
            link.route = EdgeRoute::smooth_step();
            link.target_marker = EdgeMarkerKind::ArrowClosed;
            link.label = edge.label.clone();
            link.deletable = Some(false);
            source.add_edge(link)
        })
        .collect();
    (source, nodes, edges)
}

fn appearance(mode: UiMode) -> CanvasAppearance {
    let p = palette(mode);
    let mut theme = match mode {
        UiMode::Light => CanvasTheme::light(),
        UiMode::Dark => CanvasTheme::dark(),
    };
    theme.surface.background = p.page;
    theme.edges.structural = p.line;
    theme.edges.reference = p.line;
    theme.edges.flow = p.line;
    theme.edges.selected = p.accent;
    let mut appearance = CanvasAppearance::default()
        .with_theme(theme)
        // The two grids are painted by `grid_painter`: the built-in one respaces on zoom.
        .with_background(CanvasBackground::new(BackgroundPattern::None))
        .with_default_edge_labels(false);
    appearance.ui_scale = Some(1.0);
    appearance.lock_simplified_lod_size = true;
    appearance
}

fn grid_painter() -> jellyflow_gpui_kit::CanvasLayerPainter<Store> {
    canvas_layer_painter(|_, ctx, window, cx: &mut App| {
        if ctx.layer != CanvasPaintLayer::BehindBackdrop {
            return;
        }
        let Some(visible) = ctx.visible_canvas else {
            return;
        };
        let p = palette(cx.global::<AppTheme>().mode);
        let mut lines = |step: f32, color| {
            let first = (visible.origin.x / step).floor() * step;
            let count = (visible.size.width / step).ceil() as usize + 1;
            for i in 0..=count {
                let at = CanvasPoint {
                    x: first + i as f32 * step,
                    y: visible.origin.y,
                };
                if let Some(at) = ctx.canvas_to_window(at) {
                    let line = Bounds::new(
                        point(at.x, ctx.bounds.origin.y),
                        size(px(1.0), ctx.bounds.size.height),
                    );
                    window.paint_quad(fill(line, color));
                }
            }
            let first = (visible.origin.y / step).floor() * step;
            let count = (visible.size.height / step).ceil() as usize + 1;
            for i in 0..=count {
                let at = CanvasPoint {
                    x: visible.origin.x,
                    y: first + i as f32 * step,
                };
                if let Some(at) = ctx.canvas_to_window(at) {
                    let line = Bounds::new(
                        point(ctx.bounds.origin.x, at.y),
                        size(ctx.bounds.size.width, px(1.0)),
                    );
                    window.paint_quad(fill(line, color));
                }
            }
        };
        if shows_minor_grid(ctx.viewport.zoom) {
            lines(GRID_MINOR, p.grid);
        }
        lines(GRID_MAJOR, p.grid_major);
    })
}
