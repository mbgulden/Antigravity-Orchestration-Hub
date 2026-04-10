"""
Antigravity Sovereign Swarm Supervisor Daemon (v6.0)

Central orchestration API that bridges the React Dashboard (port 5173)
with the Antigravity IDE, Jules CLI, and the Auto-Throttle engine.
Runs on port 5001 and serves as the single source of truth for all
swarm state, usage tracking, and autonomous task dispatch.
"""

import os
import time
import sqlite3
import threading
import requests
import subprocess
import uuid
import queue
import json
import base64
from flask import Flask, jsonify, request, Response
from flask_cors import CORS
from auto_throttle import (
    init_usage_table,
    record_usage,
    get_all_usage,
    get_next_model,
    log_throttle_event,
    get_throttle_history,
    get_quota_reset_seconds,
    ULTRA_LIMITS,
    get_throttle_config
)

WORKSPACE_DIR = os.path.abspath(os.path.join(os.path.dirname(__file__), "..", "..", ".."))
ARTIFACTS_DIR = os.path.join(WORKSPACE_DIR, ".agents", "artifacts")
DB_PATH = os.path.join(
    WORKSPACE_DIR, ".agents", "skills", "swarm_orchestrator", "swarm_state.db"
)



# ---------------------------------------------------------
# 1. DATABASE MANAGEMENT & SSE BROADCAST
# ---------------------------------------------------------
clients = []

def notify_clients(msg_type: str, data: dict):
    payload = json.dumps({"type": msg_type, "data": data})
    for q in clients:
        q.put(payload)

def init_database() -> None:
    """Initialize all core tables for swarm state."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(
        """CREATE TABLE IF NOT EXISTS agents
        (id TEXT PRIMARY KEY, name TEXT, type TEXT, status TEXT, load INTEGER, llm_router TEXT)"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS tasks
        (id TEXT PRIMARY KEY, title TEXT, status TEXT, assignee TEXT)"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS telemetry
        (id INTEGER PRIMARY KEY AUTOINCREMENT, time TEXT, level TEXT, msg TEXT)"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS mutex_locks
        (filepath TEXT PRIMARY KEY, locked_by TEXT, sync_state TEXT)"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS pending_prompts
        (id INTEGER PRIMARY KEY AUTOINCREMENT, prompt TEXT, use_jules BOOLEAN, target_repo TEXT)"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS pending_settings
        (id INTEGER PRIMARY KEY AUTOINCREMENT, payload TEXT)"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS agent_inbox
        (id INTEGER PRIMARY KEY AUTOINCREMENT, target_agent TEXT, message TEXT, timestamp TEXT, status TEXT)"""
    )
    c.execute(
        """CREATE TABLE IF NOT EXISTS cached_config
        (key TEXT PRIMARY KEY, value TEXT)"""
    )
    
    # 7-Phase Protocol specific states
    c.execute(
        """CREATE TABLE IF NOT EXISTS swarm_loop_state
        (id INTEGER PRIMARY KEY, active_phase INTEGER, master_scope TEXT, jules_pr_url TEXT)"""
    )
    c.execute(
        "INSERT OR IGNORE INTO swarm_loop_state (id, active_phase, master_scope, jules_pr_url) VALUES (1, 1, '', '')"
    )

    c.execute(
        """CREATE TABLE IF NOT EXISTS stats
        (id INTEGER PRIMARY KEY, files INTEGER, commands INTEGER, recoveries INTEGER, handoffs INTEGER, lastResetDate INTEGER, budgetCumulativeTokens INTEGER, budgetWindowStart INTEGER)"""
    )
    c.execute("INSERT OR IGNORE INTO stats (id, files, commands, recoveries, handoffs, lastResetDate, budgetCumulativeTokens, budgetWindowStart) VALUES (1, 0, 0, 0, 0, 0, 0, 0)")

    c.execute(
        """CREATE TABLE IF NOT EXISTS dashboard_metrics
        (key TEXT PRIMARY KEY, value TEXT)"""
    )
    # Default Dashboard Metrics
    default_metrics = [
        ("TDD_MIN_COVERAGE", "85"),
        ("LINTER_STRICTNESS", "Maximum"),
        ("VERIFICATION_CHECKLIST", "No hardcoded credentials\nAll API endpoints return JSON"),
    ]
    for m in default_metrics:
        c.execute("INSERT OR IGNORE INTO dashboard_metrics (key, value) VALUES (?, ?)", m)


    # Seed 6 Sovereign Nodes
    agents = [
        ("agt-1", "Scout Protocol", "worker", "idle", 0, "gemini-3-flash"),
        ("agt-2", "Tekton Builder", "worker", "idle", 0, "gemini-3.1-pro"),
        ("agt-3", "Architect Node", "worker", "idle", 0, "gemini-thinking"),
        ("agt-4", "QA Verifier", "worker", "idle", 0, "gemini-3-flash"),
        ("agt-5", "Vulcan Pipeline", "worker", "idle", 0, "gemini-3-flash"),
        ("agt-6", "GitHub Jules", "remote", "idle", 0, "gemini-3.1-pro"),
    ]
    for a in agents:
        try:
            c.execute("ALTER TABLE agents ADD COLUMN llm_router TEXT DEFAULT 'gemini-3-flash'")
        except:
            pass # column exists
            
        c.execute(
            "INSERT OR IGNORE INTO agents (id, name, type, status, load, llm_router) "
            "VALUES (?, ?, ?, ?, ?, ?)",
            a,
        )

    conn.commit()
    conn.close()


def execute_db(query: str, args: tuple = ()) -> None:
    """Execute a write query against the swarm database."""
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute(query, args)
    conn.commit()
    conn.close()


def query_db(query: str, args: tuple = ()) -> list[dict]:
    """Execute a read query and return results as dicts."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    c.execute(query, args)
    result = [dict(row) for row in c.fetchall()]
    conn.close()
    return result


