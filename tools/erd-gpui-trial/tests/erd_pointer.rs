//! U13: kéo nền để di chuyển canvas, giữ nguyên kéo bảng và các thao tác click.
//! U17: con trỏ bàn tay ngón trỏ trên nền và bảng.

use erd_gpui_trial::erd::Point;
use erd_gpui_trial::erd::pointer::{CLICK_SLOP, IDLE_MODE, Press, hand_cursor, is_click, press};
use gpui_kit::CursorStyle;
use jellyflow_gpui_kit::jellyflow::{
    CanvasEngine, CanvasInput, CanvasPart, CanvasPoint, CanvasSize, Edge, EdgeAnchor, EdgeId,
    EdgeRoute, Graph, GraphSource, GraphStore, HandlePosition, InputContext, ModifiersState, Node,
    NodeId, PointerButton, PointerSample, PortId, ToolMode, ViewDelta, ViewEdgeId, ViewPoint,
    ViewSize, WheelSample, WheelSource,
};

const SIZE: ViewSize = ViewSize::new(900.0, 640.0);

// Bảng `a` chiếm x 100..200, bảng `b` x 500..600, cùng y 100..160; đường nối nằm ngang ở y 130.
const ON_A: (f32, f32) = (150.0, 120.0);
const ON_EDGE: (f32, f32) = (350.0, 130.0);
const ON_BACKGROUND: (f32, f32) = (300.0, 400.0);

struct Canvas {
    engine: CanvasEngine,
    store: GraphStore,
    a: NodeId,
    b: NodeId,
    edge: EdgeId,
}

impl Canvas {
    /// Hai bảng một đường nối, đã vẽ một khung hình, đang nghỉ ở `IDLE_MODE`.
    fn new() -> Self {
        let mut graph = Graph::new();
        let card = |x| {
            Node::new("table", CanvasPoint::new(x, 100.0), ())
                .with_fixed_size(CanvasSize::new(100.0, 60.0))
        };
        let a = graph.add_node(card(100.0));
        let b = graph.add_node(card(500.0));
        let mut link = Edge::between_nodes(a, b);
        let anchor = |side| EdgeAnchor::NodeSide { side, ratio: 0.5 };
        link.source_anchor = anchor(HandlePosition::Right);
        link.target_anchor = anchor(HandlePosition::Left);
        link.route = EdgeRoute::smooth_step();
        let edge = graph.add_edge(link);
        let store = GraphStore::new(graph);
        let mut engine = CanvasEngine::default();
        engine.sync(&store);
        engine.set_tool_mode(IDLE_MODE);
        let mount = engine.begin_frame(&store, SIZE);
        engine.finish_frame(&store, mount, []);
        Self {
            engine,
            store,
            a,
            b,
            edge,
        }
    }

    fn send(&mut self, input: CanvasInput) {
        self.engine
            .dispatch(&mut self.store, input, InputContext::default());
    }

    /// Một cử chỉ như `Screen`: đổi mode ngay trước khi nhấn, về `IDLE_MODE` sau khi thả.
    fn drag(
        &mut self,
        part: CanvasPart,
        modifiers: ModifiersState,
        from: (f32, f32),
        by: (f32, f32),
    ) {
        self.engine
            .set_tool_mode(press(Some(part), modifiers.shift).mode);
        let at = |step: f32| {
            PointerSample::new(
                ViewPoint::new(from.0 + by.0 * step, from.1 + by.1 * step),
                PointerButton::Left,
                modifiers,
                SIZE,
                1.0 + f64::from(step),
                1,
            )
        };
        self.send(CanvasInput::PointerDown(at(0.0)));
        if by != (0.0, 0.0) {
            self.send(CanvasInput::PointerMove(at(0.5)));
            self.send(CanvasInput::PointerMove(at(1.0)));
        }
        self.send(CanvasInput::PointerUp(at(1.0)));
        self.engine.set_tool_mode(IDLE_MODE);
    }

