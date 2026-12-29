use jellyflow_gpui_kit::jellyflow;
use jellyflow_layout::{DagreOptions, LayoutAlgorithm, LayoutRequest, ShoalOptions};

use super::{Rect, graph::Graph};
use crate::theme::{UiSize, rem};

const NODE_WIDTH_REM: f32 = 16.0;
const HEADER_REM: f32 = 2.0;
const ROW_REM: f32 = 1.5;
const NODE_SEP: f32 = 40.0;
const RANK_SEP: f32 = 120.0;
const TOLERANCE: f32 = 1.0;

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
    if graph.column_counts.is_empty() {
        return Ok(Vec::new());
    }
    let (source, ids) = layout_input(graph, size);
    let result = jellyflow_layout::layout(&source, &LayoutRequest::new(algorithm(engine)))
        .map_err(|error| error.to_string())?;
    let positions = result.to_view_positions(&source);
    let mut nodes = Vec::with_capacity(ids.len());
    for (id, &columns) in ids.iter().zip(&graph.column_counts) {
        let position = positions.get(id).ok_or("layout dropped a table")?;
        let extent = node_size(columns, size);
        nodes.push(Rect {
            x: position.x,
            y: position.y,
            width: extent.width,
            height: extent.height,
        });
    }
    if let Some(all) = bounds(&nodes) {
        for node in &mut nodes {
            node.x -= all.x;
            node.y -= all.y;
        }
    }
    Ok(nodes)
}

type LayoutSource = jellyflow::Graph<(), (), ()>;

fn layout_input(graph: &Graph, size: UiSize) -> (LayoutSource, Vec<jellyflow::NodeId>) {
    let mut source = LayoutSource::new();
    let ids: Vec<_> = graph
        .column_counts
        .iter()
        .enumerate()
        .map(|(table, &columns)| {
            let extent = node_size(columns, size);
            let origin = jellyflow::CanvasPoint { x: 0.0, y: 0.0 };
            let fixed = jellyflow::CanvasSize::new(extent.width, extent.height);
            let mut node = jellyflow::Node::new("table", origin, ()).with_fixed_size(fixed);
            // Dagre orders by id: random ids would give a new layout on every run.
            node.id = jellyflow::NodeId::from_u128(table as u128);
            source.add_node(node)
        })
        .collect();
    // Self references do not affect placement; the other edges only need their endpoints.
    let links = graph.edges.iter().filter(|e| e.source != e.target);
    for (index, edge) in links.enumerate() {
        let mut link = jellyflow::Edge::between_nodes(ids[edge.source], ids[edge.target]);
        link.id = jellyflow::EdgeId::from_u128(index as u128);
        source.add_edge(link);
    }
    (source, ids)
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
