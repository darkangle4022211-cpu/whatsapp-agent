import { useState, useEffect } from 'react';
import { 
  CalendarClock, 
  Clock, 
  Plus, 
  Trash2, 
  Play, 
  RefreshCw, 
  Sparkles, 
  Bell, 
  Share2, 
  Bot, 
  Zap, 
  Search, 
  HelpCircle, 
  Calendar,
  Send,
  Loader2,
  X,
  Sliders,
  MessageSquare,
  Flame,
  CheckCircle2,
  Copy
} from 'lucide-react';

const API_URL = 'http://localhost:3001/api';

const QUICK_PRESETS = [
  {
    title: 'Daily 9:00 PM Reminder',
    prompt: 'Remind me every day at 9:00 PM to submit daily sales and team summary report',
    icon: Bell,
    tag: 'Daily Cron'
  },
  {
    title: 'Monday 8:00 AM Morning Motivation',
    prompt: 'Every Monday at 8:00 AM send an inspiring motivational quote and focus goal for the week',
    icon: Sparkles,
    tag: 'Weekly AI'
  },
  {
    title: 'Daily 10:00 AM Social Media Post',
    prompt: 'Post a hiring and company update on social media every day at 10:00 AM',
    icon: Share2,
    tag: 'Social Media'
  },
  {
    title: '30-Minute Task Timer',
    prompt: 'Remind me in 30 minutes to follow up with candidate interviews',
    icon: Clock,
    tag: 'One-Shot'
  }
];