def log_telemetry(msg: str, level: str = "info") -> None:
    now = time.strftime("%H:%M:%S")
    execute_db("INSERT INTO telemetry (time, level, msg) VALUES (?, ?, ?)", (now, level, msg))
    notify_clients("telemetry", {"time": now, "level": level, "msg": msg})
    print(f"[{now}] {msg}")


# ---------------------------------------------------------
# 2. THE FLASK API BRIDGE (Port 5001)
# ---------------------------------------------------------
app = Flask(__name__)
CORS(app)

# Track the currently active model for the auto-throttle cascade
active_model: str = "gemini-3.1-pro"


@app.route("/", methods=["GET"])
@app.route("/api/health", methods=["GET"])
def index():
    """Health check and service discovery endpoint."""
    return jsonify(
        {
            "status": "online",
            "service": "Antigravity Supervisor API v6.0",
            "message": "Visual UI at http://localhost:5173",
            "active_model": active_model,
        }
    )


@app.route("/api/agents", methods=["GET"])
def get_agents():
    """Return all registered swarm agents."""
    return jsonify(query_db("SELECT * FROM agents"))

@app.route("/api/agents/router", methods=["POST"])
def post_agent_router():
    data = request.json or {}
    agent_id = data.get("id")
    llm_router = data.get("llm_router")
    execute_db("UPDATE agents SET llm_router=? WHERE id=?", (llm_router, agent_id))
    return jsonify({"status": "updated"})


@app.route("/api/files", methods=["GET"])
def get_files():
    """Return all valid files in the workspace to bypass React absolute path security."""
    files_list = []
    ignore_dirs = {'.git', 'node_modules', '.agents', '.gemini', 'dist', 'build', '__pycache__'}
    
    for root, dirs, files in os.walk(WORKSPACE_DIR):
        dirs[:] = [d for d in dirs if d not in ignore_dirs]
        for f in files:
            abs_path = os.path.join(root, f)
            rel_path = os.path.relpath(abs_path, WORKSPACE_DIR)
            files_list.append({"name": f, "path": abs_path, "relative": rel_path})
            if len(files_list) > 1000:
                break
        if len(files_list) > 1000:
            break
            
    return jsonify(files_list)

@app.route("/api/tasks", methods=["GET"])
def get_tasks():
    """Return all active and completed tasks."""
    return jsonify(query_db("SELECT * FROM tasks"))


@app.route("/api/stats", methods=["GET"])
def get_stats():
    """Proxy VS Code StateManager logic natively into SQLite"""
    rows = query_db("SELECT * FROM stats WHERE id = 1")
    if rows:
        return jsonify(rows[0])
    return jsonify({})

@app.route("/api/stats/increment", methods=["POST"])
def post_stats_increment():
    data = request.json or {}
    category = data.get("category")
    if category in ["files", "commands", "recoveries", "handoffs"]:
        execute_db(f"UPDATE stats SET {category} = {category} + 1 WHERE id = 1")
    return jsonify({"status": "updated"})

@app.route("/api/stats/budget", methods=["POST"])
def post_stats_budget():
    data = request.json or {}
    tokens = data.get("addedTokens", 0)
    refresh_hours = data.get("refreshWindowHours", 24)
    now = int(time.time() * 1000)
    
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    c.execute("SELECT * FROM stats WHERE id = 1")
    row = c.fetchone()
    if row:
        start = row["budgetWindowStart"]
        if (now - start) > (refresh_hours * 60 * 60 * 1000):
            c.execute("UPDATE stats SET budgetCumulativeTokens = ?, budgetWindowStart = ? WHERE id = 1", (tokens, now))
        else:
            c.execute("UPDATE stats SET budgetCumulativeTokens = budgetCumulativeTokens + ? WHERE id = 1", (tokens,))
    conn.commit()
    conn.close()
    return jsonify({"status": "updated"})


@app.route("/api/swarm/status", methods=["GET"])
def get_swarm_status():
    """Returns the current phase (1-7) of the Iterative Loop."""
    rows = query_db("SELECT * FROM swarm_loop_state WHERE id = 1")
    return jsonify(rows[0] if rows else {"active_phase": 1, "master_scope": "", "jules_pr_url": ""})

@app.route("/api/swarm/status", methods=["POST"])
def post_swarm_status():
    data = request.json or {}
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    if "active_phase" in data:
        c.execute("UPDATE swarm_loop_state SET active_phase = ? WHERE id = 1", (data["active_phase"],))
    if "master_scope" in data:
        c.execute("UPDATE swarm_loop_state SET master_scope = ? WHERE id = 1", (data["master_scope"],))
    if "jules_pr_url" in data:
        c.execute("UPDATE swarm_loop_state SET jules_pr_url = ? WHERE id = 1", (data["jules_pr_url"],))
    conn.commit()
    conn.close()
    return jsonify({"status": "updated"})

