import { Hexagon, Cpu, Shield, Globe, Settings as SettingsIcon } from 'lucide-react';

interface HeaderProps {
  agentsCount: number;
  avgLoad: string;
  useJules: boolean;
  selectedRepo: string;
  isBackendLive: boolean;
  setIsSettingsOpen: (o: boolean) => void;
  activeTab: 'dashboard' | 'megastream' | 'calendar';
  setActiveTab: (t: 'dashboard' | 'megastream' | 'calendar') => void;
}

export function Header({
  agentsCount, avgLoad, useJules, selectedRepo, isBackendLive, setIsSettingsOpen, activeTab, setActiveTab
}: HeaderProps) {
  return (
    <header className="header glass-panel">
      <div className="brand" style={{ flex: 1 }}>
        <div className="logo-glow"><Hexagon /></div>
        <span className="brand-text">Swarm Commander</span>
      </div>
      
      <div style={{ display: 'flex', gap: '8px', flex: 2, justifyContent: 'center' }}>
        <button onClick={()=>setActiveTab('dashboard')} className={`flow-btn ${activeTab==='dashboard'?'active':''}`}>Tactical Dashboard</button>
        <button onClick={()=>setActiveTab('calendar')} className={`flow-btn ${activeTab==='calendar'?'active':''}`}>Automation Calendar</button>
        <button onClick={()=>setActiveTab('megastream')} className={`flow-btn ${activeTab==='megastream'?'active':''}`}>Mega-Stream Workspace</button>
      </div>

      <div className="header-stats" style={{ flex: 1, justifyContent: 'flex-end' }}>
        <a href="http://localhost:5000" target="_blank" rel="noreferrer" className="stat-badge hover-effect" title="View Network Topology">
          <Cpu size={16} /> Nodes: <span className="stat-value">{agentsCount} Online</span>
        </a>
        <div className="stat-badge hover-effect" title="Average Network LLM Context Consumption">
          <Shield size={16} /> Context: <span className="stat-value">{avgLoad}%</span>
        </div>
        {useJules && (
          <div className="stat-badge jules-thread-badge hover-effect" title="Persistent Jules Identity ID">
            <Globe size={16} /> Session: <span className="stat-value">{selectedRepo && selectedRepo !== 'none' && selectedRepo !== 'local' ? `JLS-${selectedRepo.split('/')[1]?.substring(0,6).toUpperCase() || 'GH'}` : 'Local IDE'}</span>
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
  );
}
