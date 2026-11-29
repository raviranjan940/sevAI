import { useEffect, useRef, useState, type FormEvent, type KeyboardEvent } from 'react';
import ReactMarkdown from 'react-markdown';
import remarkGfm from 'remark-gfm';
import { useNavigate, useParams } from 'react-router-dom';
import { Icon, appIcon } from '@/components/Icon';
import { LogoMark } from '@/components/Logo';
import { useApp } from '@/context/AppContext';
import { useLayout } from '@/layouts/AppLayout';
import { api, ApiError, streamPost } from '@/lib/api';
import type { Approval, Conversation, Message, ToolCallRecord } from '@/lib/types';

const suggestions = [
  { icon: 'calendar', text: "What's on my calendar tomorrow?" },
  { icon: 'mail', text: 'Any unread emails?' },
  { icon: 'drive', text: 'Find the roadmap deck' },
  { icon: 'team', text: "What's new in #launch?" },
] as const;

interface Attachment {
  name: string;
  type: string;
  size: number;
  text?: string;
  /** Images, shrunk in the browser so they upload fast. */
  dataUrl?: string;
}

/** Shrink an image to at most 1600px on its long side, as JPEG (PNG keeps transparency). */
async function imageToDataUrl(file: File): Promise<string> {
  const url = URL.createObjectURL(file);
  try {
    const img = await new Promise<HTMLImageElement>((resolve, reject) => {
      const i = new Image();
      i.onload = () => resolve(i);
      i.onerror = reject;
      i.src = url;
    });
    const scale = Math.min(1, 1600 / Math.max(img.width, img.height));
    const canvas = document.createElement('canvas');
    canvas.width = Math.round(img.width * scale);
    canvas.height = Math.round(img.height * scale);
    canvas.getContext('2d')!.drawImage(img, 0, 0, canvas.width, canvas.height);
    return file.type === 'image/png' ? canvas.toDataURL('image/png') : canvas.toDataURL('image/jpeg', 0.85);
  } finally {
    URL.revokeObjectURL(url);
  }
}

const toolLabel: Record<string, string> = {
  mail_search: 'Searched mail',
  mail_read: 'Read an email',
  mail_send: 'Send an email',
  mail_delete: 'Delete an email',
  calendar_list: 'Checked calendar',
  calendar_create: 'Add an event',
  calendar_delete: 'Cancel an event',
  drive_search: 'Searched files',
  drive_read: 'Opened a file',
  docs_create: 'Wrote a document',
  tasks_list: 'Checked tasks',
  tasks_add: 'Added a task',
  tasks_complete: 'Completed a task',
  chat_read: 'Read team chat',
  chat_post: 'Post to a channel',
  memory_save: 'Saved to memory',
  web_search: 'Searched the web',
};

function ToolCard({ call, onDecide }: { call: ToolCallRecord; onDecide: (approvalId: string, approve: boolean) => Promise<void> }) {
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const app = call.name.split('_')[0];
  const icon = appIcon[app] ?? (app === 'web' ? 'globe' : app === 'memory' ? 'memory' : 'tool');
  const summary = (call.result as { summary?: string } | undefined)?.summary;

  if (call.approvalId && ['waiting', 'approved', 'declined'].includes(call.status)) {
    return (
      <div className={`approve-card is-${call.status}`}>
        <div className="row">
          <span className="approve-icon">
            <Icon name={icon} size={17} />
          </span>
          <strong>{call.status === 'waiting' ? 'Needs your OK' : call.status === 'approved' ? 'Approved and done' : 'Declined'}</strong>
          <span className="spacer" />
          <span className="badge">{toolLabel[call.name] ?? call.name}</span>
        </div>
        <p className="approve-summary">{summary ?? toolLabel[call.name]}</p>
        <ArgsPreview args={call.args} />
        {call.status === 'waiting' && (
          <div className="row">
            <button
              className="btn btn-primary btn-sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onDecide(call.approvalId!, true);
                setBusy(false);
              }}
            >
              <Icon name="check" size={16} /> Approve
            </button>
            <button
              className="btn btn-sm"
              disabled={busy}
              onClick={async () => {
                setBusy(true);
                await onDecide(call.approvalId!, false);
                setBusy(false);
              }}
            >
              Decline
            </button>
          </div>
        )}
      </div>
    );
  }

  return (
    <div className={`tool-chip is-${call.status}`}>
      <button className="tool-chip-head" onClick={() => setOpen((o) => !o)} aria-expanded={open}>
        <Icon name={icon} size={15} />
        <span>{toolLabel[call.name] ?? call.name}</span>
        {call.status === 'error' && <span className="badge badge-coral">failed</span>}
        <Icon name="plus" size={14} className={`chev${open ? ' is-open' : ''}`} />
      </button>
      {open && <pre className="tool-json">{JSON.stringify({ input: call.args, output: call.result }, null, 2)}</pre>}
    </div>
  );
}