    fn click(&mut self, part: CanvasPart, at: (f32, f32)) {
        self.drag(part, ModifiersState::default(), at, (0.0, 0.0));
    }

    fn positions(&self) -> [CanvasPoint; 2] {
        [self.a, self.b].map(|id| self.store.node(id).expect("bảng").pos)
    }

    fn selected(&self) -> (Vec<NodeId>, Vec<EdgeId>) {
        let selection = self.engine.view().selection();
        (
            selection.nodes.iter().copied().collect(),
            selection.edges.iter().copied().collect(),
        )
    }

    fn pan(&self) -> (f32, f32) {
        let pan = self.engine.viewport().pan;
        (pan.x, pan.y)
    }
}

fn pressed(mode: ToolMode, background: bool) -> Press {
    Press { mode, background }
}

// U13 bước 1: press

#[test]
fn u13_b1_idle_mode_is_hand_and_click_slop_is_5() {
    assert_eq!(IDLE_MODE, ToolMode::Hand);
    assert_eq!(CLICK_SLOP, 5.0);
}

#[test]
fn u13_b1_press_on_background_pans_and_shift_does_nothing() {
    let part = Some(CanvasPart::Canvas);
    assert_eq!(press(part, false), pressed(ToolMode::Hand, true));
    assert_eq!(press(part, true), pressed(ToolMode::Custom, true));
}

#[test]
fn u13_b1_press_on_minimap_or_unpainted_frame_is_hand() {
    for part in [Some(CanvasPart::MiniMap), None] {
        for shift in [false, true] {
            assert_eq!(
                press(part, shift),
                pressed(ToolMode::Hand, false),
                "{part:?} shift {shift}"
            );
        }
    }
}

#[test]
fn u13_b1_press_on_table_port_edge_or_label_is_select() {
    let node = NodeId::from_u64(1);
    let edge = EdgeId::from_u64(2);
    for part in [
        CanvasPart::Node(node),
        CanvasPart::Port {
            node,
            port: PortId::from_u64(3),
        },
        CanvasPart::Edge(ViewEdgeId::Authored(edge)),
        CanvasPart::EdgeLabel { edge, slot: 0 },
    ] {
        for shift in [false, true] {
            assert_eq!(
                press(Some(part), shift),
                pressed(ToolMode::Select, false),
                "{part:?} shift {shift}"
            );
        }
    }
}

// U13 bước 1: is_click

#[test]
fn u13_b1_is_click_within_5_pixels() {
    let at = |x, y| Point { x, y };
    for (down, up, want) in [
        ((10.0, 10.0), (10.0, 10.0), true),
        ((0.0, 0.0), (5.0, 0.0), true),
        ((0.0, 0.0), (0.0, 5.0), true),
        ((0.0, 0.0), (5.01, 0.0), false),
        ((0.0, 0.0), (0.0, 5.01), false),
        ((0.0, 0.0), (3.0, 4.0), true),
        ((0.0, 0.0), (4.0, 4.0), false),
        ((-10.0, -10.0), (-13.0, -14.0), true),
        ((-10.0, -10.0), (-14.0, -14.0), false),
        ((8.0, 8.0), (5.0, 4.0), true),
        ((8.0, 8.0), (4.0, 4.0), false),
        ((8.0, 8.0), (2.0, 8.0), false),
    ] {
        let (down, up) = (at(down.0, down.1), at(up.0, up.1));
        assert_eq!(is_click(down, up), want, "{down:?} -> {up:?}");
    }
}

// U13 bước 1: press + engine không cửa sổ

