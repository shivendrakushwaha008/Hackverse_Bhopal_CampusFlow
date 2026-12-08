import React, { useEffect, useRef, useState } from 'react';

const QUICK_PROMPTS = [
  'Check my subject-wise attendance %',
  'What is my canteen balance & orders?',
  'Explain Binary Search with Python code',
  'Give me 5 viva questions for Operating Systems',
  'Summarize pinned campus notices',
];

export function CampusChatSection({ messages, loading, onSendMessage, onClearChat }) {
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    endRef.current?.scrollIntoView({ behavior: 'smooth' });
  }, [messages, loading]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || loading) return;
    setInput('');
    onSendMessage(clean);
  };

  return (
    <div className="card">
      <div className="flex-between" style={{ marginBottom: 12 }}>
        <div>
          <h2>Smart Campus Universal AI Assistant</h2>
          <p className="muted">
            Ask any question (coding, exams, math, career, general knowledge) or check your live student-wise campus data.
          </p>
        </div>
        <button type="button" className="btn btn-secondary btn-sm" onClick={onClearChat} disabled={loading}>
          Clear Chat
        </button>
      </div>

      <div
        className="drawer-messages"
        style={{
          height: 380,
          border: '1px solid var(--border)',
          borderRadius: 10,
          background: 'var(--bg)',
          marginBottom: 12,
        }}
      >
        {messages.map((m, idx) => (
          <div key={idx} className={`bubble ${m.role === 'user' ? 'user' : 'assistant'}`}>
            {m.content}
          </div>
        ))}
        {loading && <div className="bubble assistant">Thinking...</div>}
        <div ref={endRef} />
      </div>

      <div style={{ display: 'flex', flexWrap: 'wrap', gap: 8, marginBottom: 12 }}>
        {QUICK_PROMPTS.map((q) => (
          <button
            key={q}
            type="button"
            className="btn btn-secondary btn-sm"
            disabled={loading}
            onClick={() => onSendMessage(q)}
          >
            {q}
          </button>
        ))}
      </div>

      <form onSubmit={handleSubmit} style={{ display: 'flex', gap: 10 }}>
        <input
          type="text"
          value={input}
          onChange={(e) => setInput(e.target.value)}
          disabled={loading}
          placeholder="Ask anything about your attendance, library, canteen, notices, or labs..."
        />
        <button type="submit" className="btn btn-primary" style={{ width: 'auto' }} disabled={!input.trim() || loading}>
          Send
        </button>
      </form>
    </div>
  );
}

export default function CampusChatDrawer({ messages, loading, onSendMessage, onClearChat }) {
  const [open, setOpen] = useState(false);
  const [input, setInput] = useState('');
  const endRef = useRef(null);

  useEffect(() => {
    if (open) {
      endRef.current?.scrollIntoView({ behavior: 'smooth' });
    }
  }, [open, messages, loading]);

  const handleSubmit = (e) => {
    e.preventDefault();
    const clean = input.trim();
    if (!clean || loading) return;
    setInput('');
    onSendMessage(clean);
  };

  return (
    <>
      <button type="button" className="chat-fab" onClick={() => setOpen(true)}>
        💬 Smart Campus AI Chatbot
      </button>

      {open && (
        <div
          className="drawer-backdrop"
          onClick={(e) => {
            if (e.target === e.currentTarget) setOpen(false);
          }}
        >
          <aside className="chat-drawer">
            <div className="flex-between" style={{ padding: '14px 16px', borderBottom: '1px solid var(--border)' }}>
              <div>
                <strong style={{ fontSize: 15 }}>Smart Campus AI Chatbot</strong>
                <div className="muted">Synced with Attendance, Library, Canteen &amp; Tickets</div>
              </div>
              <div style={{ display: 'flex', gap: 6 }}>
                <button type="button" className="btn btn-secondary btn-sm" onClick={onClearChat} disabled={loading}>
                  Clear
                </button>
                <button type="button" className="btn btn-secondary btn-sm" onClick={() => setOpen(false)}>
                  ×
                </button>
              </div>
            </div>

            <div className="drawer-messages">
              {messages.map((m, idx) => (
                <div key={idx} className={`bubble ${m.role === 'user' ? 'user' : 'assistant'}`}>
                  {m.content}
                </div>
              ))}
              {loading && <div className="bubble assistant">Thinking...</div>}
              <div ref={endRef} />
            </div>

            <div style={{ padding: '8px 14px', display: 'flex', flexWrap: 'wrap', gap: 6, borderTop: '1px solid var(--border)' }}>
              {QUICK_PROMPTS.slice(0, 3).map((q) => (
                <button
                  key={q}
                  type="button"
                  className="btn btn-secondary btn-sm"
                  disabled={loading}
                  onClick={() => onSendMessage(q)}
                >
                  {q}
                </button>
              ))}
            </div>

            <form
              onSubmit={handleSubmit}
              style={{ padding: 12, borderTop: '1px solid var(--border)', display: 'flex', gap: 8 }}
            >
              <input
                type="text"
                value={input}
                onChange={(e) => setInput(e.target.value)}
                disabled={loading}
                placeholder="Ask Smart Campus AI Chatbot..."
              />
              <button type="submit" className="btn btn-primary" style={{ width: 'auto' }} disabled={!input.trim() || loading}>
                Send
              </button>
            </form>
          </aside>
        </div>
      )}
    </>
  );
}
