import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

// Devuelve null si quien llama es el administrador; si no, la respuesta de error.
export async function exigirAdmin(request) {
  const token = request.headers.get('authorization')?.replace(/^Bearer\s+/i, '').trim()
  const admin = process.env.ADMIN_EMAIL?.trim().toLowerCase()

  if (token && admin) {
    const { data, error } = await supabaseAdmin.auth.getUser(token)
    if (!error && data?.user?.email?.toLowerCase() === admin) return null
  }

  return NextResponse.json({ error: 'No autorizado. Inicia sesión de nuevo.' }, { status: 401 })
}