#[test]
fn u13_b1_dragging_background_pans_and_keeps_tables_and_selection() {
    for by in [(100.0, 0.0), (-100.0, -60.0)] {
        let mut canvas = Canvas::new();
        canvas.click(CanvasPart::Node(canvas.a), ON_A);
        let positions = canvas.positions();
        let selected = canvas.selected();

        canvas.drag(
            CanvasPart::Canvas,
            ModifiersState::default(),
            ON_BACKGROUND,
            by,
        );

        let (x, y) = canvas.pan();
        assert!(
            (x - by.0).abs() <= 5.0 && (y - by.1).abs() <= 5.0,
            "kéo {by:?}, khung nhìn dời ({x}, {y})"
        );
        assert_eq!(canvas.positions(), positions, "kéo {by:?}");
        assert_eq!(canvas.selected(), selected, "kéo {by:?}");
    }
}

#[test]
fn u13_b1_shift_dragging_background_changes_nothing() {
    let mut canvas = Canvas::new();
    canvas.click(CanvasPart::Node(canvas.a), ON_A);
    let positions = canvas.positions();
    let selected = canvas.selected();

    // Khung kéo phủ cả hai bảng: nếu còn quét chọn thì `b` sẽ được chọn.
    canvas.drag(
        CanvasPart::Canvas,
        ModifiersState::SHIFT,
        (50.0, 50.0),
        (600.0, 200.0),
    );

    assert_eq!(canvas.pan(), (0.0, 0.0));
    assert_eq!(canvas.positions(), positions);
    assert_eq!(canvas.selected(), selected);
}

// RG-U13-01

#[test]
fn rg_u13_01_dragging_a_table_moves_only_that_table() {
    let mut canvas = Canvas::new();
    let [a, b] = canvas.positions();

    canvas.drag(
        CanvasPart::Node(canvas.a),
        ModifiersState::default(),
        ON_A,
        (80.0, 200.0),
    );

    let [moved, other] = canvas.positions();
    assert!(
        (moved.x - a.x - 80.0).abs() <= 5.0 && (moved.y - a.y - 200.0).abs() <= 5.0,
        "bảng dời tới {moved:?}"
    );
    assert_eq!(other, b);
    assert_eq!(canvas.pan(), (0.0, 0.0));
}

#[test]
fn rg_u13_01_clicking_a_table_or_an_edge_selects_it() {
    let mut canvas = Canvas::new();
    let positions = canvas.positions();

    canvas.click(CanvasPart::Node(canvas.a), ON_A);
    assert_eq!(canvas.selected(), (vec![canvas.a], vec![]));

    let edge = canvas.edge;
    canvas.click(CanvasPart::Edge(ViewEdgeId::Authored(edge)), ON_EDGE);
    assert_eq!(canvas.selected(), (vec![], vec![edge]));

    assert_eq!(canvas.positions(), positions);
    assert_eq!(canvas.pan(), (0.0, 0.0));
}

// U13 "Hành vi cũ phải giữ": mode nghỉ đổi từ `Select` sang `Hand`, lăn chuột và chuột giữa như cũ.

#[test]
fn u13_wheel_at_idle_mode_behaves_as_in_select() {
    let wheel = |mode| {
        let mut canvas = Canvas::new();
        canvas.engine.set_tool_mode(mode);
        for modifiers in [ModifiersState::default(), ModifiersState::CONTROL] {
            canvas.send(CanvasInput::Wheel(
                WheelSample::new(
                    ViewPoint::new(ON_BACKGROUND.0, ON_BACKGROUND.1),
                    ViewDelta::new(0.0, 120.0),
                    modifiers,
                    SIZE,
                )
                .with_source(WheelSource::MouseWheel),
            ));
        }
        // Zoom của con lăn được làm mượt qua các nhịp `Tick`.
        for _ in 0..60 {
            canvas.send(CanvasInput::Tick {
                dt_secs: 1.0 / 60.0,
            });
        }
        let viewport = canvas.engine.viewport();
        (canvas.pan(), viewport.zoom, canvas.positions())
    };

    let idle = wheel(IDLE_MODE);

    assert_eq!(idle, wheel(ToolMode::Select));
    assert_ne!(
        idle.1,
        Canvas::new().engine.viewport().zoom,
        "lăn không zoom"
    );
}

