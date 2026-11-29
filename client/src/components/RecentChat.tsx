import { useEffect, useRef, useState } from 'react';
import { NavLink, useLocation, useNavigate } from 'react-router-dom';
import { Icon } from '@/components/Icon';
import { useApp } from '@/context/AppContext';
import { api, ApiError } from '@/lib/api';
import type { Conversation } from '@/lib/types';

function Dots() {
  return (
    <svg width="16" height="16" viewBox="0 0 24 24" fill="currentColor" aria-hidden>
      <circle cx="5" cy="12" r="2" />
      <circle cx="12" cy="12" r="2" />
      <circle cx="19" cy="12" r="2" />
    </svg>
  );
}

/** One row in "Recent chats": opens the chat, with a ⋯ menu to rename or delete it. */
export function RecentChat({ convo, onChanged }: { convo: Conversation; onChanged: () => Promise<void> }) {
  const { toast } = useApp();
  const navigate = useNavigate();
  const loc = useLocation();
  const [menu, setMenu] = useState(false);
  const [editing, setEditing] = useState(false);
  const [title, setTitle] = useState(convo.title);
  const [confirming, setConfirming] = useState(false);
  const box = useRef<HTMLDivElement>(null);
  const input = useRef<HTMLInputElement>(null);
  const href = `/app/c/${convo.id}`;

  // Close the menu on an outside click or Escape.
  useEffect(() => {
    if (!menu) return;
    const close = (e: MouseEvent | KeyboardEvent) => {
      if (e instanceof KeyboardEvent ? e.key === 'Escape' : !box.current?.contains(e.target as Node)) {
        setMenu(false);
        setConfirming(false);
      }
    };
    document.addEventListener('mousedown', close);
    document.addEventListener('keydown', close);
    return () => {
      document.removeEventListener('mousedown', close);
      document.removeEventListener('keydown', close);
    };
  }, [menu]);

  useEffect(() => {
    if (editing) input.current?.select();
  }, [editing]);

  async function rename() {
    const next = title.trim();
    setEditing(false);
    if (!next || next === convo.title) {
      setTitle(convo.title);
      return;
    }
    try {
      await api.patch(`/api/chat/conversations/${convo.id}`, { title: next.slice(0, 80) });
      await onChanged();
    } catch (err) {
      setTitle(convo.title);
      toast(err instanceof ApiError ? err.message : 'Could not rename the chat.', true);
    }
  }

  async function remove() {
    try {
      await api.del(`/api/chat/conversations/${convo.id}`);
      setMenu(false);
      if (loc.pathname === href) navigate('/app', { replace: true });
      await onChanged();
      toast('Chat deleted.');
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not delete the chat.', true);
    }
  }

  if (editing) {
    return (
      <div className="recent-row is-editing">
        <input
          ref={input}
          className="recent-input"
          value={title}
          maxLength={80}
          aria-label="Chat name"
          onChange={(e) => setTitle(e.target.value)}
          onBlur={rename}
          onKeyDown={(e) => {
            if (e.key === 'Enter') e.currentTarget.blur();
            if (e.key === 'Escape') {
              setTitle(convo.title);
              setEditing(false);
            }
          }}
        />
      </div>
    );
  }

  return (
    <div className={`recent-row${menu ? ' has-menu' : ''}`} ref={box}>
      <NavLink to={href} className={({ isActive }) => `recent-link${isActive ? ' is-active' : ''}`} title={convo.title}>
        {convo.title}
      </NavLink>
      <button
        className="recent-more"
        aria-label={`More options for ${convo.title}`}
        aria-haspopup="menu"
        aria-expanded={menu}
        onClick={() => {
          setMenu((m) => !m);
          setConfirming(false);
        }}
      >
        <Dots />
      </button>
      {menu && (
        <div className="recent-menu" role="menu">
          {confirming ? (
            <>
              <p className="recent-confirm">Delete this chat for good?</p>
              <button role="menuitem" className="recent-item is-danger" onClick={remove}>
                <Icon name="trash" size={16} /> Yes, delete
              </button>
              <button role="menuitem" className="recent-item" onClick={() => setConfirming(false)}>
                Cancel
              </button>
            </>
          ) : (
            <>
              <button
                role="menuitem"
                className="recent-item"
                onClick={() => {
                  setMenu(false);
                  setTitle(convo.title);
                  setEditing(true);
                }}
              >
                <Icon name="edit" size={16} /> Rename
              </button>
              <button role="menuitem" className="recent-item is-danger" onClick={() => setConfirming(true)}>
                <Icon name="trash" size={16} /> Delete
              </button>
            </>
          )}
        </div>
      )}
    </div>
  );
}
