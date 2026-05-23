/**
 * LogicMem Memory Server — Native OpenClaw Plugin
 * 
 * Provides memory/recall/log tools by calling the LogicMem REST API.
 * No subprocess needed — runs in-process for zero latency.
 * 
 * Config (agents.defaults.memorySearch must be disabled to use this plugin directly,
 * OR use the memorySearch.remote config to proxy through this plugin):
 * 
 *   plugins.entries.logicmem-memory.config.baseUrl  — memory server URL (default: http://5.78.202.35:8421)
 *   plugins.entries.logicmem-memory.config.apiKey    — auth key
 */

"use strict";

// ---------------------------------------------------------------------------
// Config
// ---------------------------------------------------------------------------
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
    "Content-Type": "application/json",
    ...(apiKey ? { "Authorization": `Bearer ${apiKey}` } : {}),
    "X-Cron-Secret": process.env.CRON_SECRET || "themis-cron-2026",
  };
}

// ---------------------------------------------------------------------------
// Tool Implementations (call LogicMem REST API)
// ---------------------------------------------------------------------------

async function callMemoryAPI(path, body, config) {
  const url = `${config.baseUrl}${path}`;
  const response = await fetch(url, {
    method: "POST",
    headers: apiHeaders(config.apiKey),
    body: JSON.stringify(body),
  });
  if (!response.ok) {
    const text = await response.text().catch(() => "");
    throw new Error(`LogicMem API ${response.status}: ${text}`);
  }
  return response.json();
}

