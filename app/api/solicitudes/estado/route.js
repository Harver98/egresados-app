import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'

// Público: solo dice si esa cédula ya tiene una solicitud. No devuelve datos personales.
export async function GET(request) {
  const cedula = new URL(request.url).searchParams.get('cedula')?.trim()
  if (!cedula || !/^\d{6,12}$/.test(cedula)) return NextResponse.json({ en_proceso: false })

  const { data, error } = await supabaseAdmin
    .from('solicitudes_renovacion')
    .select('id')
    .eq('cedula', cedula)
    .limit(1)

  if (error) console.error('Error consultando solicitud:', error.code, error.message)
  return NextResponse.json({ en_proceso: !error && data.length > 0 })
}