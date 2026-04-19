'use client';

import { useEffect, useState } from 'react';

interface Channel {
  id: number;
  name: string;
  source_url: string;
  rtmp_url: string;
  stream_key: string;
  video_codec: string;
  audio_codec: string;
  extra_args: string;
  runtime: { status: string; pid?: number; lastError?: string };
}

const DEFAULT_FORM = {
  name: '',
  source_url: '',
  rtmp_url: 'rtmp://74.208.198.159/live',
  stream_key: '',
  video_codec: 'copy',
  audio_codec: 'aac',
  extra_args: ''
};

export default function Home() {
  const [channels, setChannels] = useState<Channel[]>([]);
  const [form, setForm] = useState(DEFAULT_FORM);
  const [editingId, setEditingId] = useState<number | null>(null);
  const [error, setError] = useState('');
  const [viewLogsId, setViewLogsId] = useState<number | null>(null);
  const [logs, setLogs] = useState<string[]>([]);

  const load = async () => {
    const r = await fetch('/api/channels');
    const data = await r.json();
    setChannels(data.channels || []);
  };

  useEffect(() => {
    load();
    const t = setInterval(load, 3000);
    return () => clearInterval(t);
  }, []);

  useEffect(() => {
    if (viewLogsId === null) return;
    const fetchLogs = async () => {
      const r = await fetch(`/api/channels/${viewLogsId}/logs`);
      const data = await r.json();
      setLogs(data.logs || []);
    };
    fetchLogs();
    const t = setInterval(fetchLogs, 2000);
    return () => clearInterval(t);
  }, [viewLogsId]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    setError('');
    const url = editingId ? `/api/channels/${editingId}` : '/api/channels';
    const method = editingId ? 'PUT' : 'POST';
    const r = await fetch(url, {
      method,
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify(form)
    });
    if (!r.ok) {
      const d = await r.json();
      setError(d.error || 'Failed');
      return;
    }
    setForm(DEFAULT_FORM);
    setEditingId(null);
    load();
  };

  const edit = (c: Channel) => {
    setEditingId(c.id);
    setForm({
      name: c.name,
      source_url: c.source_url,
      rtmp_url: c.rtmp_url,
      stream_key: c.stream_key,
      video_codec: c.video_codec,
      audio_codec: c.audio_codec,
      extra_args: c.extra_args || ''
    });
    window.scrollTo({ top: 0, behavior: 'smooth' });
  };

  const cancelEdit = () => {
    setEditingId(null);
    setForm(DEFAULT_FORM);
    setError('');
  };

  const remove = async (id: number) => {
    if (!confirm('Delete this channel? This will also stop it if running.')) return;
    await fetch(`/api/channels/${id}`, { method: 'DELETE' });
    load();
  };

  const toggle = async (c: Channel) => {
    const running = c.runtime.status === 'running' || c.runtime.status === 'starting';
    await fetch(`/api/channels/${c.id}/${running ? 'stop' : 'start'}`, { method: 'POST' });
    setTimeout(load, 500);
  };

  const badgeClass = (s: string) => {
    if (s === 'running') return 'badge badge-running';
    if (s === 'starting') return 'badge badge-starting';
    if (s === 'error') return 'badge badge-error';
    return 'badge badge-idle';
  };

  return (
    <div className="container">
      <h1>Stream Manager</h1>
      <p className="sub">Restream HLS/RTMP sources via ffmpeg to your RTMP server</p>

      <div className="card">
        <h2>{editingId ? 'Edit Channel' : 'Add Channel'}</h2>
        <form onSubmit={submit}>
          <div className="grid">
            <div className="full">
              <label>Channel Name</label>
              <input
                required
                value={form.name}
                onChange={(e) => setForm({ ...form, name: e.target.value })}
                placeholder="a2cnn"
              />
            </div>
            <div className="full">
              <label>Source URL (HLS / RTMP / HTTP)</label>
              <input
                required
                value={form.source_url}
                onChange={(e) => setForm({ ...form, source_url: e.target.value })}
                placeholder="https://tv.a2news.com/live/smil:a2cnnweb.stream.smil/playlist.m3u8"
              />
            </div>
            <div>
              <label>RTMP Destination</label>
              <input
                required
                value={form.rtmp_url}
                onChange={(e) => setForm({ ...form, rtmp_url: e.target.value })}
                placeholder="rtmp://74.208.198.159/live"
              />
            </div>
            <div>
              <label>Stream Key</label>
              <input
                required
                value={form.stream_key}
                onChange={(e) => setForm({ ...form, stream_key: e.target.value })}
                placeholder="mystream"
              />
            </div>
            <div>
              <label>Video Codec</label>
              <select
                value={form.video_codec}
                onChange={(e) => setForm({ ...form, video_codec: e.target.value })}
              >
                <option value="copy">copy (no re-encode, fastest)</option>
                <option value="libx264">libx264 (re-encode)</option>
              </select>
            </div>
            <div>
              <label>Audio Codec</label>
              <select
                value={form.audio_codec}
                onChange={(e) => setForm({ ...form, audio_codec: e.target.value })}
              >
                <option value="copy">copy</option>
                <option value="aac">aac</option>
              </select>
            </div>
            <div className="full">
              <label>Extra ffmpeg args (optional)</label>
              <textarea
                value={form.extra_args}
                onChange={(e) => setForm({ ...form, extra_args: e.target.value })}
                placeholder="-b:v 2500k -maxrate 2500k -bufsize 5000k"
              />
            </div>
          </div>
          {error && <div className="error-msg">{error}</div>}
          <div className="row-gap">
            <button type="submit" className="btn-primary">
              {editingId ? 'Save Changes' : 'Add Channel'}
            </button>
            {editingId && (
              <button type="button" className="btn-secondary" onClick={cancelEdit}>
                Cancel
              </button>
            )}
          </div>
        </form>
      </div>

      <div className="card">
        <h2>Channels ({channels.length})</h2>
        {channels.length === 0 ? (
          <div className="empty">No channels yet. Add one above.</div>
        ) : (
          channels.map((c) => {
            const running = c.runtime.status === 'running' || c.runtime.status === 'starting';
            return (
              <div key={c.id} className="channel-row">
                <div className="channel-info">
                  <div className="channel-name">
                    {c.name} <span className={badgeClass(c.runtime.status)}>{c.runtime.status}</span>
                    {c.runtime.pid && <span style={{ color: '#6b7280', fontSize: 11, marginLeft: 8 }}>PID {c.runtime.pid}</span>}
                  </div>
                  <div className="channel-urls">
                    ↓ {c.source_url}<br />
                    ↑ {c.rtmp_url}/{c.stream_key}
                  </div>
                  {c.runtime.lastError && (
                    <div className="error-msg" style={{ fontSize: 11 }}>{c.runtime.lastError}</div>
                  )}
                </div>
                <div className="channel-actions">
                  <button className={running ? 'btn-danger' : 'btn-success'} onClick={() => toggle(c)}>
                    {running ? 'Stop' : 'Start'}
                  </button>
                  <button className="btn-secondary" onClick={() => setViewLogsId(viewLogsId === c.id ? null : c.id)}>
                    {viewLogsId === c.id ? 'Hide Logs' : 'Logs'}
                  </button>
                  <button className="btn-secondary" onClick={() => edit(c)}>Edit</button>
                  <button className="btn-danger" onClick={() => remove(c.id)}>Delete</button>
                </div>
              </div>
            );
          })
        )}
      </div>

      {viewLogsId !== null && (
        <div className="card">
          <h2>Logs — Channel #{viewLogsId}</h2>
          <div className="logs">
            {logs.length === 0 ? '(no logs yet — start the stream)' : logs.join('\n')}
          </div>
        </div>
      )}
    </div>
  );
}
