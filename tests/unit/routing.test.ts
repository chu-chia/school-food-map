import { describe, expect, it } from 'vitest';

import { buildGraph, nearestEdgeIndex, nearestNodeIndex, pathTo, shortestPaths, simplify } from '../../scripts/lib/routing';

// 小型路網：1 — 2 — 3 是直路；1 — 4 — 3 是繞路；5 是孤立節點
const nodes = new Map([
  [1, { lat: 25.0, lng: 121.5 }],
  [2, { lat: 25.0, lng: 121.501 }],
  [3, { lat: 25.0, lng: 121.502 }],
  [4, { lat: 25.002, lng: 121.501 }],
  [5, { lat: 25.01, lng: 121.51 }],
  [6, { lat: 25.0101, lng: 121.51 }],
]);
const graph = buildGraph(nodes, [{ nodes: [1, 2, 3] }, { nodes: [1, 4, 3] }, { nodes: [5, 6] }]);

describe('shortestPaths / pathTo', () => {
  it('走直路而不是繞路，距離約等於兩段相加', () => {
    const { dist, prev } = shortestPaths(graph, 1);
    expect(pathTo(prev, 1, 3)).toEqual([1, 2, 3]);
    expect(dist.get(3)).toBeGreaterThan(200);
    expect(dist.get(3)).toBeLessThan(204);
  });

  it('加權後改走另一條路', () => {
    const g = buildGraph(nodes, [{ nodes: [1, 2, 3], factor: 10 }, { nodes: [1, 4, 3] }]);
    const { prev } = shortestPaths(g, 1);
    expect(pathTo(prev, 1, 3)).toEqual([1, 4, 3]);
  });

  it('到不了的節點回傳空路徑', () => {
    const { dist, prev } = shortestPaths(graph, 1);
    expect(dist.has(5)).toBe(false);
    expect(pathTo(prev, 1, 5)).toEqual([]);
  });
});

describe('nearestNodeIndex', () => {
  it('只在候選節點中找最近的', () => {
    const { dist } = shortestPaths(graph, 1);
    const nearAll = nearestNodeIndex(graph.coords, graph.coords.keys());
    const nearReachable = nearestNodeIndex(graph.coords, dist.keys());
    const p = { lat: 25.0100, lng: 121.51 };
    expect(nearAll(p)?.id).toBe(5);
    expect(nearReachable(p, 20)?.id).not.toBe(5);
  });
});

describe('nearestEdgeIndex', () => {
  it('吸附到道路中段，而不是繞到最近節點', () => {
    const nearest = nearestEdgeIndex(graph);
    const snap = nearest({ lat: 25.0001, lng: 121.5005 });
    expect(snap).not.toBeNull();
    expect(snap!.edgeKey).toBe('1:2');
    expect(snap!.meters).toBeLessThan(12);
    expect(snap!.t).toBeGreaterThan(0.45);
    expect(snap!.t).toBeLessThan(0.55);
  });

  it('可排除無法從起點抵達的孤立路段', () => {
    const { dist } = shortestPaths(graph, 1);
    const nearestReachable = nearestEdgeIndex(graph, new Set(dist.keys()));
    const snap = nearestReachable({ lat: 25.01005, lng: 121.51 });
    expect(snap?.edgeKey).not.toBe('5:6');
  });
});

describe('simplify', () => {
  it('去掉幾乎在直線上的點，保留轉角', () => {
    const line = [
      { lat: 25.0, lng: 121.5 },
      { lat: 25.0, lng: 121.5005 },
      { lat: 25.0, lng: 121.501 },
      { lat: 25.001, lng: 121.501 },
    ];
    expect(simplify(line, 2)).toEqual([line[0], line[2], line[3]]);
  });
});
