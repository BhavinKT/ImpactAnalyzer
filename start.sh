#!/bin/bash
# AI Change Impact Analyzer — quick start script
# Usage: ./start.sh [port]  (default: 3025)

PORT="${1:-3025}"
DIR="$(cd "$(dirname "$0")" && pwd)"

# Kill any existing process on the port
lsof -ti:"$PORT" 2>/dev/null | xargs kill -9 2>/dev/null
sleep 0.5

cd "$DIR" || exit 1

# Ensure .env.local values take precedence over system-level env vars
unset OPENAI_API_KEY 2>/dev/null
unset OPENAI_BASE_URL 2>/dev/null

echo "Starting AI Change Impact Analyzer on http://127.0.0.1:$PORT ..."
npx next dev --hostname 127.0.0.1 --port "$PORT"
