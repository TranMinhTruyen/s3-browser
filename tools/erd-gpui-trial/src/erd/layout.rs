use jellyflow_gpui_kit::jellyflow;
use jellyflow_layout::{DagreOptions, LayoutAlgorithm, LayoutRequest, ShoalOptions};

use super::{
    Extent, Rect,
    arrange::{shelf, wrap_layers},
    graph::Graph,
};
use crate::theme::{UiSize, rem};

const NODE_WIDTH_REM: f32 = 16.0;
const HEADER_REM: f32 = 2.0;
const ROW_REM: f32 = 1.5;
const NODE_SEP: f32 = 40.0;
const RANK_SEP: f32 = 120.0;
pub(super) const TOLERANCE: f32 = 1.0;

#[derive(Debug, Clone, Copy, PartialEq, Eq)]
pub enum LayoutEngine {
    Shoal,
    Dagre,
}

pub const LAYOUT_ENGINE: LayoutEngine = LayoutEngine::Dagre;

pub fn node_size(columns: usize, size: UiSize) -> super::Extent {
    super::Extent {
        width: rem(size, NODE_WIDTH_REM),
        height: rem(size, HEADER_REM + ROW_REM * columns as f32),
    }
}

/// Y offset from the node top of a column row's center; `None` is the header.
pub fn row_center(column: Option<usize>, size: UiSize) -> f32 {
    let center = match column {
        Some(index) => HEADER_REM + ROW_REM * (index as f32 + 0.5),
        None => HEADER_REM * 0.625,
    };
    rem(size, center)
}

pub fn layout_graph(
    graph: &Graph,
    size: UiSize,
    engine: LayoutEngine,
) -> Result<Vec<Rect>, String> {
    let mut nodes: Vec<Rect> = graph
        .column_counts
        .iter()
        .map(|&columns| {
            let Extent { width, height } = node_size(columns, size);
            Rect {
                x: 0.0,
                y: 0.0,
                width,
                height,
            }
        })
        .collect();
    let mut blocks = Vec::new();
    let mut extents = Vec::new();
    let mut loose = Vec::new();
    for group in groups(graph) {
        if let [table] = group.tables[..] {
            loose.push(table);
        } else {
            extents.push(layout_group(&mut nodes, &group, engine)?);
            blocks.push(group.tables);
        }
    }
    if !loose.is_empty() {
        extents.push(layout_loose(&mut nodes, &loose));
        blocks.push(loose);
    }
    for (tables, origin) in blocks.iter().zip(shelf(&extents, RANK_SEP)) {
        for &table in tables {
            nodes[table].x += origin.x;
            nodes[table].y += origin.y;
        }
    }
    Ok(nodes)
}

/// Tables connected by foreign keys. Self references do not affect placement.
struct Group {
    tables: Vec<usize>,
    links: Vec<(usize, usize)>,
}

/// Ordered by the smallest table index of each group.
fn groups(graph: &Graph) -> Vec<Group> {
    let components = components(graph);
    let mut slots = vec![None; components.len()];
    let mut groups: Vec<Group> = Vec::new();
    for (table, &component) in components.iter().enumerate() {
        let slot = *slots[component].get_or_insert_with(|| {
            groups.push(Group {
                tables: Vec::new(),
                links: Vec::new(),
            });
            groups.len() - 1
        });
        groups[slot].tables.push(table);
    }
    for edge in graph.edges.iter().filter(|e| e.source != e.target) {
        if let Some(slot) = slots[components[edge.source]] {
            groups[slot].links.push((edge.source, edge.target));
        }
    }
    groups
}

/// Places one connected group with its bounds at (0, 0) and returns their size.
fn layout_group(nodes: &mut [Rect], group: &Group, engine: LayoutEngine) -> Result<Extent, String> {
    let source = layout_input(nodes, group);
    let result = jellyflow_layout::layout(&source, &LayoutRequest::new(algorithm(engine)))
        .map_err(|error| error.to_string())?;
    let positions = result.to_view_positions(&source);
    let mut placed = Vec::with_capacity(group.tables.len());
    for &table in &group.tables {
        let position = positions
            .get(&node_id(table))
            .ok_or("layout dropped a table")?;
        placed.push(Rect {
            x: position.x,
            y: position.y,
            ..nodes[table]
        });
    }
    wrap_layers(&mut placed, NODE_SEP, RANK_SEP);
    let all = bounds(&placed).ok_or("empty group")?;
    for (&table, node) in group.tables.iter().zip(placed) {
        nodes[table] = Rect {
            x: node.x - all.x,
            y: node.y - all.y,
            ..node
        };
    }
    Ok(Extent {
        width: all.width,
        height: all.height,
    })
}

