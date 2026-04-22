import { useState, useEffect, useMemo } from 'react';
import { Play, Hexagon, TerminalSquare, FileDigit, Network, Zap, CheckCircle2, Globe, Server, Lock, ChevronDown, ChevronUp } from 'lucide-react';
import { ReactFlow, Background, Controls, MarkerType } from '@xyflow/react';
import type { Edge, Node } from '@xyflow/react';
import '@xyflow/react/dist/style.css';
import QuotaCenter from '../../QuotaCenter';
import type { AgentRecord } from '../../App';

interface TaskRecord {
  id: string; title: string; status: string; assignee: string;
}
interface TelemetryEntry {
  id: number; time: string; level: string; msg: string;
}
interface MutexRecord {
  filepath: string; locked_by: string; sync_state: string;
}

interface TacticalDashboardProps {
  agents: AgentRecord[];
  tasks: TaskRecord[];
  telemetry: TelemetryEntry[];
  mutexes: MutexRecord[];
  activePhase: number;
  thoughtStream: string;
  isBackendLive: boolean;
  API_BASE: string;
  useJules: boolean;
  setUseJules: (b: boolean) => void;
  selectedRepo: string;
  setSelectedRepo: (r: string) => void;
  githubRepos: {name: string, full_name: string}[];
  handleDispatchAction: (target: string, msg: string) => Promise<void>;
  handleRouterChange: (agentId: string, model: string) => Promise<void>;
}

