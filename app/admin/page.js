'use client'
import { useState, useEffect, useRef, useCallback } from 'react'
import { supabase } from '@/lib/supabase'
import * as XLSX from 'xlsx'
import { saveAs } from 'file-saver'

const DIA = 1000 * 60 * 60 * 24
const POR_PAGINA = 50

const FILTROS = [
  { valor: 'todos', label: 'Todos' },
  { valor: 'activo', label: 'Al día' },
  { valor: 'proximo', label: 'Por vencer' },
  { valor: 'inactivo', label: 'Inactivos' },
]
const ETIQUETA = { activo: 'Al día', proximo: 'Por vencer', inactivo: 'Inactivo' }

// ---------- Utilidades ----------
// Una fecha sin hora (2026-12-31) se lee en hora local para que no se corra un día
const aFecha = (v) => (v ? new Date(/^\d{4}-\d{2}-\d{2}$/.test(v) ? `${v}T00:00:00` : v) : null)
const diasHasta = (v) => (v ? Math.ceil((aFecha(v) - new Date()) / DIA) : null)
const formato = (f) => f.toLocaleDateString('es-CO', { day: 'numeric', month: 'short', year: 'numeric' })
const hoyISO = () => new Date().toLocaleDateString('en-CA')
const sinTildes = (t) => String(t ?? '').normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().trim()

// Inactivo = desactivado o con la fecha vencida, igual que en la página pública
function clasificar(e) {
  const vence = aFecha(e.fecha_vencimiento)
  if (e.estado !== 'Activo' || (vence && vence < new Date())) return 'inactivo'
  return vence && diasHasta(e.fecha_vencimiento) <= 30 ? 'proximo' : 'activo'
}

function textoVence(v) {
  const d = diasHasta(v)
  if (d === null) return ''
  if (d < 0) return `Hace ${-d} día${d === -1 ? '' : 's'}`
  if (d === 0) return 'Hoy'
  return `En ${d} día${d === 1 ? '' : 's'}`
}

// La API suma los días al vencimiento vigente, o a hoy si ya venció
function baseRenovacion(e) {
  const venc = aFecha(e.fecha_vencimiento)
  const hoy = new Date()
  return venc && venc > hoy ? venc : hoy
}

const mensajeError = (m = '') =>
  /duplicate|unique/i.test(m) ? 'Ya existe un egresado con esa cédula o correo.' : m || 'No se pudo completar la acción.'