export default function CronJobsManager({ showToast }) {
  const [jobs, setJobs] = useState([]);
  const [isLoading, setIsLoading] = useState(true);
  const [filterType, setFilterType] = useState('all');
  const [searchQuery, setSearchQuery] = useState('');
  const [isCreating, setIsCreating] = useState(false);
  const [runningJobId, setRunningJobId] = useState(null);

  // Form State
  const [createMode, setCreateMode] = useState('natural'); // 'natural' | 'custom'
  const [naturalPrompt, setNaturalPrompt] = useState('');
  
  // Custom Form fields
  const [description, setDescription] = useState('');
  const [actionType, setActionType] = useState('reminder');
  const [schedulePreset, setSchedulePreset] = useState('daily');
  const [timeValue, setTimeValue] = useState('21:00');
  const [dayOfWeek, setDayOfWeek] = useState('1'); // Monday
  const [oneShotMinutes, setOneShotMinutes] = useState('30');
  const [customCron, setCustomCron] = useState('0 21 * * *');
  const [payload, setPayload] = useState('');
  const [recipientJid, setRecipientJid] = useState('');
  const [isSubmitting, setIsSubmitting] = useState(false);

  const token = localStorage.getItem('token');

  const fetchJobs = async () => {
    try {
      setIsLoading(true);
      const res = await fetch(`${API_URL}/cron/jobs`, {
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok && data.jobs) {
        setJobs(data.jobs);
      } else {
        throw new Error(data.error || 'Failed to fetch scheduled jobs');
      }
    } catch (err) {
      console.error('Fetch cron jobs error:', err);
      if (showToast) showToast(err.message || 'Error loading scheduled jobs', 'error');
    } finally {
      setIsLoading(false);
    }
  };

  useEffect(() => {
    fetchJobs();
    const interval = setInterval(fetchJobs, 15000);
    return () => clearInterval(interval);
  }, []);

  const handleDelete = async (jobId) => {
    if (!window.confirm(`Are you sure you want to cancel scheduled task #${jobId}?`)) return;
    try {
      const res = await fetch(`${API_URL}/cron/jobs/${jobId}`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      if (res.ok) {
        setJobs(prev => prev.filter(j => j.id !== jobId));
        if (showToast) showToast(`Task #${jobId} cancelled successfully.`);
      } else {
        const data = await res.json();
        throw new Error(data.error || 'Failed to delete job');
      }
    } catch (err) {
      if (showToast) showToast(err.message, 'error');
    }
  };

  const handleRunNow = async (jobId) => {
    try {
      setRunningJobId(jobId);
      const res = await fetch(`${API_URL}/cron/jobs/${jobId}/run`, {
        method: 'POST',
        headers: { 'Authorization': `Bearer ${token}` }
      });
      const data = await res.json();
      if (res.ok) {
        if (showToast) showToast(`🚀 Task #${jobId} executed immediately!`);
        fetchJobs();
      } else {
        throw new Error(data.error || 'Failed to trigger job');
      }
    } catch (err) {
      if (showToast) showToast(err.message, 'error');
    } finally {
      setRunningJobId(null);
    }
  };

  const handleCreateJob = async (e) => {
    e.preventDefault();
    setIsSubmitting(true);

    try {
      let body = {};

      if (createMode === 'natural') {
        if (!naturalPrompt.trim()) {
          throw new Error('Please enter a natural language scheduling instruction.');
        }
        body = {
          scheduleString: naturalPrompt.trim(),
          description: naturalPrompt.trim(),
          payload: naturalPrompt.trim(),
          actionType: 'reminder',
          recipientJid: recipientJid.trim() || undefined
        };
      } else {
        if (!description.trim()) throw new Error('Task title/description is required.');
        if (!payload.trim()) throw new Error('Task payload/message is required.');

        let cronExpr = customCron;
        let scheduleType = 'cron';
        let executeAt = null;

        if (schedulePreset === 'daily') {
          const [h, m] = timeValue.split(':');
          cronExpr = `${parseInt(m) || 0} ${parseInt(h) || 0} * * *`;
        } else if (schedulePreset === 'weekdays') {
          const [h, m] = timeValue.split(':');
          cronExpr = `${parseInt(m) || 0} ${parseInt(h) || 0} * * 1-5`;
        } else if (schedulePreset === 'weekly') {
          const [h, m] = timeValue.split(':');
          cronExpr = `${parseInt(m) || 0} ${parseInt(h) || 0} * * ${dayOfWeek}`;
        } else if (schedulePreset === 'hourly') {
          cronExpr = `0 * * * *`;
        } else if (schedulePreset === 'oneshot') {
          scheduleType = 'once';
          const mins = parseInt(oneShotMinutes) || 15;
          const target = new Date(Date.now() + mins * 60000);
          executeAt = target.toISOString();
        }

        body = {
          description: description.trim(),
          actionType,
          scheduleType,
          cronExpression: scheduleType === 'cron' ? cronExpr : null,
          executeAt,
          payload: payload.trim(),
          recipientJid: recipientJid.trim() || undefined
        };
      }

      const res = await fetch(`${API_URL}/cron/jobs`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify(body)
      });

      const data = await res.json();
      if (!res.ok) throw new Error(data.error || 'Failed to create job');

      if (showToast) showToast('✅ Scheduled task created successfully!');
      setIsCreating(false);
      setNaturalPrompt('');
      setDescription('');
      setPayload('');
      fetchJobs();
    } catch (err) {
      if (showToast) showToast(err.message, 'error');
    } finally {
      setIsSubmitting(false);
    }
  };

  const applyPresetPrompt = (promptText) => {
    setCreateMode('natural');
    setNaturalPrompt(promptText);
    setIsCreating(true);
  };

  const filteredJobs = jobs.filter(job => {
    if (filterType === 'cron' && job.schedule_type !== 'cron') return false;
    if (filterType === 'once' && job.schedule_type !== 'once' && job.schedule_type !== 'one_time') return false;
    if (filterType === 'reminder' && job.action_type !== 'reminder') return false;
    if (filterType === 'social_post' && job.action_type !== 'social_post') return false;

    if (searchQuery.trim()) {
      const q = searchQuery.toLowerCase();
      const matchDesc = job.description?.toLowerCase().includes(q);
      const matchPayload = job.payload?.toLowerCase().includes(q);
      const matchCron = job.cron_expression?.toLowerCase().includes(q);
      const matchId = String(job.id).includes(q);
      return matchDesc || matchPayload || matchCron || matchId;
    }
    return true;
  });

  const activeCount = jobs.filter(j => j.is_active).length;
  const recurringCount = jobs.filter(j => j.schedule_type === 'cron' && j.is_active).length;
  const oneShotCount = jobs.filter(j => j.schedule_type === 'once' || j.schedule_type === 'one_time').length;

  return (
    <div className="cron-manager-container animate-fade-in" style={{ maxWidth: '1200px', margin: '0 auto', paddingBottom: '50px' }}>
      
      {/* 1. Sleek Page Header */}
      <div style={{
        display: 'flex',
        justifyContent: 'space-between',
        alignItems: 'center',
        flexWrap: 'wrap',
        gap: '16px',
        marginBottom: '24px',
        paddingBottom: '16px',
        borderBottom: '1px solid var(--ax-border)'
      }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{
            width: '46px',
            height: '46px',
            borderRadius: '12px',
            background: 'linear-gradient(135deg, rgba(0, 212, 255, 0.15), rgba(99, 102, 241, 0.15))',
            border: '1px solid rgba(0, 212, 255, 0.3)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--ax-cyan)',
            boxShadow: '0 0 20px rgba(0, 212, 255, 0.2)'
          }}>
            <CalendarClock size={24} />
          </div>
          <div>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <h1 style={{ fontSize: '1.4rem', fontWeight: 800, color: '#FFFFFF', margin: 0, letterSpacing: '-0.02em' }}>
                Cron Jobs & Scheduled Tasks
              </h1>
            </div>
            <p style={{ margin: 0, fontSize: '0.86rem', color: 'var(--ax-text-muted)', marginTop: '2px' }}>
              Autonomous 24/7 background scheduler for recurring WhatsApp routines and reminders.
            </p>
          </div>
        </div>

        <div style={{ display: 'flex', alignItems: 'center', gap: '10px' }}>
          <button 
            type="button"
            onClick={fetchJobs} 
            className="btn-glow-secondary"
            title="Refresh active tasks"
            style={{ padding: '9px 16px', fontSize: '0.85rem' }}
          >
            <RefreshCw size={14} className={isLoading ? 'spin-icon' : ''} />
            <span>Refresh</span>
          </button>

          <button 
            type="button"
            onClick={() => setIsCreating(!isCreating)} 
            className="btn-glow-primary"
            style={{ padding: '9px 18px', fontSize: '0.85rem' }}
          >
            {isCreating ? <X size={15} /> : <Plus size={15} />}
            <span>{isCreating ? 'Close Creator' : 'Schedule New Job'}</span>
          </button>
        </div>
      </div>

      {/* 2. Key Metrics Bar */}
      <div style={{ 
        display: 'grid', 
        gridTemplateColumns: 'repeat(auto-fit, minmax(220px, 1fr))', 
        gap: '16px', 
        marginBottom: '24px' 
      }}>
        <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ 
            width: '42px', 
            height: '42px', 
            borderRadius: '10px', 
            background: 'rgba(0, 212, 255, 0.12)', 
            border: '1px solid rgba(0, 212, 255, 0.25)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            color: 'var(--ax-cyan)' 
          }}>
            <Zap size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ax-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Active Tasks</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#FFFFFF', lineHeight: 1.2 }}>{activeCount}</div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ 
            width: '42px', 
            height: '42px', 
            borderRadius: '10px', 
            background: 'rgba(16, 185, 129, 0.12)', 
            border: '1px solid rgba(16, 185, 129, 0.25)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            color: '#10B981' 
          }}>
            <CalendarClock size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ax-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Recurring Cron</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#10B981', lineHeight: 1.2 }}>{recurringCount}</div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ 
            width: '42px', 
            height: '42px', 
            borderRadius: '10px', 
            background: 'rgba(245, 158, 11, 0.12)', 
            border: '1px solid rgba(245, 158, 11, 0.25)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            color: '#F59E0B' 
          }}>
            <Clock size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ax-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>One-Shot Timers</div>
            <div style={{ fontSize: '1.45rem', fontWeight: 800, color: '#F59E0B', lineHeight: 1.2 }}>{oneShotCount}</div>
          </div>
        </div>

        <div className="glass-card" style={{ padding: '16px 20px', display: 'flex', alignItems: 'center', gap: '14px' }}>
          <div style={{ 
            width: '42px', 
            height: '42px', 
            borderRadius: '10px', 
            background: 'rgba(99, 102, 241, 0.12)', 
            border: '1px solid rgba(99, 102, 241, 0.25)', 
            display: 'flex', 
            alignItems: 'center', 
            justifyContent: 'center', 
            color: '#6366F1' 
          }}>
            <Bot size={20} />
          </div>
          <div>
            <div style={{ fontSize: '0.74rem', fontWeight: 600, color: 'var(--ax-text-muted)', textTransform: 'uppercase', letterSpacing: '0.04em' }}>Runner Daemon</div>
            <div style={{ fontSize: '0.98rem', fontWeight: 700, color: '#FFFFFF', display: 'flex', alignItems: 'center', gap: '8px', marginTop: '2px' }}>
              <span style={{ 
                width: '8px', 
                height: '8px', 
                background: '#10B981', 
                borderRadius: '50%', 
                boxShadow: '0 0 8px #10B981' 
              }}></span>
              Online (25s tick)
            </div>
          </div>
        </div>
      </div>

      {/* 3. Creation Modal / Form Card */}
      {isCreating && (
        <div className="glass-card animate-slide-up" style={{ 
          marginBottom: '28px', 
          padding: '24px',
          border: '1px solid rgba(0, 212, 255, 0.3)',
          background: 'rgba(16, 16, 24, 0.95)',
          boxShadow: '0 16px 40px rgba(0, 0, 0, 0.6)'
        }}>
          {/* Header */}
          <div style={{ display: 'flex', justifyContent: 'space-between', alignItems: 'center', marginBottom: '20px', paddingBottom: '14px', borderBottom: '1px solid var(--ax-border)' }}>
            <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
              <Sparkles size={18} className="text-cyan" />
              <h3 style={{ margin: 0, fontSize: '1.05rem', fontWeight: 700, color: '#FFFFFF' }}>
                Schedule a New Routine or Reminder
              </h3>
            </div>

            {/* Mode Switch Tabs */}
            <div style={{ display: 'flex', background: 'var(--ax-surface-2)', borderRadius: '8px', padding: '3px', border: '1px solid var(--ax-border)' }}>
              <button
                type="button"
                onClick={() => setCreateMode('natural')}
                style={{
                  padding: '5px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: createMode === 'natural' ? 'var(--ax-cyan)' : 'transparent',
                  color: createMode === 'natural' ? '#07070A' : 'var(--ax-text-muted)',
                  boxShadow: createMode === 'natural' ? '0 2px 10px rgba(0, 212, 255, 0.3)' : 'none'
                }}
              >
                ✨ Natural Language AI
              </button>
              <button
                type="button"
                onClick={() => setCreateMode('custom')}
                style={{
                  padding: '5px 14px',
                  borderRadius: '6px',
                  border: 'none',
                  fontSize: '0.8rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  background: createMode === 'custom' ? 'var(--ax-cyan)' : 'transparent',
                  color: createMode === 'custom' ? '#07070A' : 'var(--ax-text-muted)',
                  boxShadow: createMode === 'custom' ? '0 2px 10px rgba(0, 212, 255, 0.3)' : 'none'
                }}
              >
                ⚙️ Custom Parameters
              </button>
            </div>
          </div>

          {/* Quick Presets Carousel */}
          <div style={{ marginBottom: '18px' }}>
            <div style={{ fontSize: '0.76rem', fontWeight: 600, color: 'var(--ax-text-muted)', marginBottom: '8px', textTransform: 'uppercase', letterSpacing: '0.04em' }}>
              Quick Templates (Click to fill):
            </div>
            <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(230px, 1fr))', gap: '8px' }}>
              {QUICK_PRESETS.map((preset, idx) => {
                const Icon = preset.icon;
                return (
                  <div
                    key={idx}
                    onClick={() => applyPresetPrompt(preset.prompt)}
                    style={{
                      padding: '10px 12px',
                      background: 'rgba(255, 255, 255, 0.03)',
                      border: '1px solid var(--ax-border)',
                      borderRadius: '8px',
                      cursor: 'pointer',
                      display: 'flex',
                      alignItems: 'center',
                      gap: '10px',
                      transition: 'all 0.15s ease'
                    }}
                    onMouseEnter={(e) => {
                      e.currentTarget.style.borderColor = 'var(--ax-cyan)';
                      e.currentTarget.style.background = 'rgba(0, 212, 255, 0.06)';
                    }}
                    onMouseLeave={(e) => {
                      e.currentTarget.style.borderColor = 'var(--ax-border)';
                      e.currentTarget.style.background = 'rgba(255, 255, 255, 0.03)';
                    }}
                  >
                    <div style={{ color: 'var(--ax-cyan)' }}>
                      <Icon size={16} />
                    </div>
                    <div style={{ flex: 1, minWidth: 0 }}>
                      <div style={{ fontSize: '0.82rem', fontWeight: 600, color: '#FFFFFF', overflow: 'hidden', textOverflow: 'ellipsis', whiteSpace: 'nowrap' }}>
                        {preset.title}
                      </div>
                      <div style={{ fontSize: '0.72rem', color: 'var(--ax-text-dim)' }}>{preset.tag}</div>
                    </div>
                  </div>
                );
              })}
            </div>
          </div>

          <form onSubmit={handleCreateJob}>
            {createMode === 'natural' ? (
              <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                    Type your instruction naturally:
                  </label>
                  <input
                    type="text"
                    placeholder='e.g. "Remind me every day at 9:00 PM to submit daily sales report" or "Every Monday at 8:00 AM send motivational quote"'
                    value={naturalPrompt}
                    onChange={(e) => setNaturalPrompt(e.target.value)}
                    style={{ fontSize: '0.92rem', padding: '13px 15px' }}
                    autoFocus
                  />
                  <div style={{ fontSize: '0.78rem', color: 'var(--ax-text-dim)', marginTop: '6px' }}>
                    🤖 <em>AI parser will automatically calculate the schedule, task payload, and dispatch handler.</em>
                  </div>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text-muted)', marginBottom: '6px' }}>
                    Target WhatsApp Phone / JID (Optional — leave empty to send to your connected WhatsApp):
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. 231013506674763 or leave empty"
                    value={recipientJid}
                    onChange={(e) => setRecipientJid(e.target.value)}
                  />
                </div>
              </div>
            ) : (
              <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '16px' }}>
                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                    Task Title *
                  </label>
                  <input
                    type="text"
                    placeholder="e.g. Daily 9 PM Medicine Reminder"
                    value={description}
                    onChange={(e) => setDescription(e.target.value)}
                    required
                  />
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                    Action Type *
                  </label>
                  <select 
                    value={actionType} 
                    onChange={(e) => setActionType(e.target.value)}
                  >
                    <option value="reminder">⏰ WhatsApp Text Alert (Direct message)</option>
                    <option value="ai_prompt">🤖 Dynamic AI Task (Generate fresh content with Mistral)</option>
                    <option value="social_post">🚀 Social Media Auto-Post (Trigger publish cycle)</option>
                  </select>
                </div>

                <div>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                    Frequency Preset *
                  </label>
                  <select 
                    value={schedulePreset} 
                    onChange={(e) => setSchedulePreset(e.target.value)}
                  >
                    <option value="daily">Daily at specific time</option>
                    <option value="weekdays">Weekdays (Monday to Friday)</option>
                    <option value="weekly">Weekly on specific day</option>
                    <option value="hourly">Every Hour (0 * * * *)</option>
                    <option value="oneshot">One-Time Duration (In X minutes)</option>
                    <option value="custom">Advanced Cron Expression (e.g. 0 21 * * *)</option>
                  </select>
                </div>

                {schedulePreset === 'daily' || schedulePreset === 'weekdays' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                      Execution Time (24h)
                    </label>
                    <input
                      type="time"
                      value={timeValue}
                      onChange={(e) => setTimeValue(e.target.value)}
                    />
                  </div>
                ) : schedulePreset === 'weekly' ? (
                  <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: '8px' }}>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                        Day of Week
                      </label>
                      <select 
                        value={dayOfWeek} 
                        onChange={(e) => setDayOfWeek(e.target.value)}
                      >
                        <option value="1">Monday</option>
                        <option value="2">Tuesday</option>
                        <option value="3">Wednesday</option>
                        <option value="4">Thursday</option>
                        <option value="5">Friday</option>
                        <option value="6">Saturday</option>
                        <option value="0">Sunday</option>
                      </select>
                    </div>
                    <div>
                      <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                        Time
                      </label>
                      <input
                        type="time"
                        value={timeValue}
                        onChange={(e) => setTimeValue(e.target.value)}
                      />
                    </div>
                  </div>
                ) : schedulePreset === 'oneshot' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                      Execute in (Minutes from now)
                    </label>
                    <input
                      type="number"
                      min="1"
                      value={oneShotMinutes}
                      onChange={(e) => setOneShotMinutes(e.target.value)}
                    />
                  </div>
                ) : schedulePreset === 'custom' ? (
                  <div>
                    <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                      5-Field Cron Expression
                    </label>
                    <input
                      type="text"
                      className="mono"
                      placeholder="0 21 * * *"
                      value={customCron}
                      onChange={(e) => setCustomCron(e.target.value)}
                    />
                  </div>
                ) : null}

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text)', marginBottom: '6px' }}>
                    {actionType === 'reminder' ? 'Reminder Message Text *' : actionType === 'ai_prompt' ? 'AI Prompt Instruction *' : 'Social Post Topic *'}
                  </label>
                  <textarea
                    rows="3"
                    placeholder={actionType === 'reminder' ? 'e.g. Please submit your daily sales numbers and summary.' : 'e.g. Write an energetic, inspiring morning message.'}
                    value={payload}
                    onChange={(e) => setPayload(e.target.value)}
                    required
                  />
                </div>

                <div style={{ gridColumn: '1 / -1' }}>
                  <label style={{ display: 'block', fontSize: '0.82rem', fontWeight: 600, color: 'var(--ax-text-muted)', marginBottom: '6px' }}>
                    Target WhatsApp Phone / JID (Optional):
                  </label>
                  <input
                    type="text"
                    placeholder="Leave empty for your default WhatsApp session"
                    value={recipientJid}
                    onChange={(e) => setRecipientJid(e.target.value)}
                  />
                </div>
              </div>
            )}

            <div style={{ display: 'flex', justifyContent: 'flex-end', gap: '10px', marginTop: '20px', paddingTop: '14px', borderTop: '1px solid var(--ax-border)' }}>
              <button
                type="button"
                onClick={() => setIsCreating(false)}
                className="btn-glow-secondary"
                style={{ padding: '9px 18px', fontSize: '0.85rem' }}
              >
                Cancel
              </button>
              <button
                type="submit"
                disabled={isSubmitting}
                className="btn-glow-primary"
                style={{ padding: '9px 20px', fontSize: '0.85rem' }}
              >
                {isSubmitting ? <Loader2 size={15} className="spin-icon" /> : <Send size={15} />}
                <span>{isSubmitting ? 'Scheduling...' : 'Save & Schedule Task'}</span>
              </button>
            </div>
          </form>
        </div>
      )}

      {/* 4. Controls & Filter Bar */}
      <div style={{ 
        display: 'flex', 
        justifyContent: 'space-between', 
        alignItems: 'center', 
        flexWrap: 'wrap', 
        gap: '12px', 
        marginBottom: '16px' 
      }}>
        {/* Filter Tabs */}
        <div style={{ display: 'flex', gap: '6px', overflowX: 'auto', paddingBottom: '4px' }}>
          {[
            { id: 'all', label: `All (${jobs.length})` },
            { id: 'cron', label: `Recurring Cron (${recurringCount})` },
            { id: 'once', label: `One-Time (${oneShotCount})` },
            { id: 'reminder', label: 'Reminders' },
            { id: 'social_post', label: 'Social Posts' }
          ].map(tab => {
            const isSelected = filterType === tab.id;
            return (
              <button
                key={tab.id}
                type="button"
                onClick={() => setFilterType(tab.id)}
                style={{
                  padding: '6px 14px',
                  borderRadius: '20px',
                  border: '1px solid',
                  borderColor: isSelected ? 'var(--ax-cyan)' : 'var(--ax-border)',
                  background: isSelected ? 'rgba(0, 212, 255, 0.12)' : 'var(--ax-surface-2)',
                  color: isSelected ? 'var(--ax-cyan)' : 'var(--ax-text-muted)',
                  fontSize: '0.78rem',
                  fontWeight: 700,
                  cursor: 'pointer',
                  whiteSpace: 'nowrap',
                  transition: 'all 0.15s ease'
                }}
              >
                {tab.label}
              </button>
            );
          })}
        </div>

        {/* Search Field */}
        <div style={{ position: 'relative', width: '240px' }}>
          <Search size={14} style={{ position: 'absolute', left: '12px', top: '50%', transform: 'translateY(-50%)', color: 'var(--ax-text-dim)' }} />
          <input
            type="text"
            placeholder="Search tasks..."
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            style={{ padding: '8px 12px 8px 34px', fontSize: '0.82rem', height: '36px' }}
          />
        </div>
      </div>

      {/* 5. Main Task Cards Grid / Empty State */}
      {isLoading && jobs.length === 0 ? (
        <div className="glass-card" style={{ textAlign: 'center', padding: '60px 20px' }}>
          <Loader2 size={32} className="spin-icon text-cyan" style={{ margin: '0 auto 12px' }} />
          <div style={{ color: 'var(--ax-text-muted)', fontSize: '0.9rem' }}>Loading scheduled tasks...</div>
        </div>
      ) : filteredJobs.length === 0 ? (
        <div className="glass-card" style={{ 
          textAlign: 'center', 
          padding: '50px 24px', 
          border: '1px dashed var(--ax-border)',
          background: 'rgba(16, 16, 24, 0.6)'
        }}>
          <div style={{
            width: '56px',
            height: '56px',
            borderRadius: '16px',
            background: 'rgba(0, 212, 255, 0.08)',
            border: '1px solid rgba(0, 212, 255, 0.2)',
            display: 'flex',
            alignItems: 'center',
            justifyContent: 'center',
            color: 'var(--ax-cyan)',
            margin: '0 auto 16px'
          }}>
            <CalendarClock size={28} />
          </div>
          <h3 style={{ fontSize: '1.15rem', fontWeight: 700, color: '#FFFFFF', marginBottom: '6px' }}>
            {searchQuery ? 'No matching scheduled tasks found' : 'No Scheduled Tasks Active'}
          </h3>
          <p style={{ fontSize: '0.86rem', color: 'var(--ax-text-muted)', maxWidth: '460px', margin: '0 auto 20px' }}>
            {searchQuery 
              ? 'Try modifying your search keywords or switching filter tabs.' 
              : 'You have not configured any scheduled routines yet. Create one above or simply send a natural language message to your bot on WhatsApp!'}
          </p>
          {!searchQuery && (
            <button 
              type="button" 
              onClick={() => setIsCreating(true)} 
              className="btn-glow-primary"
              style={{ padding: '10px 22px', fontSize: '0.88rem' }}
            >
              <Plus size={16} />
              <span>Schedule Your First Job</span>
            </button>
          )}
        </div>
      ) : (
        <div style={{ display: 'flex', flexDirection: 'column', gap: '14px' }}>
          {filteredJobs.map(job => {
            const isRecurring = job.schedule_type === 'cron';
            const isOneShot = job.schedule_type === 'once' || job.schedule_type === 'one_time';
            const isExecutedOneShot = isOneShot && (!job.is_active || job.nextRunFormatted === 'Executed (Completed)');
            return (
              <div 
                key={job.id} 
                className="glass-card"
                style={{
                  padding: '18px 22px',
                  display: 'flex',
                  justifyContent: 'space-between',
                  alignItems: 'center',
                  flexWrap: 'wrap',
                  gap: '16px',
                  borderLeft: isRecurring ? '4px solid #10B981' : isExecutedOneShot ? '4px solid #6B7280' : '4px solid #F59E0B',
                  background: isExecutedOneShot ? 'rgba(16, 16, 24, 0.6)' : 'rgba(16, 16, 24, 0.85)',
                  opacity: isExecutedOneShot ? 0.85 : 1
                }}
              >
                {/* Left side details */}
                <div style={{ flex: '1 1 360px' }}>
                  <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '8px', flexWrap: 'wrap' }}>
                    <span style={{ 
                      fontSize: '0.72rem', 
                      fontWeight: 800, 
                      color: 'var(--ax-cyan)', 
                      background: 'rgba(0, 212, 255, 0.12)', 
                      padding: '2px 8px', 
                      borderRadius: '6px',
                      border: '1px solid rgba(0, 212, 255, 0.25)',
                      fontFamily: 'var(--font-mono)'
                    }}>
                      #{job.id}
                    </span>

                    <h4 style={{ margin: 0, fontSize: '0.98rem', fontWeight: 700, color: '#FFFFFF' }}>
                      {job.description}
                    </h4>

                    {/* Action Pill */}
                    <span style={{
                      fontSize: '0.7rem',
                      fontWeight: 700,
                      padding: '2px 9px',
                      borderRadius: '12px',
                      background: job.action_type === 'social_post' 
                        ? 'rgba(139, 92, 246, 0.15)' 
                        : job.action_type === 'ai_prompt' 
                        ? 'rgba(0, 212, 255, 0.15)' 
                        : 'rgba(16, 185, 129, 0.15)',
                      color: job.action_type === 'social_post' 
                        ? '#C084FC' 
                        : job.action_type === 'ai_prompt' 
                        ? 'var(--ax-cyan)' 
                        : '#34D399',
                      border: '1px solid rgba(255,255,255,0.08)',
                      display: 'inline-flex',
                      alignItems: 'center',
                      gap: '4px'
                    }}>
                      {job.action_type === 'social_post' && <Share2 size={11} />}
                      {job.action_type === 'ai_prompt' && <Sparkles size={11} />}
                      {job.action_type === 'reminder' && <Bell size={11} />}
                      <span>{job.action_type.toUpperCase()}</span>
                    </span>

                    {/* One-Time Completed Badge */}
                    {isExecutedOneShot && (
                      <span style={{
                        fontSize: '0.68rem',
                        fontWeight: 800,
                        padding: '2px 8px',
                        borderRadius: '12px',
                        background: 'rgba(107, 114, 128, 0.2)',
                        color: '#9CA3AF',
                        border: '1px solid rgba(156, 163, 175, 0.25)'
                      }}>
                        COMPLETED
                      </span>
                    )}
                  </div>

                  {/* Payload box */}
                  <div style={{ 
                    margin: '0 0 10px 0', 
                    fontSize: '0.84rem', 
                    color: 'var(--ax-text)',
                    background: 'rgba(0, 0, 0, 0.3)',
                    padding: '8px 12px',
                    borderRadius: '8px',
                    border: '1px solid var(--ax-border)'
                  }}>
                    {job.payload}
                  </div>

                  {/* Footer Meta Row */}
                  <div style={{ display: 'flex', alignItems: 'center', gap: '16px', fontSize: '0.78rem', color: 'var(--ax-text-muted)', flexWrap: 'wrap' }}>
                    <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                      <CalendarClock size={13} style={{ color: isRecurring ? '#10B981' : isExecutedOneShot ? '#9CA3AF' : '#F59E0B' }} />
                      <strong style={{ color: isExecutedOneShot ? '#9CA3AF' : '#FFFFFF' }}>
                        {isRecurring ? `Cron: ${job.cron_expression}` : 'One-Time Task'}
                      </strong>
                    </span>

                    {!isExecutedOneShot && (
                      <span style={{ display: 'flex', alignItems: 'center', gap: '5px' }}>
                        <Clock size={13} className="text-cyan" />
                        <span>Next Run: <strong style={{ color: 'var(--ax-cyan)' }}>{job.nextRunFormatted || 'Pending'}</strong></span>
                      </span>
                    )}

                    {job.last_run && (
                      <span style={{ color: 'var(--ax-text-dim)' }}>
                        {isExecutedOneShot ? 'Executed at' : 'Last Run'}: {new Date(job.last_run).toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })}
                      </span>
                    )}
                  </div>
                </div>

                {/* Right side buttons */}
                <div style={{ display: 'flex', alignItems: 'center', gap: '8px' }}>
                  <button
                    type="button"
                    onClick={() => handleRunNow(job.id)}
                    disabled={runningJobId === job.id}
                    className="btn-glow-secondary"
                    title="Trigger immediate test execution"
                    style={{ 
                      padding: '8px 14px', 
                      fontSize: '0.8rem', 
                      display: 'flex', 
                      alignItems: 'center', 
                      gap: '6px' 
                    }}
                  >
                    {runningJobId === job.id ? <Loader2 size={13} className="spin-icon" /> : <Play size={13} className="text-cyan" />}
                    <span>{runningJobId === job.id ? 'Running...' : 'Run Now'}</span>
                  </button>

                  <button
                    type="button"
                    onClick={() => handleDelete(job.id)}
                    className="btn-glow-danger"
                    title="Cancel & Delete Task"
                    style={{ padding: '8px 12px' }}
                  >
                    <Trash2 size={14} />
                  </button>
                </div>
              </div>
            );
          })}
        </div>
      )}

      {/* 6. WhatsApp Pro-Tips & Cheat Sheet */}
      <div className="glass-card" style={{ marginTop: '32px', padding: '22px' }}>
        <div style={{ display: 'flex', alignItems: 'center', gap: '8px', marginBottom: '12px' }}>
          <HelpCircle size={18} className="text-cyan" />
          <h4 style={{ margin: 0, fontSize: '0.95rem', fontWeight: 700, color: '#FFFFFF' }}>
            Schedule Directly in WhatsApp Chat or Voice Notes
          </h4>
        </div>
        <p style={{ fontSize: '0.84rem', color: 'var(--ax-text-muted)', marginBottom: '14px' }}>
          Your AI WhatsApp agent interprets scheduling instructions automatically. You can test sending any of these commands:
        </p>

        <div style={{ display: 'grid', gridTemplateColumns: 'repeat(auto-fit, minmax(260px, 1fr))', gap: '10px' }}>
          <div style={{ background: 'var(--ax-surface-2)', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ax-border)' }}>
            <span style={{ fontSize: '0.72rem', color: 'var(--ax-cyan)', fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: '3px' }}>
              Daily Reminder
            </span>
            <code style={{ fontSize: '0.82rem', color: '#FFFFFF', display: 'block' }}>
              "Remind me every day at 9:00 PM to submit daily sales report"
            </code>
          </div>

          <div style={{ background: 'var(--ax-surface-2)', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ax-border)' }}>
            <span style={{ fontSize: '0.72rem', color: '#10B981', fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: '3px' }}>
              Weekly AI Routine
            </span>
            <code style={{ fontSize: '0.82rem', color: '#FFFFFF', display: 'block' }}>
              "Every Monday at 8:00 AM send a motivational quote"
            </code>
          </div>

          <div style={{ background: 'var(--ax-surface-2)', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ax-border)' }}>
            <span style={{ fontSize: '0.72rem', color: '#F59E0B', fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: '3px' }}>
              Relative Timer
            </span>
            <code style={{ fontSize: '0.82rem', color: '#FFFFFF', display: 'block' }}>
              "Remind me in 30 minutes to check the oven"
            </code>
          </div>

          <div style={{ background: 'var(--ax-surface-2)', padding: '12px 14px', borderRadius: '10px', border: '1px solid var(--ax-border)' }}>
            <span style={{ fontSize: '0.72rem', color: '#A78BFA', fontWeight: 800, textTransform: 'uppercase', display: 'block', marginBottom: '3px' }}>
              List & Cancel
            </span>
            <code style={{ fontSize: '0.82rem', color: '#FFFFFF', display: 'block' }}>
              "Show my scheduled jobs" / "Cancel task #1"
            </code>
          </div>
        </div>
      </div>

    </div>
  );
}
