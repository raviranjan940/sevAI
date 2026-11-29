import { useCallback, useEffect, useState, type FormEvent } from 'react';
import { Icon } from '@/components/Icon';
import { Modal } from '@/components/Modal';
import { useApp } from '@/context/AppContext';
import { api, ApiError } from '@/lib/api';
import type { Memory, Skill } from '@/lib/types';

const blankSkill = { name: '', trigger: '', instructions: '' };

export default function MemoryPage() {
  const { toast } = useApp();
  const [memories, setMemories] = useState<Memory[]>([]);
  const [skills, setSkills] = useState<Skill[]>([]);
  const [text, setText] = useState('');
  const [editing, setEditing] = useState<(typeof blankSkill & { id?: string }) | null>(null);

  const load = useCallback(async () => {
    const [m, s] = await Promise.all([api.get<{ memories: Memory[] }>('/api/memories'), api.get<{ skills: Skill[] }>('/api/skills')]);
    setMemories(m.memories);
    setSkills(s.skills);
  }, []);

  useEffect(() => {
    load().catch(() => undefined);
  }, [load]);

  async function addMemory(e: FormEvent) {
    e.preventDefault();
    if (!text.trim()) return;
    await api.post('/api/memories', { text });
    setText('');
    load();
  }

  async function saveSkill(e: FormEvent) {
    e.preventDefault();
    if (!editing) return;
    try {
      const { id, ...body } = editing;
      if (id) await api.patch(`/api/skills/${id}`, body);
      else await api.post('/api/skills', body);
      setEditing(null);
      toast('Skill saved.');
      load();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not save the skill.', true);
    }
  }

  return (
    <div className="page">
      <div className="page-head">
        <div>
          <h1>Memory & skills</h1>
          <p>What sevAi keeps in mind about you, and the routines you've taught it. Both go into every chat and every AI tool that uses your key.</p>
        </div>
      </div>

      <h2 className="section-title">Memory</h2>
      <form className="mem-add" onSubmit={addMemory}>
        <input className="input" value={text} onChange={(e) => setText(e.target.value)} placeholder='e.g. "I prefer meetings before noon"' maxLength={500} />
        <button className="btn btn-primary" disabled={!text.trim()}>
          <Icon name="plus" size={18} /> Remember
        </button>
      </form>
      <p className="muted small" style={{ margin: '8px 2px 14px' }}>
        Tip: in chat, start with "Remember that…" and sevAi saves it here.
      </p>
      {memories.length === 0 ? (
        <div className="empty-card">
          <Icon name="memory" size={26} />
          <p>Nothing remembered yet.</p>
        </div>
      ) : (
        <ul className="mem-list">
          {memories.map((m) => (
            <li key={m.id} className="mem-item">
              <span className="mem-dot" />
              <p>{m.text}</p>
              <button
                className="btn btn-ghost btn-icon"
                aria-label="Forget"
                title="Forget"
                onClick={async () => {
                  await api.del(`/api/memories/${m.id}`);
                  load();
                }}
              >
                <Icon name="close" size={16} />
              </button>
            </li>
          ))}
        </ul>
      )}

      <div className="row" style={{ marginTop: 34, marginBottom: 14 }}>
        <h2 className="section-title" style={{ margin: 0 }}>
          Skills
        </h2>
        <span className="spacer" />
        <button className="btn btn-sm btn-ink" onClick={() => setEditing({ ...blankSkill })}>
          <Icon name="plus" size={16} /> New skill
        </button>
      </div>
      {skills.length === 0 ? (
        <div className="empty-card">
          <Icon name="spark" size={26} />
          <p>Skills are short playbooks. For example: "When I say wrap up my day, list unread mail, tomorrow's events and open tasks."</p>
          <button
            className="btn btn-sm"
            onClick={() =>
              setEditing({
                name: 'Wrap up my day',
                trigger: 'When I say "wrap up my day"',
                instructions: "List my unread email, tomorrow's events and my open tasks, each as a short list. End with the single most important thing for tomorrow.",
              })
            }
          >
            Use this example
          </button>
        </div>
      ) : (
        <div className="skill-grid">
          {skills.map((s) => (
            <article key={s.id} className={`skill-card${s.enabled ? '' : ' is-off'}`}>
              <div className="row">
                <h3>{s.name}</h3>
                <span className="spacer" />
                <button
                  className="toggle"
                  role="switch"
                  aria-checked={s.enabled}
                  aria-label={`${s.enabled ? 'Turn off' : 'Turn on'} ${s.name}`}
                  onClick={async () => {
                    await api.patch(`/api/skills/${s.id}`, { enabled: !s.enabled });
                    load();
                  }}
                />
              </div>
              <p className="skill-trigger">{s.trigger}</p>
              <p className="muted skill-body">{s.instructions}</p>
              <div className="row">
                <button className="btn btn-ghost btn-sm" onClick={() => setEditing({ id: s.id, name: s.name, trigger: s.trigger, instructions: s.instructions })}>
                  <Icon name="edit" size={15} /> Edit
                </button>
                <button
                  className="btn btn-ghost btn-sm btn-danger"
                  onClick={async () => {
                    if (!confirm(`Delete the skill "${s.name}"?`)) return;
                    await api.del(`/api/skills/${s.id}`);
                    load();
                  }}
                >
                  <Icon name="trash" size={15} /> Delete
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      {editing && (
        <Modal title={editing.id ? 'Edit skill' : 'New skill'} onClose={() => setEditing(null)}>
          <form className="stack" onSubmit={saveSkill}>
            <label className="label">
              Name
              <input className="input" value={editing.name} onChange={(e) => setEditing({ ...editing, name: e.target.value })} required maxLength={60} autoFocus />
            </label>
            <label className="label">
              When should sevAi use it?
              <input className="input" value={editing.trigger} onChange={(e) => setEditing({ ...editing, trigger: e.target.value })} required maxLength={200} />
            </label>
            <label className="label">
              What should it do?
              <textarea className="textarea" value={editing.instructions} onChange={(e) => setEditing({ ...editing, instructions: e.target.value })} required maxLength={4000} rows={6} />
            </label>
            <div className="row">
              <span className="spacer" />
              <button type="button" className="btn btn-ghost" onClick={() => setEditing(null)}>
                Cancel
              </button>
              <button className="btn btn-primary">Save skill</button>
            </div>
          </form>
        </Modal>
      )}
    </div>
  );
}
