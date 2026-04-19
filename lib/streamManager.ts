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

  args.push(
    '-reconnect', '1',
    '-reconnect_at_eof', '1',
    '-reconnect_streamed', '1',
    '-reconnect_delay_max', '5'
  );

  args.push('-i', channel.source_url);

  if (channel.video_codec === 'copy') {
    args.push('-c:v', 'copy');
  } else {
    args.push('-c:v', channel.video_codec || 'libx264', '-preset', 'veryfast', '-tune', 'zerolatency');
  }

  if (channel.audio_codec === 'copy') {
    args.push('-c:a', 'copy');
  } else {
    args.push('-c:a', channel.audio_codec || 'aac', '-b:a', '128k', '-ar', '44100');
  }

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
  // Use 'sudo' in the spawn command to run ffmpeg with elevated privileges
  const proc = spawn('sudo', [FFMPEG_PATH, ...args], { stdio: ['ignore', 'pipe', 'pipe'] });

  const record: StreamProcess = {
    channelId,
    process: proc,
    startedAt: new Date(),
    logs: [`[${new Date().toISOString()}] Started: sudo ${FFMPEG_PATH} ${args.join(' ')}`],
    status: 'starting'
  };

  const appendLog = (line: string) => {
    record.logs.push(`[${new Date().toISOString()}] ${line}`);
    if (record.logs.length > MAX_LOG_LINES) {
      record.logs.splice(0, record.logs.length - MAX_LOG_LINES);
    }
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