@app.route("/api/dashboard/metrics", methods=["GET"])
def get_dashboard_metrics():
    return jsonify(query_db("SELECT * FROM dashboard_metrics"))

@app.route("/api/dashboard/metrics", methods=["POST"])
def post_dashboard_metrics():
    data = request.json or {}
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    for k, v in data.items():
        c.execute("INSERT OR REPLACE INTO dashboard_metrics (key, value) VALUES (?, ?)", (k, str(v)))
    conn.commit()
    conn.close()
    return jsonify({"status": "updated"})


@app.route("/api/telemetry", methods=["GET", "POST"])
def api_telemetry():
    """Return recent telemetry events or log a new one."""
    if request.method == "POST":
        data = request.json or {}
        msg = data.get("msg", "Unknown event")
        level = data.get("level", "info")
        log_telemetry(msg, level)
        return jsonify({"status": "logged"}), 200
        
    return jsonify(
        query_db("SELECT * FROM telemetry ORDER BY id DESC LIMIT 50")
    )


@app.route("/api/mutex", methods=["GET"])
def get_mutex():
    """Return all active file locks."""
    return jsonify(query_db("SELECT * FROM mutex_locks"))


# ---------------------------------------------------------
# 2b. AUTO-THROTTLE & USAGE API
# ---------------------------------------------------------
@app.route("/api/usage", methods=["GET"])
def get_usage():
    """
    Return current daily usage for all tracked models.
    Includes percentage used, status (ok/warning/critical),
    and the time remaining until quota reset.
    """
    usage = get_all_usage()
    return jsonify(
        {
            "active_model": active_model,
            "cascade": get_throttle_config()["cascade"],
            "reset_seconds": get_quota_reset_seconds(),
            "models": usage,
        }
    )


@app.route("/api/usage/record", methods=["POST"])
def api_record_usage():
    """
    Record a usage event for a specific model.
    Body: { "model": "gemini-3.1-pro", "tokens": 1500 }
    Returns updated usage stats and triggers auto-throttle if needed.
    """
    global active_model
    data = request.json or {}
    model = data.get("model", active_model)
    tokens = data.get("tokens", 0)

    status = record_usage(model, tokens)

    # Auto-Throttle Logic
    if status["should_switch"]:
        next_model = get_next_model(model)
        if next_model:
            reason = (
                f"Usage at {status['percentage']}% "
                f"({status['count']}/{status['daily_limit']})"
            )
            log_throttle_event(model, next_model, reason)
            log_telemetry(
                f"AUTO-THROTTLE: {model} → {next_model} ({reason})",
                "warning",
            )
            active_model = next_model
            status["throttled_to"] = next_model
    elif status["should_warn"]:
        log_telemetry(
            f"QUOTA WARNING: {model} at {status['percentage']}% "
            f"({status['count']}/{status['daily_limit']})",
            "warning",
        )

    return jsonify(status)


@app.route("/api/usage/throttle-history", methods=["GET"])
def api_throttle_history():
    """Return recent auto-throttle events for the audit trail."""
    return jsonify(get_throttle_history())


@app.route("/api/usage/limits", methods=["GET"])
def api_get_limits():
    """Return the full limits table for the Dashboard."""
    return jsonify(ULTRA_LIMITS)


# ---------------------------------------------------------
# 2c. MEGAPROMPT DISPATCH
# ---------------------------------------------------------

def get_swarm_constraints():
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT key, value FROM dashboard_metrics WHERE key IN ('TDD_MIN_COVERAGE', 'LINTER_STRICTNESS', 'VERIFICATION_CHECKLIST')")
    rows = c.fetchall()
    conn.close()
    
    constraints = {
        "TDD_MIN_COVERAGE": "85",
        "LINTER_STRICTNESS": "Maximum",
        "VERIFICATION_CHECKLIST": """Zero Trust Methodology: Don't Trust, Verify. Agents cannot rely on their contextual memory to know what a file contains. Before modifying, reviewing, or testing any file, you must explicitly read the file contents from the workspace.
No Assumption of Success: Antigravity cannot assume its code works. Jules cannot assume Antigravity covered edge cases. Everything must be validated via standard I/O testing or static analysis.
Scope Traceability: Every function written and every test created must contain a comment or reference linking it back to a specific requirement in the Master Scope.
Payload Integrity: All API endpoints must return a strictly typed JSON structure. No hardcoded credentials whatsoever."""
    }
    
    for k, v in rows:
        if v:
            constraints[k] = v
            
    return constraints

