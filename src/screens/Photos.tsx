import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { displayName, Sheet, useAction, useClub, useKnownMembers } from '../club';
import type { Photo } from '../types';
import { ICamera, ICheck, IDownload, ITrash } from '../icons';
import { timeAgo } from '../util';

export function PhotosScreen() {
  const { me, isOfficer, members } = useClub();
  const [photos, setPhotos] = useState<Photo[]>([]);
  const [open, setOpen] = useState<Photo | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const load = useCallback(() => api.listPhotos().then(setPhotos), []);
  useKnownMembers(photos.map((p) => p.uploaded_by));
  useEffect(() => { load(); }, [load]);

  const approved = photos.filter((p) => p.status === 'approved');
  const pending = photos.filter((p) => p.status === 'pending' && (isOfficer || p.uploaded_by === me.id));

  return (
    <div className="screen">
      <button className="btn" onClick={() => input.current?.click()}><ICamera width={20} height={20} /> Add photos</button>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => setFiles([...(e.target.files ?? [])])} />

      {pending.length > 0 && (
        <>
          <h3 className="section-title">{isOfficer ? `Waiting for approval (${pending.length})` : 'Your photos waiting for approval'}</h3>
          <div className="grid">
            {pending.map((p) => (
              <button key={p.id} className="thumb pending" onClick={() => setOpen(p)}>
                <img src={p.url} alt={p.caption} loading="lazy" />
                <span className="badge">Pending</span>
              </button>
            ))}
          </div>
        </>
      )}

      <h3 className="section-title">Gallery</h3>
      <div className="grid">
        {approved.map((p) => (
          <button key={p.id} className="thumb" onClick={() => setOpen(p)}>
            <img src={p.url} alt={p.caption} loading="lazy" />
          </button>
        ))}
      </div>
      {!approved.length && <p className="muted">No photos yet.</p>}

      {files.length > 0 && (
        <Sheet title={`Upload ${files.length} photo${files.length > 1 ? 's' : ''}`} onClose={() => setFiles([])}>
          <div className="grid small">
            {files.map((f, i) => <img key={i} className="thumb-img" src={URL.createObjectURL(f)} alt="" />)}
          </div>
          <form
            className="form"
            onSubmit={(e) => {
              e.preventDefault();
              run(async () => {
                for (const f of files) await api.uploadPhoto(f, caption.trim());
                setFiles([]);
                setCaption('');
                if (input.current) input.current.value = '';
                load();
              }, isOfficer ? 'Uploaded. Approve them below.' : 'Uploaded! An officer will approve them shortly.');
            }}
          >
            <label>Caption <span className="muted">(optional)</span><input value={caption} onChange={(e) => setCaption(e.target.value)} placeholder="Where / when?" /></label>
            <button className="btn" disabled={busy}>{busy ? 'Uploading…' : 'Upload'}</button>
          </form>
        </Sheet>
      )}

      {open && (
        <Sheet title={open.caption || 'Photo'} onClose={() => setOpen(null)}>
          <img className="full" src={open.url} alt={open.caption} />
          <p className="muted small">
            Shared by {displayName(open.uploaded_by ? members.get(open.uploaded_by) : null)} · {timeAgo(open.created_at)}
          </p>
          <div className="stack">
            {isOfficer && open.status === 'pending' && (
              <button className="btn" disabled={busy} onClick={() => run(async () => { await api.approvePhoto(open.id); setOpen(null); load(); }, 'Approved')}>
                <ICheck width={18} height={18} /> Approve
              </button>
            )}
            <a className="btn ghost" href={open.url} download target="_blank" rel="noreferrer"><IDownload width={18} height={18} /> Full size</a>
            {(isOfficer || open.uploaded_by === me.id) && (
              <button
                className="btn danger"
                disabled={busy}
                onClick={() => confirm(open.status === 'pending' ? 'Reject and delete this photo?' : 'Delete this photo?') &&
                  run(async () => { await api.deletePhoto(open.id); setOpen(null); load(); }, 'Deleted')}
              >
                <ITrash width={18} height={18} /> {open.status === 'pending' && isOfficer ? 'Reject' : 'Delete'}
              </button>
            )}
          </div>
        </Sheet>
      )}
    </div>
  );
}
