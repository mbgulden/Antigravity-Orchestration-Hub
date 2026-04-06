
interface PhaseTrackerProps {
  activePhase: number;
}

export function PhaseTracker({ activePhase }: PhaseTrackerProps) {
  const steps = [
     { ph: 1, label: "1. Initiation" },
     { ph: 2, label: "2. Antigravity" },
     { ph: 3, label: "3. PR Handoff" },
     { ph: 4, label: "4. Cloud Jules" },
     { ph: 5, label: "5. Integration" },
     { ph: 6, label: "6. Assessment" },
     { ph: 7, label: "7. Approval" },
  ];

  return (
    <div className="swarm-tracker glass-panel" style={{ padding: '12px 24px', display: 'flex', justifyContent: 'space-between', alignItems: 'center', position: 'relative' }}>
      
      {/* Background connector line */}
      <div style={{ position: 'absolute', top: '24px', left: '48px', right: '48px', height: '2px', background: 'rgba(255,255,255,0.1)', zIndex: 0 }} />

      {steps.map((step, index) => {
          const isActive = activePhase === step.ph;
          const isDone = activePhase > step.ph;
          
          return (
            <div key={step.ph} style={{ display: 'flex', flexDirection: 'column', alignItems: 'center', opacity: isActive || isDone ? 1 : 0.4, zIndex: 1, position: 'relative', flex: 1 }}>
                
                {/* Active connecting line logic flowing TO the next step */}
                {index < steps.length - 1 && (isActive || isDone) && (
                   <div style={{ position: 'absolute', top: '11px', left: '50%', width: '100%', height: '2px', zIndex: -1, overflow: 'hidden' }}>
                      <div style={{ 
                          height: '100%', width: '100%', 
                          background: isDone ? '#10b981' : (isActive ? 'var(--accent-primary)' : 'transparent'),
                          opacity: isActive ? 0.8 : 1
                      }} className={isActive ? 'flow-connector-active-bg' : ''} />
                   </div>
                )}
                
                <div style={{ width: '24px', height: '24px', borderRadius: '50%', background: isActive ? '#a78bfa' : (isDone ? '#10b981' : '#334155'), display: 'flex', alignItems: 'center', justifyContent: 'center', fontSize: '12px', fontWeight: 'bold', border: isActive ? '2px solid rgba(255,255,255,0.8)' : '2px solid transparent', boxShadow: isActive ? '0 0 10px rgba(167, 139, 250, 0.8)' : 'none' }}>
                    {isDone ? '✓' : step.ph}
                </div>
                <div style={{ fontSize: '10px', marginTop: '4px', color: isActive ? '#a78bfa' : 'var(--text-secondary)', fontWeight: isActive ? 'bold' : 'normal' }}>{step.label}</div>
            </div>
          );
      })}
    </div>
  );
}