#[test]
fn u13_middle_drag_at_idle_mode_pans_as_in_select() {
    // Trên nền và trên bảng: chuột giữa luôn di chuyển canvas, `Screen` không đổi mode cho nó.
    for from in [ON_BACKGROUND, ON_A] {
        let drag = |mode| {
            let mut canvas = Canvas::new();
            canvas.engine.set_tool_mode(mode);
            let at = |step: f32| {
                PointerSample::new(
                    ViewPoint::new(from.0 + 100.0 * step, from.1 + 60.0 * step),
                    PointerButton::Middle,
                    ModifiersState::default(),
                    SIZE,
                    1.0 + f64::from(step),
                    1,
                )
            };
            canvas.send(CanvasInput::PointerDown(at(0.0)));
            canvas.send(CanvasInput::PointerMove(at(0.5)));
            canvas.send(CanvasInput::PointerMove(at(1.0)));
            canvas.send(CanvasInput::PointerUp(at(1.0)));
            (canvas.pan(), canvas.positions(), canvas.selected())
        };

        let idle = drag(IDLE_MODE);

        assert_eq!(idle, drag(ToolMode::Select), "từ {from:?}");
        assert!(
            idle.0.0 > 90.0 && idle.0.1 > 50.0,
            "từ {from:?}: {:?}",
            idle.0
        );
    }
}

// RG-U13-02

#[test]
fn rg_u13_02_minimap_never_deselects_and_background_click_still_does() {
    for shift in [false, true] {
        let minimap = press(Some(CanvasPart::MiniMap), shift);
        assert_eq!(minimap, pressed(ToolMode::Hand, false), "shift {shift}");
        assert!(press(Some(CanvasPart::Canvas), shift).background);
    }
}

// U17 bước 1: hand_cursor

fn hand_parts() -> [CanvasPart; 2] {
    [CanvasPart::Canvas, CanvasPart::Node(NodeId::from_u64(1))]
}

#[test]
fn u17_b1_open_and_closed_hand_on_background_or_table_become_pointing_hand() {
    for part in hand_parts() {
        for kit in [CursorStyle::OpenHand, CursorStyle::ClosedHand] {
            assert_eq!(
                hand_cursor(Some(part), kit),
                Some(CursorStyle::PointingHand),
                "{part:?} {kit:?}"
            );
        }
    }
}

#[test]
fn u17_b1_other_cursors_on_background_or_table_are_kept() {
    for part in hand_parts() {
        for kit in [
            CursorStyle::Arrow,
            CursorStyle::PointingHand,
            CursorStyle::Crosshair,
            CursorStyle::IBeam,
            CursorStyle::ResizeLeftRight,
            CursorStyle::DragLink,
        ] {
            assert_eq!(hand_cursor(Some(part), kit), None, "{part:?} {kit:?}");
        }
    }
}

// RG-U17-01

#[test]
fn rg_u17_01_port_edge_label_minimap_and_unknown_keep_the_kit_cursor() {
    let node = NodeId::from_u64(1);
    let edge = EdgeId::from_u64(2);
    for part in [
        Some(CanvasPart::Port {
            node,
            port: PortId::from_u64(3),
        }),
        Some(CanvasPart::Edge(ViewEdgeId::Authored(edge))),
        Some(CanvasPart::EdgeLabel { edge, slot: 0 }),
        Some(CanvasPart::MiniMap),
        Some(CanvasPart::Occluder),
        None,
    ] {
        for kit in [
            CursorStyle::Arrow,
            CursorStyle::OpenHand,
            CursorStyle::ClosedHand,
            CursorStyle::PointingHand,
            CursorStyle::Crosshair,
        ] {
            assert_eq!(hand_cursor(part, kit), None, "{part:?} {kit:?}");
        }
    }
}