function ArgsPreview({ args }: { args: Record<string, unknown> }) {
  const rows = Object.entries(args).filter(([, v]) => v !== undefined && v !== '');
  if (!rows.length) return null;
  return (
    <dl className="args">
      {rows.map(([k, v]) => (
        <div key={k}>
          <dt>{k}</dt>
          <dd>{Array.isArray(v) ? v.join(', ') : String(v)}</dd>
        </div>
      ))}
    </dl>
  );
}

export default function ChatPage() {
  const { id } = useParams();
  const navigate = useNavigate();
  const { user, toast, refreshApprovals } = useApp();
  const { refreshConversations, conversations } = useLayout();
  const [messages, setMessages] = useState<Message[]>([]);
  const [title, setTitle] = useState('');
  const [input, setInput] = useState('');
  const [attachments, setAttachments] = useState<Attachment[]>([]);
  const [busy, setBusy] = useState(false);
  const [draft, setDraft] = useState<{ text: string; tools: ToolCallRecord[] } | null>(null);
  const scroller = useRef<HTMLDivElement>(null);
  const textarea = useRef<HTMLTextAreaElement>(null);
  const fileInput = useRef<HTMLInputElement>(null);
  const skipLoad = useRef<string | null>(null);

  useEffect(() => {
    if (!id) {
      setMessages([]);
      setTitle('');
      return;
    }
    if (skipLoad.current === id) {
      skipLoad.current = null;
      return;
    }
    api
      .get<{ conversation: Conversation; messages: Message[] }>(`/api/chat/conversations/${id}`)
      .then((r) => {
        setMessages(r.messages);
        setTitle(r.conversation.title);
      })
      .catch(() => navigate('/app', { replace: true }));
  }, [id, navigate]);

  useEffect(() => {
    scroller.current?.scrollTo({ top: scroller.current.scrollHeight, behavior: 'smooth' });
  }, [messages, draft]);

  useEffect(() => {
    const el = textarea.current;
    if (!el) return;
    el.style.height = 'auto';
    el.style.height = `${Math.min(el.scrollHeight, 220)}px`;
    el.style.overflowY = el.scrollHeight > 220 ? 'auto' : 'hidden';
  }, [input]);

  async function send(text: string) {
    const content = text.trim();
    if (!content || busy) return;
    setBusy(true);
    setInput('');
    const files = attachments;
    setAttachments([]);

    let convoId = id;
    try {
      if (!convoId) {
        const r = await api.post<{ conversation: Conversation }>('/api/chat/conversations');
        convoId = r.conversation.id;
        skipLoad.current = convoId;
        navigate(`/app/c/${convoId}`, { replace: true });
      }
      const optimistic: Message = {
        id: `tmp-${Date.now()}`,
        conversationId: convoId,
        role: 'user',
        content,
        attachments: files.map(({ name, type, size }) => ({ name, type, size })),
        createdAt: new Date().toISOString(),
      };
      setMessages((m) => [...m, optimistic]);
      setDraft({ text: '', tools: [] });

      await streamPost(`/api/chat/conversations/${convoId}/messages`, { content, attachments: files }, (e) => {
        if (e.type === 'tool') setDraft((d) => ({ text: d?.text ?? '', tools: [...(d?.tools ?? []), e.call] }));
        else if (e.type === 'delta') setDraft((d) => ({ text: (d?.text ?? '') + e.text, tools: d?.tools ?? [] }));
        else if (e.type === 'done') {
          setDraft(null);
          setMessages((m) => [...m, e.message]);
        } else if (e.type === 'error') toast(e.message, true);
      });
      refreshApprovals();
    } catch (err) {
      setDraft(null);
      toast(err instanceof ApiError ? err.message : 'Could not send that message.', true);
    } finally {
      setBusy(false);
      refreshConversations().catch(() => undefined);
      textarea.current?.focus();
    }
  }

  async function decide(approvalId: string, approve: boolean) {
    try {
      const r = await api.post<{ approval: Approval }>(`/api/approvals/${approvalId}`, { approve });
      setMessages((list) =>
        list.map((m) => ({
          ...m,
          toolCalls: m.toolCalls?.map((c) =>
            c.approvalId === approvalId
              ? { ...c, status: r.approval.status === 'pending' ? 'waiting' : r.approval.status, result: { status: r.approval.status, summary: r.approval.summary, result: r.approval.result } }
              : c,
          ),
        })),
      );
      toast(approve ? 'Done. sevAi carried it out.' : 'Declined. Nothing was sent.');
      refreshApprovals();
    } catch (err) {
      toast(err instanceof ApiError ? err.message : 'Could not record that.', true);
    }
  }

  async function onFiles(list: FileList | null) {
    if (!list) return;
    const picked: Attachment[] = [];
    for (const f of Array.from(list).slice(0, 5)) {
      if (/^image\/(png|jpe?g|webp|gif)$/.test(f.type)) {
        if (f.size > 20_000_000) {
          toast(`${f.name} is over 20 MB.`, true);
          continue;
        }
        try {
          picked.push({ name: f.name, type: f.type, size: f.size, dataUrl: await imageToDataUrl(f) });
        } catch {
          toast(`Couldn't read the image ${f.name}.`, true);
        }
        continue;
      }
      if (f.size > 5_000_000) {
        toast(`${f.name} is over 5 MB.`, true);
        continue;
      }
      const readable = f.type.startsWith('text/') || /\.(md|csv|json|txt|ts|js|py|html|css)$/i.test(f.name);
      picked.push({ name: f.name, type: f.type || 'file', size: f.size, text: readable ? (await f.text()).slice(0, 60_000) : undefined });
    }
    setAttachments((a) => [...a, ...picked].slice(0, 5));
  }

  function onKey(e: KeyboardEvent<HTMLTextAreaElement>) {
    if (e.key === 'Enter' && !e.shiftKey) {
      e.preventDefault();
      send(input);
    }
  }

  const empty = messages.length === 0 && !draft;
  // The sidebar list has the latest name, so a rename shows here at once.
  const shownTitle = conversations.find((c) => c.id === id)?.title ?? title;

  return (
    <div className="chat">
      {shownTitle && !empty && (
        <div className="chat-title">
          <span>{shownTitle}</span>
          <button
            className="btn btn-ghost btn-icon"
            title="Delete chat"
            aria-label="Delete chat"
            onClick={async () => {
              if (!id || !confirm('Delete this chat?')) return;
              await api.del(`/api/chat/conversations/${id}`);
              await refreshConversations();
              navigate('/app');
            }}
          >
            <Icon name="trash" size={18} />
          </button>
        </div>
      )}

      <div className="chat-scroll" ref={scroller}>
        {empty ? (
          <div className="chat-empty">
            <div className="chat-empty-mark">
              <LogoMark size={72} />
            </div>
            <h1>
              {greeting()}, {user?.name}.
            </h1>
            <p className="muted">What can I take off your plate?</p>
            <div className="suggest">
              {suggestions.map((s) => (
                <button key={s.text} className="suggest-card" onClick={() => send(s.text)}>
                  <Icon name={s.icon} size={18} />
                  <span>{s.text}</span>
                </button>
              ))}
            </div>
          </div>
        ) : (
          <div className="thread">
            {messages.map((m) => (
              <MessageView key={m.id} m={m} onDecide={decide} />
            ))}
            {draft && (
              <div className="msg msg-sev">
                <span className="msg-avatar">
                  <LogoMark size={26} thinking />
                </span>
                <div className="msg-body">
                  {draft.tools.map((c) => (
                    <ToolCard key={c.id} call={c} onDecide={decide} />
                  ))}
                  {draft.text ? (
                    <div className="md">
                      <ReactMarkdown remarkPlugins={[remarkGfm]}>{draft.text}</ReactMarkdown>
                    </div>
                  ) : (
                    <span className="typing">
                      <i />
                      <i />
                      <i />
                    </span>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </div>

      <form
        className="composer"
        onSubmit={(e: FormEvent) => {
          e.preventDefault();
          send(input);
        }}
      >
        {attachments.length > 0 && (
          <div className="attach-row">
            {attachments.map((a, i) => (
              <span key={i} className="attach-pill">
                {a.dataUrl ? <img src={a.dataUrl} alt="" className="attach-thumb" /> : <Icon name="clip" size={14} />} {a.name}
                <button type="button" aria-label={`Remove ${a.name}`} onClick={() => setAttachments((list) => list.filter((_, j) => j !== i))}>
                  <Icon name="close" size={13} />
                </button>
              </span>
            ))}
          </div>
        )}
        <div className="composer-box">
          <button type="button" className="btn btn-ghost btn-icon" onClick={() => fileInput.current?.click()} aria-label="Attach files" title="Attach files">
            <Icon name="clip" />
          </button>
          <input ref={fileInput} type="file" multiple hidden onChange={(e) => onFiles(e.target.files).then(() => (e.target.value = ''))} />
          <textarea
            ref={textarea}
            rows={1}
            value={input}
            onChange={(e) => setInput(e.target.value)}
            onKeyDown={onKey}
            placeholder="Ask sevAi to check, find, draft or plan…"
            aria-label="Message"
          />
          <button className="btn btn-flame btn-icon send" disabled={!input.trim() || busy} aria-label="Send">
            <Icon name="send" size={19} />
          </button>
        </div>
        <p className="composer-note muted">sevAi asks before it sends, invites or deletes anything.</p>
      </form>
    </div>
  );
}

function MessageView({ m, onDecide }: { m: Message; onDecide: (id: string, approve: boolean) => Promise<void> }) {
  if (m.role === 'user') {
    return (
      <div className="msg msg-you">
        <div className="msg-body">
          {m.attachments?.length ? (
            <div className="attach-row">
              {m.attachments.map((a) => (
                <span key={a.name} className="attach-pill">
                  <Icon name="clip" size={14} /> {a.name}
                </span>
              ))}
            </div>
          ) : null}
          <div className="bubble">{m.content}</div>
        </div>
      </div>
    );
  }
  return (
    <div className="msg msg-sev">
      <span className="msg-avatar">
        <LogoMark size={26} />
      </span>
      <div className="msg-body">
        {m.toolCalls?.map((c) => (
          <ToolCard key={c.id} call={c} onDecide={onDecide} />
        ))}
        {m.content && (
          <div className="md">
            <ReactMarkdown remarkPlugins={[remarkGfm]} components={{ a: (p) => <a {...p} target="_blank" rel="noreferrer" /> }}>
              {m.content}
            </ReactMarkdown>
          </div>
        )}
      </div>
    </div>
  );
}

function greeting() {
  const h = new Date().getHours();
  return h < 12 ? 'Good morning' : h < 17 ? 'Good afternoon' : 'Good evening';
}
