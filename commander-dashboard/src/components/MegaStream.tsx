import { useState, useEffect, useRef, useMemo } from 'react';
import { Terminal, Send, Paperclip, X, UserCheck } from 'lucide-react';
import type { AgentRecord } from '../App';

interface Attachment {
  name: string;
  dataURL: string;
  type: string;
  size: number;
}

interface MegaStreamProps {
  thoughtStream: string;
  onDispatchAction: (targetAgent: string, msg: string, attachedFiles?: Attachment[]) => Promise<void>;
  agents: AgentRecord[];
}

export function MegaStream({ thoughtStream, onDispatchAction, agents }: MegaStreamProps) {
  const [msg, setMsg] = useState("");
  const endRef = useRef<HTMLDivElement>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);
  
  // State for Agent target routing
  const [activeTargets, setActiveTargets] = useState<string[]>(['global']);
  const [attachedFiles, setAttachedFiles] = useState<Attachment[]>([]);

  const formattedThoughtStream = useMemo(() => {
    if (!thoughtStream) return [];
    const limit = thoughtStream.length > 5000 ? thoughtStream.slice(-5000) : thoughtStream;
    const parts = limit.split(/(\[.*?\])/g);
    return parts.map((part, i) => {
        if (part.startsWith('[') && part.endsWith(']')) {
            return <span key={i} style={{ color: 'var(--accent-primary)', fontWeight: 'bold' }}>{part}</span>;
        }
        return <span key={i}>{part}</span>;
    });
  }, [thoughtStream]);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [thoughtStream]);

  const handleSend = () => {
    if (!msg.trim() && attachedFiles.length === 0) return;
    const targetString = activeTargets.join(',');
    onDispatchAction(targetString, msg, attachedFiles);
    setMsg("");
    setAttachedFiles([]);
  };

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (!e.target.files) return;
    const items = Array.from(e.target.files);
    
    items.forEach(file => {
      // 1MB hard limit for attachments to prevent local DB bloating
      if (file.size > 1024 * 1024 * 1) {
        alert(`File ${file.name} exceeds 1MB upload limit.`);
        return;
      }
      const reader = new FileReader();
      reader.onload = (event) => {
        if (event.target?.result) {
           setAttachedFiles(prev => [...prev, {
             name: file.name,
             dataURL: event.target!.result as string,
             type: file.type || 'unknown',
             size: file.size
           }]);
        }
      };
      reader.readAsDataURL(file);
    });
    // reset input
    if(fileInputRef.current) fileInputRef.current.value = '';
  };

  const toggleTarget = (id: string) => {
    if (id === 'global') {
      setActiveTargets(['global']);
      return;
    }
    setActiveTargets(prev => {
      // Remove global if picking a specific agent
      let next = prev.filter(t => t !== 'global');
      if (next.includes(id)) {
        next = next.filter(t => t !== id);
      } else {
        next.push(id);
      }
      if (next.length === 0) return ['global'];
      return next;
    });
  };

  return (
    <div style={{ display: 'flex', flexDirection: 'column', height: '100%', width: '100%', padding: '24px', boxSizing: 'border-box' }}>
      <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '16px', borderBottom: '1px solid var(--border-color)', paddingBottom: '16px' }}>
        <Terminal size={24} color="var(--accent-primary)" />
        <h2 style={{ margin: 0, color: 'white', fontSize: '1.4rem' }}>Mega-Stream Matrix</h2>
      </div>

      <div style={{ 
        flex: 1, 
        overflowY: 'auto', 
        background: '#050505', 
        border: '1px solid var(--border-color)', 
        borderRadius: '12px', 
        padding: '24px',
        fontFamily: 'var(--font-mono)',
        fontSize: '13px',
        color: '#c9d1d9',
        whiteSpace: 'pre-wrap',
        boxShadow: 'inset 0 0 30px rgba(0,0,0,0.8)'
      }}>
        {thoughtStream === "" ? "// The void awaits your command..." : formattedThoughtStream}
        <div ref={endRef} />
      </div>

      {/* Target Routing UI */}
      <div style={{ marginTop: '16px', display: 'flex', gap: '8px', flexWrap: 'wrap', alignItems: 'center' }}>
        <span style={{ fontSize: '12px', color: 'var(--text-secondary)', marginRight: '8px' }}>Route Injection To:</span>
        <button 
          onClick={() => toggleTarget('global')}
          style={{ padding: '6px 12px', borderRadius: '16px', fontSize: '11px', fontWeight: 'bold', border: '1px solid', cursor: 'pointer',
            background: activeTargets.includes('global') ? 'var(--accent-primary)' : 'transparent',
            color: activeTargets.includes('global') ? 'white' : 'var(--text-secondary)',
            borderColor: activeTargets.includes('global') ? 'var(--accent-primary)' : 'var(--border-color)'
          }}
        >
          GLOBAL BROADCAST
        </button>
        {agents.map(ag => (
          <button 
            key={ag.id}
            onClick={() => toggleTarget(ag.id)}
            style={{ padding: '6px 12px', borderRadius: '16px', fontSize: '11px', fontWeight: 'bold', display: 'flex', alignItems: 'center', gap: '4px', border: '1px solid', cursor: 'pointer',
              background: activeTargets.includes(ag.id) ? 'rgba(99, 102, 241, 0.2)' : 'transparent',
              color: activeTargets.includes(ag.id) ? 'var(--text-primary)' : 'var(--text-muted)',
              borderColor: activeTargets.includes(ag.id) ? 'var(--accent-primary)' : 'var(--border-color)'
            }}
          >
            <UserCheck size={12} opacity={activeTargets.includes(ag.id) ? 1 : 0.4}/> {ag.name}
          </button>
        ))}
      </div>

      {/* Attachment Thumbnails */}
      {attachedFiles.length > 0 && (
         <div style={{ display: 'flex', gap: '8px', marginTop: '12px', flexWrap: 'wrap' }}>
            {attachedFiles.map((file, i) => (
              <div key={i} style={{ padding: '6px 12px', background: 'rgba(255,255,255,0.05)', border: '1px solid rgba(255,255,255,0.2)', borderRadius: '6px', fontSize: '11px', display: 'flex', gap: '8px', alignItems: 'center' }}>
                 {file.type.startsWith('image/') ? <img src={file.dataURL} alt={file.name} style={{ width: '20px', height: '20px', objectFit: 'cover', borderRadius: '2px' }} /> : <Paperclip size={14} color="var(--text-secondary)"/>}
                 <span style={{ maxWidth: '150px', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>{file.name}</span>
                 <button onClick={() => setAttachedFiles(prev => prev.filter((_, idx) => idx !== i))} style={{ background: 'transparent', border: 'none', color: '#ef4444', cursor: 'pointer' }} aria-label={`Remove attached file ${file.name}`}><X size={14}/></button>
              </div>
            ))}
         </div>
      )}

      {/* Chat Input */}
      <div style={{ marginTop: '12px', display: 'flex', gap: '12px', alignItems: 'flex-end' }}>
        <input 
            type="file" 
            multiple 
            ref={fileInputRef} 
            onChange={handleFileChange} 
            style={{ display: 'none' }} 
        />
        <button 
           onClick={() => fileInputRef.current?.click()}
           title="Attach Context File or Image"
           aria-label="Attach Context File or Image"
           style={{ padding: '12px', height: '44px', background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-color)', color: 'var(--text-secondary)', borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', justifyContent: 'center' }}
        >
           <Paperclip size={20} />
        </button>

        <textarea 
          value={msg}
          onChange={e => setMsg(e.target.value)}
          onKeyDown={e => {
             if(e.key === 'Enter' && !e.shiftKey) {
                e.preventDefault();
                handleSend();
             }
          }}
          placeholder="Dispatch targeted directives into the sub-routines... (Shift+Enter for newline)"
          style={{ 
             flex: 1, padding: '12px', height: '44px', minHeight: '44px', maxHeight: '160px', resize: 'vertical',
             background: 'rgba(255,255,255,0.05)', border: '1px solid var(--border-color)', color: 'white', borderRadius: '8px',
             fontFamily: 'var(--font-sans)', fontSize: '14px'
          }}
        />

        <button 
           onClick={handleSend} 
           style={{ 
              padding: '0 32px', height: '44px', background: 'var(--accent-primary)', color: 'white', border: '1px solid rgba(255,255,255,0.2)', 
              borderRadius: '8px', cursor: 'pointer', display: 'flex', alignItems: 'center', gap: '8px', fontWeight: 'bold',
              textShadow: '0 1px 2px rgba(0,0,0,0.5)', transition: 'all 0.2s'
           }}
        >
          <Send size={18} /> DISPATCH
        </button>
      </div>
    </div>
  );
}