async function api(url, metodo = 'GET', body) {
  const { data } = await supabase.auth.getSession()
  const res = await fetch(url, {
    method: metodo,
    headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${data.session?.access_token ?? ''}` },
    body: body ? JSON.stringify(body) : undefined,
  })
  const json = await res.json().catch(() => ({}))
  if (!res.ok || json.error) throw new Error(mensajeError(json.error))
  return json
}

function guardarExcel(hojas, nombre) {
  const libro = XLSX.utils.book_new()
  hojas.filter(h => h.filas.length).forEach(h => {
    const hoja = XLSX.utils.json_to_sheet(h.filas)
    hoja['!cols'] = Object.keys(h.filas[0]).map(k => ({ wch: /nombre|correo/i.test(k) ? 35 : 18 }))
    XLSX.utils.book_append_sheet(libro, hoja, h.nombre)
  })
  const buffer = XLSX.write(libro, { bookType: 'xlsx', type: 'array' })
  saveAs(new Blob([buffer], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' }), nombre)
}

// ---------- Componentes ----------
function Modal({ titulo, onCerrar, children }) {
  const ref = useRef(null)
  useEffect(() => {
    const d = ref.current
    if (!d.open) d.showModal()
    return () => d.close()
  }, [])
  return (
    <dialog ref={ref} className="modal" aria-label={titulo} onCancel={e => { e.preventDefault(); onCerrar() }}>
      <div className="modal-top">
        <h2>{titulo}</h2>
        <button type="button" className="cerrar" onClick={onCerrar} aria-label="Cerrar">✕</button>
      </div>
      {children}
    </dialog>
  )
}

function ModalEgresado({ egresado, egresados, onCerrar, onListo }) {
  const [form, setForm] = useState({
    cedula: egresado?.cedula ?? '', nombre_completo: egresado?.nombre_completo ?? '', email: egresado?.email ?? '',
  })
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const [borrar, setBorrar] = useState(false)
  const activo = egresado?.estado === 'Activo'
  const campo = (k) => ({ value: form[k], onChange: e => setForm({ ...form, [k]: e.target.value }) })

  const ejecutar = async (accion, mensaje) => {
    setOcupado(true)
    setError('')
    try {
      await accion()
      onListo(mensaje)
    } catch (err) {
      setError(err.message)
      setOcupado(false)
    }
  }

  const guardar = (e) => {
    e.preventDefault()
    const datos = { cedula: form.cedula.trim(), nombre_completo: form.nombre_completo.trim(), email: form.email.trim() }
    if (!/^\d{6,12}$/.test(datos.cedula)) return setError('La cédula debe tener entre 6 y 12 números.')
    if (!datos.nombre_completo) return setError('Escribe el nombre completo.')
    if (egresados.some(x => x.cedula === datos.cedula && x.id !== egresado?.id)) return setError('Esa cédula ya está registrada.')
    if (egresado) ejecutar(() => api('/api/egresados', 'PATCH', { id: egresado.id, ...datos }), 'Cambios guardados.')
    else ejecutar(() => api('/api/egresados', 'POST', datos), `${datos.nombre_completo} fue agregado. Usa "Renovar" para asignarle una vigencia.`)
  }

  return (
    <Modal titulo={egresado ? 'Editar egresado' : 'Nuevo egresado'} onCerrar={onCerrar}>
      <form onSubmit={guardar}>
        <label>Cédula<input className="campo" inputMode="numeric" maxLength={12} {...campo('cedula')} /></label>
        <label>Nombre completo<input className="campo" {...campo('nombre_completo')} /></label>
        <label>Correo electrónico (opcional)<input className="campo" type="email" {...campo('email')} /></label>
        {error && <p className="aviso mal" role="alert">{error}</p>}
        <div className="modal-pie">
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn rojo" disabled={ocupado}>{ocupado ? 'Guardando...' : 'Guardar'}</button>
        </div>
      </form>

      {egresado && (
        <div className="otras">
          {!borrar ? (
            <>
              <button type="button" className="enlace" disabled={ocupado}
                onClick={() => ejecutar(
                  () => api('/api/egresados', 'PATCH', { id: egresado.id, estado: activo ? 'Inactivo' : 'Activo' }),
                  activo ? 'Membresía desactivada.' : 'Membresía activada.'
                )}>
                {activo ? 'Desactivar membresía' : 'Activar sin cambiar la fecha'}
              </button>
              <button type="button" className="enlace peligro" onClick={() => setBorrar(true)}>Eliminar egresado</button>
            </>
          ) : (
            <div className="aviso mal">
              <p>¿Eliminar a <strong>{egresado.nombre_completo}</strong>? No se puede deshacer.</p>
              <div className="modal-pie">
                <button type="button" className="btn" onClick={() => setBorrar(false)}>No, volver</button>
                <button type="button" className="btn rojo" disabled={ocupado}
                  onClick={() => ejecutar(() => api('/api/egresados', 'DELETE', { id: egresado.id }), 'Egresado eliminado.')}>
                  Sí, eliminar
                </button>
              </div>
            </div>
          )}
        </div>
      )}
    </Modal>
  )
}

function ModalRenovar({ egresado, email, onCerrar, onListo }) {
  const [modo, setModo] = useState('anual')
  const [fechaPago, setFechaPago] = useState(hoyISO())
  const [diasTexto, setDiasTexto] = useState('30')
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)

  const base = baseRenovacion(egresado)
  const unAnio = new Date(base)
  unAnio.setFullYear(unAnio.getFullYear() + 1)
  let dias = Math.round((unAnio - base) / DIA)
  if (modo === 'dias') dias = parseInt(diasTexto, 10) || 0
  if (modo === 'pago') {
    const fin = aFecha(fechaPago)
    if (fin) {
      fin.setFullYear(fin.getFullYear() + 1)
      dias = Math.round((fin - new Date(base.getFullYear(), base.getMonth(), base.getDate())) / DIA)
    } else dias = 0
  }
  const nueva = new Date(base)
  nueva.setDate(nueva.getDate() + dias)
  const valido = dias > 0 && dias <= 3650

  const renovar = async (e) => {
    e.preventDefault()
    setOcupado(true)
    setError('')
    try {
      await api('/api/pagos', 'POST', { egresado_id: egresado.id, dias, monto: 0, observaciones: 'Renovación manual', email })
      onListo(`${egresado.nombre_completo} quedó vigente hasta el ${formato(nueva)}.`)
    } catch (err) {
      setError(err.message)
      setOcupado(false)
    }
  }

  const opcion = (valor, titulo, detalle) => (
    <label className={`opcion ${modo === valor ? 'sel' : ''}`}>
      <input type="radio" name="modo" checked={modo === valor} onChange={() => setModo(valor)} />
      <span><strong>{titulo}</strong><small>{detalle}</small></span>
    </label>
  )

  return (
    <Modal titulo="Renovar membresía" onCerrar={onCerrar}>
      <form onSubmit={renovar}>
        <p className="quien">
          <strong>{egresado.nombre_completo}</strong>
          <small>
            C.C. {egresado.cedula} · {egresado.fecha_vencimiento
              ? `${diasHasta(egresado.fecha_vencimiento) < 0 ? 'Venció' : 'Vence'} el ${formato(aFecha(egresado.fecha_vencimiento))}`
              : 'Sin fecha de vencimiento'}
          </small>
        </p>

        {opcion('anual', 'Un año más', base > new Date() ? 'Se suma al vencimiento actual' : 'Cuenta desde hoy')}
        {opcion('pago', 'Un año desde la fecha de pago', 'Si pagó otro día')}
        {modo === 'pago' && <label>Fecha de pago<input className="campo" type="date" max={hoyISO()} value={fechaPago} onChange={e => setFechaPago(e.target.value)} /></label>}
        {opcion('dias', 'Otra cantidad de días', base > new Date() ? 'Se suman al vencimiento actual' : 'Cuentan desde hoy')}
        {modo === 'dias' && <label>Días<input className="campo" type="number" min="1" max="3650" value={diasTexto} onChange={e => setDiasTexto(e.target.value)} /></label>}

        {valido
          ? <p className="aviso bien">Quedará vigente hasta el <strong>{formato(nueva)}</strong></p>
          : <p className="aviso mal">{modo === 'pago' ? 'Con esa fecha la vigencia no aumenta. Elige una más reciente.' : 'Escribe entre 1 y 3650 días.'}</p>}
        {error && <p className="aviso mal" role="alert">{error}</p>}

        <div className="modal-pie">
          <button type="button" className="btn" onClick={onCerrar}>Cancelar</button>
          <button className="btn rojo" disabled={!valido || ocupado}>{ocupado ? 'Renovando...' : 'Confirmar renovación'}</button>
        </div>
      </form>
    </Modal>
  )
}

function ModalImportar({ egresados, onCerrar, onCambio }) {
  const [filas, setFilas] = useState(null)
  const [omitidas, setOmitidas] = useState([])
  const [error, setError] = useState('')
  const [avance, setAvance] = useState(null)
  const [resultado, setResultado] = useState(null)

  const leer = async (e) => {
    const archivo = e.target.files?.[0]
    if (!archivo) return
    setError('')
    setFilas(null)
    setOmitidas([])
    try {
      const libro = XLSX.read(new Uint8Array(await archivo.arrayBuffer()), { type: 'array' })
      const datos = XLSX.utils.sheet_to_json(libro.Sheets[libro.SheetNames[0]])
      const vistas = new Set(egresados.map(x => x.cedula))
      const buenas = []
      const malas = []
      datos.forEach((fila, i) => {
        const f = Object.fromEntries(Object.entries(fila).map(([k, v]) => [sinTildes(k), String(v).trim()]))
        const cedula = f['cedula'] ?? ''
        const nombre = f['nombre completo'] ?? f['nombre'] ?? ''
        const correo = f['correo'] ?? f['correo electronico'] ?? f['email'] ?? ''
        const motivo = !cedula ? 'sin cédula' : !nombre ? 'sin nombre' : vistas.has(cedula) ? 'cédula ya registrada o repetida' : ''
        if (motivo) return malas.push(`Fila ${i + 2}: ${motivo}${cedula ? ` (${cedula})` : ''}`)
        vistas.add(cedula)
        buenas.push({ cedula, nombre_completo: nombre, email: correo })
      })
      if (!datos.length) return setError('El archivo está vacío.')
      setFilas(buenas)
      setOmitidas(malas)
    } catch {
      setError('No se pudo leer el archivo. Verifica que sea .xlsx o .xls.')
    }
  }

  const importar = async () => {
    const fallos = []
    for (let i = 0; i < filas.length; i++) {
      setAvance(i + 1)
      try { await api('/api/egresados', 'POST', filas[i]) }
      catch (err) { fallos.push(`${filas[i].cedula}: ${err.message}`) }
    }
    setAvance(null)
    setResultado({ agregados: filas.length - fallos.length, fallos })
    onCambio()
  }

  const plantilla = () => guardarExcel(
    [{ nombre: 'Egresados', filas: [{ 'Cédula': '1098765432', 'Nombre Completo': 'Nombre de ejemplo', 'Correo': 'correo@ejemplo.com' }] }],
    'plantilla_egresados.xlsx'
  )
  const lista = (items) => items.length > 0 && <ul className="lista">{items.map(t => <li key={t}>{t}</li>)}</ul>

  return (
    <Modal titulo="Importar desde Excel" onCerrar={avance ? () => {} : onCerrar}>
      {resultado ? (
        <>
          <p className="aviso bien"><strong>{resultado.agregados}</strong> egresados agregados.</p>
          {resultado.fallos.length > 0 && <p className="aviso mal">{resultado.fallos.length} no se pudieron agregar:</p>}
          {lista(resultado.fallos)}
          <div className="modal-pie"><button className="btn rojo" onClick={onCerrar}>Listo</button></div>
        </>
      ) : (
        <>
          <p className="ayuda">La primera hoja debe tener las columnas <strong>Cédula</strong>, <strong>Nombre Completo</strong> y <strong>Correo</strong> (opcional). <button type="button" className="enlace" onClick={plantilla}>Descargar plantilla</button></p>
          <label>Archivo de Excel<input className="campo archivo" type="file" accept=".xlsx,.xls" onChange={leer} disabled={!!avance} /></label>
          {error && <p className="aviso mal" role="alert">{error}</p>}
          {filas && <p className="aviso bien"><strong>{filas.length}</strong> egresados listos para agregar{omitidas.length > 0 && <>. Se omitirán <strong>{omitidas.length}</strong> filas:</>}</p>}
          {lista(omitidas)}
          <div className="modal-pie">
            <button className="btn" onClick={onCerrar} disabled={!!avance}>Cancelar</button>
            <button className="btn rojo" onClick={importar} disabled={!filas?.length || !!avance}>
              {avance ? `Agregando ${avance} de ${filas.length}...` : 'Agregar egresados'}
            </button>
          </div>
        </>
      )}
    </Modal>
  )
}

// Mensajes predeterminados. Para cambiar textos, valores o enlaces, edita solo este bloque.
const MENSAJES = {
  inactivo: {
    boton: 'Inactivo',
    titulo: 'Mensaje para afiliado inactivo',
    asunto: 'Reactiva tu afiliación a ASEDUIS',
    texto: (nombre) => `Hola, ${nombre}. Te escribimos de ASEDUIS, la Asociación de Egresados de la UIS.

Recibimos tu registro y vimos que ya fuiste afiliado, pero tu afiliación está inactiva. Para volver a activarla, paga la anualidad de $128.000 en este enlace:
https://www.aseduis.com/store/product/anualidad/

Cuando hagas el pago, avísanos por este medio y actualizaremos tu estado. ¡Gracias por seguir con nosotros!`,
  },
  nuevo: {
    boton: 'Nuevo',
    titulo: 'Mensaje para afiliado nuevo',
    asunto: 'Afíliate a ASEDUIS',
    texto: (nombre) => `Hola, ${nombre}. Te escribimos de ASEDUIS, la Asociación de Egresados de la UIS.

Recibimos tu registro y nos alegra que quieras ser parte de la asociación. Para afiliarte por primera vez, paga la afiliación de $192.000 en este enlace:
https://www.aseduis.com/store/product/afiliacion/

Cuando hagas el pago, avísanos por este medio y activaremos tu afiliación. ¡Te esperamos!`,
  },
}

const primerNombre = (n) => {
  const p = n.trim().split(/\s+/)[0].toLowerCase()
  return p.charAt(0).toUpperCase() + p.slice(1)
}

function ModalMensaje({ solicitud, tipo, onCerrar, onContactado }) {
  const mensaje = MENSAJES[tipo]
  const [texto, setTexto] = useState(mensaje.texto(primerNombre(solicitud.nombre_completo)))
  const [abierto, setAbierto] = useState(false)
  const whatsapp = solicitud.telefono ? enlaceTelefono(solicitud.telefono) : ''
  const tieneWhatsapp = whatsapp.startsWith('https://')
  const contenido = encodeURIComponent(texto)

  return (
    <Modal titulo={mensaje.titulo} onCerrar={onCerrar}>
      <p className="quien">
        <strong>{solicitud.nombre_completo}</strong>
        <small>C.C. {solicitud.cedula}{solicitud.telefono && ` · ${solicitud.telefono}`} · {solicitud.email}</small>
      </p>
      <label>Mensaje (puedes editarlo)<textarea className="campo texto-largo" rows={11} value={texto} onChange={e => setTexto(e.target.value)} /></label>
      {!tieneWhatsapp && <p className="ayuda">Este número no es un celular, así que solo se puede enviar por correo.</p>}
      <div className="envios">
        {tieneWhatsapp && <a className="btn rojo" href={`${whatsapp}?text=${contenido}`} target="_blank" rel="noopener noreferrer" onClick={() => setAbierto(true)}>Enviar por WhatsApp</a>}
        <a className={`btn ${tieneWhatsapp ? '' : 'rojo'}`} href={`mailto:${solicitud.email}?subject=${encodeURIComponent(mensaje.asunto)}&body=${contenido.replace(/%0A/g, '%0D%0A')}`} onClick={() => setAbierto(true)}>Enviar por correo</a>
      </div>
      {abierto && solicitud.estado === 'pendiente' && (
        <div className="aviso bien enviado">
          <span>¿Ya lo enviaste?</span>
          <button className="btn" onClick={onContactado}>Sí, marcar contactado</button>
        </div>
      )}
    </Modal>
  )
}

// Celular colombiano o número con indicativo → WhatsApp; los demás → llamada
function enlaceTelefono(t) {
  if (/^3\d{9}$/.test(t)) return `https://wa.me/57${t}`
  return t.startsWith('+') ? `https://wa.me/${t.slice(1)}` : `tel:${t}`
}

function ModalDepurar({ solicitudes, onCerrar, onListo }) {
  const [error, setError] = useState('')
  const [ocupado, setOcupado] = useState(false)
  const una = solicitudes.length === 1

  const eliminar = async () => {
    setOcupado(true)
    setError('')
    try {
      const ids = solicitudes.map(s => s.id)
      for (let i = 0; i < ids.length; i += 100) await api('/api/solicitudes', 'DELETE', { ids: ids.slice(i, i + 100) })
      onListo(una ? 'Solicitud eliminada.' : `${ids.length} solicitudes eliminadas.`)
    } catch (err) {
      setError(err.message)
      setOcupado(false)
    }
  }

  return (
    <Modal titulo={una ? 'Eliminar solicitud' : 'Depurar solicitudes'} onCerrar={onCerrar}>
      <p>{una
        ? <>¿Eliminar la solicitud de <strong>{solicitudes[0].nombre_completo}</strong>?</>
        : <>¿Eliminar las <strong>{solicitudes.length}</strong> solicitudes ya contactadas? Las pendientes se conservan.</>} No se puede deshacer.</p>
      <p className="ayuda despues">Esto no afecta a los egresados registrados.</p>
      {error && <p className="aviso mal" role="alert">{error}</p>}
      <div className="modal-pie">
        <button className="btn" onClick={onCerrar}>Cancelar</button>
        <button className="btn rojo" disabled={ocupado} onClick={eliminar}>{ocupado ? 'Eliminando...' : 'Sí, eliminar'}</button>
      </div>
    </Modal>
  )
}

function Solicitudes({ solicitudes, cargando, error, onRecargar, onAviso }) {
  const [ocupada, setOcupada] = useState(null)
  const [depurar, setDepurar] = useState(null)
  const [exportando, setExportando] = useState(false)
  const [mensaje, setMensaje] = useState(null)
  const contactadas = solicitudes.filter(s => s.estado === 'contactado')
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todas')

  const q = sinTildes(busqueda)
  const numero = q.replace(/[\s().-]/g, '')
  const visibles = solicitudes
    .filter(s => filtro === 'todas' || s.estado === filtro)
    .filter(s => !q || sinTildes(s.nombre_completo).includes(q) || sinTildes(s.email).includes(q) ||
      (/^\+?\d+$/.test(numero) && (s.cedula.includes(numero) || (s.telefono ?? '').includes(numero))))
    .sort((a, b) => (a.estado === 'contactado') - (b.estado === 'contactado'))

  // Descarga la lista más reciente, cada solicitud con su estado actual
  const exportar = async () => {
    setExportando(true)
    try {
      const datos = await api('/api/solicitudes')
      if (!datos.length) return onAviso('No hay solicitudes para exportar.')
      datos.sort((a, b) => (a.estado === 'contactado') - (b.estado === 'contactado'))
      guardarExcel([{
        nombre: 'Solicitudes',
        filas: datos.map(s => ({
          'Nombre completo': s.nombre_completo,
          'Cédula': s.cedula,
          'Teléfono': s.telefono || '',
          'Correo electrónico': s.email,
          'Estado': s.estado === 'pendiente' ? 'Pendiente' : 'Contactado',
          'Fecha de solicitud': new Date(s.created_at).toLocaleString('es-CO', { dateStyle: 'short', timeStyle: 'short' }),
        })),
      }], `solicitudes_renovacion_${hoyISO()}.xlsx`)
    } catch (err) {
      onAviso(err.message)
    } finally {
      setExportando(false)
    }
  }

  const cambiar = async (s) => {
    const contactar = s.estado === 'pendiente'
    setOcupada(s.id)
    try {
      await api('/api/solicitudes', 'PATCH', { id: s.id, estado: contactar ? 'contactado' : 'pendiente' })
      await onRecargar()
      onAviso(contactar ? `${s.nombre_completo} quedó como contactado.` : `${s.nombre_completo} volvió a pendientes.`)
    } catch (err) {
      onAviso(err.message)
    } finally {
      setOcupada(null)
    }
  }

  return (
    <>
      <div className="intro">
        <p className="ayuda">Personas que no aparecieron en la consulta. Revisa si ya fueron afiliadas o son nuevas, y envíales el mensaje que corresponde.</p>
        <div className="acciones">
          {solicitudes.length > 0 && <button className="btn" disabled={exportando} onClick={exportar}>{exportando ? 'Exportando...' : 'Exportar solicitudes'}</button>}
          {contactadas.length > 0 && <button className="btn" onClick={() => setDepurar(contactadas)}>Depurar contactados ({contactadas.length})</button>}
        </div>
      </div>
      <div className="filtros tres" role="group" aria-label="Filtrar solicitudes por estado">
        {[
          { valor: 'todas', label: 'Todas', total: solicitudes.length },
          { valor: 'pendiente', label: 'Pendientes', total: solicitudes.length - contactadas.length },
          { valor: 'contactado', label: 'Contactados', total: contactadas.length },
        ].map(f => (
          <button key={f.valor} className={`filtro ${f.valor === 'todas' ? 'todos' : ''} ${filtro === f.valor ? 'sel' : ''}`} aria-pressed={filtro === f.valor} onClick={() => setFiltro(f.valor)}>
            <span>{f.label}</span><strong>{cargando ? '–' : f.total}</strong>
          </button>
        ))}
      </div>
      <input className="campo buscar" type="search" aria-label="Buscar solicitud" placeholder="Buscar por nombre, cédula, teléfono o correo"
        value={busqueda} onChange={e => setBusqueda(e.target.value)} />
      {error && <p className="aviso mal" role="alert">No se pudieron cargar las solicitudes: {error} <button className="enlace" onClick={onRecargar}>Reintentar</button></p>}
      <div className="tabla solicitudes">
        <table>
          <thead><tr><th>Persona</th><th>Contacto</th><th>Estado</th><th>Enviar mensaje</th><th><span className="oculto">Acciones</span></th></tr></thead>
          <tbody>
            {visibles.map(s => (
              <tr key={s.id}>
                <td><strong>{s.nombre_completo}</strong><small>C.C. {s.cedula}</small></td>
                <td>
                  {s.telefono && <a className="enlace" href={enlaceTelefono(s.telefono)} target="_blank" rel="noopener noreferrer">{s.telefono}</a>}
                  <small><a className="enlace" href={`mailto:${s.email}`}>{s.email}</a></small>
                </td>
                <td><span className={`estado ${s.estado === 'pendiente' ? 'proximo' : 'activo'}`}>{s.estado === 'pendiente' ? 'Pendiente' : 'Contactado'}</span><small>{formato(new Date(s.created_at))}</small></td>
                <td className="mensajes">
                  {Object.entries(MENSAJES).map(([tipo, m]) => (
                    <button key={tipo} className="btn" onClick={() => setMensaje({ solicitud: s, tipo })}>{m.boton}</button>
                  ))}
                </td>
                <td className="botones">
                  <button className={`btn ${s.estado === 'pendiente' ? 'borde' : ''}`} disabled={ocupada === s.id} onClick={() => cambiar(s)}>
                    {s.estado === 'pendiente' ? 'Marcar contactado' : 'Volver a pendiente'}
                  </button>
                  <button className="btn" onClick={() => setDepurar([s])} aria-label={`Eliminar solicitud de ${s.nombre_completo}`}>Eliminar</button>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        {!visibles.length && !error && (
          <p className="vacio">{cargando ? 'Cargando solicitudes...' : !solicitudes.length ? 'Todavía no hay solicitudes.' : busqueda ? `Sin resultados para "${busqueda}".` : 'No hay solicitudes en este grupo.'}</p>
        )}
      </div>
      {mensaje && <ModalMensaje {...mensaje} onCerrar={() => setMensaje(null)}
        onContactado={() => { setMensaje(null); cambiar(mensaje.solicitud) }} />}
      {depurar && <ModalDepurar solicitudes={depurar} onCerrar={() => setDepurar(null)}
        onListo={mensaje => { setDepurar(null); onAviso(mensaje); onRecargar() }} />}
    </>
  )
}

// ---------- Página ----------
export default function AdminPage() {
  const [session, setSession] = useState(null)
  const [listo, setListo] = useState(false)
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [entrando, setEntrando] = useState(false)
  const [errorLogin, setErrorLogin] = useState('')
  const [egresados, setEgresados] = useState([])
  const [cargando, setCargando] = useState(true)
  const [errorCarga, setErrorCarga] = useState('')
  const [busqueda, setBusqueda] = useState('')
  const [filtro, setFiltro] = useState('todos')
  const [visibles, setVisibles] = useState(POR_PAGINA)
  const [modal, setModal] = useState(null)
  const [aviso, setAviso] = useState('')
  const [pestana, setPestana] = useState('egresados')
  const [solicitudes, setSolicitudes] = useState([])
  const [cargandoSol, setCargandoSol] = useState(true)
  const [errorSol, setErrorSol] = useState('')

  useEffect(() => {
    supabase.auth.getSession().then(({ data }) => { setSession(data.session); setListo(true) })
    const { data } = supabase.auth.onAuthStateChange((_, s) => setSession(s))
    return () => data.subscription.unsubscribe()
  }, [])

  const cargar = useCallback(async () => {
    setErrorCarga('')
    try { setEgresados(await api('/api/egresados')) }
    catch (err) { setErrorCarga(err.message) }
    finally { setCargando(false) }
  }, [])

  const cargarSolicitudes = useCallback(async () => {
    setErrorSol('')
    try { setSolicitudes(await api('/api/solicitudes')) }
    catch (err) { setErrorSol(err.message) }
    finally { setCargandoSol(false) }
  }, [])

  const usuario = session?.user?.id
  useEffect(() => { if (usuario) { cargar(); cargarSolicitudes() } }, [usuario, cargar, cargarSolicitudes])

  useEffect(() => {
    if (!aviso) return
    const t = setTimeout(() => setAviso(''), 6000)
    return () => clearTimeout(t)
  }, [aviso])

  const login = async (e) => {
    e.preventDefault()
    setEntrando(true)
    setErrorLogin('')
    const { error } = await supabase.auth.signInWithPassword({ email, password })
    if (error) setErrorLogin('Correo o contraseña incorrectos.')
    setEntrando(false)
  }

  const terminar = (mensaje) => { setModal(null); setAviso(mensaje); cargar() }
  const cerrar = () => setModal(null)

  const conteo = { todos: egresados.length, activo: 0, proximo: 0, inactivo: 0 }
  egresados.forEach(e => { conteo[clasificar(e)]++ })

  const q = sinTildes(busqueda)
  const filtrados = egresados.filter(e =>
    (filtro === 'todos' || clasificar(e) === filtro) &&
    (!q || e.cedula.includes(q.replace(/[.\s]/g, '') || q) || sinTildes(e.nombre_completo).includes(q) || sinTildes(e.email).includes(q))
  )
  if (filtro === 'proximo') filtrados.sort((a, b) => aFecha(a.fecha_vencimiento) - aFecha(b.fecha_vencimiento))

  const exportar = (tipo) => (ev) => {
    ev.currentTarget.closest('details').open = false
    if (!egresados.length) return setAviso('No hay datos para exportar.')
    const basico = e => ({ 'Cédula': e.cedula, 'Nombre completo': e.nombre_completo, 'Correo electrónico': e.email || '' })
    if (tipo === 'directorio') {
      guardarExcel([
        { nombre: 'Activos', filas: egresados.filter(e => e.estado === 'Activo').map(basico) },
        { nombre: 'Inactivos', filas: egresados.filter(e => e.estado !== 'Activo').map(basico) },
      ], `directorio_egresados_${hoyISO()}.xlsx`)
    } else {
      const hoja = (nombre, clase) => ({
        nombre,
        filas: egresados.filter(e => clasificar(e) === clase).map(e => ({
          ...basico(e),
          'Estado': ETIQUETA[clase],
          'Fecha vencimiento': e.fecha_vencimiento ? aFecha(e.fecha_vencimiento).toLocaleDateString('es-CO') : 'Sin fecha',
          'Días restantes': clase === 'inactivo' ? '—' : diasHasta(e.fecha_vencimiento) ?? '—',
        })),
      })
      guardarExcel([hoja('Al día', 'activo'), hoja('Por vencer', 'proximo'), hoja('Inactivos', 'inactivo')],
        `reporte_estados_${hoyISO()}.xlsx`)
    }
  }

  const pendientes = solicitudes.filter(s => s.estado === 'pendiente').length

  const estilos = <style dangerouslySetInnerHTML={{ __html: css }} />

  if (!listo) return <main className="adm centro">{estilos}<p className="ayuda">Cargando...</p></main>

  if (!session) return (
    <main className="adm centro">
      {estilos}
      <form className="login" onSubmit={login}>
        <div className="logo"><img src="/logo_black.png" alt="ASEDUIS Bucaramanga" /></div>
        <h1>Panel de administración</h1>
        <label>Correo electrónico<input className="campo" type="email" autoComplete="username" required value={email} onChange={e => setEmail(e.target.value)} /></label>
        <label>Contraseña<input className="campo" type="password" autoComplete="current-password" required value={password} onChange={e => setPassword(e.target.value)} /></label>
        {errorLogin && <p className="aviso mal" role="alert">{errorLogin}</p>}
        <button className="btn rojo ancho" disabled={entrando}>{entrando ? 'Ingresando...' : 'Ingresar'}</button>
      </form>
    </main>
  )

  return (
    <main className="adm">
      {estilos}
      <div className="caja">
        <header className="cabecera">
          <div>
            <h1>Egresados</h1>
            <p className="ayuda">{session.user.email} · <button className="enlace" onClick={() => supabase.auth.signOut()}>Cerrar sesión</button></p>
          </div>
          <div className="acciones">
            <details className="menu">
              <summary className="btn">Exportar ▾</summary>
              <div>
                <button onClick={exportar('directorio')}><strong>Directorio</strong><small>Cédula, nombre y correo</small></button>
                <button onClick={exportar('estados')}><strong>Reporte por estado</strong><small>Con vencimientos y días restantes</small></button>
              </div>
            </details>
            <button className="btn" onClick={() => setModal({ tipo: 'importar' })}>Importar Excel</button>
            <button className="btn rojo" onClick={() => setModal({ tipo: 'nuevo' })}>+ Nuevo egresado</button>
          </div>
        </header>

        <nav className="pestanas" aria-label="Secciones">
          <button className={pestana === 'egresados' ? 'sel' : ''} aria-pressed={pestana === 'egresados'} onClick={() => setPestana('egresados')}>Egresados</button>
          <button className={pestana === 'solicitudes' ? 'sel' : ''} aria-pressed={pestana === 'solicitudes'} onClick={() => { setPestana('solicitudes'); cargarSolicitudes() }}>
            Solicitudes{pendientes > 0 && <span className="cuenta">{pendientes}<span className="oculto"> pendientes</span></span>}
          </button>
        </nav>

        {pestana === 'solicitudes' ? (
          <Solicitudes solicitudes={solicitudes} cargando={cargandoSol} error={errorSol} onRecargar={cargarSolicitudes} onAviso={setAviso} />
        ) : (<>
        <div className="filtros" role="group" aria-label="Filtrar por estado">
          {FILTROS.map(f => (
            <button key={f.valor} className={`filtro ${f.valor} ${filtro === f.valor ? 'sel' : ''}`} aria-pressed={filtro === f.valor}
              onClick={() => { setFiltro(f.valor); setVisibles(POR_PAGINA) }}>
              <span>{f.label}</span><strong>{cargando ? '–' : conteo[f.valor]}</strong>
            </button>
          ))}
        </div>

        <input className="campo buscar" type="search" aria-label="Buscar egresado" placeholder="Buscar por nombre, cédula o correo"
          value={busqueda} onChange={e => { setBusqueda(e.target.value); setVisibles(POR_PAGINA) }} />

        {errorCarga && <p className="aviso mal" role="alert">No se pudo cargar la lista: {errorCarga} <button className="enlace" onClick={cargar}>Reintentar</button></p>}

        <div className="tabla">
          <table>
            <thead><tr><th>Egresado</th><th>Estado</th><th>Vencimiento</th><th><span className="oculto">Acciones</span></th></tr></thead>
            <tbody>
              {filtrados.slice(0, visibles).map(e => {
                const clase = clasificar(e)
                return (
                  <tr key={e.id}>
                    <td><strong>{e.nombre_completo}</strong><small>C.C. {e.cedula}{e.email && ` · ${e.email}`}</small></td>
                    <td><span className={`estado ${clase}`}>{ETIQUETA[clase]}</span></td>
                    <td>{e.fecha_vencimiento ? <>{formato(aFecha(e.fecha_vencimiento))}<small>{textoVence(e.fecha_vencimiento)}</small></> : <small>Sin fecha</small>}</td>
                    <td className="botones">
                      <button className="btn" onClick={() => setModal({ tipo: 'editar', egresado: e })}>Editar</button>
                      <button className={`btn ${clase === 'activo' ? '' : 'borde'}`} onClick={() => setModal({ tipo: 'renovar', egresado: e })}>Renovar</button>
                    </td>
                  </tr>
                )
              })}
            </tbody>
          </table>
          {!filtrados.length && !errorCarga && (
            <p className="vacio">{cargando ? 'Cargando egresados...' : busqueda ? `Sin resultados para "${busqueda}".` : 'No hay egresados en este grupo.'}</p>
          )}
        </div>

        {filtrados.length > 0 && (
          <div className="mas">
            <span>Mostrando {Math.min(visibles, filtrados.length)} de {filtrados.length}</span>
            {visibles < filtrados.length && <button className="btn" onClick={() => setVisibles(visibles + POR_PAGINA)}>Mostrar más</button>}
          </div>
        )}
        </>)}
      </div>

      <div className="toast-zona" role="status">{aviso && <div className="toast">{aviso}</div>}</div>

      {modal?.tipo === 'nuevo' && <ModalEgresado egresados={egresados} onCerrar={cerrar} onListo={terminar} />}
      {modal?.tipo === 'editar' && <ModalEgresado egresado={modal.egresado} egresados={egresados} onCerrar={cerrar} onListo={terminar} />}
      {modal?.tipo === 'renovar' && <ModalRenovar egresado={modal.egresado} email={session.user.email} onCerrar={cerrar} onListo={terminar} />}
      {modal?.tipo === 'importar' && <ModalImportar egresados={egresados} onCerrar={cerrar} onCambio={cargar} />}
    </main>
  )
}

const css = `
  body { margin: 0; }
  .adm, .adm * { box-sizing: border-box; }
  .adm { min-height: 100vh; padding: 32px 20px 80px; background: #f6f6f7; border-top: 4px solid #be1522; color: #18181b; font-size: 14px; line-height: 1.45; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .adm h1, .adm h2, .adm p { margin: 0; }
  .adm h1 { font-size: 24px; letter-spacing: -.02em; }
  .adm small { display: block; margin-top: 2px; font-size: 13px; color: #63636b; font-weight: 400; }
  .adm button, .adm input, .adm textarea { font: inherit; }
  .adm button { cursor: pointer; }
  .adm button:disabled { opacity: .55; cursor: not-allowed; }
  .adm button:focus-visible, .adm summary:focus-visible { outline: 3px solid rgba(190,21,34,.35); outline-offset: 2px; }
  .centro { display: flex; align-items: center; justify-content: center; }
  .caja { max-width: 1040px; margin: 0 auto; }
  .ayuda { color: #63636b; }
  .oculto { position: absolute; width: 1px; height: 1px; overflow: hidden; clip-path: inset(50%); }
  .cabecera { display: flex; justify-content: space-between; align-items: center; gap: 16px; flex-wrap: wrap; margin-bottom: 24px; }
  .acciones { display: flex; gap: 8px; flex-wrap: wrap; }
  .btn { display: inline-flex; align-items: center; justify-content: center; min-height: 40px; padding: 0 16px; font-weight: 600; white-space: nowrap; color: #27272a; background: #fff; border: 1px solid #d4d4d8; border-radius: 9px; cursor: pointer; list-style: none; }
  .btn:hover { background: #f4f4f5; }
  .btn.rojo { color: #fff; background: #be1522; border-color: #be1522; }
  .btn.rojo:hover { background: #a0111c; }
  .btn.borde { color: #be1522; border-color: #be1522; }
  .btn.borde:hover { background: #fef2f2; }
  .btn.ancho { width: 100%; min-height: 46px; margin-top: 4px; }
  .enlace { padding: 0; color: #be1522; font-weight: 600; background: none; border: 0; text-decoration: underline; text-underline-offset: 2px; }
  .menu { position: relative; }
  .menu summary::-webkit-details-marker { display: none; }
  .menu > div { position: absolute; z-index: 5; right: 0; top: 46px; width: 260px; padding: 6px; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; box-shadow: 0 12px 32px rgba(0,0,0,.14); }
  .menu > div button { display: block; width: 100%; padding: 10px 12px; text-align: left; background: none; border: 0; border-radius: 8px; color: inherit; }
  .menu > div button:hover { background: #f4f4f5; }
  .pestanas { display: flex; gap: 24px; margin-bottom: 20px; border-bottom: 1px solid #dcdce0; }
  .pestanas button { display: flex; align-items: center; gap: 8px; min-height: 44px; margin-bottom: -1px; padding: 0 2px; font-size: 15px; font-weight: 600; color: #63636b; background: none; border: 0; border-bottom: 3px solid transparent; }
  .pestanas button:hover { color: #18181b; }
  .pestanas button.sel { color: #be1522; border-bottom-color: #be1522; }
  .cuenta { min-width: 22px; padding: 1px 7px; font-size: 13px; text-align: center; color: #fff; background: #be1522; border-radius: 999px; }
  .intro { display: flex; align-items: center; justify-content: space-between; gap: 12px 20px; flex-wrap: wrap; margin-bottom: 16px; }
  .intro p { flex: 1 1 320px; }
  .mensajes { white-space: nowrap; }
  .mensajes .btn { min-height: 36px; padding: 0 13px; margin-right: 6px; }
  .campo.texto-largo { height: auto; padding: 10px 12px; font-size: 14px !important; line-height: 1.5; resize: vertical; }
  .envios { display: flex; gap: 8px; flex-wrap: wrap; }
  .envios .btn { flex: 1; text-decoration: none; }
  .enviado { display: flex; align-items: center; justify-content: space-between; gap: 10px; flex-wrap: wrap; }
  .modal .despues { margin-top: 10px; margin-bottom: 0; }
  .filtros { display: grid; grid-template-columns: repeat(4, 1fr); gap: 10px; margin-bottom: 16px; }
  .filtros.tres { grid-template-columns: repeat(3, 1fr); }
  .filtro { display: flex; flex-direction: column; gap: 4px; padding: 14px 16px; text-align: left; color: #52525b; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; }
  .filtro strong { font-size: 24px; line-height: 1.1; color: #18181b; }
  .filtro:hover { border-color: #a1a1aa; }
  .filtro.sel { border-color: #be1522; box-shadow: inset 0 0 0 1px #be1522; color: #be1522; font-weight: 600; }
  .filtro.proximo strong { color: #92400e; }
  .filtro.inactivo strong { color: #b91c1c; }
  .campo { display: block; width: 100%; height: 44px; margin-top: 6px; padding: 0 12px; font-size: 16px !important; font-weight: 400 !important; color: #18181b; background: #fff; border: 1px solid #c9c9cf; border-radius: 9px; outline: none; }
  .campo:focus { border-color: #be1522; box-shadow: 0 0 0 3px rgba(190,21,34,.14); }
  .campo.archivo { padding: 9px 12px; font-size: 14px !important; }
  .buscar { margin: 0 0 16px; }
  .tabla { overflow: hidden; background: #fff; border: 1px solid #e4e4e7; border-radius: 12px; }
  .tabla table { width: 100%; border-collapse: collapse; }
  .tabla th { padding: 11px 16px; text-align: left; font-size: 13px; font-weight: 600; color: #63636b; background: #fafafa; border-bottom: 1px solid #e4e4e7; }
  .tabla td { padding: 12px 16px; border-bottom: 1px solid #f0f0f2; vertical-align: middle; overflow-wrap: anywhere; }
  .tabla tbody tr:last-child td { border-bottom: 0; }
  .tabla tbody tr:hover { background: #fafafa; }
  .botones { text-align: right; white-space: nowrap; }
  .botones .btn { min-height: 36px; padding: 0 13px; margin-left: 6px; }
  .estado { display: inline-block; padding: 4px 11px; font-size: 13px; font-weight: 600; white-space: nowrap; border-radius: 999px; }
  .estado.activo { color: #166534; background: #dcfce7; }
  .estado.proximo { color: #854d0e; background: #fef3c7; }
  .estado.inactivo { color: #991b1b; background: #fee2e2; }
  .vacio { padding: 48px 20px; text-align: center; color: #63636b; }
  .mas { display: flex; align-items: center; justify-content: center; gap: 14px; margin-top: 16px; color: #63636b; }
  .modal { width: calc(100% - 32px); max-width: 460px; max-height: calc(100vh - 32px); padding: 24px; color: inherit; border: 0; border-radius: 16px; box-shadow: 0 24px 64px rgba(0,0,0,.28); }
  .modal::backdrop { background: rgba(24,24,27,.5); }
  .modal-top { display: flex; align-items: center; justify-content: space-between; margin-bottom: 18px; }
  .modal h2 { font-size: 18px; }
  .cerrar { width: 36px; height: 36px; margin-right: -8px; font-size: 16px; color: #63636b; background: none; border: 0; border-radius: 8px; }
  .cerrar:hover { background: #f4f4f5; }
  .modal label:not(.opcion), .login label { display: block; margin-bottom: 14px; font-weight: 600; color: #3f3f46; }
  .modal-pie { display: flex; justify-content: flex-end; gap: 8px; margin-top: 18px; }
  .quien { margin-bottom: 16px !important; font-size: 15px; }
  .opcion { display: flex; gap: 12px; align-items: center; margin-bottom: 8px; padding: 12px 14px; border: 1px solid #d4d4d8; border-radius: 10px; cursor: pointer; }
  .opcion.sel { border-color: #be1522; background: #fffafa; }
  .opcion input { width: 18px; height: 18px; margin: 0; accent-color: #be1522; flex-shrink: 0; }
  .aviso { margin: 14px 0 0 !important; padding: 12px 14px; border-radius: 10px; }
  .aviso.bien { color: #166534; background: #f0fdf4; border: 1px solid #bbf7d0; }
  .aviso.mal { color: #991b1b; background: #fef2f2; border: 1px solid #fecaca; }
  .caja > .aviso { margin: 0 0 16px !important; }
  .otras { display: flex; justify-content: space-between; gap: 12px; flex-wrap: wrap; margin-top: 20px; padding-top: 16px; border-top: 1px solid #ececee; }
  .otras .enlace { color: #52525b; }
  .otras .enlace.peligro { color: #b91c1c; }
  .otras .aviso { width: 100%; margin: 0 !important; }
  .modal .ayuda { margin-bottom: 16px; }
  .lista { max-height: 140px; overflow: auto; margin: 10px 0 0; padding-left: 20px; font-size: 13px; color: #52525b; }
  .toast-zona { position: fixed; z-index: 10; left: 16px; right: 16px; bottom: 24px; display: flex; justify-content: center; pointer-events: none; }
  .toast { padding: 13px 18px; font-weight: 500; color: #fff; background: #18181b; border-radius: 10px; box-shadow: 0 12px 32px rgba(0,0,0,.25); }
  .login { width: 100%; max-width: 400px; padding: 32px; background: #fff; border: 1px solid #e4e4e7; border-radius: 16px; box-shadow: 0 12px 32px rgba(0,0,0,.06); }
  .login h1 { margin-bottom: 22px; font-size: 20px; text-align: center; }
  .login .aviso { margin: 0 0 14px !important; }
  .logo { height: 116px; overflow: hidden; display: flex; align-items: center; justify-content: center; margin-bottom: 20px; }
  .logo img { height: 180px; width: auto; flex-shrink: 0; }
  @media (max-width: 720px) {
    .adm { padding: 20px 14px 80px; }
    .acciones { width: 100%; }
    .acciones > * { flex: 1; }
    .acciones > .rojo { order: -1; flex-basis: 100%; }
    .menu summary { width: 100%; }
    .menu > div { left: 0; right: auto; }
    .filtros, .filtros.tres { grid-template-columns: repeat(2, 1fr); }
    .filtro { flex-direction: row; align-items: center; justify-content: space-between; padding: 11px 14px; }
    .filtro strong { font-size: 18px; }
    .filtro.todos { grid-column: 1 / -1; }
    .tabla thead { display: none; }
    .tabla table, .tabla tbody { display: block; }
    .tabla tr { display: grid; grid-template-columns: 1fr auto; gap: 10px 12px; padding: 14px; border-bottom: 1px solid #ececee; }
    .tabla td { padding: 0; border: 0; }
    .tabla td:nth-child(2) { justify-self: end; }
    .botones { align-self: end; }
    .solicitudes td:nth-child(2) { grid-column: 1 / -1; grid-row: 2; justify-self: start; }
    .solicitudes td:nth-child(3) { grid-column: 2; grid-row: 1; justify-self: end; }
    .solicitudes td:nth-child(4), .solicitudes td:nth-child(5) { grid-column: 1 / -1; text-align: left; }
    .solicitudes .botones .btn { margin: 0 6px 0 0; }
    .solicitudes .mensajes::before { content: 'Enviar mensaje'; display: block; margin-bottom: 6px; font-size: 13px; color: #63636b; }
  }
`