export function TacticalDashboard({
  agents, tasks, telemetry, mutexes, activePhase, thoughtStream, isBackendLive, API_BASE,
  useJules, setUseJules, selectedRepo, setSelectedRepo, githubRepos,
  handleDispatchAction, handleRouterChange
}: TacticalDashboardProps) {

  const [megaprompt, setMegaprompt] = useState('');
  const [chatLog, setChatLog] = useState<{role: 'user'|'assistant', text: string}[]>([]);
  const [workspaceFiles, setWorkspaceFiles] = useState<{name: string, path: string, relative: string}[]>([]);
  const [showFilePicker, setShowFilePicker] = useState(false);
  const [isInjecting, setIsInjecting] = useState(false);
  const [isThinking, setIsThinking] = useState(false);
  const [isDeploying, setIsDeploying] = useState(false);
  const [viewMode, setViewMode] = useState<'timeline' | 'graph'>('timeline');
  const [expandedAgent, setExpandedAgent] = useState<string | null>(null);
  const [showMindStream, setShowMindStream] = useState<boolean>(true);

  // Auto-expand mindstream if data comes in
  useEffect(() => {
    if (thoughtStream && !showMindStream) {
        setShowMindStream(true);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [thoughtStream]);

  // Load Repo + File picker locally
  useEffect(() => {
    fetch(`${API_BASE}/api/files`).then(r=>r.json()).then(data => {
      if(Array.isArray(data)) setWorkspaceFiles(data);
    }).catch(()=>{});
  }, [API_BASE]);

  const handleLaunch = async () => {
    if (!megaprompt.trim()) return;
    setIsDeploying(true);
    await handleDispatchAction('global', megaprompt);
    setMegaprompt('');
    setTimeout(() => setIsDeploying(false), 1000);
  };

  const activeInferenceAgent = activePhase === 2 ? 'Antigravity' : (activePhase === 4 ? 'GitHub Jules' : null);

  const formattedThoughtStream = useMemo(() => {
    if (!thoughtStream) return [];
    const limit = thoughtStream.length > 5000 ? thoughtStream.slice(-5000) : thoughtStream;
    const parts = limit.split(/(\[.*?\])/g);
    return parts.map((part, i) => {
        if (part.startsWith('[') && part.endsWith(']')) {
            return <span key={i} className="thought-tool-tag">{part}</span>;
        }
        return <span key={i}>{part}</span>;
    });
  }, [thoughtStream]);

  // ⚡ Bolt Optimization: Wrap ReactFlow initial nodes in useMemo
  // 🎯 Why: Recreating array on every render breaks ReactFlow referential equality causing heavy re-renders during high-frequency telemetry updates
  // 📊 Impact: Significant reduction in CPU load and main thread blocking when displaying dependency graph
  const initialNodes: Node[] = useMemo(() => tasks.map((t, idx) => {
    const isLocked = mutexes.some(m => m.filepath.includes(t.title) || m.locked_by === t.assignee);
    // Hierarchical layout
    const x = 50 + (idx * 180);
    const y = idx % 2 === 0 ? 50 : 150;
    
    return {
      id: t.id,
      position: { x, y },
      data: { label: t.title },
      style: {
        background: isLocked ? 'rgba(239, 68, 68, 0.1)' : 'rgba(0,0,0,0.4)', color: '#fff',
        border: `1px solid ${isLocked ? '#ef4444' : (t.status === 'completed' ? '#10b981' : '#6366f1')}`,
        borderRadius: '8px', padding: '10px'
      },
      className: isLocked ? 'node-locked' : ''
    };
  }), [tasks, mutexes]);

  // ⚡ Bolt Optimization: Wrap ReactFlow initial edges in useMemo
  // 🎯 Why: Preserve referential equality and prevent heavy graph recalculations and re-renders when parent components re-render.
  // 📊 Impact: Smoother dependency graph rendering without jank during incoming streaming logs
  const initialEdges: Edge[] = useMemo(() => tasks.slice(1).map((t, idx) => ({
    id: `e-${tasks[idx].id}-${t.id}`,
    source: tasks[idx].id, target: t.id,
    animated: t.status !== 'completed',
    type: 'smoothstep',
    markerEnd: { type: MarkerType.ArrowClosed, color: '#6366f1' },
    style: { stroke: '#6366f1', strokeWidth: 2 }
  })), [tasks]);

  return (
    <div className="dashboard-layout">
      <aside className="sidebar glass-panel">
        <div className="section-title"><Zap size={14} /> Execution Interface</div>
        <div className="exec-chat-container" style={{ flexGrow: 1, padding: '8px', background: 'rgba(0,0,0,0.2)', borderRadius: '4px', display: 'flex', flexDirection: 'column', gap: '8px', marginBottom: '8px', minHeight: '20vh' }}>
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
            const isInference = activeInferenceAgent === ag.name;
            return (
              <div key={ag.id} className={`agent-card interactive-card ${ag.type === 'remote' ? 'jules-tier' : ''} ${isInference ? 'inference-active' : ''}`} onClick={() => setExpandedAgent(isExp ? null : ag.id)} title="Click to toggle agent telemetry parameters">
                <div className="agent-header">
                  <span className="agent-name">
                    {ag.type === 'remote' ? <Globe size={14} /> : <Server size={14} />} {ag.name}
                  </span>
                  <div style={{display: 'flex', gap: '8px', alignItems: 'center'}}>
                    <span className={`agent-status status-${ag.status}`}>{ag.status}</span>
                    {isExp ? <ChevronUp size={14} color="#666" /> : <ChevronDown size={14} color="#666" />}
                  </div>
                </div>
                {isExp && (
                  <div className="agent-expanded-info">
                     <div><strong>Sub-Routine:</strong> {ag.type === 'remote' ? 'Awaiting cloud sync' : 'Parsing context maps'}</div>
                     {/* Use a stable pseudo-random value based on the agent's ID character codes to comply with React purity rules */}
                     <div><strong>Memory Usage:</strong> {(((ag.id.charCodeAt(0) || 1) % 50) + 10 + ((ag.id.charCodeAt(ag.id.length - 1) || 0) % 10) * 0.1).toFixed(1)} MB</div>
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
                  <div className="progress-bar-container"><div className={`progress-bar ${ag.load <= 60 ? 'load-healthy' : ag.load <= 85 ? 'load-warning' : 'load-critical'} ${ag.type === 'remote' ? 'jules-bar' : ''}`} style={{ width: `${ag.load || 10}%` }} /></div>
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
            <ReactFlow nodes={initialNodes} edges={initialEdges}><Background gap={12} size={1} /><Controls /></ReactFlow>
          </div>
        )}
        {showMindStream && thoughtStream && (
           <div style={{position: 'fixed', bottom: 20, right: 350, width: 400, height: 300, background: 'rgba(0,0,0,0.85)', backdropFilter: 'blur(10px)', border: '1px solid var(--accent-primary)', borderRadius: 12, padding: 12, zIndex: 9999, overflow: 'auto', display: 'flex', flexDirection: 'column'}}>
               <div style={{display:'flex', justifyContent:'space-between', marginBottom: 8, borderBottom: '1px solid rgba(255,255,255,0.1)', paddingBottom: 4}}>
                  <span style={{fontSize: 12, fontWeight: 'bold', color: 'var(--accent-primary)'}}>Antigravity Live Stream (CDP)</span>
                  <button onClick={() => setShowMindStream(false)} style={{background:'transparent', border:'none', color:'white', cursor:'pointer'}}>&times;</button>
               </div>
               <div style={{flex: 1, whiteSpace:'pre-wrap', fontSize: 11, color: '#bbb', overflowY: 'auto', fontFamily: 'monospace'}}>
                   {formattedThoughtStream}
               </div>
           </div>
        )}
      </main>

      <aside className="right-panel glass-panel">
        <QuotaCenter />
        
        <div className="section-title" style={{ marginTop: '16px' }}><FileDigit size={14} /> Active Mutex Locks</div>
        <div className="file-tree">
          {mutexes.map((m, i) => (
             <div key={i} className="file-item interactive-item node-locked" style={{ borderLeft: '2px solid var(--danger)' }} title={`Locked by ${m.locked_by}`}>
               <Lock size={14} color="var(--danger)"/> {m.filepath} <span className={`sync-status ${m.sync_state}`}>{m.sync_state}</span>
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
  );
}