/// Packs the tables without relations into one block at (0, 0) and returns its size.
fn layout_loose(nodes: &mut [Rect], tables: &[usize]) -> Extent {
    let sizes: Vec<Extent> = tables
        .iter()
        .map(|&table| Extent {
            width: nodes[table].width,
            height: nodes[table].height,
        })
        .collect();
    let mut block = Extent {
        width: 0.0,
        height: 0.0,
    };
    for (&table, point) in tables.iter().zip(shelf(&sizes, NODE_SEP)) {
        let node = &mut nodes[table];
        node.x = point.x;
        node.y = point.y;
        block.width = block.width.max(point.x + node.width);
        block.height = block.height.max(point.y + node.height);
    }
    block
}

type LayoutSource = jellyflow::Graph<(), (), ()>;

// Dagre orders by id: random ids would give a new layout on every run.
fn node_id(table: usize) -> jellyflow::NodeId {
    jellyflow::NodeId::from_u128(table as u128)
}

fn layout_input(nodes: &[Rect], group: &Group) -> LayoutSource {
    let mut source = LayoutSource::new();
    for &table in &group.tables {
        let origin = jellyflow::CanvasPoint { x: 0.0, y: 0.0 };
        let fixed = jellyflow::CanvasSize::new(nodes[table].width, nodes[table].height);
        let mut node = jellyflow::Node::new("table", origin, ()).with_fixed_size(fixed);
        node.id = node_id(table);
        source.add_node(node);
    }
    for (index, &(from, to)) in group.links.iter().enumerate() {
        let mut link = jellyflow::Edge::between_nodes(node_id(from), node_id(to));
        link.id = jellyflow::EdgeId::from_u128(index as u128);
        source.add_edge(link);
    }
    source
}

fn algorithm(engine: LayoutEngine) -> LayoutAlgorithm {
    match engine {
        LayoutEngine::Shoal => {
            let mut options = ShoalOptions::default();
            options.spacing.nodesep = NODE_SEP;
            options.spacing.ranksep = RANK_SEP;
            LayoutAlgorithm::Shoal(options)
        }
        LayoutEngine::Dagre => {
            let mut options = DagreOptions::default();
            options.spacing.nodesep = NODE_SEP;
            options.spacing.ranksep = RANK_SEP;
            LayoutAlgorithm::Dagre(options)
        }
    }
}

pub fn bounds(nodes: &[Rect]) -> Option<Rect> {
    let first = *nodes.first()?;
    Some(nodes.iter().fold(first, |all, node| {
        let x = all.x.min(node.x);
        let y = all.y.min(node.y);
        Rect {
            x,
            y,
            width: (all.x + all.width).max(node.x + node.width) - x,
            height: (all.y + all.height).max(node.y + node.height) - y,
        }
    }))
}

#[derive(Debug, Clone, Copy, PartialEq)]
pub enum LayoutIssue {
    Overlap { a: usize, b: usize },
    RowGap { a: usize, b: usize, gap: f32 },
    LayerGap { a: usize, b: usize, gap: f32 },
}

pub fn check_layout(graph: &Graph, nodes: &[Rect]) -> Vec<LayoutIssue> {
    let components = components(graph);
    let mut issues = Vec::new();
    for (a, first) in nodes.iter().enumerate() {
        for (b, second) in nodes.iter().enumerate().skip(a + 1) {
            let connected = components[a] == components[b];
            issues.extend(pair_issue((a, first), (b, second), connected));
        }
    }
    issues
}

fn pair_issue(
    (a, first): (usize, &Rect),
    (b, second): (usize, &Rect),
    connected: bool,
) -> Option<LayoutIssue> {
    // Negative when the two ranges overlap.
    let gap_x = (second.x - first.x - first.width).max(first.x - second.x - second.width);
    let gap_y = (second.y - first.y - first.height).max(first.y - second.y - second.height);
    if gap_x < -TOLERANCE && gap_y < -TOLERANCE {
        return Some(LayoutIssue::Overlap { a, b });
    }
    if !connected {
        return None;
    }
    if (first.x - second.x).abs() <= TOLERANCE {
        return (gap_y < NODE_SEP - TOLERANCE).then_some(LayoutIssue::RowGap { a, b, gap: gap_y });
    }
    (gap_x < RANK_SEP - TOLERANCE).then_some(LayoutIssue::LayerGap { a, b, gap: gap_x })
}

/// Component id of every table, following foreign keys in both directions.
fn components(graph: &Graph) -> Vec<usize> {
    let mut parents: Vec<usize> = (0..graph.column_counts.len()).collect();
    for edge in &graph.edges {
        let source = root(&mut parents, edge.source);
        let target = root(&mut parents, edge.target);
        parents[source] = target;
    }
    (0..parents.len())
        .map(|node| root(&mut parents, node))
        .collect()
}

fn root(parents: &mut [usize], mut node: usize) -> usize {
    while parents[node] != node {
        parents[node] = parents[parents[node]];
        node = parents[node];
    }
    node
}
