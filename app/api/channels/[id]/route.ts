import { NextRequest, NextResponse } from 'next/server';
import db from '@/lib/db';
import { stopStream } from '@/lib/streamManager';

export async function PUT(req: NextRequest, { params }: { params: { id: string } }) {
  const id = parseInt(params.id);
  const body = await req.json();
  const { name, source_url, rtmp_url, stream_key, video_codec, audio_codec, extra_args } = body;

  db.prepare(`
    UPDATE channels
    SET name=?, source_url=?, rtmp_url=?, stream_key=?, video_codec=?, audio_codec=?, extra_args=?
    WHERE id=?
  `).run(name, source_url, rtmp_url, stream_key, video_codec, audio_codec, extra_args, id);

  const channel = db.prepare('SELECT * FROM channels WHERE id = ?').get(id);
  return NextResponse.json({ channel });
}

export async function DELETE(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = parseInt(params.id);
  // Stop if running before deleting
  stopStream(id);
  db.prepare('DELETE FROM channels WHERE id = ?').run(id);
  return NextResponse.json({ ok: true });
}
