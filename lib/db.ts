import Database from 'better-sqlite3';
import path from 'path';
import fs from 'fs';

const dataDir = path.join(process.cwd(), 'data');
if (!fs.existsSync(dataDir)) fs.mkdirSync(dataDir, { recursive: true });

const db = new Database(path.join(dataDir, 'channels.db'));
db.pragma('journal_mode = WAL');

db.exec(`
  CREATE TABLE IF NOT EXISTS channels (
    id INTEGER PRIMARY KEY AUTOINCREMENT,
    name TEXT NOT NULL UNIQUE,
    source_url TEXT NOT NULL,
    rtmp_url TEXT NOT NULL,
    stream_key TEXT NOT NULL,
    video_codec TEXT DEFAULT 'copy',
    audio_codec TEXT DEFAULT 'aac',
    extra_args TEXT DEFAULT '',
    autostart INTEGER DEFAULT 0,
    created_at DATETIME DEFAULT CURRENT_TIMESTAMP
  );
`);

export interface Channel {
  id: number;
  name: string;
  source_url: string;
  rtmp_url: string;
  stream_key: string;
  video_codec: string;
  audio_codec: string;
  extra_args: string;
  autostart: number;
  created_at: string;
}

export default db;
