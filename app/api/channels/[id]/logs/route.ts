import { NextRequest, NextResponse } from 'next/server';
import { getLogs, getStatus } from '@/lib/streamManager';

export async function GET(_req: NextRequest, { params }: { params: { id: string } }) {
  const id = parseInt(params.id);
  return NextResponse.json({
    status: getStatus(id),
    logs: getLogs(id)
  });
}
