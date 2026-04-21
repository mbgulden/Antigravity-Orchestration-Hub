import { useState, useEffect } from 'react';
import './App.css';
import './QuotaCenter.css';
import SettingsModal from './components/SettingsModal';
import { MegaStream } from './components/MegaStream';
import { Header } from './components/layout/Header';
import { PhaseTracker } from './components/layout/PhaseTracker';
import { TacticalDashboard } from './components/layout/TacticalDashboard';
import { AutomationCalendar } from './components/AutomationCalendar';

export interface AgentRecord {
  id: string; name: string; type: string; status: string; load: number; llm_router?: string;
}
interface TaskRecord {
  id: string; title: string; status: string; assignee: string;
}
interface TelemetryEntry {
  id: number; time: string; level: string; msg: string;
}
interface MutexRecord {
  filepath: string; locked_by: string; sync_state: string;
}

export interface ToastMessage {
  id: number;
  message: string;
  type: 'success' | 'jules' | 'info';
}

const isReactDev = window.location.port === '5174';
export const API_BASE = `http://localhost:${isReactDev ? 5002 : 5001}`;

function App() {
  const [useJules, setUseJules] = useState(true);
  const [isBackendLive, setIsBackendLive] = useState(false);
  const [isSettingsOpen, setIsSettingsOpen] = useState(false);
  const [agents, setAgents] = useState<AgentRecord[]>([]);
  const [tasks, setTasks] = useState<TaskRecord[]>([]);
  const [telemetry, setTelemetry] = useState<TelemetryEntry[]>([]);
  const [mutexes, setMutexes] = useState<MutexRecord[]>([]);
  const [activePhase, setActivePhase] = useState<number>(1);
  const [thoughtStream, setThoughtStream] = useState<string>("");
  const [activeTab, setActiveTabState] = useState<'dashboard' | 'megastream' | 'calendar'>(() => {
    if (window.location.hash.includes('megastream')) return 'megastream';
    if (window.location.hash.includes('calendar')) return 'calendar';
    return 'dashboard';
  });
  const [githubRepos, setGithubRepos] = useState<{name: string, full_name: string}[]>([]);
  const [selectedRepo, setSelectedRepo] = useState("");
  const [toasts, setToasts] = useState<ToastMessage[]>([]);

  const addToast = (message: string, type: 'success'|'jules'|'info') => {
    const id = Date.now() + Math.random();
    setToasts(prev => [...prev, { id, message, type }]);
    setTimeout(() => {
        setToasts(prev => prev.filter(t => t.id !== id));
    }, 5500); // Exists for essentially the length of the animation
  };

  const setActiveTab = (tab: 'dashboard' | 'megastream' | 'calendar') => {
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

  useEffect(() => {
    if (isSettingsOpen) return;
    fetch(`${API_BASE}/api/config/keys`).then(r=>r.json()).then(data => {
      const pat = data.find((d: { key: string; value: string }) => d.key === 'github_pat')?.value;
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
    syncDashboard();

    let sse: EventSource | null = null;
    let reconnectAttempts = 0;

    const connectSSE = () => {
        if (!active) return;
        if (sse) sse.close();
        
        sse = new EventSource(`${API_BASE}/api/stream`);
        
        sse.onmessage = (event) => {
            try {
                const val = JSON.parse(event.data);
                if (val.type === 'telemetry') {
                    setTelemetry(prev => [...prev, val.data].slice(-100));
                    
                    // Fire Toasts for high-priority telemetry
                    if (val.data.level === 'jules' || val.data.level === 'success') {
                        addToast(val.data.msg, val.data.level);
                    }
                } else if (val.type === 'thought_delta') {
                    setThoughtStream(prev => prev + val.data.text);
                } else if (val.type === 'phase_change') {
                    setActivePhase(val.data.phase);
                    if (val.data.phase === 3) addToast("Swarm Pipeline Handoff Initialized", "info");
                    if (val.data.phase === 7) addToast("Architecture Verification Standard Approved", "success");
                } else if (val.type === 'vision_amended') {
                    syncDashboard();
                    addToast("Vision Payload amended into Swarm Context", "success");
                }
            } catch(e) { console.error('SSE Message Error', e); }
        };
        
        sse.onerror = () => {
            setIsBackendLive(false);
            if (sse) {
                sse.close();
                sse = null;
            }
            
            // Exponential backoff logic: 1s, 2s, 4s, 8s... capping at 30s
            const delay = Math.min(1000 * Math.pow(2, reconnectAttempts), 30000);
            reconnectAttempts++;
            
            setTimeout(() => {
                syncDashboard();
                connectSSE();
            }, delay);
        };
        
        sse.onopen = () => {
            setIsBackendLive(true);
            reconnectAttempts = 0; // Reset consecutive failures
            syncDashboard();
        };
    };

    connectSSE();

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
      if (sse) sse.close();
      window.removeEventListener('paste', handlePaste);
    };
  }, []);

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
      console.error(`Dispatch failed:`, e);
    }
  };

  const handleRouterChange = async (agentId: string, model: string) => {
    try {
      await fetch(`${API_BASE}/api/agents/router`, {
        method: 'POST', headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ id: agentId, llm_router: model })
      });
      setAgents(prev => prev.map(a => a.id === agentId ? { ...a, llm_router: model } : a));
    } catch (e) {
      console.error('Failed to route agent inference:', e);
    }
  };

  const avgLoad = agents.length > 0
    ? (agents.reduce((acc, a) => acc + (a.load || 0), 0) / agents.length).toFixed(1)
    : "0.0";

  return (
    <div className="app-container">
      <Header 
        agentsCount={agents.length} 
        avgLoad={avgLoad} 
        useJules={useJules} 
        selectedRepo={selectedRepo} 
        isBackendLive={isBackendLive} 
        setIsSettingsOpen={setIsSettingsOpen} 
        activeTab={activeTab} 
        setActiveTab={setActiveTab} 
      />

      <PhaseTracker activePhase={activePhase} />

      {activeTab === 'dashboard' && (
        <TacticalDashboard 
          agents={agents}
          tasks={tasks}
          telemetry={telemetry}
          mutexes={mutexes}
          activePhase={activePhase}
          thoughtStream={thoughtStream}
          isBackendLive={isBackendLive}
          API_BASE={API_BASE}
          useJules={useJules}
          setUseJules={setUseJules}
          selectedRepo={selectedRepo}
          setSelectedRepo={setSelectedRepo}
          githubRepos={githubRepos}
          handleDispatchAction={handleDispatchAction}
          handleRouterChange={handleRouterChange}
        />
      )}
      
      {activeTab === 'megastream' && (
        <div style={{flex: 1, overflow: 'hidden'}}>
            <MegaStream thoughtStream={thoughtStream} onDispatchAction={handleDispatchAction} agents={agents} />
        </div>
      )}

      {activeTab === 'calendar' && (
        <div style={{flex: 1, overflow: 'hidden'}}>
            <AutomationCalendar />
        </div>
      )}

      <SettingsModal 
        isOpen={isSettingsOpen} 
        onClose={() => setIsSettingsOpen(false)} 
        apiUrl={API_BASE} 
      />

      <div className="toast-container">
         {toasts.map(t => (
            <div key={t.id} className={`toast-notification toast-${t.type}`}>
               {t.message}
            </div>
         ))}
      </div>
    </div>
  );
}

export default App;
