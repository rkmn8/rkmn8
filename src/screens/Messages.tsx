import { Fragment, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import { api } from '../api';
import { Avatar, displayName, Sheet, TopAction, useAction, useClub, useKnownMembers } from '../club';
import type { Headline, Post, Profile, Reaction, ReactionKind } from '../types';
import { IPlus, IReply, ISend } from '../icons';
import { timeAgo } from '../util';

export function HeadlinesScreen() {
  const { isOfficer, members } = useClub();
  const [items, setItems] = useState<Headline[]>([]);
  const [composing, setComposing] = useState(false);
  const { run } = useAction();
  const load = useCallback(() => api.listHeadlines().then(setItems), []);
  useKnownMembers(items.map((h) => h.created_by));
  useEffect(() => {
    load();
    return api.subscribe('headlines', load);
  }, [load]);

  return (
    <div className="screen">
      <p className="muted intro">Official word from the officers. Every dispatch goes straight to members’ phones.</p>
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

// ───────── Chat ─────────

/** Reactions, in the order the picker shows them. */
export const REACTIONS: { kind: ReactionKind; emoji: string; label: string }[] = [
  { kind: 'like', emoji: '👍', label: 'Like' },
  { kind: 'care', emoji: '🤗', label: 'Care' },
  { kind: 'sad', emoji: '😢', label: 'Sad' },
  { kind: 'laugh', emoji: '😂', label: 'Laugh' },
  { kind: 'fire', emoji: '🔥', label: 'Fire' },
  { kind: 'ride', emoji: '🏍️', label: 'Ride' },
];
const EMOJI = Object.fromEntries(REACTIONS.map((r) => [r.kind, r.emoji])) as Record<ReactionKind, string>;

/**
 * "Ride" is a drawn cruiser (low seat, teardrop tank, V-twin, raked fork, pull-back bars) instead of the 🏍️ emoji,
 * which is a sport bike on most phones. Everything else uses the phone's own emoji.
 */
const Cruiser = () => (
  <svg className="emo cruiser" viewBox="0 0 64 40" aria-hidden>
    <path d="M3.5 29a10.5 10.5 0 0 1 20-4.5" fill="none" stroke="#b3140c" strokeWidth="3" strokeLinecap="round" />
    <circle cx="13" cy="30" r="8.2" fill="none" stroke="#2b2b31" strokeWidth="3.6" />
    <circle cx="13" cy="30" r="5.6" fill="none" stroke="#9aa1aa" strokeWidth="1" />
    <circle cx="13" cy="30" r="1.8" fill="#c9ced6" />
    <circle cx="53" cy="30" r="8.2" fill="none" stroke="#2b2b31" strokeWidth="3.6" />
    <circle cx="53" cy="30" r="5.6" fill="none" stroke="#9aa1aa" strokeWidth="1" />
    <circle cx="53" cy="30" r="1.8" fill="#c9ced6" />
    <path d="M13 30 L24 21 L41 18 L48 13 M24 21 L27 30 L40 29 L41 18" fill="none" stroke="#222" strokeWidth="2.2" strokeLinejoin="round" strokeLinecap="round" />
    <path d="M53 30 L45 9" stroke="#c9ced6" strokeWidth="2.2" strokeLinecap="round" />
    <path d="M45.5 27.5a8 8 0 0 1 13-1.5" fill="none" stroke="#b3140c" strokeWidth="2.4" strokeLinecap="round" />
    <path d="M27 27 L24.5 19.5 L28.5 18.5 L31 26 Z" fill="#8a9098" />
    <path d="M31 26 L33.5 18.5 L37.5 19.5 L34.5 27 Z" fill="#8a9098" />
    <path d="M24.8 20.6h3.8M25.3 22.2h3.6M25.8 23.8h3.4M33.2 20.6h3.8M32.8 22.2h3.6M32.3 23.8h3.4" stroke="#5c6168" strokeWidth=".7" />
    <rect x="26" y="25.5" width="10" height="5" rx="2" fill="#6b7179" />
    <path d="M34 28 L22 32.5 L2.5 33" fill="none" stroke="#dfe3e8" strokeWidth="1.8" strokeLinecap="round" />
    <path d="M36 25 L26 30.5 L4 30.8" fill="none" stroke="#c9ced6" strokeWidth="1.6" strokeLinecap="round" />
    <path d="M14 18.5 C17 21, 22 21.5, 25 19.5 C26 18.5, 26.5 17.5, 27 17 L18 17 C16 17, 14.5 17.5, 14 18.5Z" fill="#3a3530" />
    <path d="M26 17.5 C27 13.5, 33 12, 39 12.5 C42 12.8, 43.5 14, 43 15.5 C42.5 17.5, 38 18.5, 33 18.5 C29 18.5, 26.5 18.5, 26 17.5Z" fill="#d01a10" />
    <path d="M29 14.6 C32 13.4, 37 13.2, 40 13.8" fill="none" stroke="#ff6a5c" strokeWidth=".9" strokeLinecap="round" opacity=".8" />
    <path d="M45 9.5 L44 5.5 L39.5 5" fill="none" stroke="#dfe3e8" strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" />
    <circle cx="47.8" cy="12.6" r="2.4" fill="#f6d27a" stroke="#c9ced6" strokeWidth=".8" />
  </svg>
);
const Emo = ({ kind }: { kind: ReactionKind }) => (kind === 'ride' ? <Cruiser /> : <span className="emo">{EMOJI[kind]}</span>);

const escapeRe = (s: string) => s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');

/** Members tagged in a text: every active member whose "@Full Name" appears in it. */
function findMentions(text: string, people: Profile[]) {
  const lower = text.toLowerCase();
  return people.filter((m) => m.full_name && lower.includes(`@${m.full_name.toLowerCase()}`)).map((m) => m.id);
}

/** Post text with tagged members highlighted. */
function PostText({ p }: { p: Post }) {
  const { members } = useClub();
  const names = (p.mentions ?? []).map((id) => members.get(id)?.full_name).filter((n): n is string => !!n)
    .sort((a, b) => b.length - a.length);
  if (!names.length) return <p className="pre">{p.body}</p>;
  const re = new RegExp(`(@(?:${names.map(escapeRe).join('|')}))`, 'gi');
  return (
    <p className="pre">
      {p.body.split(re).map((part, i) => (i % 2 ? <span key={i} className="mention">{part}</span> : <Fragment key={i}>{part}</Fragment>))}
    </p>
  );
}

/**
 * A text box that suggests members after "@". Picking one writes "@Full Name"; the post's tagged
 * members are worked out from the text when it's sent, so deleting the name untags them.
 */
function MentionBox({ value, onChange, multiline, placeholder, autoFocus }: {
  value: string; onChange(v: string): void; multiline?: boolean; placeholder: string; autoFocus?: boolean;
}) {
  const { me, members } = useClub();
  const ref = useRef<HTMLTextAreaElement & HTMLInputElement>(null);
  const [caret, setCaret] = useState(0);
  const pendingCaret = useRef<number | null>(null);
  // After picking a name, put the cursor right after it before the next keystroke lands.
  useLayoutEffect(() => {
    if (pendingCaret.current === null || !ref.current) return;
    ref.current.focus();
    ref.current.setSelectionRange(pendingCaret.current, pendingCaret.current);
    pendingCaret.current = null;
  }, [value]);
  const before = value.slice(0, caret);
  const m = /(^|\s)@([^\s@]*(?: [^\s@]*)?)$/.exec(before);
  const query = m ? m[2].toLowerCase() : null;
  const people = useMemo(() => [...members.values()].filter((x) => x.status === 'active' && x.full_name && x.id !== me.id)
    .sort((a, b) => a.full_name.localeCompare(b.full_name)), [members, me.id]);
  const matches = query === null ? [] : people.filter((x) =>
    x.full_name.toLowerCase().split(' ').some((w) => w.startsWith(query.split(' ')[0])) && x.full_name.toLowerCase().includes(query)
    || (x.road_name && x.road_name.toLowerCase().startsWith(query))).slice(0, 6);

  function pick(x: Profile) {
    const start = caret - (m![2].length + 1);
    const next = `${value.slice(0, start)}@${x.full_name} ${value.slice(caret)}`;
    const pos = start + x.full_name.length + 2;
    pendingCaret.current = pos;
    onChange(next);
    setCaret(pos);
  }
  const props = {
    ref, value, placeholder, autoFocus,
    onChange: (e: { target: HTMLTextAreaElement | HTMLInputElement }) => { onChange(e.target.value); setCaret(e.target.selectionStart ?? e.target.value.length); },
    onSelect: (e: { currentTarget: HTMLTextAreaElement | HTMLInputElement }) => setCaret(e.currentTarget.selectionStart ?? 0),
  };
  return (
    <div className="mention-box">
      {multiline ? <textarea rows={2} {...props} /> : <input {...props} />}
      {matches.length > 0 && (
        <div className="mention-list" role="listbox">
          {matches.map((x) => (
            <button type="button" key={x.id} onMouseDown={(e) => e.preventDefault()} onClick={() => pick(x)}>
              <Avatar p={x} size={26} /> <span>{x.full_name}{x.road_name && <span className="muted"> “{x.road_name}”</span>}</span>
            </button>
          ))}
        </div>
      )}
    </div>
  );
}

/** React button, the six-emoji picker and the summary of who reacted. */
function Reactions({ postId, list, picking, setPicking, onReact, children }: {
  postId: string; list: Reaction[]; picking: boolean; setPicking(open: boolean): void;
  onReact(kind: ReactionKind | null): void; children?: ReactNode;
}) {
  const { me, members } = useClub();
  const [who, setWho] = useState(false);
  const mine = list.find((r) => r.user_id === me.id)?.kind ?? null;
  const counts = REACTIONS.map((r) => ({ ...r, n: list.filter((x) => x.kind === r.kind).length })).filter((r) => r.n).sort((a, b) => b.n - a.n);
  return (
    <>
      <div className="post-actions">
        <button className={`link react-btn ${mine ? 'on' : ''}`} onClick={() => setPicking(!picking)} aria-expanded={picking}>
          {mine ? <><Emo kind={mine} /> {REACTIONS.find((r) => r.kind === mine)!.label}</> : <><IReact /> React</>}
        </button>
        {children}
        {counts.length > 0 && (
          <button className="reaction-sum" onClick={() => setWho(true)} aria-label="See who reacted">
            {counts.slice(0, 3).map((c) => <Emo key={c.kind} kind={c.kind} />)} {list.length}
          </button>
        )}
      </div>
      {picking && (
        <div className="reaction-picker" role="group" aria-label="Pick a reaction">
          {REACTIONS.map((r) => (
            <button key={r.kind} className={mine === r.kind ? 'on' : ''} onClick={() => { onReact(mine === r.kind ? null : r.kind); setPicking(false); }}>
              <Emo kind={r.kind} /><span>{r.label}</span>
            </button>
          ))}
        </div>
      )}
      {who && (
        <Sheet title="Reactions" onClose={() => setWho(false)}>
          {counts.map((c) => (
            <div key={c.kind} className="who-group">
              <h3 className="section-title"><Emo kind={c.kind} /> {c.label} ({c.n})</h3>
              {list.filter((x) => x.kind === c.kind).map((x) => {
                const m = members.get(x.user_id);
                return <div key={x.user_id + postId} className="who-row"><Avatar p={m} size={28} /> {displayName(m)}</div>;
              })}
            </div>
          ))}
        </Sheet>
      )}
    </>
  );
}

const IReact = () => (
  <svg width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.9" strokeLinecap="round" aria-hidden>
    <circle cx="12" cy="12" r="9" /><path d="M8.5 14.5c.9 1.2 2.1 1.8 3.5 1.8s2.6-.6 3.5-1.8M9 9.5h.01M15 9.5h.01" />
  </svg>
);

export function FeedScreen() {
  const { me, isOfficer, members } = useClub();
  const [posts, setPosts] = useState<Post[]>([]);
  const [reactions, setReactions] = useState<Reaction[]>([]);
  const [text, setText] = useState('');
  const [replyTo, setReplyTo] = useState<string | null>(null);
  const [reply, setReply] = useState('');
  const [picking, setPicking] = useState<string | null>(null);
  const { busy, run } = useAction();
  const load = useCallback(() => api.listPosts().then(setPosts), []);
  const loadReactions = useCallback(() => api.listReactions().then(setReactions).catch(() => {}), []);
  useKnownMembers([...posts.map((p) => p.created_by), ...reactions.map((r) => r.user_id)]);
  useEffect(() => {
    load();
    loadReactions();
    const a = api.subscribe('posts', load);
    const b = api.subscribe('post_reactions', loadReactions);
    return () => { a(); b(); };
  }, [load, loadReactions]);

  const people = useMemo(() => [...members.values()].filter((m) => m.status === 'active' && m.id !== me.id), [members, me.id]);
  const top = posts.filter((p) => !p.parent_id);
  const replies = (id: string) => posts.filter((p) => p.parent_id === id).sort((a, b) => a.created_at.localeCompare(b.created_at));
  const reactionsOf = (id: string) => reactions.filter((r) => r.post_id === id);
  const send = (body: string, parent: string | null) => run(async () => {
    const id = await api.createPost(body.trim(), parent, findMentions(body, people));
    if (parent) { setReply(''); setReplyTo(null); } else setText('');
    load();
    api.sendPush('chat', id);
  });
  const react = (postId: string, kind: ReactionKind | null) => {
    // Show it right away; the saved list replaces this when it comes back.
    setReactions((rs) => [...rs.filter((r) => !(r.post_id === postId && r.user_id === me.id)), ...(kind ? [{ post_id: postId, user_id: me.id, kind }] : [])]);
    run(async () => { await api.setReaction(postId, kind); await loadReactions(); });
  };
  const reactionsFor = (p: Post, children?: ReactNode) => (
    <Reactions postId={p.id} list={reactionsOf(p.id)} picking={picking === p.id}
      setPicking={(open) => setPicking(open ? p.id : null)} onReact={(k) => react(p.id, k)}>
      {children}
    </Reactions>
  );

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
        onSubmit={(e) => { e.preventDefault(); if (text.trim()) send(text, null); }}
      >
        <Avatar p={me} size={36} />
        <MentionBox multiline value={text} onChange={setText} placeholder="Talk to the chapter… type @ to tag someone" />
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
            <PostText p={p} />
            {reactionsFor(p, (
              <button className="link" onClick={() => { setReplyTo(p.id); setReply(''); }}>
                <IReply width={16} height={16} /> Reply{rs.length ? ` · ${rs.length}` : ''}
              </button>
            ))}
            {rs.map((r) => {
              const rb = members.get(r.created_by);
              return (
                <div key={r.id} className="reply">
                  <Avatar p={rb} size={28} />
                  <div className="grow">
                    <div className="bubble">
                      <b>{displayName(rb)}</b> <span className="muted small">{timeAgo(r.created_at)}</span>
                      <PostText p={r} />
                    </div>
                    {reactionsFor(r)}
                  </div>
                  {del(r)}
                </div>
              );
            })}
            {replyTo === p.id && (
              <form className="reply-form" onSubmit={(e) => { e.preventDefault(); if (reply.trim()) send(reply, p.id); }}>
                <MentionBox value={reply} onChange={setReply} placeholder="Write a reply… @ to tag" autoFocus />
                <button className="btn small" disabled={busy || !reply.trim()}>Reply</button>
              </form>
            )}
          </article>
        );
      })}
      {!top.length && <p className="muted">No posts yet. Say hi!</p>}
    </div>
  );
}