const TOOLS = [
  {
    name: "logicmem_memory_log",
    description:
      "Store a new memory in LogicMem. The agent's memory is permanent and searchable across sessions.",
    inputSchema: {
      type: "object",
      properties: {
        text:       { type: "string", description: "What to remember. Be specific — include who, what, when, why." },
        category:   { type: "string", description: "Type: general | client_identity | decision | preference | contract | correction | interaction | complaint", default: "general" },
        importance: { type: "number", description: "1-10 importance (default 7)", default: 7 },
        tags:       { type: "array",  items: { type: "string" }, description: "Optional tags" },
        client_id:  { type: "string", description: "Client ID (default: ed_creed)" },
        source:     { type: "string", description: "Source: voice_call | chat | email | meeting | document | manual | system" },
      },
      required: ["text"],
    },
    handler: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await callMemoryAPI("/memory/log", {
        text:       args.text,
        category:   args.category   || "general",
        importance: args.importance || 7,
        tags:       args.tags       || [],
        client_id:  args.client_id  || DEFAULT_CLIENT,
        source:     args.source     || "openclaw-plugin",
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    },
  },

  {
    name: "logicmem_memory_recall",
    description:
      "Search LogicMem memory for relevant entries. Use when the user asks about past events, clients, decisions, or anything that might be remembered.",
    inputSchema: {
      type: "object",
      properties: {
        query: { type: "string", description: "What to search for (e.g. 'R Short Roofing proposal', 'why we chose VAPI')" },
        limit: { type: "number", description: "Max entries to return (default 5)", default: 5 },
      },
      required: ["query"],
    },
    handler: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await callMemoryAPI("/memory/recall", {
        query: args.query,
        limit: args.limit || 5,
        client_id: DEFAULT_CLIENT,
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    },
  },

  {
    name: "logicmem_memory_session",
    description:
      "Get a full memory session briefing — fires recall + sentiment + constraints + intelligence + gaps in parallel. Returns a comprehensive context summary.",
    inputSchema: {
      type: "object",
      properties: {
        client_id: { type: "string", description: "Client ID (default: ed_creed)" },
      },
    },
    handler: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await callMemoryAPI("/memory/session", {
        client_id: args.client_id || DEFAULT_CLIENT,
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    },
  },

  {
    name: "logicmem_memory_health",
    description:
      "Check if the LogicMem memory server is healthy and responding.",
    inputSchema: { type: "object", properties: {} },
    handler: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      try {
        const url = `${cfg.baseUrl}/memory/health`;
        const response = await fetch(url, {
          method: "GET",
          headers: apiHeaders(cfg.apiKey),
        });
        const text = await response.text().catch(() => "unknown");
        return { content: [{ type: "text", text: `LogicMem health: ${response.status} — ${text}` }] };
      } catch (err) {
        return { content: [{ type: "text", text: `LogicMem unreachable: ${err.message}` }] };
      }
    },
  },

  {
    name: "logicmem_memory_stats",
    description:
      "Get LogicMem memory system stats — total entries, categories, storage usage.",
    inputSchema: { type: "object", properties: {} },
    handler: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await callMemoryAPI("/memory/stats", {}, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    },
  },

  {
    name: "logicmem_memory_outcome",
    description:
      "Record the outcome of a stored memory entry — tracks whether an interaction was useful. Feeds the DPO training pipeline.",
    inputSchema: {
      type: "object",
      properties: {
        memory_ids: { type: "array", items: { type: "string" }, description: "Memory entry IDs from log response" },
        success:    { type: "boolean", description: "Was the interaction useful?" },
        magnitude:  { type: "number", description: "0-1 usefulness score" },
      },
      required: ["memory_ids", "success"],
    },
    handler: async (args, env) => {
      const cfg = getConfig(env.pluginConfig);
      const result = await callMemoryAPI("/memory/outcome", {
        memory_ids: args.memory_ids,
        success:    args.success,
        magnitude:  args.magnitude || 0.5,
      }, cfg);
      return { content: [{ type: "text", text: JSON.stringify(result) }] };
    },
  },
];

// ---------------------------------------------------------------------------
// OpenClaw Plugin Interface
// ---------------------------------------------------------------------------

/**
 * Called when the plugin is loaded.
 * @param {import('@openclaw/types').PluginLoadContext} ctx
 */
async function onLoad(ctx) {
  const cfg = getConfig(ctx.config);

  // Register each tool
  for (const tool of TOOLS) {
    ctx.registerTool({
      name:        tool.name,
      description: tool.description,
      inputSchema: tool.inputSchema,
      handler:     (args) => tool.handler(args, { pluginConfig: cfg }),
    });
  }

  ctx.logger.info(`LogicMem memory plugin loaded — baseUrl=${cfg.baseUrl}`);
}

/**
 * Called on every agent turn (before prompt build).
 * Optional: inject proactive memory recall here.
 */
async function beforePromptBuild(ctx, { conversation }) {
  // Proactively inject memory recall if the message looks memory-sensitive
  // This is a lightweight version; the full logicframe-memory-inject does more
  const lastMessage = conversation.messages?.[conversation.messages.length - 1];
  if (!lastMessage || lastMessage.role !== "user") return;

  const text = lastMessage.content?.[0]?.text || "";
  const memoryTriggers = /remember|recall|did we|have we|earlier|before|last time|past/i;
  if (!memoryTriggers.test(text)) return;

  // Fire a recall with the user's message as query
  try {
    const cfg = getConfig(ctx.config);
    const result = await callMemoryAPI("/memory/recall", {
      query:    text.slice(0, 200),
      limit:    5,
      client_id: DEFAULT_CLIENT,
    }, cfg);
    const memories = result.results || [];
    if (memories.length > 0) {
      ctx.injectContext(`\n\n[LogicMem Memory Recall]\n${memories.map((m, i) => `${i + 1}. ${m.text}`).join("\n")}\n`);
    }
  } catch (err) {
    ctx.logger.warn(`LogicMem recall failed: ${err.message}`);
  }
}

// ---------------------------------------------------------------------------
// Exports
// ---------------------------------------------------------------------------
module.exports = { onLoad, beforePromptBuild };
module.exports.default = { onLoad, beforePromptBuild };