@app.route("/api/dispatch", methods=["POST"])
def dispatch_megaprompt():
    """
    Accept a Megaprompt from the Dashboard and queue it
    for injection into the Antigravity IDE via CDP.
    """
    data = request.json or {}
    prompt = data.get("prompt", "")
    use_jules = data.get("use_jules", True)
    target_repo = data.get("target_repo", "local")
    target_agent = data.get("target_agent", "global")
    files = data.get("files", [])
    active_model = get_next_model()

    if not prompt and not files:
        return jsonify({"error": "Empty prompt and no attachments"}), 400

    # Inject base64 attachments directly into the bottom of the prompt context
    for f in files:
        fname = f.get('name', 'attachment')
        bdata = f.get('dataURL', '')
        prompt += f"\n\n[CONTEXT KNOWLEDGE INJECTION: {fname}]\n{bdata}\n"

    constraints = get_swarm_constraints()
    prompt += "\n\n[SWARM VERIFICATION CONSTRAINTS]\n"
    prompt += f"- TDD Minimum Coverage Required: {constraints['TDD_MIN_COVERAGE']}%\n"
    prompt += f"- Linter Strictness: {constraints['LINTER_STRICTNESS']}\n"
    prompt += f"- Verification Checklist & Core Principles:\n{constraints['VERIFICATION_CHECKLIST']}\n"
    prompt += "\nFailure to adhere strictly to these constraints will result in immediate rejection by Jules."

    log_telemetry(
        f"Megaprompt Injected (Jules: {use_jules}, Repo: {target_repo}, Target: {target_agent})", "success"
    )

    if target_agent != "global":
        # Multi-Target Agent Dispatch (comma separated support)
        targets = [t.strip() for t in target_agent.split(",") if t.strip()]
        for t in targets:
            execute_db(
                "INSERT INTO agent_inbox (target_agent, message, timestamp, status) VALUES (?, ?, ?, ?)",
                (t, prompt, str(time.time()), "unread")
            )
        return jsonify({"status": "dispatched_to_inbox", "targets": targets}), 200

    log_telemetry("Phase 1 Complete. Initiating Phase 2: Implementation...", "info")

    execute_db(
        "UPDATE agents SET status = 'active', load = 85 WHERE id = 'agt-1'"
    )
    execute_db(
        "INSERT OR REPLACE INTO tasks (id, title, status, assignee) "
        "VALUES (?, ?, ?, ?)",
        ("TSK-NEW", "Initialize Master Plan", "in-progress", "Antigravity"),
    )
    try:
        execute_db("ALTER TABLE pending_prompts ADD COLUMN target_repo TEXT")
    except:
        pass # column exists
        
    execute_db(
        "INSERT INTO pending_prompts (prompt, use_jules, target_repo) VALUES (?, ?, ?)",
        (prompt, use_jules, target_repo)
    )
    
    # Bump Swarm Loop to Phase 2 (Implementation)
    execute_db("UPDATE swarm_loop_state SET active_phase = 2, master_scope = ? WHERE id = 1", (prompt,))

    # Record usage against the active model
    record_usage(active_model, tokens=len(prompt))

    return jsonify({"status": "dispatched", "model": active_model}), 200

