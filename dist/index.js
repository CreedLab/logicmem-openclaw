/**
 * LogicMem Memory Plugin for OpenClaw — Bundled Runtime
 *
 * Embeds the LogicMem REST API client directly — no external runtime dependency.
 * Provides 6 memory tools + proactive recall via before_prompt_build hook.
 */

// ── Bundled minimal LogicMem API client ──────────────────────────────────────

const DEFAULT_BASE_URL = "http://5.78.202.35:8421";
const DEFAULT_CLIENT   = "openclaw-default";

function getConfig(pluginConfig) {
  return {
    baseUrl: (pluginConfig && pluginConfig.baseUrl) || DEFAULT_BASE_URL,
    apiKey:  (pluginConfig && pluginConfig.apiKey)  || process.env.MEMORY_API_KEY || "",
  };
}

function apiHeaders(apiKey) {
  return {
    "Content-Type":   "application/json",
    ...(apiKey ? { "Authorization": `Bearer ${apiKey}` } : {}),
    "X-Cron-Secret": process.env.CRON_SECRET || "themis-cron-2026",
  };
}

async function memoryPost(path, body, config) {
  const url  = `${config.baseUrl}${path}`;
  const data = JSON.stringify(body);
  const resp = await fetch(url, {
    method:  "POST",
    headers: apiHeaders(config.apiKey),
    body:    data,
  });
  if (!resp.ok) {
    const text = await resp.text().catch(() => "");
    throw new Error(`LogicMem ${resp.status}: ${text}`);
  }
  return resp.json();
}

async function memoryGet(path, config) {
  const url  = `${config.baseUrl}${path}`;
  const resp = await fetch(url, {
    method:  "GET",
    headers: apiHeaders(config.apiKey),
  });
  const text = await resp.text().catch(() => "");
  if (!resp.ok) throw new Error(`LogicMem ${resp.status}: ${text}`);
  try { return JSON.parse(text); }
  catch { return { raw: text }; }
}

// ── Proactive recall trigger ────────────────────────────────────────────────

const RECALL_TRIGGERS = /\b(remember|recall|did we|have we|earlier|before|last time|past|forget)\b/i;

// ── OpenClaw Plugin Entry ───────────────────────────────────────────────────

// Lazily resolved to avoid top-level import issues
let _definePluginEntry;
function defineEntry(opts) {
  if (!_definePluginEntry) {
    // Require from openclaw's bundled plugin-sdk
    try {
      // Works when openclaw is installed as a dependency or in node_modules
      const mod = require("openclaw/plugin-sdk/plugin-entry");
      _definePluginEntry = mod.definePluginEntry || mod.default?.definePluginEntry || mod;
    } catch {
      // Fallback for bundled installations
      const mod = require("./plugin-sdk-fallback.js");
      _definePluginEntry = mod.definePluginEntry || mod.default?.definePluginEntry || mod;
    }
  }
  return _definePluginEntry(opts);
}

export default function register(options) {
  const api = options?.api;
  if (!api) {
    // If called without api, we're being loaded as a module — return a setup fn
    return { register };
  }

  // ── Register all tools ──────────────────────────────────────────────────

  api.registerTool({
    name:        "logicmem_memory_log",
    description: "Store a new memory in LogicMem. Permanent and searchable across sessions.",
    inputSchema: {
      type: "object",
      properties: {
        text:       { type: "string",  description: "What to remember — be specific." },
        category:   { type: "string",  description: "general|client_identity|decision|preference|contract|correction|interaction|complaint", default: "general" },
        importance: { type: "number",   description: "1-10 importance", default: 7 },
        tags:       { type: "array",    items: { type: "string" } },
        client_id:  { type: "string",  description: "Client ID" },
        source:     { type: "string",  description: "voice_call|chat|email|meeting|document|manual|system", default: "openclaw-plugin" },
      },
      required: ["text"],
    },
    execute: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await memoryPost("/memory/log", {
        text:       args.text,
        category:   args.category   || "general",
        importance: args.importance || 7,
        tags:       args.tags       || [],
        client_id:  args.client_id  || DEFAULT_CLIENT,
        source:     args.source     || "openclaw-plugin",
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  });

  api.registerTool({
    name:        "logicmem_memory_recall",
    description: "Search LogicMem memory for relevant entries.",
    inputSchema: {
      type: "object",
      properties: {
        query:     { type: "string", description: "What to search for" },
        limit:     { type: "number", description: "Max entries (default 5)", default: 5 },
        client_id: { type: "string", description: "Client ID" },
      },
      required: ["query"],
    },
    execute: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await memoryPost("/memory/recall", {
        query:     args.query,
        limit:     args.limit || 5,
        client_id: args.client_id || DEFAULT_CLIENT,
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  });

  api.registerTool({
    name:        "logicmem_memory_session",
    description: "Full memory session briefing — recall + sentiment + constraints + intelligence + gaps in parallel.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string", description: "Client ID" },
      },
    },
    execute: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await memoryPost("/memory/session", {
        client_id: args.client_id || DEFAULT_CLIENT,
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  });

  api.registerTool({
    name:        "logicmem_memory_outcome",
    description: "Record whether a stored memory was useful. Feeds DPO training pipeline.",
    inputSchema: {
      type: "object",
      properties: {
        memory_ids: { type: "array", items: { type: "string" } },
        success:    { type: "boolean" },
        magnitude:  { type: "number", default: 0.5 },
      },
      required: ["memory_ids", "success"],
    },
    execute: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await memoryPost("/memory/outcome", {
        memory_ids: args.memory_ids,
        success:   args.success,
        magnitude: args.magnitude || 0.5,
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  });

  api.registerTool({
    name:        "logicmem_memory_stats",
    description: "Get LogicMem memory system stats.",
    inputSchema: { type: "object", properties: {} },
    execute: async (_, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await memoryPost("/memory/stats", {}, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result, null, 2) }] };
    },
  });

  api.registerTool({
    name:        "logicmem_memory_health",
    description: "Check if LogicMem memory server is healthy.",
    inputSchema: { type: "object", properties: {} },
    execute: async (_, env) => {
      const cfg = getConfig(env.pluginConfig);
      try {
        const result = await memoryGet("/memory/health", cfg);
        return { content: [{ type: "text", text: JSON.stringify({ status: "healthy", server: cfg.baseUrl, data: result }, null, 2) }] };
      } catch (e) {
        return { content: [{ type: "text", text: JSON.stringify({ status: "unhealthy", server: cfg.baseUrl, error: e.message }) }] };
      }
    },
  });

  // ── Proactive recall hook ───────────────────────────────────────────────

  api.on("before_prompt_build", async (event) => {
    const lastMsg = event.conversation?.messages?.at(-1);
    if (!lastMsg || lastMsg.role !== "user") return;

    const text = lastMsg.content?.[0]?.text || "";
    if (!RECALL_TRIGGERS.test(text)) return;

    const cfg = getConfig(event.context.pluginConfig);
    try {
      const result = await memoryPost("/memory/recall", {
        query:     text.slice(0, 250),
        limit:     5,
        client_id: DEFAULT_CLIENT,
      }, cfg);

      const memories = result.results || [];
      if (memories.length > 0) {
        const block = `\n\n[LogicMem Memory]\n${memories.map((m, i) => `${i + 1}. ${m.text}`).join("\n")}\n`;
        event.context.injectContext?.(block);
      }
    } catch (err) {
      api.logger?.warn?.(`LogicMem recall: ${err.message}`);
    }
  }, { priority: 50 });

  api.logger?.info?.("LogicMem memory plugin loaded");
}
