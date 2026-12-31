import "server-only";

/**
 * Health-aware round-robin load balancer with automatic circuit breaker
 * for upstream backends (e.g., optional database read replicas or multi-region workers).
 * Never logs or exposes full endpoint URLs or credentials in status output.
 */

type NodeHealth = {
  id: string;
  failures: number;
  openUntil: number;
  totalRequests: number;
  lastErrorAt: number | null;
};

const FAILURE_THRESHOLD = 3;
const CIRCUIT_OPEN_MS = 30_000;

declare global {
  // eslint-disable-next-line no-var
  var __depaulLbState:
    | { cursor: number; nodes: Map<string, NodeHealth> }
    | undefined;
}

function getState() {
  return (globalThis.__depaulLbState ??= {
    cursor: 0,
    nodes: new Map<string, NodeHealth>(),
  });
}

function getConfiguredUpstreams(envVar: string): string[] {
  const raw = process.env[envVar]?.trim() || "";
  if (!raw) return [];
  return raw
    .split(",")
    .map((s) => s.trim())
    .filter((s) => /^https?:\/\//i.test(s) || /^postgres(ql)?:\/\//i.test(s));
}

function getOrCreateNode(id: string): NodeHealth {
  const state = getState();
  let node = state.nodes.get(id);
  if (!node) {
    node = { id, failures: 0, openUntil: 0, totalRequests: 0, lastErrorAt: null };
    state.nodes.set(id, node);
  }
  return node;
}

export function selectHealthyNode(candidates: string[]): {
  node: string | null;
  nodeId: string;
  failoverUsed: boolean;
} {
  if (candidates.length === 0) {
    return { node: null, nodeId: "primary", failoverUsed: false };
  }

  const state = getState();
  const now = Date.now();
  const start = state.cursor % candidates.length;
  state.cursor = (state.cursor + 1) % 1_000_000;

  for (let offset = 0; offset < candidates.length; offset += 1) {
    const idx = (start + offset) % candidates.length;
    const nodeId = `node-${idx + 1}`;
    const health = getOrCreateNode(nodeId);
    if (health.openUntil <= now) {
      health.totalRequests += 1;
      return { node: candidates[idx], nodeId, failoverUsed: offset > 0 };
    }
  }

  // All circuits open: fail over to first candidate to allow recovery probe
  const primaryHealth = getOrCreateNode("node-1");
  primaryHealth.totalRequests += 1;
  return { node: candidates[0], nodeId: "node-1", failoverUsed: true };
}

export function reportNodeSuccess(nodeId: string): void {
  const health = getOrCreateNode(nodeId);
  health.failures = 0;
  health.openUntil = 0;
}

export function reportNodeFailure(nodeId: string): void {
  const health = getOrCreateNode(nodeId);
  health.failures += 1;
  health.lastErrorAt = Date.now();
  if (health.failures >= FAILURE_THRESHOLD) {
    health.openUntil = Date.now() + CIRCUIT_OPEN_MS;
  }
}

export function getLoadBalancerStatus() {
  const replicas = getConfiguredUpstreams("DATABASE_READ_REPLICA_URLS");
  const state = getState();
  const now = Date.now();

  const nodeSummaries = replicas.map((_, idx) => {
    const nodeId = `node-${idx + 1}`;
    const h = state.nodes.get(nodeId);
    return {
      nodeId,
      healthy: !h || h.openUntil <= now,
      failures: h?.failures ?? 0,
      totalRequests: h?.totalRequests ?? 0,
    };
  });

  return {
    strategy: replicas.length > 0 ? "round-robin-circuit-breaker" : "serverless-autoscaling-primary",
    configuredReplicas: replicas.length,
    healthyReplicas: nodeSummaries.filter((n) => n.healthy).length,
    nodes: nodeSummaries,
  };
}
