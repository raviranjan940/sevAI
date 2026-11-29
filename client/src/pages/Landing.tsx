import { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Icon, type IconName } from '@/components/Icon';
import { Logo, LogoMark } from '@/components/Logo';
import { useApp } from '@/context/AppContext';

const features: { icon: IconName; title: string; text: string; tone: string }[] = [
  { icon: 'apps', title: 'Your apps, one helper', text: 'Mail, calendar, drive, docs, tasks and team chat. Ask in plain words and sevAi does the clicking.', tone: 'teal' },
  { icon: 'shield', title: 'Asks before it acts', text: 'Anything that sends, invites or deletes waits on an Approve card. Reading is instant; acting is your call.', tone: 'coral' },
  { icon: 'key', title: 'Works inside your AI tools', text: 'One key turns sevAi into an MCP server for Claude Code, Cursor or any MCP client.', tone: 'lilac' },
  { icon: 'user', title: 'Spaces for every side of life', text: 'Connect Work and Home accounts side by side. Each lives in its own named space.', tone: 'teal' },
  { icon: 'spark', title: 'Any model you like', text: 'Use the built-in model free each day, or bring your own OpenAI, Anthropic or Gemini key.', tone: 'coral' },
  { icon: 'memory', title: 'Remembers, learns, searches', text: 'It keeps what you ask it to remember, follows skills you write, reads attachments and searches the web.', tone: 'lilac' },
];

const demo = [
  { who: 'you', text: 'What do I have tomorrow? And tell Kabir the logo looks great.' },
  { who: 'tool', text: 'Checked calendar · 2 events' },
  { who: 'sev', text: 'Tomorrow: stand-up at 9:30 and a design critique with Kabir at 2 PM.' },
  { who: 'approve', text: 'Send "The logo looks great" to kabir@studio.example' },
];

function DemoCard() {
  const [step, setStep] = useState(0);
  const [approved, setApproved] = useState(false);
  useEffect(() => {
    if (step >= demo.length) return;
    const t = setTimeout(() => setStep((s) => s + 1), step === 0 ? 500 : 1100);
    return () => clearTimeout(t);
  }, [step]);
  useEffect(() => {
    if (step < demo.length) return;
    const t = setTimeout(() => setApproved(true), 1600);
    const r = setTimeout(() => {
      setApproved(false);
      setStep(0);
    }, 5200);
    return () => {
      clearTimeout(t);
      clearTimeout(r);
    };
  }, [step]);

  return (
    <div className="demo" aria-label="A short example of sevAi at work">
      <div className="demo-head">
        <LogoMark size={22} thinking={step > 0 && step < demo.length} />
        <span>sevAi</span>
        <span className="demo-dots">
          <i />
          <i />
          <i />
        </span>
      </div>
      <div className="demo-body">
        {demo.slice(0, step).map((m, i) => {
          if (m.who === 'you') return <div key={i} className="demo-you">{m.text}</div>;
          if (m.who === 'tool')
            return (
              <div key={i} className="demo-tool">
                <Icon name="calendar" size={15} /> {m.text}
              </div>
            );
          if (m.who === 'sev') return <div key={i} className="demo-sev">{m.text}</div>;
          return (
            <div key={i} className={`demo-approve${approved ? ' is-done' : ''}`}>
              <div className="row">
                <Icon name="mail" size={16} />
                <strong>{approved ? 'Sent' : 'Needs your OK'}</strong>
              </div>
              <p>{m.text}</p>
              <div className="row">
                <span className="demo-btn demo-btn-yes">{approved ? <Icon name="check" size={15} /> : null} Approve</span>
                {!approved && <span className="demo-btn">Decline</span>}
              </div>
            </div>
          );
        })}
      </div>
    </div>
  );
}

const faqs = [
  ['What does "sevAi" mean?', 'Sevā is the Hindi word for service, help given with care. sevAi is help that does the work for you, and the lamp in the logo is the light it carries.'],
  ['Can sevAi send things without me knowing?', 'No. Sending email, posting to a channel, inviting people and deleting anything always waits for your Approve, whether the request came from the chat or from an AI tool using sevAi.'],
  ['What is an MCP server?', 'The Model Context Protocol lets AI tools like Claude Code and Cursor call outside tools. sevAi hosts one for you, so those tools can read your calendar or draft an email with one key.'],
  ['Do I need my own AI key?', 'No. The built-in model is free each day within a limit. Add an OpenAI, Anthropic, Gemini or OpenAI-compatible key whenever you want more.'],
  ['Where are my keys kept?', 'AI keys and account tokens are encrypted with AES-256-GCM before they are stored. API keys are stored only as a hash and shown to you once.'],
];

