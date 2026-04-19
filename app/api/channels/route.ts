import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { getAllStatuses } from '@/lib/streamManager';

export async function GET() {
  const channels = db.prepare('SELECT * FROM channels ORDER BY id DESC').all();
  const statuses = getAllStatuses();
  const withStatus = (channels as any[]).map((c) => ({
    ...c,
    runtime: statuses[c.id] ?? { status: 'idle' }
  }));
  return NextResponse.json({ channels: withStatus });
}

export async function POST(req: NextRequest) {
  try {
    const body = await req.json();
    const { name, source_url, rtmp_url, stream_key, video_codec, audio_codec, extra_args } = body;

    if (!name || !source_url || !rtmp_url || !stream_key) {
      return NextResponse.json({ error: 'name, source_url, rtmp_url, stream_key are required' }, { status: 400 });
    }

    const stmt = db.prepare(`
      INSERT INTO channels (name, source_url, rtmp_url, stream_key, video_codec, audio_codec, extra_args)
      VALUES (?, ?, ?, ?, ?, ?, ?)
    `);
    const info = stmt.run(
      name,
      source_url,
      rtmp_url,
      stream_key,
      video_codec || 'copy',
      audio_codec || 'aac',
      extra_args || ''
    );
    const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(info.lastInsertRowid);
    return NextResponse.json({ channel });
  } catch (e: any) {
    if (e.message?.includes('UNIQUE')) {
      return NextResponse.json({ error: 'A channel with that name already exists' }, { status: 409 });
    }
    return NextResponse.json({ error: e.message }, { status: 500 });
  }
}
