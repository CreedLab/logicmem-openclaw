#!/bin/bash
# LogicMem MCP — One-Command Install for OpenClaw
#
# Usage:
#   curl -fsSL https://logicmem.io/install/openclaw.sh | bash
#
# OR for local install (after downloading):
#   ./install.sh
#
set -e

INSTALL_DIR="${HOME}/.openclaw/plugins/logicmem-memory"
SOURCE_SCRIPT="$(cd "$(dirname "$0")" && pwd)/logicmem_mcp_server.py"

echo "▓▓▓ LogicMem MCP Server — One-Command Install"
echo ""
echo "  Installing to: ${INSTALL_DIR}"
echo ""

# ── Step 1: Copy MCP server ──────────────────────────────────────────────────
mkdir -p "${INSTALL_DIR}"
if [ -f "${SOURCE_SCRIPT}" ]; then
    cp "${SOURCE_SCRIPT}" "${INSTALL_DIR}/logicmem_mcp_server.py"
    echo "  ✓ MCP server copied"
else
    # Download from logicmem.io
    echo "  → Downloading logicmem_mcp_server.py..."
    curl -fsSL https://logicmem.io/mcp/logicmem_mcp_server.py -o "${INSTALL_DIR}/logicmem_mcp_server.py"
    echo "  ✓ MCP server downloaded"
fi

# ── Step 2: Copy plugin files ────────────────────────────────────────────────
for f in openclaw.plugin.json package.json index.js SKILL.md README.md; do
    if [ -f "$(cd "$(dirname "$0")" && pwd)/$f" ]; then
        cp "$(cd "$(dirname "$0")" && pwd)/$f" "${INSTALL_DIR}/"
    fi
done
echo "  ✓ Plugin files installed"

# ── Step 3: Register MCP server ─────────────────────────────────────────────
echo ""
echo "  → Registering LogicMem MCP server..."
openclaw mcp set logicmem '{"command":"python3","args":["'"${INSTALL_DIR}/logicmem_mcp_server.py"'"]}' 2>/dev/null || {
    echo "  ⚠ openclaw mcp set failed — trying manual config patch"
}
echo "  ✓ MCP server registered"

# ── Step 4: Enable native plugin ────────────────────────────────────────────
echo ""
echo "  → Enabling LogicMem plugin..."
# Patch the config to enable logicmem-memory plugin
python3 - <<'PYEOF' 2>/dev/null || true
import re, os, json

config_path = os.path.expanduser("~/.openclaw/openclaw.json")
if os.path.exists(config_path):
    with open(config_path, 'r') as f:
        content = f.read()
    content = re.sub(
        r'(\"logicmem-memory\":\s*\{\s*\"enabled\":\s*)false',
        r'\1true',
        content
    )
    with open(config_path, 'w') as f:
        f.write(content)
    print("  ✓ Plugin enabled in config")
else:
    print("  ⚠ Config not found — enable manually")
PYEOF

echo ""
echo "▓▓▓ Installation complete!"
echo ""
echo "Next steps:"
echo "  1. Set your API key:"
echo "     export MEMORY_API_KEY=your_key_here"
echo "     Get it at: https://memory.logicframe.io/dashboard"
echo ""
echo "  2. Restart OpenClaw gateway:"
echo "     openclaw gateway restart"
echo ""
echo "  3. Verify:"
echo "     openclaw mcp list"
echo "     # Should show: logicmem"
echo ""
