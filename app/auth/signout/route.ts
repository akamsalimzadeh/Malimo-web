import { NextResponse, type NextRequest } from 'next/server';

import { createClient } from '@/lib/supabase/server';

export async function POST(request: NextRequest) {
  try {
    const supabase = await createClient();
    await supabase.auth.signOut();
  } catch {
    // Even when the server is not configured, send the visitor home.
  }
  return NextResponse.redirect(new URL('/', request.url), { status: 303 });
}
