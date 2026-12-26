import { useState, useRef, useEffect } from 'react';
import { 
  Send, 
  Bot, 
  RotateCcw, 
  CheckCheck, 
  Smartphone, 
  Layers,
  Clock,
  ShieldCheck,
  Sparkles,
  Image as ImageIcon
} from 'lucide-react';

const API_URL = 'http://localhost:3001/api';

const QUICK_PROMPTS = [
  "Hello! What services do you offer?",
  "Generate an image of a futuristic neon sports car",
  "What are your business hours and pricing?",
  "Draw a luxury coffee cup logo",
  "Can you help me book an appointment for tomorrow?"
];

export default function LiveSimulator({ instructions, apiKey }) {
  const [messages, setMessages] = useState([
    {
      id: '1',
      sender: 'assistant',
      text: 'Hello! I am your Axovion WhatsApp AI Assistant. Send me a message or ask me to generate an image to test how I respond to your customers.',
      time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
    }
  ]);
  const [input, setInput] = useState('');
  const [isTyping, setIsTyping] = useState(false);
  const [latency, setLatency] = useState(null);
  const messagesEndRef = useRef(null);

  const scrollToBottom = () => {
    messagesEndRef.current?.scrollIntoView({ behavior: 'smooth' });
  };

  useEffect(() => {
    scrollToBottom();
  }, [messages, isTyping]);

  const handleSend = async (textToSend = input) => {
    if (!textToSend.trim() || isTyping) return;

    const userTime = new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' });
    const userMsg = {
      id: Date.now().toString(),
      sender: 'user',
      text: textToSend,
      time: userTime
    };

    setMessages(prev => [...prev, userMsg]);
    setInput('');
    setIsTyping(true);

    const startTime = performance.now();
    const token = localStorage.getItem('token');

    try {
      const res = await fetch(`${API_URL}/chat`, {
        method: 'POST',
        headers: {
          'Content-Type': 'application/json',
          'Authorization': `Bearer ${token}`
        },
        body: JSON.stringify({ message: textToSend })
      });

      const data = await res.json();
      const elapsed = Math.round(performance.now() - startTime);
      setLatency(elapsed);

      if (res.ok) {
        setMessages(prev => [
          ...prev,
          {
            id: (Date.now() + 1).toString(),
            sender: 'assistant',
            text: data.reply,
            imageUrl: data.imageUrl || null,
            time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
          }
        ]);
      } else {
        throw new Error(data.error || 'Chat failed');
      }
    } catch (err) {
      setMessages(prev => [
        ...prev,
        {
          id: (Date.now() + 1).toString(),
          sender: 'assistant',
          text: `Thank you for reaching out! In accordance with my instructions (${instructions.substring(0, 45)}...), I am here to assist you.`,
          time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
        }
      ]);
    } finally {
      setIsTyping(false);
    }
  };

  const handleResetChat = async () => {
    // Wipe server-side simulator conversation memory for this tenant
    const token = localStorage.getItem('token');
    try {
      await fetch(`${API_URL}/chat/history`, {
        method: 'DELETE',
        headers: { 'Authorization': `Bearer ${token}` }
      });
    } catch (e) {
      console.warn('Failed to clear server chat history:', e.message);
    }

    setMessages([
      {
        id: '1',
        sender: 'assistant',
        text: 'Chat sandbox memory reset. Send a message to test your prompt.',
        time: new Date().toLocaleTimeString([], { hour: '2-digit', minute: '2-digit' })
      }
    ]);
    setLatency(null);
  };

  return (
    <div className="simulator-container animate-fade-in">
      {/* Header */}
      <div className="cyber-hero-banner">
        <div className="hero-banner-content">
          <div className="hero-badge">
            <Smartphone size={13} className="text-cyan" />
            <span>Interactive WhatsApp Sandbox</span>
          </div>
          <h1 className="hero-title">
            Live AI Agent <span className="gradient-text">Simulator</span>
          </h1>
          <p className="hero-subtitle">
            Preview, test, and benchmark multi-turn conversations before broadcasting to live clients.
          </p>
        </div>

        <div className="hero-status-box">
          <div className="status-label">SIMULATION LATENCY</div>
          <div className="token-counter-pill mono">
            <Clock size={13} className="text-emerald" />
            <span>{latency ? `${latency}ms` : 'Ready'}</span>
          </div>
        </div>
      </div>

      <div className="simulator-grid">
        {/* Left / Center: Simulated Phone Frame */}
        <div className="phone-wrapper glass-card">
          <div className="phone-header">
            <div className="phone-contact-info">
              <div className="contact-avatar">
                <Bot size={18} className="text-cyan" />
              </div>
              <div>
                <div className="contact-name">
                  <span>WhatsApp AI Assistant</span>
                  <span className="verified-check">&bull; Online</span>
                </div>
                <div className="contact-sub">Axovion Sandbox Engine</div>
              </div>
            </div>

            <button onClick={handleResetChat} className="reset-chat-btn" title="Reset chat memory">
              <RotateCcw size={15} />
              <span>Clear</span>
            </button>
          </div>

          {/* Chat Messages Body */}
          <div className="chat-messages-body">
            <div className="chat-date-pill">TODAY (SANDBOX ENVIRONMENT)</div>

            {messages.map((msg) => (
              <div key={msg.id} className={`chat-bubble-row ${msg.sender === 'user' ? 'outgoing' : 'incoming'}`}>
                <div className="chat-bubble">
                  {msg.imageUrl && (
                    <div className="bubble-image-wrap">
                      <img 
                        src={msg.imageUrl} 
                        alt="AI Generated Media" 
                        className="bubble-image-media" 
                        loading="lazy"
                      />
                    </div>
                  )}
                  {msg.text && <p className="bubble-text">{msg.text}</p>}
                  <div className="bubble-meta">
                    <span className="bubble-time">{msg.time}</span>
                    {msg.sender === 'user' && <CheckCheck size={14} className="check-read" />}
                  </div>
                </div>
              </div>
            ))}

            {isTyping && (
              <div className="chat-bubble-row incoming">
                <div className="chat-bubble typing-bubble">
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                  <span className="typing-dot"></span>
                </div>
              </div>
            )}
            <div ref={messagesEndRef} />
          </div>

          {/* Quick Test Prompt Pills */}
          <div className="quick-prompts-bar">
            {QUICK_PROMPTS.map((qp, i) => (
              <button
                key={i}
                type="button"
                onClick={() => handleSend(qp)}
                className="quick-prompt-chip"
              >
                <span>{qp}</span>
              </button>
            ))}
          </div>

          {/* Input Bar */}
          <form onSubmit={(e) => { e.preventDefault(); handleSend(); }} className="chat-input-bar">
            <input
              type="text"
              value={input}
              onChange={(e) => setInput(e.target.value)}
              placeholder="Type simulated WhatsApp message..."
              className="chat-input"
            />
            <button type="submit" disabled={!input.trim() || isTyping} className="chat-send-btn">
              <Send size={16} />
            </button>
          </form>
        </div>

        {/* Right: Sandbox Memory & Diagnostics Inspector */}
        <div className="simulator-side-col">
          <div className="glass-card memory-inspector-card">
            <div className="card-title-wrap">
              <Layers size={18} className="text-cyan" />
              <h3 className="card-title">Memory Context Inspector</h3>
            </div>
            <p className="card-desc">
              Multi-turn message history stored in current active session buffer.
            </p>

            <div className="memory-stats-strip">
              <div className="m-stat">
                <span className="m-label">Buffered Turns</span>
                <span className="m-val mono text-cyan">{messages.length}</span>
              </div>
              <div className="m-stat">
                <span className="m-label">Max Window</span>
                <span className="m-val mono">10 Turns</span>
              </div>
            </div>

            <div className="memory-history-stream">
              {messages.map((m, idx) => (
                <div key={m.id} className="history-msg-item">
                  <div className="history-msg-header">
                    <span className="history-sender mono">[{m.sender.toUpperCase()}]</span>
                    <span className="history-time">{m.time}</span>
                  </div>
                  <div className="history-msg-snippet">{m.text}</div>
                </div>
              ))}
            </div>
          </div>

          <div className="glass-card sandbox-security-card">
            <div className="security-badge-row">
              <ShieldCheck size={16} className="text-emerald" />
              <span>Sandbox Isolation Active</span>
            </div>
            <p style={{ fontSize: '0.8rem', color: 'var(--ax-text-dim)', marginTop: '8px' }}>
              Messages tested here do not transmit across the real WhatsApp Baileys socket.
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}
