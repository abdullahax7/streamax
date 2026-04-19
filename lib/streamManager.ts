import { spawn, ChildProcess } from 'child_process';
import db, { Channel } from './db';

interface StreamProcess {
  channelId: number;
  process: ChildProcess;
  startedAt: Date;
  logs: string[];
  status: 'starting' | 'running' | 'stopped' | 'error';
  lastError?: string;
}

// Use globalThis so HMR in dev doesn't create multiple maps
const globalAny = globalThis as any;
if (!globalAny.__streams) {
  globalAny.__streams = new Map<number, StreamProcess>();
}
const streams: Map<number, StreamProcess> = globalAny.__streams;

const MAX_LOG_LINES = 200;
const FFMPEG_PATH = process.env.FFMPEG_PATH || '/usr/bin/ffmpeg';

function buildFfmpegArgs(channel: Channel): string[] {
  const destination = `${channel.rtmp_url.replace(/\/$/, '')}/${channel.stream_key}`;

  const args: string[] = ['-hide_banner', '-loglevel', 'info', '-re'];

  // Reconnect options for HLS sources
  args.push(
    '-reconnect', '1',
    '-reconnect_at_eof', '1',
    '-reconnect_streamed', '1',
    '-reconnect_delay_max', '5'
  );

  args.push('-i', channel.source_url);

  // Video codec
  if (channel.video_codec === 'copy') {
    args.push('-c:v', 'copy');
  } else {
    args.push('-c:v', channel.video_codec || 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency');
  }

  // Audio codec
  if (channel.audio_codec === 'copy') {
    args.push('-c:a', 'copy');
  } else {
    args.push('-c:a', channel.audio_codec || 'aac', '-b:a', '128k', '-ar', '44100');
  }

  // Extra user args
  if (channel.extra_args && channel.extra_args.trim()) {
    const extras = channel.extra_args.trim().split(/\s+/);
    args.push(...extras);
  }

  args.push('-f', 'flv', destination);
  return args;
}

export function startStream(channelId: number): { ok: boolean; message: string } {
  const existing = streams.get(channelId);
  if (existing && (existing.status === 'running' || existing.status === 'starting')) {
    return { ok: false, message: 'Stream already running' };
  }

  const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(channelId) as Channel | undefined;
  if (!channel) return { ok: false, message: 'Channel not found' };

  const args = buildFfmpegArgs(channel);
  const proc = spawn(FFMPEG_PATH, args, { stdio: ['ignore', 'pipe', 'pipe'] });

  const record: StreamProcess = {
    channelId,
    process: proc,
    startedAt: new Date(),
    logs: [`[${new Date().toISOString()}] Started: ${FFMPEG_PATH} ${args.join(' ')}`],
    status: 'starting'
  };

  const appendLog = (line: string) => {
    record.logs.push(`[${new Date().toISOString()}] ${line}`);
    if (record.logs.length > MAX_LOG_LINES) {
      record.logs.splice(0, record.logs.length - MAX_LOG_LINES);
    }
    // Mark as running once ffmpeg starts producing output
    if (record.status === 'starting' && /Stream mapping|Press \[q\]|frame=/i.test(line)) {
      record.status = 'running';
    }
  };

  proc.stdout?.on('data', (d) => appendLog(d.toString().trim()));
  proc.stderr?.on('data', (d) => {
    const txt = d.toString().trim();
    appendLog(txt);
    if (/error|failed|unable/i.test(txt) && record.status === 'starting') {
      record.lastError = txt;
    }
  });

  proc.on('exit', (code, signal) => {
    appendLog(`Process exited code=${code} signal=${signal}`);
    record.status = code === 0 ? 'stopped' : 'error';
  });

  proc.on('error', (err) => {
    appendLog(`Process error: ${err.message}`);
    record.status = 'error';
    record.lastError = err.message;
  });

  streams.set(channelId, record);
  return { ok: true, message: 'Stream starting' };
}

export function stopStream(channelId: number): { ok: boolean; message: string } {
  const rec = streams.get(channelId);
  if (!rec) return { ok: false, message: 'Not running' };

  try {
    // Graceful stop
    rec.process.kill('SIGTERM');
    // Force kill after 5s if still alive
    setTimeout(() => {
      if (rec.process.exitCode === null && rec.process.signalCode === null) {
        try { rec.process.kill('SIGKILL'); } catch {}
      }
    }, 5000);
  } catch (e: any) {
    return { ok: false, message: e.message };
  }
  rec.status = 'stopped';
  return { ok: true, message: 'Stopped' };
}

export function getStatus(channelId: number) {
  const rec = streams.get(channelId);
  if (!rec) return { status: 'idle' as const };
  return {
    status: rec.status,
    startedAt: rec.startedAt,
    pid: rec.process.pid,
    lastError: rec.lastError
  };
}

export function getLogs(channelId: number): string[] {
  return streams.get(channelId)?.logs ?? [];
}

export function getAllStatuses() {
  const result: Record<number, any> = {};
  streams.forEach((rec, id) => {
    result[id] = {
      status: rec.status,
      startedAt: rec.startedAt,
      pid: rec.process.pid,
      lastError: rec.lastError
    };
  });
  return result;
}