export function Landing() {
  const { user } = useApp();
  const cta = user ? '/app' : '/sign-in';
  return (
    <div className="landing">
      <div className="aurora" aria-hidden />
      <header className="l-nav">
        <Link to="/" aria-label="sevAi home" style={{ textDecoration: 'none' }}>
          <Logo size={32} />
        </Link>
        <nav className="l-links">
          <a href="#features">Features</a>
          <a href="#how">How it works</a>
          <a href="#mcp">For AI tools</a>
          <a href="#faq">FAQ</a>
        </nav>
        <Link to={cta} className="btn btn-ink btn-sm">
          {user ? 'Open sevAi' : 'Sign in'}
        </Link>
      </header>

      <section className="hero">
        <div className="hero-copy">
          <span className="badge badge-coral">
            <Icon name="spark" size={14} /> Free · no card · asks before it acts
          </span>
          <h1>
            Help that <em>gets things done</em> across your apps.
          </h1>
          <p className="lede">
            sevAi reads your mail, plans your calendar, finds your files and keeps your team in the loop. You chat; it does the work, and checks with you
            before anything leaves your hands.
          </p>
          <div className="row hero-cta">
            <Link to={cta} className="btn btn-flame">
              Start with sevAi <Icon name="arrow" size={18} />
            </Link>
            <a href="#how" className="btn">
              See how it works
            </a>
          </div>
          <ul className="hero-proof">
            <li>
              <strong>6</strong> apps
            </li>
            <li>
              <strong>1</strong> key for every AI tool
            </li>
            <li>
              <strong>0</strong> sends without your OK
            </li>
          </ul>
        </div>
        <div className="hero-art">
          <div className="orbit" aria-hidden>
            {(['mail', 'calendar', 'drive', 'docs', 'tasks', 'team'] as IconName[]).map((n, i) => (
              <span key={n} className="orbit-chip" style={{ ['--i' as string]: i }}>
                <Icon name={n} size={18} />
              </span>
            ))}
          </div>
          <DemoCard />
        </div>
      </section>

      <section id="features" className="l-section">
        <p className="eyebrow">What it does</p>
        <h2>One helper for the busywork.</h2>
        <div className="bento">
          {features.map((f, i) => (
            <article key={f.title} className={`bento-card tone-${f.tone}`} style={{ animationDelay: `${i * 60}ms` }}>
              <span className="bento-icon">
                <Icon name={f.icon} size={22} />
              </span>
              <h3>{f.title}</h3>
              <p>{f.text}</p>
            </article>
          ))}
        </div>
      </section>

      <section id="how" className="l-section how">
        <p className="eyebrow">How it works</p>
        <h2>Ready in three small steps.</h2>
        <ol className="steps">
          <li>
            <span className="step-n">1</span>
            <h3>Sign in with a code</h3>
            <p>Type your email and the six-digit code we send. No password to remember.</p>
          </li>
          <li>
            <span className="step-n">2</span>
            <h3>Connect your apps</h3>
            <p>Add the apps you want sevAi to help with, each in a space you name, like Work or Home.</p>
          </li>
          <li>
            <span className="step-n">3</span>
            <h3>Just ask</h3>
            <p>Chat with sevAi, or create a key and plug it into the AI tools you already use.</p>
          </li>
        </ol>
      </section>

      <section id="mcp" className="l-section mcp">
        <div>
          <p className="eyebrow">For AI tools</p>
          <h2>Bring sevAi into Claude Code, Cursor and more.</h2>
          <p className="lede">
            Create a key under <strong>Use in your AI tools</strong>, then add one line. Every app you connected comes with it, and actions still wait for
            your Approve in sevAi.
          </p>
        </div>
        <pre className="terminal">
          <span className="t-dim"># add sevAi as an MCP server</span>
          {'\n'}claude mcp add --transport http sevai \{'\n'}  {window.location.origin}/mcp \{'\n'}  --header <span className="t-str">"Authorization: Bearer sev_…"</span>
        </pre>
      </section>

      <section id="faq" className="l-section faq">
        <p className="eyebrow">Questions</p>
        <h2>Good to know.</h2>
        <div className="faq-list">
          {faqs.map(([q, a]) => (
            <details key={q}>
              <summary>
                {q}
                <Icon name="plus" size={18} />
              </summary>
              <p>{a}</p>
            </details>
          ))}
        </div>
      </section>

      <section className="l-section final">
        <LogoMark size={64} />
        <h2>Light the way through your day.</h2>
        <Link to={cta} className="btn btn-flame">
          Start with sevAi <Icon name="arrow" size={18} />
        </Link>
      </section>

      <footer className="l-foot">
        <Logo size={22} />
        <span className="muted">Made with care. Your keys are encrypted, your actions are yours to approve.</span>
      </footer>
    </div>
  );
}
