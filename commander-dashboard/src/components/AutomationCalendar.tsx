import React, { useState, useEffect, useRef } from 'react';
import './AutomationCalendar.css';

interface ScheduledEvent {
    id: string;
    title: string;
    type: 'triage' | 'security' | 'maintenance' | 'nudge';
    dayIndex: number; // 0 = Sunday, 6 = Saturday
    startHour: number; // 0.0 to 23.99
    durationHours: number;
    description: string;
}

export function AutomationCalendar() {
    const [currentTime, setCurrentTime] = useState(new Date());
    const gridRef = useRef<HTMLDivElement>(null);

    // Mock data based on Phase 5 loops
    const [events] = useState<ScheduledEvent[]>([
        { id: '1', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 1, startHour: 10, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '2', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 1, startHour: 22, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '3', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 2, startHour: 10, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '4', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 2, startHour: 22, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '5', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 3, startHour: 10, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '6', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 3, startHour: 22, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '7', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 4, startHour: 10, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '8', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 4, startHour: 22, durationHours: 1, description: 'Fetches /suggested-tasks' },
        { id: '9', title: 'Jules Proactive Triage', type: 'triage', dayIndex: 5, startHour: 10, durationHours: 1, description: 'Fetches /suggested-tasks' },
        
        { id: '10', title: 'SecOps Audit', type: 'security', dayIndex: 5, startHour: 3, durationHours: 2.5, description: 'Workflow 4: Deep Branch Penetration Test' },
        { id: '11', title: 'Package Bump', type: 'maintenance', dayIndex: 5, startHour: 6, durationHours: 1, description: 'Dependency versions rolling update' },
        
        { id: '12', title: 'Swarm Nudge Loop', type: 'nudge', dayIndex: 1, startHour: 14, durationHours: 0.5, description: 'Orchestrator injected prompt due to 120s stall' },
        { id: '13', title: 'Swarm Nudge Loop', type: 'nudge', dayIndex: 3, startHour: 16.5, durationHours: 0.5, description: 'Orchestrator injected prompt due to 120s stall' },
    ]);

    useEffect(() => {
        const interval = setInterval(() => setCurrentTime(new Date()), 60000); // UI update every minute
        return () => clearInterval(interval);
    }, []);

    useEffect(() => {
        // Auto-scroll to current time on mount
        if (gridRef.current) {
            const currentHour = currentTime.getHours() + (currentTime.getMinutes() / 60);
            const scrollPos = (currentHour * 60) - 100; // 60px per hour, offset
            gridRef.current.scrollTop = Math.max(0, scrollPos);
        }
    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, []);

    const days = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
    const currentDayIndex = currentTime.getDay();
    const currentHour = currentTime.getHours() + (currentTime.getMinutes() / 60);

    const getWeekDays = () => {
        const d = new Date();
        const start = d.getDate() - d.getDay();
        return Array.from({length: 7}, (_, i) => new Date(d.setDate(start + i)));
    };
    
    const weekDates = getWeekDays();

    return (
        <div className="calendar-container glass-panel">
            <div className="calendar-header">
                <h2>Automated Operations Timeline</h2>
                <div style={{ display: 'flex', gap: '15px' }}>
                    <span style={{ fontSize: '0.85em', color: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#38bdf8', display: 'inline-block', marginRight: '5px' }}></span>
                        Triage
                    </span>
                    <span style={{ fontSize: '0.85em', color: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#fb7185', display: 'inline-block', marginRight: '5px' }}></span>
                        SecOps
                    </span>
                    <span style={{ fontSize: '0.85em', color: 'rgba(255,255,255,0.7)', display: 'flex', alignItems: 'center' }}>
                        <span style={{ width: '10px', height: '10px', borderRadius: '50%', background: '#34d399', display: 'inline-block', marginRight: '5px' }}></span>
                        Maintenance
                    </span>
                </div>
            </div>

            <div className="calendar-grid" ref={gridRef}>
                {/* Top-Left Corner */}
                <div className="corner-header"></div>
                
                {/* Day Headers */}
                {days.map((day, i) => {
                    const isToday = i === currentDayIndex;
                    return (
                        <div key={`header-${i}`} className="day-header" style={{ color: isToday ? '#38bdf8' : '', borderBottom: isToday ? '2px solid #38bdf8' : '' }}>
                            <span>{day}</span>
                            <span className="date-num" style={{ color: isToday ? '#38bdf8' : '' }}>{weekDates[i].getDate()}</span>
                        </div>
                    );
                })}

                {/* Grid Cells (24 Hours) */}
                {Array.from({ length: 24 }).map((_, hour) => (
                    <React.Fragment key={`row-${hour}`}>
                        {/* Time Label (Sticky Left) */}
                        <div className="time-label">
                            {hour === 0 ? '12 AM' : hour < 12 ? `${hour} AM` : hour === 12 ? '12 PM' : `${hour - 12} PM`}
                        </div>
                        
                        {/* 7 columns for the days */}
                        {Array.from({ length: 7 }).map((_, col) => (
                            <div key={`cell-${hour}-${col}`} className="grid-cell" style={{ gridColumn: col + 2, gridRow: hour + 2 }}></div>
                        ))}
                    </React.Fragment>
                ))}

                {/* Render Events */}
                {events.map((evt) => {
                    const startRow = evt.startHour + 2; // +2 offset for headers
                    const topOffset = (evt.startHour % 1) * 60; // Extra px if not exactly on the hour
                    const height = evt.durationHours * 60;

                    return (
                        <div 
                            key={evt.id} 
                            className={`event-slot event-${evt.type}`}
                            style={{
                                gridColumn: evt.dayIndex + 2,
                                gridRow: Math.floor(startRow),
                                top: `${topOffset}px`,
                                height: `${height - 4}px`, // -4 for padding inside the cell
                            }}
                            title={`${evt.title}\n${evt.description}`}
                        >
                            <span className="event-title">{evt.title}</span>
                            <span className="event-sub">{evt.description}</span>
                        </div>
                    );
                })}

                {/* Current Time Indicator */}
                <div 
                    className="current-time-line"
                    style={{
                        top: `${(currentHour + 1) * 60 + 40}px`, // 40px for header row, +1 for 0-index offset matching grid row
                    }}
                ></div>
            </div>
        </div>
    );
}
