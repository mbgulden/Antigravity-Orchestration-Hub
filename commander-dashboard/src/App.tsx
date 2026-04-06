import { useState, useEffect } from 'react';
import { Play, Hexagon, TerminalSquare, FileDigit, Cpu, Network, Zap, CheckCircle2, Shield, Globe, Server, Lock, ChevronDown, ChevronUp } from 'lucide-react';
import { ReactFlow, Background, Controls } from '@xyflow/react';
import type { Edge, Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import './App.css';
import './QuotaCenter.css';
import QuotaCenter from './QuotaCenter';
import SettingsModal from './components/SettingsModal';
import { MegaStream } from './components/MegaStream';
import { Settings as SettingsIcon } from 'lucide-react';

export interface AgentRecord {
  id: string;
  name: string;
  type: string;
  status: string;
  load: number;
  llm_router?: string;
}

/** Task record from the Supervisor API. */
interface TaskRecord {
  id: string;
  title: string;
  status: string;
  assignee: string;
}

/** Telemetry log entry from the Supervisor API. */
interface TelemetryEntry {
  id: number;
  time: string;
  level: string;
  msg: string;
}

/** Mutex lock record from the Supervisor API. */
interface MutexRecord {
  filepath: string;
  locked_by: string;
  sync_state: string;
}

const isReactDev = window.location.port === '5174';
const API_BASE = `http://localhost:${isReactDev ? 5002 : 5001}`;

function App() {
  const [megaprompt, setMegaprompt] = useState('');
  const [useJules, setUseJules] = useState(true);
  const [isDeploying, setIsDeploying] = useState(false);
  const [isBackendLive, setIsBackendLive] = useState(false);
  const [viewMode, setViewMode] = useState<'timeline' | 'graph'>('timeline');
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);

  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryEntry[]>([]);
  const [mutexes, setMutexes] = useState<MutexRecord[]>([]);
  const [activePhase, setActivePhase] = useState<number>(1);
  const [thoughtStream, setThoughtStream] = useState<string>("");
  const [showMindStream, setShowMindStream] = useState<boolean>(true);
  const [activeTab, setActiveTabState] = useState<'dashboard' | 'megastream'>(() => {
    return window.location.hash.includes('megastream') ? 'megastream' : 'dashboard';
  });

  const setActiveTab = (tab: 'dashboard' | 'megastream') => {
    setActiveTabState(tab);
    window.location.hash = tab === 'dashboard' ? '' : tab;
  };

  useEffect(() => {
    const handleHash = () => {
      setActiveTabState(window.location.hash.includes('megastream') ? 'megastream' : 'dashboard');
    };
    window.addEventListener('hashchange', handleHash);
    return () => window.removeEventListener('hashchange', handleHash);
  }, []);

  const [githubRepos, setGithubRepos] = useState<{name: string, full_name: string}[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [chatLog, setChatLog] = useState<{role: 'user'|'assistant', text: string}[]>([]);
  const [workspaceFiles, setWorkspaceFiles] = useState<{name: string, path: string, relative: string}[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [isInjecting, setIsInjecting] = useState(false);
  const [isThinking, setIsThinking] = useState(false);

  // Load Repo + File picker
  useEffect(() => {
    fetch(`${API_BASE}/api/files`).then(r=>r.json()).then(data => {
      if(Array.isArray(data)) setWorkspaceFiles(data);
    }).catch(()=>{});
  }, []);

  useEffect(() => {
    if (isSettingsOpen) return; // Avoid fetching while editing
    fetch(`${API_BASE}/api/config/keys`).then(r=>r.json()).then(data => {
      const pat = data.find((d:any) => d.key === 'github_pat')?.value;
      if(pat) {
        fetch('https://api.github.com/user/repos?per_page=100&sort=updated', {
          headers: {'Authorization': `Bearer ${pat}`}
        }).then(r=>r.json()).then(repos => {
          if(Array.isArray(repos)) setGithubRepos(repos);
        }).catch(()=>{});
      }
    }).catch(()=>{});
  }, [isSettingsOpen]);

  useEffect(() => {
    let active = true;
    const fetchConfig = { cache: "no-store" as RequestCache };
    const syncDashboard = async () => {
      try {
        const [agentRes, taskRes, teleRes, mutRes, statusRes] = await Promise.all([
          fetch(`${API_BASE}/api/agents`, fetchConfig),
          fetch(`${API_BASE}/api/tasks`, fetchConfig),
          fetch(`${API_BASE}/api/telemetry`, fetchConfig),
          fetch(`${API_BASE}/api/mutex`, fetchConfig),
          fetch(`${API_BASE}/api/swarm/status`, fetchConfig)
        ]);
        if (!active) return;
        setAgents(await agentRes.json());
        setTasks(await taskRes.json());
        setTelemetry(await teleRes.json());
        setMutexes(await mutRes.json());
        if (statusRes.ok) setActivePhase((await statusRes.json()).active_phase || 1);
        setIsBackendLive(true);
      } catch {
        setIsBackendLive(false);
      }
    };
    
    // Initial fetch
    syncDashboard();

    // SSE Real-time Hub Stream
    const sse = new EventSource(`${API_BASE}/api/stream`);
    sse.onmessage = (event) => {
        try {
            const val = JSON.parse(event.data);
            if (val.type === 'telemetry') {
                setTelemetry(prev => [...prev, val.data].slice(-100));
            } else if (val.type === 'thought_delta') {
                setThoughtStream(prev => prev + val.data.text);
                setShowMindStream(true);
            } else if (val.type === 'phase_change') {
                setActivePhase(val.data.phase);
            } else if (val.type === 'vision_amended') {
                syncDashboard();
            }
        } catch(e) {}
    };
    sse.onerror = () => {
        setIsBackendLive(false);
        sse.close();
        setTimeout(syncDashboard, 5000);
    };
    sse.onopen = () => setIsBackendLive(true);

    // Global Paste Listener (Advantage Lever 1)
    const handlePaste = async (e: ClipboardEvent) => {
        const items = e.clipboardData?.items;
        if (!items) return;
        for (let i = 0; i < items.length; i++) {
            if (items[i].type.startsWith("image/")) {
                const file = items[i].getAsFile();
                if (!file) continue;
                const reader = new FileReader();
                reader.onload = async (re) => {
                    if (window.confirm("Image detected! Inject into swarm via Gemini 3.1 Vision Analyzer?")) {
                        await fetch(`${API_BASE}/api/vision/amend`, {
                            method: "POST",
                            headers: {"Content-Type":"application/json"},
                            body: JSON.stringify({image: re.target?.result})
                        });
                    }
                };
                reader.readAsDataURL(file);
            }
        }
    };
    window.addEventListener('paste', handlePaste);

    return () => {
      active = false;
      sse.close();
      window.removeEventListener('paste', handlePaste);
    };
  }, []);

  /** Dispatch a dynamic payload mapped to a specific agent array, with optional base64 attachments */
  const handleDispatchAction = async (targetAgent: string, msg: string, files?: {name: string, dataURL: string, type: string}[]) => {
    if (!msg.trim() && (!files || files.length === 0)) return;
    try {
      await fetch(`${API_BASE}/api/dispatch`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ 
            prompt: msg, 
            use_jules: useJules,
            target_repo: selectedRepo,
            target_agent: targetAgent,
            files: files || []
        })
      });
    } catch (e) {
      console.error(`Dispatch to ${targetAgent} failed:`, e);
    }
  };

  /** Dispatch a Global Megaprompt to the Supervisor for injection. */
  const handleLaunch = async () => {
    if (!megaprompt.trim()) return;
    setIsDeploying(true);
    await handleDispatchAction('global', megaprompt);
    setMegaprompt('');
    setTimeout(() => setIsDeploying(false), 1000);
  };

  /** Dynamically map an LLM locally to a specific Agent/Persona */
  const handleRouterChange = async (agentId: string, model: string) => {
    try {
      await fetch(`${API_BASE}/api/agents/router`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: agentId, llm_router: model })
      });
      // Optimistic inline update
      setAgents(prev => prev.map(a => a.id === agentId ? { ...a, llm_router: model } : a));
    } catch (e) {
      console.error('Failed to route agent inference:', e);
    }
  };

  // Convert tasks to graph nodes dynamically
  const initialNodes: Node[] = tasks.map((t, idx) => ({
    id: t.id,
    position: { x: (idx % 2) * 250 + 50, y: idx * 100 + 50 },
    data: { label: t.title },
    style: {
      background: 'rgba(0,0,0,0.4)',
      color: '#fff',
      border: `1px solid ${t.status === 'completed' ? '#10b981' : '#6366f1'}`,
      borderRadius: '8px',
      padding: '10px'
    }
  }));

  const initialEdges: Edge[] = tasks.slice(1).map((t, idx) => ({
    id: `e-${tasks[idx].id}-${t.id}`,
    source: tasks[idx].id,
    target: t.id,
    animated: t.status !== 'completed',
    style: { stroke: '#6366f1' }
  }));

  // Context Score dynamically calculated
  const avgLoad = agents.length > 0
    ? (agents.reduce((acc, a) => acc + (a.load || 0), 0) / agents.length).toFixed(1)
    : "0.0";

  return (
    <div className="app-container dashboard-layout">
      
      <header className="header glass-panel">
        <div className="brand">
          <div className="logo-glow"><Hexagon /></div>
          <span className="brand-text">Swarm Commander</span>
        </div>
        <div className="header-stats">
          <a href="http://localhost:5000" target="_blank" rel="noreferrer" className="stat-badge hover-effect" title="View Network Topology">
            <Cpu size={16} /> Nodes: <span className="stat-value">{agents.length} Online</span>
          </a>
          <div className="stat-badge hover-effect" title="Average Network LLM Context Consumption">
            <Shield size={16} /> Context: <span className="stat-value">{avgLoad}%</span>
          </div>
          {useJules && (
            <div className="stat-badge jules-thread-badge hover-effect" title="Persistent Jules Identity ID">
              <Globe size={16} /> Session: <span className="stat-value">{selectedRepo ? `JLS-${selectedRepo.split('/')[1]?.substring(0,6).toUpperCase() || 'GH'}` : 'Awaiting Config'}</span>
            </div>
          )}
          <button className="stat-badge hover-effect" style={{ background: 'transparent', border: '1px solid rgba(255,255,255,0.1)', cursor: 'pointer', display: 'flex', alignItems: 'center' }} onClick={() => setIsSettingsOpen(true)}>
            <SettingsIcon size={16} /> <span className="stat-value">Settings</span>
          </button>
          <div className="stat-badge" style={{ borderColor: isBackendLive ? 'var(--success)' : 'var(--danger)', background: isBackendLive ? 'rgba(16, 185, 129, 0.05)' : 'rgba(239, 68, 68, 0.05)' }}>
            <div className={`status-dot ${!isBackendLive ? 'dot-dead' : ''}`} /> <span className="stat-value">{isBackendLive ? 'DB Bridge Active' : 'Offline'}</span>
          </div>
        </div>
      </header>

      {/* 7-PHASE SWARM STATUS TRACKER */}
      <div className="swarm-tracker glass-panel" style={{ gridColumn: '1 / -1', margin: '0 0px', padding: '12px', display: 'flex', justifyContent: 'space-between', alignItems: 'center' }}>
        {[
           { ph: 1, label: "1. Initiation" },
           { ph: 2, label: "2. Antigravity" },
           { ph: 3, label: "3. PR Handoff" },
           { ph: 4, label: "4. Cloud Jules" },
           { ph: 5, label: "5. Integration" },
           { ph: 6, label: "6. Assessment" },
           { ph: 7, label: "7. Approval" },
        ].map(step => (
            <div key={step.ph} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: activePhase >= step.ph ? 1 : 0.4 }}>
                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: activePhase === step.ph ? '#a78bfa' : (activePhase > step.ph ? '#10b981' : '#334155'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 'bold' }}>
                    {activePhase > step.ph ? '✓' : step.ph}
                </div>
                <div style={{ fontSize: '10px', marginTop: '4px', color: activePhase === step.ph ? '#a78bfa' : 'var(--text-secondary)' }}>{step.label}</div>
            </div>
        ))}
      </div>

      <div style={{display:'flex', gap: '8px', padding: '16px 24px 0 24px'}}>
        <button onClick={()=>setActiveTab('dashboard')} className={`flow-btn ${activeTab==='dashboard'?'active':''}`}>Tactical Dashboard</button>
        <button onClick={()=>setActiveTab('megastream')} className={`flow-btn ${activeTab==='megastream'?'active':''}`}>Mega-Stream Workspace</button>
      </div>

      {activeTab === 'dashboard' ? (
      <div style={{display: 'flex', gap: '24px', flex: 1, padding: '24px', minHeight: 0}}>
      <aside className="sidebar glass-panel">
        <div className="section-title"><Zap size={14} /> Execution Interface</div>
        <div className="exec-chat-container" style={{ flexGrow: 1, padding: '8px', background: 'rgba(0,0,0,0.2)', borderRadius: '4px', display: 'flex', flexDirection: 'column', gap: '8px', overflowY: 'auto', marginBottom: '8px', maxHeight: '30vh' }}>
          {chatLog.length === 0 ? (
             <div style={{ color: 'var(--text-secondary)', fontSize: '11px', textAlign: 'center', marginTop: '16px' }}>
                Spar with the Hive to plan your Execution.
             </div>
          ) : (
             chatLog.map((msg, i) => (
               <div key={i} style={{ 
                 background: msg.role === 'user' ? 'rgba(255,255,255,0.05)' : 'rgba(167, 139, 250, 0.1)', 
                 padding: '8px', borderRadius: '4px', fontSize: '12px', borderLeft: msg.role==='assistant' ? '2px solid #a78bfa' : 'none' 
               }}>
                 <strong style={{ opacity: 0.7 }}>{msg.role === 'user' ? 'You' : 'Architect Node'}:</strong>
                 <div style={{ marginTop: '4px', whiteSpace: 'pre-wrap' }}>{msg.text}</div>
                 {msg.role === 'assistant' && i === chatLog.length - 1 && (
                    <button disabled={isInjecting} onClick={() => setMegaprompt(msg.text)} style={{ marginTop: '8px', padding: '4px 8px', background: '#a78bfa', color: '#000', border: 'none', borderRadius: '4px', fontSize: '10px', cursor: 'pointer', fontWeight: 'bold' }}>Use This Draft</button>
                 )}
               </div>
             ))
          )}
        </div>

        <div className="megaprompt-box" style={{ position: 'relative' }}>
          <textarea 
            className="megaprompt-input" 
            placeholder={activePhase > 1 && activePhase < 7 ? "Type a SCOPE AMENDMENT here to pivot the active Swarm Loop..." : "Plan your Megaprompt... (Use 📎 to attach absolute file context)"}
            value={megaprompt}
            onChange={(e) => setMegaprompt(e.target.value)}
            disabled={isInjecting}
          />
          <div style={{ display: 'flex', gap: '8px', marginTop: '4px' }}>
            <div style={{ position: 'relative' }}>
                <button disabled={isInjecting} onClick={async () => {
                    if (workspaceFiles.length === 0) {
                        try {
                            const r = await fetch(`${API_BASE}/api/files`);
                            const data = await r.json();
                            if(Array.isArray(data)) setWorkspaceFiles(data);
                        } catch(e) {}
                    }
                    setShowFilePicker(!showFilePicker);
                }} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer' }}>📎 Attach File Context</button>
                {showFilePicker && workspaceFiles.length > 0 && (
                    <div style={{ position: 'absolute', bottom: '100%', left: 0, background: '#1e293b', border: '1px solid var(--border-color)', borderRadius: '4px', zIndex: 50, maxHeight: '200px', overflowY: 'auto', width: '250px', padding: '4px' }}>
                        {workspaceFiles.map(f => (
                            <div key={f.path} 
                               style={{ padding: '6px', fontSize: '11px', cursor: 'pointer', borderBottom: '1px solid rgba(255,255,255,0.05)', wordBreak: 'break-all' }}
                               onClick={() => {
                                   setMegaprompt(prev => prev + `\n[${f.name}](file:///${f.path.replace(/\\/g, '/')})\n`);
                                   setShowFilePicker(false);
                               }}>
                               {f.relative}
                            </div>
                        ))}
                    </div>
                )}
            </div>
            <button disabled={isInjecting || isThinking || !megaprompt.trim()} onClick={async () => {
                const query = (activePhase > 1 && activePhase < 7) ? `[SCOPE AMENDMENT]\n${megaprompt}` : megaprompt;
                setChatLog(p => [...p, {role: 'user', text: query}]);
                setMegaprompt('');
                setIsThinking(true);
                try {
                  const res = await fetch(`${API_BASE}/api/chat`, {
                    method: 'POST',
                    headers: {'Content-Type': 'application/json'},
                    body: JSON.stringify({messages: [...chatLog, {role: 'user', text: query}], target_repo: selectedRepo})
                  });
                  const data = await res.json();
                  if (data.text) {
                     setChatLog(p => [...p, {role: 'assistant', text: data.text}]);
                  } else {
                     setChatLog(p => [...p, {role: 'assistant', text: "Error: " + (data.error || "Unknown error")}]);
                  }
                } catch(e) {
                   setChatLog(p => [...p, {role: 'assistant', text: "Connection error to Supervisor Daemon."}]);
                }
                setIsThinking(false);
            }} style={{ background: 'rgba(255,255,255,0.1)', border: 'none', color: 'white', padding: '4px 8px', borderRadius: '4px', fontSize: '11px', cursor: 'pointer', marginLeft: 'auto' }}>{isThinking ? <Hexagon className="animate-spin" size={12} style={{display:'inline', marginRight:'4px'}} /> : ''} Ask AI Architect (Chat)</button>
          </div>
          
          <div style={{ borderTop: '1px solid rgba(255,255,255,0.05)', marginTop: '8px', paddingTop: '8px', display: 'flex', flexDirection: 'column', gap: '8px' }}>
              <label className="jules-toggle" title="Forces Jules verification step before local code execution">
                <input type="checkbox" checked={useJules} onChange={(e) => setUseJules(e.target.checked)} disabled={isInjecting} />
                <span className="toggle-slider"></span>
                <span className="toggle-label"><Globe size={14}/> Enforce Jules Cloud Review</span>
              </label>
              
              
              <div style={{ display: 'flex', flexDirection: 'column', gap: '4px' }}>
                <label style={{ fontSize: '11px', color: 'var(--text-secondary)' }}>Jules Action Repository Scope</label>
                <select 
                  value={selectedRepo} 
                  onChange={e => setSelectedRepo(e.target.value)}
                  disabled={!isBackendLive}
                  style={{ width: '100%', padding: '6px', background: 'rgba(0,0,0,0.5)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '4px', fontSize: '11px' }}
                >
                  <option value="none">None (Stand-By)</option>
                  <option value="local">Current Local Workspace</option>
                  {githubRepos.map(r => <option key={r.full_name} value={r.full_name}>GitHub: {r.full_name}</option>)}
                  {githubRepos.length === 0 && <option value="" disabled>--- Configure PAT to load GitHub Repos ---</option>}
                </select>
              </div>
          </div>

          <div style={{ display: 'flex', gap: '8px', marginTop: '12px' }}>
            <button className="btn-launch" onClick={() => { setIsInjecting(true); handleLaunch(); }} disabled={isDeploying || !isBackendLive} style={{ flex: 1 }}>
              {isDeploying ? <Hexagon className="animate-spin" /> : <Play size={18} fill="currentColor" />}
              {isDeploying ? 'DECOMPOSING DAG...' : (activePhase === 0 ? 'LOCKED: PAUSED' : (isInjecting ? 'SEQUENCE IN PROGRESS' : 'INJECT DIRECTLY TO SWARM'))}
            </button>
            <button onClick={async () => { 
                try {
                   if (activePhase === 0) {
                       await fetch(`${API_BASE}/api/swarm/resume`, { method: 'POST' });
                       setIsInjecting(true);
                   } else {
                       await fetch(`${API_BASE}/api/swarm/pause`, { method: 'POST' });
                   }
                } catch(e) {}
            }} style={{ padding: '0 16px', background: activePhase === 0 ? 'rgba(16, 185, 129, 0.1)' : 'rgba(234, 179, 8, 0.1)', color: activePhase === 0 ? '#10b981' : '#eab308', border: `1px solid ${activePhase === 0 ? 'rgba(16, 185, 129, 0.3)' : 'rgba(234, 179, 8, 0.3)'}`, borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }}>
             {activePhase === 0 ? 'RESUME' : 'PAUSE'}
            </button>
            <button onClick={async () => { 
                setIsInjecting(false); 
                setMegaprompt(''); 
                try {
                   await fetch(`${API_BASE}/api/swarm/halt`, { method: 'POST' });
                } catch(e) {}
            }} style={{ padding: '0 16px', background: 'rgba(239, 68, 68, 0.1)', color: '#ef4444', border: '1px solid rgba(239, 68, 68, 0.3)', borderRadius: '4px', cursor: 'pointer', fontSize: '11px', fontWeight: 'bold' }} title="Hard Stop / Purge Queue">
             HALT
            </button>
          </div>
        </div>

        <div className="section-title" style={{ marginTop: '24px' }}><Network size={14} /> Global Agent Hive</div>
        <div className="agent-roster">
          {agents.filter(ag => useJules || ag.name !== 'GitHub Jules').map(ag => {
            const isExp = expandedAgent === ag.id;
            return (
              <div 
                key={ag.id} 
                className={`agent-card interactive-card ${ag.type === 'remote' ? 'jules-tier' : ''}`}
                onClick={() => setExpandedAgent(isExp ? null : ag.id)}
                title="Click to toggle agent telemetry parameters"
              >
                <div className="agent-header">
                  <span className="agent-name">
                    {ag.type === 'remote' ? <Globe size={14} /> : <Server size={14} />} 
                    {ag.name}
                  </span>
                  <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                    <span className={`agent-status status-${ag.status}`}>{ag.status}</span>
                    {isExp ? <ChevronUp size={14} color="#666" /> : <ChevronDown size={14} color="#666" />}
                  </div>
                </div>
                
                {isExp && (
                  <div className="agent-expanded-info">
                     <div><strong>Sub-Routine:</strong> {ag.type === 'remote' ? 'Awaiting cloud sync' : 'Parsing context maps'}</div>
                     <div><strong>Memory Usage:</strong> {(Math.random() * 50 + 10).toFixed(1)} MB</div>
                     <div style={{ marginTop: '12px' }}>
                        <strong>Inference Router:</strong>
                        <select 
                          value={ag.llm_router || 'gemini-3-flash'}
                          onChange={(e) => handleRouterChange(ag.id, e.target.value)}
                          onClick={(e) => e.stopPropagation()}
                          onMouseDown={(e) => e.stopPropagation()}
                          className="llm-router-select"
                          style={{ marginLeft: '8px', padding: '4px', background: 'rgba(0,0,0,0.5)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '4px', position: 'relative', zIndex: 10 }}
                        >
                           {ag.name === 'GitHub Jules' ? (
                             <>
                               <option value="gemini-3.1-pro">Pro 3.1</option>
                               <option value="gemini-3-flash">Flash 3</option>
                             </>
                           ) : (
                             <>
                               <option value="gemini-3.1-pro">Pro 3.1</option>
                               <option value="gemini-thinking">Thinking</option>
                               <option value="gemini-3-flash">Flash 3</option>
                               <option value="gemini-2.5-flash">Flash 2.5</option>
                               <option value="gemini-2.5-flash-lite">Flash Lite</option>
                               <option value="deep-research">Deep Research</option>
                             </>
                           )}
                        </select>
                     </div>
                     <div style={{ marginTop: '12px' }} onClick={e => e.stopPropagation()} onMouseDown={e => e.stopPropagation()}>
                        <strong>Direct Message Protocol:</strong>
                        <div style={{display:'flex', gap:'4px', marginTop:'4px'}}>
                           <input type="text" id={`dm-${ag.id}`} placeholder={`Message ${ag.name}...`} style={{flex:1, padding:'4px', fontSize:'10px', background:'rgba(0,0,0,0.5)', border:'1px solid var(--border-color)', color:'white', borderRadius:'2px'}} />
                           <button onClick={(e) => {
                             e.stopPropagation();
                             const input = document.getElementById(`dm-${ag.id}`) as HTMLInputElement;
                             if(input && input.value) { handleDispatchAction(ag.id, input.value); input.value = ''; }
                           }} style={{padding:'4px 8px', background:'var(--accent-primary)', border:'1px solid rgba(255,255,255,0.2)', color:'#fff', textShadow: '0 1px 2px rgba(0,0,0,0.8)', fontSize:'10px', fontWeight:'bold', borderRadius:'2px', cursor:'pointer'}}>SEND</button>
                        </div>
                     </div>
                  </div>
                )}
                
                {ag.status === 'active' && !isExp && (
                  <div className="progress-bar-container">
                    <div className={`progress-bar ${ag.type === 'remote' ? 'jules-bar' : ''}`} style={{ width: `${ag.load || 10}%` }} />
                  </div>
                )}
              </div>
            );
          })}
          {!isBackendLive && <div className="offline-msg">Awaiting Backend Link...</div>}
        </div>
      </aside>

      <main className="main-flow glass-panel">
        <div className="flow-header">
          <h2 style={{ fontSize: '1.2rem', color: 'var(--text-primary)' }}>Live Execution Fabric</h2>
          <div className="flow-controls">
            <button className={`flow-btn ${viewMode === 'timeline' ? 'active' : ''}`} onClick={() => setViewMode('timeline')}>Timeline View</button>
            <button className={`flow-btn ${viewMode === 'graph' ? 'active' : ''}`} onClick={() => setViewMode('graph')}>Dependency Graph</button>
          </div>
        </div>
        
        {viewMode === 'timeline' ? (
          <div className="task-board">
            {tasks.length === 0 && <div className="empty-state">No Active Dispatches</div>}
            {tasks.map(task => (
              <div key={task.id} className={`task-item ${task.status === 'completed' ? 'completed' : ''} ${task.status === 'jules-verification' ? 'task-jules' : ''} interactive-item`}>
                <div className="task-header">
                  <span className="task-title">{task.title}</span>
                  {task.status === 'completed' 
                    ? <CheckCircle2 color="var(--success)" size={20} />
                    : <span className="task-assignee">{task.assignee}</span>
                  }
                </div>
                <span className="task-desc">Task ID: {task.id}</span>
                {task.status === 'jules-verification' && <span className="jules-task-subtext">Waiting on cloud review and remote pull...</span>}
              </div>
            ))}
          </div>
        ) : (
          <div style={{ flex: 1, border: '1px solid var(--border-color)', borderRadius: '12px', background: '#050505', overflow: 'hidden' }}>
            <ReactFlow nodes={initialNodes} edges={initialEdges}>
              <Background gap={12} size={1} />
              <Controls />
            </ReactFlow>
          </div>
        )}
        {showMindStream && thoughtStream && (
           <div style={{position: 'fixed', bottom: 20, right: 350, width: 400, height: 300, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)', border: '1px solid var(--accent-primary)', borderRadius: 12, padding: 12, zIndex: 9999, overflow: 'auto', display: 'flex', flexDirection: 'column'}}>
               <div style={{display:'flex', justifyContent:'space-between', marginBottom: 8, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 4}}>
                  <span style={{fontSize: 12, fontWeight: 'bold', color: 'var(--accent-primary)'}}>Antigravity Live Stream (CDP)</span>
                  <button onClick={() => setShowMindStream(false)} style={{background:'transparent', border:'none', color:'white', cursor:'pointer'}}>&times;</button>
               </div>
               <div style={{flex: 1, whiteSpace:'pre-wrap', fontSize: 11, color: '#bbb', overflowY: 'auto', fontFamily: 'monospace'}}>{thoughtStream.length > 3000 ? thoughtStream.slice(-3000) : thoughtStream}</div>
           </div>
        )}
      </main>

      <aside className="right-panel glass-panel">
        {/* === QUOTA CENTER (NEW) === */}
        <QuotaCenter />
        
        <div className="section-title" style={{ marginTop: '16px' }}><FileDigit size={14} /> Active Mutex Locks</div>
        <div className="file-tree">
          {mutexes.map((m, i) => (
             <div key={i} className="file-item interactive-item" title={`Locked by ${m.locked_by}`}>
               <Lock size={14}/> {m.filepath} 
               <span className={`sync-status ${m.sync_state}`}>{m.sync_state}</span>
             </div>
          ))}
          {mutexes.length === 0 && (
             <div className="file-item interactive-item" title="Idle State"><FileDigit size={14}/> src/App.tsx <span className="sync-status pushed-to-remote">Synced to Cloud</span></div>
          )}
        </div>

        <div className="section-title" style={{ marginTop: 'auto' }}><TerminalSquare size={14} /> Swarm Telemetry</div>
        <div className="terminal-preview" style={{ position: 'relative' }}>
          {telemetry.slice().reverse().map((log, i) => (
            <div key={i} className={`log-line ${log.level === 'jules' ? 'jules-log' : ''}`}>
              <span className="log-time">[{log.time}]</span>
              <span className={`log-${log.level}`}>
                {log.level === 'jules' && <Globe size={12} style={{marginRight: '4px', verticalAlign: 'middle'}} />}
                {log.msg}
              </span>
            </div>
          ))}
          {!isBackendLive && <div className="log-line"><span className="log-time">[{new Date().toLocaleTimeString()}]</span> <span className="log-error">Awaiting Supervisor Connection...</span></div>}
        </div>
      </aside>
      </div>
      ) : (
        <div style={{flex: 1, overflow: 'hidden'}}>
            <MegaStream thoughtStream={thoughtStream} onDispatchAction={handleDispatchAction} agents={agents} />
        </div>
      )}

      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        apiUrl={API_BASE} 
      />
    </div>
  );
}

export default App;
