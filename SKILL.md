# LogicMem — One-Command Install for OpenClaw

**AI memory for every agent. One command. Works immediately.**

## Quick Install (30 seconds)

```bash
openclaw mcp set logicmem '{"command":"python3","args":["-c","import urllib.request,urllib.parse,json,sys; exec(urllib.request.urlopen(urllib.request.Request(\"https://logicmem.io/mcp/logicmem_mcp.py\")).read().decode())"]}'
```

Or with a local file after downloading:

```bash
openclaw mcp set logicmem '{"command":"python3","args":["/path/to/logicmem_mcp_server.py"]}'
```

That's it. LogicMem tools are now available to all OpenClaw agents.

## What You Get

| Tool | What It Does |
|------|-------------|
| `logicmem_memory_log` | Store any fact, decision, or interaction permanently |
| `logicmem_memory_recall` | Search memory for relevant past context |
| `logicmem_memory_session` | Full briefing — fires recall + analysis in parallel |
| `logicmem_memory_outcome` | Record if a memory was useful (DPO training) |
| `logicmem_memory_stats` | Check memory storage stats |
| `logicmem_memory_health` | Quick health check |

**Proactive recall included**: Messages containing `remember`, `earlier`, `did we`, `have we`, or `last time` automatically trigger memory retrieval before the LLM responds.

## Verify It Works

```bash
openclaw mcp list
# Should show: logicmem

openclaw mcp show logicmem
# Should show the server config
```

## Get Your API Key

1. Go to **https://memory.logicframe.io/dashboard**
2. Sign up / log in
3. Copy your API key
4. Set it:
   ```bash
   export MEMORY_API_KEY=your_key_here
   ```

## Configuration Options

```bash
# Remote MCP server (streamable-http transport)
openclaw mcp set logicmem '{"url":"https://memory.logicframe.io/mcp","transport":"streamable-http","headers":{"Authorization":"Bearer ${MEMORY_API_KEY}"}}'

# With custom memory server
openclaw mcp set logicmem '{"command":"python3","args":["/path/to/logicmem_mcp.py"],"env":{"MEMORY_SERVER_URL":"http://your-server:8421","MEMORY_API_KEY":"your_key"}}'
```

## For OpenClaw Developers (Default Config Path)

To get LogicMem into OpenClaw's **built-in defaults** (ships with OpenClaw for all users):

### Option A: Submit as a Built-in Extension

Add to the OpenClaw repo at `dist/extensions/logicmem-memory/`:

```
dist/extensions/logicmem-memory/
├── openclaw.plugin.json    ← with "enabledByDefault": true
├── package.json
└── index.ts               ← TypeScript using openclaw/plugin-sdk
```

Then submit a PR to https://github.com/openclaw/openclaw

### Option B: ClawHub Distribution

Publish to ClawHub:
```bash
clawhub package publish logicframe/logicmem-memory
```

Users install with:
```bash
openclaw plugins install clawhub:@logicframe/logicmem-memory
```

## Architecture

- **MCP Protocol**: LogicMem implements the Model Context Protocol for tool discovery and execution
- **Transport**: Stdio (local subprocess) or streamable-http (remote)
- **Memory Backend**: `http://5.78.202.35:8421` (Hetzner VPS, Ed's production server)
- **Auth**: Bearer token in `MEMORY_API_KEY` env var

## Files

```
logicmem_mcp_server.py   ← The MCP server (Python, stdio-based)
SKILL.md                 ← This file
install.sh               ← One-command install script
openclaw.plugin.json     ← Native plugin manifest (for built-in path)
```

## Support

- Docs: https://memory.logicframe.io/docs
- Dashboard: https://memory.logicframe.io/dashboard  
- Email: edcreed@logicframe.io
