import { useCallback, useEffect, useState } from 'react';
import { api } from '../api';
import { Avatar, displayName, Sheet, TopAction, useAction, useClub } from '../club';
import type { Headline, Post } from '../types';
import { IPlus, IReply, ISend } from '../icons';
import { timeAgo } from '../util';

export function HeadlinesScreen() {
  const { isOfficer, members } = useClub();
  const [items, setItems] = useState<Headline[]>([]);
  const [composing, setComposing] = useState(false);
  const { run } = useAction();
  const load = useCallback(() => api.listHeadlines().then(setItems), []);
  useEffect(() => {
    load();
    return api.subscribe('headlines', load);
  }, [load]);

  return (
    <div className="screen">
      <p className="muted intro">Official word from the officers. Every dispatch goes straight to members’ phones.</p>
      {isOfficer && (
        <button className="card compose-cta" onClick={() => setComposing(true)}>
          <span className="dot" /> <b>Send a dispatch</b>
          <span className="muted small block">Goes to every member’s phone</span>
        </button>
      )}
      {items.map((h, i) => {
        const by = h.created_by ? members.get(h.created_by) : null;
        const fresh = i === 0 && Date.now() - new Date(h.created_at).getTime() < 3 * 86400_000;
        return (
          <article key={h.id} className={`card dispatch ${fresh ? 'latest' : ''}`}>
            <div className="tone eyebrow"><span className="dot" />{fresh ? 'Latest dispatch' : 'Dispatch'}</div>
            <h3>{h.title}</h3>
            {h.body && <p className="pre">{h.body}</p>}
            <div className="meta">
              {by ? displayName(by) : 'Officers'} · {timeAgo(h.created_at)}
              {isOfficer && (
                <button className="link danger-text" onClick={() => confirm('Delete this dispatch?') && run(async () => { await api.deleteHeadline(h.id); load(); })}>
                  Delete
                </button>
              )}
            </div>
          </article>
        );
      })}
      {!items.length && <p className="muted">No dispatches yet.</p>}
      {isOfficer && (
        <TopAction>
          <button className="top-btn" onClick={() => setComposing(true)}><IPlus width={18} height={18} /> Dispatch</button>
        </TopAction>
      )}
      {composing && <HeadlineForm onClose={() => setComposing(false)} onDone={() => { setComposing(false); load(); }} />}
    </div>
  );
}

function HeadlineForm({ onClose, onDone }: { onClose(): void; onDone(): void }) {
  const [title, setTitle] = useState('');
  const [body, setBody] = useState('');
  const { busy, run } = useAction();
  return (
    <Sheet title="New dispatch" onClose={onClose}>
      <form
        className="form"
        onSubmit={(e) => {
          e.preventDefault();
          run(async () => {
            if (!title.trim()) throw new Error('Add a headline');
            const id = await api.createHeadline(title.trim(), body.trim());
            await api.sendPush('headline', id);
            onDone();
          }, 'Sent to all members');
        }}
      >
        <label>Headline<input value={title} onChange={(e) => setTitle(e.target.value)} maxLength={90} placeholder="Ride is ON for Saturday" autoFocus /></label>
        <label>Message<textarea rows={6} value={body} onChange={(e) => setBody(e.target.value)} placeholder="Details…" /></label>
        <p className="muted small">This sends a notification to every member’s phone. For discussion, use the Feed.</p>
        <button className="btn" disabled={busy}><ISend width={18} height={18} /> {busy ? 'Sending…' : 'Send to all members'}</button>
      </form>
    </Sheet>
  );
}

export function FeedScreen() {
  const { me, isOfficer, members } = useClub();
  const [posts, setPosts] = useState<Post[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const { busy, run } = useAction();
  const load = useCallback(() => api.listPosts().then(setPosts), []);
  useEffect(() => {
    load();
    return api.subscribe('posts', load);
  }, [load]);

  const top = posts.filter((p) => !p.parent_id);
  const replies = (id: string) => posts.filter((p) => p.parent_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));

  const del = (p: Post) =>
    (p.created_by === me.id || isOfficer) && (
      <button className="link danger-text" onClick={() => confirm('Delete this post?') && run(async () => { await api.deletePost(p.id); load(); })}>
        Delete
      </button>
    );

  return (
    <div className="screen">
      <form
        className="card composer"
        onSubmit={(e) => {
          e.preventDefault();
          if (!text.trim()) return;
          run(async () => { const id = await api.createPost(text.trim(), null); setText(''); load(); api.sendPush('chat', id); });
        }}
      >
        <Avatar p={me} size={36} />
        <textarea rows={2} value={text} onChange={(e) => setText(e.target.value)} placeholder="Talk to the chapter…" />
        <button className="btn small" disabled={busy || !text.trim()} aria-label="Post"><ISend width={18} height={18} /></button>
      </form>

      {top.map((p) => {
        const by = members.get(p.created_by);
        const rs = replies(p.id);
        return (
          <article key={p.id} className="card post">
            <header>
              <Avatar p={by} size={36} />
              <div className="grow">
                <b>{displayName(by)}</b>
                <div className="muted small">{timeAgo(p.created_at)}</div>
              </div>
              {del(p)}
            </header>
            <p className="pre">{p.body}</p>
            {rs.map((r) => {
              const rb = members.get(r.created_by);
              return (
                <div key={r.id} className="reply">
                  <Avatar p={rb} size={28} />
                  <div className="grow bubble">
                    <b>{displayName(rb)}</b> <span className="muted small">{timeAgo(r.created_at)}</span>
                    <p className="pre">{r.body}</p>
                  </div>
                  {del(r)}
                </div>
              );
            })}
            {replyTo === p.id ? (
              <form
                className="reply-form"
                onSubmit={(e) => {
                  e.preventDefault();
                  if (!reply.trim()) return;
                  run(async () => { const id = await api.createPost(reply.trim(), p.id); setReply(''); setReplyTo(null); load(); api.sendPush('chat', id); });
                }}
              >
                <input value={reply} onChange={(e) => setReply(e.target.value)} placeholder="Write a reply…" autoFocus />
                <button className="btn small" disabled={busy || !reply.trim()}>Reply</button>
              </form>
            ) : (
              <button className="link" onClick={() => { setReplyTo(p.id); setReply(''); }}>
                <IReply width={16} height={16} /> Reply{rs.length ? ` · ${rs.length}` : ''}
              </button>
            )}
          </article>
        );
      })}
      {!top.length && <p className="muted">No posts yet. Say hi!</p>}
    </div>
  );
}
