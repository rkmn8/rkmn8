import { useCallback, useEffect, useRef, useState } from 'react';
import { api } from '../api';
import { displayName, Sheet, useAction, useClub, useKnownMembers } from '../club';
import type { Photo } from '../types';
import { ICamera, ICheck, IDownload, ITrash } from '../icons';
import { timeAgo } from '../util';
import { Lightbox } from './Lightbox';

export function PhotosScreen() {
  const { me, isOfficer, members } = useClub();
  const [photos, setPhotos] = useState<Photo[]>([]);
  // Which list is open in the viewer (gallery or pending) and which photo
  const [open, setOpen] = useState<{ list: 'approved' | 'pending'; id: string } | null>(null);
  const [files, setFiles] = useState<File[]>([]);
  const [caption, setCaption] = useState('');
  const input = useRef<HTMLInputElement>(null);
  const { busy, run } = useAction();
  const load = useCallback(() => api.listPhotos().then(setPhotos), []);
  useKnownMembers(photos.map((p) => p.uploaded_by));
  useEffect(() => { load(); }, [load]);

  const approved = photos.filter((p) => p.status === 'approved');
  const pending = photos.filter((p) => p.status === 'pending' && (isOfficer || p.uploaded_by === me.id));
  const viewList = open ? (open.list === 'approved' ? approved : pending) : [];
  const viewIndex = open ? viewList.findIndex((p) => p.id === open.id) : -1;
  const current = viewIndex >= 0 ? viewList[viewIndex]! : null;
  /** After a photo leaves the list (approved/deleted), stay on the next one, or close if none are left. */
  const afterRemoval = async () => {
    const rest = viewList.filter((p) => p.id !== current?.id);
    const next = rest[Math.min(viewIndex, rest.length - 1)];
    setOpen(next ? { list: open!.list, id: next.id } : null);
    await load();
  };

  return (
    <div className="screen">
      <button className="btn" onClick={() => input.current?.click()}><ICamera width={20} height={20} /> Add photos</button>
      <input ref={input} type="file" accept="image/*" multiple hidden onChange={(e) => setFiles([...(e.target.files ?? [])])} />

      {pending.length > 0 && (
        <>
          <h3 className="section-title">{isOfficer ? `Waiting for approval (${pending.length})` : 'Your photos waiting for approval'}</h3>
          <div className="grid">
            {pending.map((p) => (
              <button key={p.id} className="thumb pending" onClick={() => setOpen({ list: 'pending', id: p.id })}>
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
          <button key={p.id} className="thumb" onClick={() => setOpen({ list: 'approved', id: p.id })}>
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

      {current && (
        <Lightbox
          photos={viewList}
          index={viewIndex}
          onIndex={(i) => setOpen({ list: open!.list, id: viewList[i]!.id })}
          onClose={() => setOpen(null)}
          info={<>Shared by {displayName(current.uploaded_by ? members.get(current.uploaded_by) : null)} · {timeAgo(current.created_at)}
            {current.status === 'pending' && <span className="badge inline">Pending</span>}</>}
          actions={<>
            {isOfficer && current.status === 'pending' && (
              <button className="btn small" disabled={busy} onClick={() => run(async () => { await api.approvePhoto(current.id); await afterRemoval(); }, 'Approved')}>
                <ICheck width={16} height={16} /> Approve
              </button>
            )}
            <a className="btn ghost small" href={current.url} download target="_blank" rel="noreferrer"><IDownload width={16} height={16} /> Full size</a>
            {(isOfficer || current.uploaded_by === me.id) && (
              <button
                className="btn danger small"
                disabled={busy}
                onClick={() => confirm(current.status === 'pending' ? 'Reject and delete this photo?' : 'Delete this photo?') &&
                  run(async () => { await api.deletePhoto(current.id); await afterRemoval(); }, 'Deleted')}
              >
                <ITrash width={16} height={16} /> {current.status === 'pending' && isOfficer ? 'Reject' : 'Delete'}
              </button>
            )}
          </>}
        />
      )}
    </div>
  );
}
