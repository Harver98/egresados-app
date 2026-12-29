import { NextResponse } from 'next/server'
import { supabaseAdmin } from '@/lib/supabaseAdmin'
import { exigirAdmin } from '@/lib/auth'

const TABLA = 'solicitudes_renovacion'

// Público: guarda la solicitud. No crea egresados ni cambia afiliaciones.
export async function POST(request) {
  const body = await request.json().catch(() => null)
  const nombre_completo = String(body?.nombre_completo ?? '').trim()
  const cedula = String(body?.cedula ?? '').trim()
  const email = String(body?.email ?? '').trim().toLowerCase()
  const telefono = String(body?.telefono ?? '').replace(/[\s().-]/g, '')

  if (nombre_completo.length < 3 || nombre_completo.length > 200) {
    return NextResponse.json({ error: 'Escribe tu nombre completo.' }, { status: 400 })
  }
  if (!/^\d{6,12}$/.test(cedula)) {
    return NextResponse.json({ error: 'La cédula debe tener entre 6 y 12 números.' }, { status: 400 })
  }
  if (email.length > 200 || !/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(email)) {
    return NextResponse.json({ error: 'Revisa tu correo electrónico. Ejemplo: nombre@correo.com' }, { status: 400 })
  }

  if (!/^\+?\d{7,15}$/.test(telefono)) {
    return NextResponse.json({ error: 'Revisa tu número de teléfono. Ejemplo: 300 123 4567' }, { status: 400 })
  }

  // Una sola solicitud por cédula: si ya existe, no se guarda otra
  const { data: existentes, error: errorConsulta } = await supabaseAdmin
    .from(TABLA)
    .select('id')
    .eq('cedula', cedula)
    .limit(1)

  if (!errorConsulta && existentes.length > 0) {
    return NextResponse.json({ success: true, en_proceso: true })
  }

  const { error } = await supabaseAdmin.from(TABLA).insert({ nombre_completo, cedula, email, telefono })

  if (error) {
    console.error('Error guardando solicitud de renovación:', error.code, error.message)
    return NextResponse.json({ error: 'No pudimos enviar tus datos. Intenta de nuevo en unos minutos.' }, { status: 500 })
  }
  return NextResponse.json({ success: true }, { status: 201 })
}

// Solo administrador: lista las solicitudes
export async function GET(request) {
  const noAutorizado = await exigirAdmin(request)
  if (noAutorizado) return noAutorizado

  const { data, error } = await supabaseAdmin
    .from(TABLA)
    .select('*')
    .order('created_at', { ascending: false })

  if (error) {
    const faltaTabla = ['42P01', 'PGRST205', '42703', 'PGRST204'].includes(error.code)
    return NextResponse.json(
      { error: faltaTabla ? 'Falta ejecutar solicitudes_renovacion.sql en Supabase.' : error.message },
      { status: 500 }
    )
  }
  return NextResponse.json(data)
}

// Solo administrador: marca una solicitud como contactada o pendiente
export async function PATCH(request) {
  const noAutorizado = await exigirAdmin(request)
  if (noAutorizado) return noAutorizado

  const { id, estado } = await request.json()
  if (!id || !['pendiente', 'contactado'].includes(estado)) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 })
  }

  const { error } = await supabaseAdmin.from(TABLA).update({ estado }).eq('id', id)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}

// Solo administrador: elimina solicitudes (no toca egresados)
export async function DELETE(request) {
  const noAutorizado = await exigirAdmin(request)
  if (noAutorizado) return noAutorizado

  const { ids } = await request.json()
  if (!Array.isArray(ids) || ids.length < 1 || ids.length > 100) {
    return NextResponse.json({ error: 'Datos inválidos.' }, { status: 400 })
  }

  const { error } = await supabaseAdmin.from(TABLA).delete().in('id', ids)
  if (error) return NextResponse.json({ error: error.message }, { status: 500 })
  return NextResponse.json({ success: true })
}