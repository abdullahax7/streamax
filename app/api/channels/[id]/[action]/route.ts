import { NextRequest, NextResponse } from 'next/server';
import { startStream, stopStream } from '@/lib/streamManager';

export async function POST(req: NextRequest, { params }: { params: { id: string; action: string } }) {
  const id = parseInt(params.id);
  if (params.action === 'start') {
    const res = startStream(id);
    return NextResponse.json(res, { status: res.ok ? 200 : 400 });
  }
  if (params.action === 'stop') {
    const res = stopStream(id);
    return NextResponse.json(res, { status: res.ok ? 200 : 400 });
  }
  return NextResponse.json({ error: 'Unknown action' }, { status: 400 });
}