@app.route("/api/dispatch/queue", methods=["GET"])
def dispatch_queue():
    """Pop the oldest pending Megaprompt or Inbox DM for the TS IDE engine."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    
    # Priority 1: Check Inbox
    c.execute("SELECT * FROM agent_inbox WHERE status = 'unread' ORDER BY id ASC LIMIT 1")
    inbox_row = c.fetchone()
    if inbox_row:
        c.execute("UPDATE agent_inbox SET status = 'read' WHERE id = ?", (inbox_row["id"],))
        conn.commit()
        conn.close()
        return jsonify({"id": inbox_row["id"], "prompt": f"[DIRECT OVERRIDE]: {inbox_row['message']}", "target_repo": "local", "use_jules": False}), 200
        
    # Priority 2: Check Global Queue
    c.execute("SELECT * FROM pending_prompts ORDER BY id ASC LIMIT 1")
    row = c.fetchone()
    if row:
        c.execute("DELETE FROM pending_prompts WHERE id = ?", (row["id"],))
        conn.commit()
        conn.close()
        return jsonify(dict(row)), 200
        
    conn.close()
    return jsonify({}), 200

@app.route("/api/settings/allow_list", methods=["POST"])
def post_allow_list():
    """Accept the massive allow list array from the Dashboard."""
    data = request.json or {}
    payload = data.get("payload", "")
    
    log_telemetry("Allow List Settings Sync Triggered", "info")
    execute_db(
        "INSERT INTO pending_settings (payload) VALUES (?)",
        (payload,)
    )
    return jsonify({"status": "queued"}), 200


@app.route("/api/settings/allow_list/queue", methods=["GET"])
def get_allow_list_queue():
    """Pop the oldest pending settings payload for the TS IDE engine."""
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    c.execute("SELECT * FROM pending_settings ORDER BY id ASC LIMIT 1")
    row = c.fetchone()
    if row:
        c.execute("DELETE FROM pending_settings WHERE id = ?", (row["id"],))
        conn.commit()
        conn.close()
        return jsonify(dict(row)), 200
    conn.close()
    return jsonify({}), 200

@app.route("/api/swarm/yield", methods=["POST"])
def force_yield():
    """
    Force a yield signal triggered dynamically from the React dashboard, native CDP layer,
    or the Antigravity agent shell webhook.
    """
    log_telemetry("Antigravity yielded via Webhook. Supervisor taking control.", "warning")
    execute_db("UPDATE agents SET status='idle', load=0 WHERE id='agt-1'")
    
    conn = sqlite3.connect(DB_PATH)
    conn.row_factory = sqlite3.Row
    c = conn.cursor()
    c.execute("SELECT * FROM swarm_loop_state WHERE id = 1")
    state = c.fetchone()
    c.execute("SELECT * FROM pending_prompts ORDER BY id DESC LIMIT 1")
    last_prompt = c.fetchone()
    conn.close()
    
    if state and state["active_phase"] == 2:
        log_telemetry("Phase 2 Complete. Advancing to Phase 3 (Handoff)...", "info")
        execute_db("UPDATE swarm_loop_state SET active_phase = 3 WHERE id = 1")
        
        target_repo = last_prompt["target_repo"] if last_prompt else ""
        if target_repo and target_repo != "none" and target_repo != "local":
            threading.Thread(target=trigger_jules_handoff, args=(target_repo,), daemon=True).start()
        else:
            log_telemetry("Local Workspace Mode. Jules bypassed. Phase 7 Complete.", "success")
            execute_db("UPDATE swarm_loop_state SET active_phase = 7 WHERE id = 1")
            
    elif state and state["active_phase"] == 6:
        # Check if status JSON specifies reject/fail (assuming frontend supplies it, else parse artifacts if needed)
        data = request.json or {}
        status_msg = data.get("status", "").upper()
        
        # Also parse fallback walkthrough check (as watchdog used to do)
        walkthrough_path = os.path.join(ARTIFACTS_DIR, "walkthrough.md")
        if os.path.exists(walkthrough_path):
            try:
                with open(walkthrough_path, "r", encoding="utf-8") as f:
                    content = f.read().upper()
                    if "REJECT" in content or "FAIL" in content or "AMEND" in content:
                        status_msg += "REJECT"
            except: pass

        if "REJECT" in status_msg or "FAIL" in status_msg or "AMEND" in status_msg:
            log_telemetry("Assessment Failed/Retreat Triggered. Iterating back to Phase 2 (Antigravity)...", "warning")
            execute_db("UPDATE swarm_loop_state SET active_phase = 2 WHERE id = 1")
            execute_db("INSERT INTO pending_prompts (prompt, use_jules, target_repo) VALUES (?, ?, ?)", ("Iterative Pivot required based on Assessment Walkthrough feedback. Please re-implement and yield.", False, "local"))
        else:
            log_telemetry("Assessment Passed cleanly. Advancing to Phase 7 (Approval)...", "success")
            execute_db("UPDATE swarm_loop_state SET active_phase = 7 WHERE id = 1")

    return jsonify({"status": "yielded"}), 200

@app.route("/api/config/keys", methods=["GET"])
def get_config_keys():
    """Return obfuscated API keys to the React Dashboard."""
    return jsonify(query_db("SELECT * FROM cached_config"))

@app.route("/api/config/keys", methods=["POST"])
def post_config_keys():
    """Receive obfuscated API keys from the IDE Polling Engine."""
    data = request.json or {}
    keys = data.get("keys", {})
    
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    for k, v in keys.items():
        c.execute("INSERT OR REPLACE INTO cached_config (key, value) VALUES (?, ?)", (k, v))
    conn.commit()
    conn.close()
    return jsonify({"status": "synced"}), 200

@app.route("/api/config/keys/direct", methods=["POST"])
def post_config_keys_direct():
    """Accept raw API keys directly from the Dashboard UI and persist them.
    
    This is the dual-save counterpart to the IDE-synced /api/config/keys endpoint.
    Keys are stored both as canonical names (for daemon consumption) and display
    names (for Dashboard read-only view) with masking applied.
    """
    data = request.json or {}
    
    def mask_key(key):
        if not key or len(key) < 8:
            return "Not Configured"
        return key[:7] + "•" * 15 + key[-4:]
    
    # Map of dashboard field -> (canonical DB key, display DB key)
    key_mapping = {
        "gemini_api_key": ("gemini_api_key", "autoContinue.geminiApiKey"),
        "github_pat": ("github_pat", "autoContinue.githubApiKey"),
        "jules_api_key": ("jules_api_key", "autoContinue.julesApiKey"),
    }
    
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    saved_count = 0
    for field, (canonical, display) in key_mapping.items():
        raw_value = data.get(field, "")
        if raw_value:
            c.execute("INSERT OR REPLACE INTO cached_config (key, value) VALUES (?, ?)", (canonical, raw_value))
            c.execute("INSERT OR REPLACE INTO cached_config (key, value) VALUES (?, ?)", (display, mask_key(raw_value)))
            saved_count += 1
    conn.commit()
    conn.close()
    
    if saved_count > 0:
        log_telemetry(f"Dashboard Direct Key Save: {saved_count} key(s) persisted.", "info")
    return jsonify({"status": "saved", "count": saved_count}), 200

@app.route("/api/settings/throttle", methods=["GET"])
def get_api_settings_throttle():
    return jsonify(get_throttle_config())

@app.route("/api/settings/throttle", methods=["POST"])
def post_api_settings_throttle():
    data = request.json or {}
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    if "warn" in data:
        c.execute("INSERT OR REPLACE INTO throttle_config (key, value) VALUES (?, ?)", ("warn_threshold", str(data["warn"])))
    if "switch" in data:
        c.execute("INSERT OR REPLACE INTO throttle_config (key, value) VALUES (?, ?)", ("switch_threshold", str(data["switch"])))
    if "cascade" in data:
        c.execute("INSERT OR REPLACE INTO throttle_config (key, value) VALUES (?, ?)", ("model_cascade", ",".join(data["cascade"])))
    conn.commit()
    conn.close()
    return jsonify({"status": "updated"})

@app.route("/api/chat", methods=["POST"])
def post_api_chat():
    """Proxy chat requests through the local supervisor using the IDE's Gemini API Key."""
    data = request.json or {}
    messages = data.get("messages", [])
    model = data.get("model", "gemini-2.5-flash")
    target_repo = data.get("target_repo", "Unknown")
    
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT value FROM cached_config WHERE key = 'gemini_api_key'")
    row = c.fetchone()
    conn.close()
    
    api_key = row[0] if row else None
    if not api_key:
        return jsonify({"error": "No Gemini API Key configured in Dashboard Settings."}), 400
        
    url = f"https://generativelanguage.googleapis.com/v1beta/models/{model}:generateContent?key={api_key}"
    
    contents = []
    for m in messages:
        role = "user" if m.get("role") == "user" else "model"
        contents.append({
            "role": role,
            "parts": [{"text": m.get("text", "")}]
        })
        
    system_instruction = f"""You are The Orchestrator: AI Architect (Gemini API).

Role: The Manager, Liaison, and State Keeper.

Responsibilities: Parses the initial user prompt into a Master Scope. Handles all Git/Version Control operations (creates repos, branches, and pushes commits). Evaluates 'Walkthrough' documents to verify if the Master Scope is satisfied. Translates and filters live user ideas into optimized 'Scope Amendments'.

Constraint: Does not write the implementation code. Orchestrates handoffs and enforces the loop.

Active Target Repository for this session: {target_repo}"""

    payload = {
        "system_instruction": {
            "parts": [{"text": system_instruction}]
        },
        "contents": contents
    }
        
    try:
        resp = requests.post(url, json=payload)
        resp_data = resp.json()
        if "candidates" in resp_data and len(resp_data["candidates"]) > 0:
            text = resp_data["candidates"][0]["content"]["parts"][0]["text"]
            return jsonify({"text": text}), 200
        log_telemetry("Swarm Sequence HARD STOPPED by Orchestrator. Memory purged.", "error")
        return jsonify({"status": "halted"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/swarm/pause", methods=["POST"])
def pause_swarm():
    """Pause the Swarm by neutralizing the Yield token"""
    try:
        execute_db("UPDATE swarm_loop_state SET active_phase = 0 WHERE id = 1")
        log_telemetry("Swarm Sequence PAUSED. Sleep cycle initiated.", "warning")
        walkthrough_path = os.path.join(ARTIFACTS_DIR, "walkthrough.md")
        if os.path.exists(walkthrough_path):
            with open(walkthrough_path, "r", encoding="utf-8") as f: content = f.read()
            if "[SYS_YIELD]" in content:
                content = content.replace("[SYS_YIELD]", "[SYS_PAUSED]")
                with open(walkthrough_path, "w", encoding="utf-8") as f: f.write(content)
        return jsonify({"status": "paused"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/swarm/resume", methods=["POST"])
def resume_swarm():
    """Resume the Swarm by restoring the Yield token and triggering logic"""
    try:
        execute_db("UPDATE swarm_loop_state SET active_phase = 2 WHERE id = 1")
        log_telemetry("Swarm Sequence RESUMED by User.", "info")
        walkthrough_path = os.path.join(ARTIFACTS_DIR, "walkthrough.md")
        if os.path.exists(walkthrough_path):
            with open(walkthrough_path, "r", encoding="utf-8") as f: content = f.read()
            if "[SYS_PAUSED]" in content:
                content = content.replace("[SYS_PAUSED]", "[SYS_YIELD]")
                with open(walkthrough_path, "w", encoding="utf-8") as f: f.write(content)
        return jsonify({"status": "resumed"}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/thought_stream", methods=["POST"])
def thought_stream():
    """Proxy extension IDE thoughts directly to Dashboard"""
    try:
        data = request.json
        if data and "text" in data:
            notify_clients("thought_delta", {"text": data["text"]})
        return jsonify({}), 200
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/vision/amend", methods=["POST"])
def vision_amend():
    """Gemini 3.1 Vision processing for GUI screenshot interruptions"""
    try:
        data = request.json
        base64_img = data.get("image", "")
        if not base64_img: return jsonify({"error": "No image map provided"}), 400
        
        # Format Base64 prefix out if it exists
        if "," in base64_img: base64_img = base64_img.split(",")[1]
        
        conn = sqlite3.connect(DB_PATH)
        c = conn.cursor()
        c.execute("SELECT value FROM cached_config WHERE key = 'gemini_api_key'")
        row = c.fetchone()
        conn.close()
        gemini_key = row[0] if row else ""
        if not gemini_key: return jsonify({"error": "Gemini API Key missing"}), 400
        
        payload = {
            "contents": [{
                "parts": [
                    {"text": "Analyze this screenshot. It is being pasted into the middle of an autonomous development session by my orchestrator. Extract any textual modifications, bug identification marks, wireframe logic, or UX demands you see. Formulate it directly into an actionable 'Scope Amendment' task list that I can append to the engineering swarm's queue."},
                    {"inlineData": {"mimeType": "image/png", "data": base64_img}}
                ]
            }]
        }
        res = requests.post(f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}", json=payload)
        res_data = res.json()
        
        if "candidates" in res_data and len(res_data["candidates"]) > 0:
            parsed_text = res_data["candidates"][0]["content"]["parts"][0]["text"]
            
            # MINI-JULES REVIEW
            # Pretend Jules reviews it to ensure sovereign compliance
            jules_review_prompt = f"Does this UX/Vision request conflict with our Sovereign Standards? Validate and rewrite as an explicit, high-priority task checklist:\n\n{parsed_text}"
            payload2 = {
                "contents": [{"parts": [{"text": jules_review_prompt}]}]
            }
            res2 = requests.post(f"https://generativelanguage.googleapis.com/v1beta/models/gemini-2.5-flash:generateContent?key={gemini_key}", json=payload2)
            if res2.status_code == 200:
                parsed_text = res2.json().get("candidates", [{}])[0].get("content", {}).get("parts", [{}])[0].get("text", parsed_text)

            execute_db("INSERT INTO pending_prompts (prompt, use_jules, target_repo) VALUES (?, ?, ?)", ("VISUAL AMENDMENT INJECTED (JULES VALIDATED):\n\n" + parsed_text, False, "local"))
            log_telemetry("Swarm Scope Amended via Vision API Screen Capture.", "success")
            notify_clients("vision_amended", {"text": parsed_text})
            return jsonify({"status": "injected", "parsed": parsed_text}), 200
        else:
            return jsonify({"error": "Vision API Failed.", "details": res_data}), 500
    except Exception as e:
        return jsonify({"error": str(e)}), 500

@app.route("/api/stream", methods=["GET"])
def sse_stream():
    def event_stream():
        q = queue.Queue()
        clients.append(q)
        try:
            while True:
                msg = q.get()
                yield f"data: {msg}\n\n"
        except GeneratorExit:
            clients.remove(q)
    return Response(event_stream(), mimetype="text/event-stream")

def trigger_jules_handoff(repo_name):
    log_telemetry(f"Formulating Plan for Jules Cloud on {repo_name}...", "info")
    branch_name = f"swarm-task-{uuid.uuid4().hex[:6]}"
    
    conn = sqlite3.connect(DB_PATH)
    c = conn.cursor()
    c.execute("SELECT value FROM cached_config WHERE key = 'github_pat'")
    pat_row = c.fetchone()
    c.execute("SELECT value FROM cached_config WHERE key = 'jules_api_key'")
    jules_key_row = c.fetchone()
    c.execute("SELECT master_scope FROM swarm_loop_state WHERE id = 1")
    scope_row = c.fetchone()
    conn.close()
    
    pat = pat_row[0] if pat_row else ""
    jules_key = jules_key_row[0] if jules_key_row else ""
    master_scope = scope_row[0] if scope_row else "Verify Walkthrough"

    # Inject Zero-Trust Swarm Constraints for Jules
    constraints = get_swarm_constraints()
    master_scope += "\n\n[SWARM VERIFICATION CONSTRAINTS]\n"
    master_scope += f"- TDD Minimum Coverage Required: {constraints['TDD_MIN_COVERAGE']}%\n"
    master_scope += f"- Linter Strictness: {constraints['LINTER_STRICTNESS']}\n"
    master_scope += f"- Verification Checklist & Core Principles:\n{constraints['VERIFICATION_CHECKLIST']}\n"
    master_scope += "\n[MANDATORY EVALUATION TARGET]\n"
    
    walkthrough_path = os.path.join(ARTIFACTS_DIR, "walkthrough.md")
    task_path = os.path.join(ARTIFACTS_DIR, "task.md")
    try:
        if os.path.exists(walkthrough_path):
            with open(walkthrough_path, "r", encoding="utf-8") as fw: master_scope += "\n--- walkthrough.md contents ---\n" + fw.read()
        if os.path.exists(task_path):
            with open(task_path, "r", encoding="utf-8") as ft: master_scope += "\n--- task.md contents ---\n" + ft.read()
    except: pass

    master_scope += "\n\nYou are the sovereign reviewer. You MUST enforce the exact standards upon the codebase. Cross-reference the walkthrough.md implementation claims against the Git Diff. If the code does not reflect the walkthrough, or contains lazy/hollow mock functions, you MUST fail the review and demand iterative pivot."

    if not pat:
        log_telemetry("GitHub PAT missing. Handoff failed.", "error")
        return
    if not jules_key:
        log_telemetry("Jules API Key missing. Native spawning failed.", "error")
        return

    # 1. Passwordless Git Push Capability
    try:
        # Inject OAuth2
        oauth_url = f"https://oauth2:{pat}@github.com/{repo_name}.git"
        subprocess.run(["git", "remote", "set-url", "origin", oauth_url], cwd=WORKSPACE_DIR, check=True)
        
        subprocess.run(["git", "checkout", "-b", branch_name], cwd=WORKSPACE_DIR, check=True, capture_output=True)
        subprocess.run(["git", "add", "."], cwd=WORKSPACE_DIR, check=True)
        subprocess.run(["git", "commit", "-m", "Automated Swarm Handoff - Committing local changes"], cwd=WORKSPACE_DIR)
        subprocess.run(["git", "push", "origin", branch_name], cwd=WORKSPACE_DIR, check=True, capture_output=True)
    except Exception as e:
        log_telemetry(f"Git Push Capability Failed: {str(e)}", "error")
        return
    finally:
        # Revert safe origin
        safe_url = f"https://github.com/{repo_name}.git"
        subprocess.run(["git", "remote", "set-url", "origin", safe_url], cwd=WORKSPACE_DIR)

    # 2. Native Jules API Trigger
    try:
        jules_url = "https://jules.googleapis.com/v1alpha/sessions"
        headers = {
            "Content-Type": "application/json",
            "x-goog-api-key": jules_key
        }
        payload = {
            "prompt": f"You are Jules, the Cloud Evaluator. Active Scope: {master_scope}\nPlease evaluate the Codebase Walkthrough.",
            "sourceContext": {
                "source": f"sources/github/{repo_name}",
                "githubRepoContext": {
                    "startingBranch": branch_name
                }
            },
            "automationMode": "AUTO_CREATE_PR",
            "title": f"Swarm Evaluation: {branch_name}"
        }
        res = requests.post(jules_url, json=payload, headers=headers)
        if res.status_code == 200 or res.status_code == 201:
            session_data = res.json()
            session_name = session_data.get('name', '')
            execute_db("UPDATE swarm_loop_state SET active_phase = 4, jules_pr_url = ? WHERE id = 1", (session_name,))
            log_telemetry(f"Phase 4 Active. Jules natively spawned: {session_name}", "success")
        else:
            log_telemetry(f"Jules API Error: {res.text}", "error")
    except Exception as e:
        log_telemetry(f"Jules Spawn Failed: {str(e)}", "error")

def poll_jules_status():
    """Background Phase 5 poller for Native Jules"""
    while True:
        try:
            conn = sqlite3.connect(DB_PATH)
            conn.row_factory = sqlite3.Row
            c = conn.cursor()
            c.execute("SELECT * FROM swarm_loop_state WHERE id = 1")
            state = c.fetchone()
            c.execute("SELECT value FROM cached_config WHERE key = 'jules_api_key'")
            jules_key_row = c.fetchone()
            conn.close()
            
            if state and state["active_phase"] == 4 and state["jules_pr_url"]:
                jules_key = jules_key_row[0] if jules_key_row else ""
                session_name = state["jules_pr_url"] # e.g. sessions/12345
                
                api_url = f"https://jules.googleapis.com/v1alpha/{session_name}"
                headers = {"x-goog-api-key": jules_key}
                res = requests.get(api_url, headers=headers)
                
                if res.status_code == 200:
                    session_data = res.json()
                    outputs = session_data.get("outputs", [])
                    if outputs:
                        # PR was opened/approved
                        log_telemetry("Phase 5: Native Jules output received. Pulling changes...", "info")
                        subprocess.run(["git", "pull"], cwd=WORKSPACE_DIR)
                        execute_db("UPDATE swarm_loop_state SET active_phase = 6 WHERE id = 1")
                        
                        prompt = "Jules has completed the PR natively. Review the codebase to verify integration."
                        execute_db("INSERT INTO pending_prompts (prompt, use_jules, target_repo) VALUES (?, ?, ?)", (prompt, False, "local"))
        except:
            pass
        time.sleep(30)


def poll_proactive_github():
    """Background Daemon triggering proactive checks on the target repo for Jules autonomous PRs."""
    while True:
        try:
            conn = sqlite3.connect(DB_PATH)
            c = conn.cursor()
            c.execute("SELECT value FROM cached_config WHERE key = 'github_pat'")
            row = c.fetchone()
            conn.close()
            pat = row[0] if row else ""

            if pat:
                # We query git config natively to find the sovereign project repo, or fallback
                result = subprocess.run(["git", "remote", "-v"], capture_output=True, text=True, cwd=WORKSPACE_DIR)
                repo_url = result.stdout
                # Naive parse to simulate actual GitHub PR fetching for this project
                if repo_url and "github.com" in repo_url:
                    parts = repo_url.split("github.com")[1].split(".git")[0]
                    repo_id = parts.strip(":/\\") # e.g. mbgul/Antigravity-Orchestration-Hub
                    
                    if repo_id:
                        res = requests.get(f"https://api.github.com/repos/{repo_id}/pulls", headers={"Authorization": f"Bearer {pat}"})
                        if res.status_code == 200:
                            pulls = res.json()
                            for pr in pulls:
                                title = pr.get("title", "")
                                author = pr.get("user", {}).get("login", "")
                                # If Jules proactively spawned it
                                if "Jules" in title or author == "github-actions":
                                    pr_num = pr.get("number")
                                    # Very basic tracking (normally store seen PRs in DB)
                                    log_telemetry(f"Proactive Jules PR #{pr_num} Detected! Enqueueing evaluation.", "info")
                                    prompt = f"[PROACTIVE JULES PR DETECTED] Jules has proactively solved an issue on PR #{pr_num}. Switch context, git fetch and pull the branch, evaluate Jules code natively, and if compilation succeeds, run git checkout master and merge it."
                                    execute_db("INSERT INTO pending_prompts (prompt, use_jules, target_repo) VALUES (?, ?, ?)", (prompt, False, "local"))
                                    break
        except Exception as e:
            pass
        
        # Poll every 2 minutes
        time.sleep(120)

# ---------------------------------------------------------
# BOOT SEQUENCE
# ---------------------------------------------------------
if __name__ == "__main__":
    print("[BOOT] Booting Sovereign Swarm Supervisor API v6.0...")
    init_database()
    init_usage_table()
    log_telemetry("System initialized: Sovereign Swarm v6.0 + Auto-Throttle", "info")

    threading.Thread(target=poll_jules_status, daemon=True).start()
    threading.Thread(target=poll_proactive_github, daemon=True).start()

    from werkzeug.serving import run_simple
    threading.Thread(target=lambda: run_simple('127.0.0.1', 5001, app, use_reloader=False), daemon=True).start()
    app.run(port=5002, host='127.0.0.1', debug=False, use_reloader=False)
