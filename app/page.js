'use client'
import { useState } from 'react'

const URL_RENOVACION = 'https://www.aseduis.com/store/product/anualidad-anticipada/'
const URL_ANUALIDAD = 'https://www.aseduis.com/store/product/anualidad/'
const FIN_PROMOCION = new Date('2027-01-01T00:00:00-05:00')
// Quien vence desde el 1 de diciembre de 2027 ya renovó (los meses van de 0 a 11)
const RENOVADO_DESDE = new Date(2027, 11, 1)

const formatoLargo = (f) => f.toLocaleDateString('es-CO', { day: 'numeric', month: 'long', year: 'numeric' })

// Convierte "12/1/2027" en fecha
function leerFecha(texto) {
  if (!texto) return null
  const [dia, mes, anio] = texto.split('/').map(Number)
  return new Date(anio, mes - 1, dia)
}

// Si la membresía sigue vigente, el año se suma a su vencimiento; si ya venció, cuenta desde hoy
function calcularRenovacion(resultado) {
  const vigente = Boolean(resultado.vigente_hasta) && resultado.dias_restantes > 0
  const base = vigente ? leerFecha(resultado.vigente_hasta) : new Date()
  const nueva = new Date(base)
  nueva.setFullYear(nueva.getFullYear() + 1)
  return { vigente, actual: formatoLargo(base), nueva: formatoLargo(nueva) }
}

const css = `
  body { margin: 0; }
  .pg, .pg * { box-sizing: border-box; }
  .pg { min-height: 100vh; min-height: 100dvh; display: flex; flex-direction: column; align-items: center; padding: 40px 16px 24px; background: #f6f6f7; border-top: 4px solid #be1522; color: #18181b; font-family: Inter, -apple-system, BlinkMacSystemFont, "Segoe UI", sans-serif; }
  .pg p, .pg h1, .pg h2 { margin: 0; }
  .contenido { width: 100%; max-width: 460px; flex: 1; }
  .tarjeta { background: #fff; border: 1px solid #e4e4e7; border-radius: 16px; box-shadow: 0 1px 2px rgba(0,0,0,.04), 0 12px 32px rgba(0,0,0,.06); }
  .principal { padding: 32px; }
  .logo { height: 136px; overflow: hidden; display: flex; align-items: center; justify-content: center; margin-bottom: 24px; }
  .logo img { height: 211px; width: auto; flex-shrink: 0; }
  .encabezado { text-align: center; padding-top: 24px; margin-bottom: 24px; border-top: 1px solid #ececee; }
  .encabezado h1 { font-size: 22px; line-height: 1.3; font-weight: 700; letter-spacing: -.02em; }
  .encabezado p { margin-top: 6px; font-size: 14px; line-height: 1.5; color: #63636b; }
  .etiqueta { display: block; margin-bottom: 8px; font-size: 14px; font-weight: 600; color: #3f3f46; }
  .campo { width: 100%; height: 48px; padding: 0 14px; font: inherit; font-size: 16px; color: #18181b; background: #fff; border: 1px solid #c9c9cf; border-radius: 10px; outline: none; transition: border-color .15s, box-shadow .15s; }
  .campo::placeholder { color: #8b8b94; }
  .campo:focus { border-color: #be1522; box-shadow: 0 0 0 3px rgba(190,21,34,.14); }
  .boton { width: 100%; height: 48px; display: flex; align-items: center; justify-content: center; gap: 8px; font: inherit; font-size: 15px; font-weight: 600; color: #fff; background: #be1522; border: 0; border-radius: 10px; cursor: pointer; text-decoration: none; transition: background .15s; }
  .boton:hover { background: #a0111c; }
  .boton:focus-visible, .pie a:focus-visible { outline: 3px solid rgba(190,21,34,.35); outline-offset: 2px; }
  .boton:disabled { background: #e8e8eb; color: #6b6b74; cursor: not-allowed; }
  .principal .boton { margin-top: 12px; }
  .error { margin-top: 16px; padding: 14px 16px; font-size: 14px; line-height: 1.5; color: #991b1b; background: #fef2f2; border: 1px solid #fecaca; border-radius: 12px; }
  .resultado { margin-top: 16px; padding: 24px; }
  .resultado-top { display: flex; align-items: flex-start; justify-content: space-between; gap: 16px; }
  .resultado h2 { font-size: 17px; line-height: 1.35; font-weight: 700; overflow-wrap: anywhere; }
  .cedula { margin-top: 4px !important; font-size: 14px; color: #63636b; }
  .estado { flex-shrink: 0; padding: 5px 12px; font-size: 13px; font-weight: 600; border-radius: 999px; }
  .estado.si { color: #166534; background: #dcfce7; }
  .estado.no { color: #991b1b; background: #fee2e2; }
  .vigencia { display: flex; justify-content: space-between; gap: 16px; margin-top: 18px; padding-top: 16px; font-size: 14px; border-top: 1px solid #ececee; }
  .vigencia span { color: #63636b; }
  .renovar { margin-top: 20px; padding: 20px; background: #fffaf9; border: 1px solid #f3c9cc; border-radius: 12px; }
  .renovar h3 { margin: 0; font-size: 14px; font-weight: 700; color: #be1522; }
  .renovar .lema { margin-top: 4px; font-size: 18px; line-height: 1.35; font-weight: 700; letter-spacing: -.01em; }
  .precios { display: flex; align-items: flex-end; justify-content: space-between; flex-wrap: wrap; gap: 10px 16px; margin-top: 16px; }
  .precios small { display: block; font-size: 13px; color: #63636b; }
  .precios del { font-size: 17px; color: #63636b; }
  .precios .oferta { font-size: 30px; line-height: 1.15; font-weight: 800; letter-spacing: -.02em; color: #be1522; }
  .ahorro { padding: 5px 12px; font-size: 13px; font-weight: 700; color: #166534; background: #dcfce7; border-radius: 999px; }
  .nueva { margin-top: 16px; padding: 14px 16px; font-size: 14px; line-height: 1.5; background: #f0fdf4; border: 1px solid #bbf7d0; border-radius: 10px; color: #166534; }
  .nueva strong { display: block; font-size: 17px; }
  .renovar .texto { margin: 16px 0; font-size: 14px; line-height: 1.5; color: #3f3f46; }
  .renovar .nota { margin-top: 14px; font-size: 13px; line-height: 1.5; color: #63636b; }
  .invitacion { margin-top: 16px; padding: 28px 32px 32px; border-top: 4px solid #be1522; }
  .invitacion h2 { font-size: 20px; line-height: 1.35; font-weight: 700; letter-spacing: -.01em; }
  .invitacion > p { margin-top: 8px; font-size: 14px; line-height: 1.55; color: #52525b; }
  .invitacion form { margin-top: 22px; }
  .invitacion .campo { margin-bottom: 16px; }
  .invitacion .boton { margin-top: 4px; }
  .invitacion .revisar { margin: 0 0 16px; padding: 12px 14px; font-size: 14px; line-height: 1.5; color: #713f12; background: #fffaf0; border: 1px solid #f5dfae; border-radius: 10px; }
  .pie { margin-top: 32px; text-align: center; font-size: 13px; line-height: 1.6; color: #6b6b74; }
  .pie a { color: #3f3f46; font-weight: 600; text-decoration: none; }
  .pie a:hover { color: #be1522; text-decoration: underline; }
  .giro { animation: giro 1s linear infinite; }
  @keyframes giro { to { transform: rotate(360deg); } }
  @media (max-width: 480px) { .pg { padding-top: 20px; } .principal { padding: 24px 20px; } .resultado { padding: 20px; } .invitacion { padding: 24px 20px; } }
  @media (prefers-reduced-motion: reduce) { .giro { animation-duration: 3s; } }
`

// Se muestra cuando la cédula no está registrada. Solo guarda una solicitud de contacto.
function SolicitudRenovacion({ cedulaInicial, yaSolicitada }) {
  const [datos, setDatos] = useState({ nombre_completo: '', cedula: cedulaInicial, telefono: '', email: '' })
  const [aviso, setAviso] = useState('')
  const [enviando, setEnviando] = useState(false)
  const [enviado, setEnviado] = useState(false)
  const [enProceso, setEnProceso] = useState(yaSolicitada)

  const enviar = async (e) => {
    e.preventDefault()
    if (datos.nombre_completo.trim().length < 3) return setAviso('Escribe tu nombre completo.')
    if (!/^\d{6,12}$/.test(datos.cedula)) return setAviso('La cédula debe tener entre 6 y 12 números.')
    if (!/^[^\s@]+@[^\s@]+\.[^\s@]{2,}$/.test(datos.email.trim())) return setAviso('Revisa tu correo electrónico. Ejemplo: nombre@correo.com')
    if (!/^\+?\d{7,15}$/.test(datos.telefono.replace(/\s/g, ''))) return setAviso('Revisa tu número de teléfono. Ejemplo: 300 123 4567')

    setAviso('')
    setEnviando(true)
    try {
      const res = await fetch('/api/solicitudes', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify(datos),
      })
      const data = await res.json()
      if (res.ok && data.en_proceso) setEnProceso(true)
      else if (res.ok) setEnviado(true)
      else setAviso(data.error)
    } catch {
      setAviso('No pudimos enviar tus datos. Intenta de nuevo en unos minutos.')
    } finally {
      setEnviando(false)
    }
  }

  if (enProceso) return (
    <section className="tarjeta invitacion" role="status">
      <h2>Tu solicitud está en proceso.</h2>
      <p>Ya recibimos tus datos. Pronto te enviaremos la información sobre tu afiliación a ASEDUIS.</p>
    </section>
  )

  if (enviado) return (
    <section className="tarjeta invitacion" role="status">
      <h2>¡Gracias por registrarte!</h2>
      <p>Hemos recibido tus datos. Pronto te enviaremos la información sobre tu afiliación a ASEDUIS.</p>
    </section>
  )

  return (
    <section className="tarjeta invitacion">
      <div role="status">
        <h2>Queremos ayudarte con tu afiliación</h2>
      </div>
      <p>Si ya fuiste afiliado o quieres afiliarte por primera vez, regístrate con los siguientes datos. Revisaremos tu caso y te enviaremos la información para continuar con tu afiliación a ASEDUIS.</p>

      <form onSubmit={enviar} noValidate>
        <label className="etiqueta" htmlFor="sol-nombre">Nombre completo</label>
        <input id="sol-nombre" className="campo" type="text" autoComplete="name" maxLength={200} required
          value={datos.nombre_completo} onChange={e => setDatos({ ...datos, nombre_completo: e.target.value })} />

        <label className="etiqueta" htmlFor="sol-cedula">Cédula de ciudadanía (CC)</label>
        <input id="sol-cedula" className="campo" type="text" inputMode="numeric" autoComplete="off" maxLength={12} required
          value={datos.cedula} onChange={e => setDatos({ ...datos, cedula: e.target.value.replace(/\D/g, '') })} />

        <label className="etiqueta" htmlFor="sol-email">Correo electrónico</label>
        <input id="sol-email" className="campo" type="email" autoComplete="email" maxLength={200} placeholder="nombre@correo.com" required
          value={datos.email} onChange={e => setDatos({ ...datos, email: e.target.value })} />

        <label className="etiqueta" htmlFor="sol-telefono">Número de teléfono</label>
        <input id="sol-telefono" className="campo" type="tel" autoComplete="tel" maxLength={20} placeholder="300 123 4567" required
          value={datos.telefono} onChange={e => setDatos({ ...datos, telefono: e.target.value.replace(/[^\d+ ]/g, '') })} />

        {aviso && <div className="revisar" role="alert">{aviso}</div>}

        <button className="boton" type="submit" disabled={enviando}>
          {enviando ? 'Enviando...' : 'Registrarme para recibir información'}
        </button>
      </form>
    </section>
  )
}

export default function ConsultaPage() {
  const [cedula, setCedula] = useState('')
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')
  const [noRegistrada, setNoRegistrada] = useState(null)
  const [cargando, setCargando] = useState(false)

  const consultar = async (e) => {
    e.preventDefault()
    setCargando(true)
    setError('')
    setResultado(null)
    setNoRegistrada(null)

    try {
      const res = await fetch(`/api/consultar?cedula=${cedula}`)
      const data = await res.json()
      if (res.status === 404) {
        // Si no se puede comprobar, se muestra el formulario normalmente
        const solicitud = await fetch(`/api/solicitudes/estado?cedula=${cedula}`).then(r => r.json()).catch(() => ({}))
        setNoRegistrada({ cedula, yaSolicitada: solicitud.en_proceso === true })
      }
      else if (!res.ok) setError(data.error)
      else setResultado(data)
    } catch {
      setError('No pudimos realizar la consulta. Intenta de nuevo.')
    } finally {
      setCargando(false)
    }
  }

  const activo = resultado?.estado === 'Activo'
  const dias = resultado?.dias_restantes ?? null
  const vencida = !activo && dias !== null && dias <= 0
  const vence = leerFecha(resultado?.vigente_hasta)
  const yaRenovo = vence !== null && vence >= RENOVADO_DESDE
  const mostrarRenovacion = activo && !yaRenovo && new Date() < FIN_PROMOCION
  // Inactivos, vencidos y quienes vencen en 30 días o menos
  const porVencer = activo && dias !== null && dias <= 30
  const mostrarPago = resultado && !mostrarRenovacion && (!activo || porVencer)
  const renovacion = mostrarRenovacion || porVencer ? calcularRenovacion(resultado) : null

  return (
    <main className="pg">
      <style dangerouslySetInnerHTML={{ __html: css }} />

      <div className="contenido">
        <section className="tarjeta principal">
          <div className="logo">
            <img src="/logo_black.png" alt="ASEDUIS Bucaramanga, Asociación de Egresados de la UIS" />
          </div>

          <div className="encabezado">
            <h1>Consulta tu afiliación</h1>
            <p>Ingresa tu cédula para ver el estado de tu membresía</p>
          </div>

          <form onSubmit={consultar}>
            <label className="etiqueta" htmlFor="cedula">Número de cédula</label>
            <input
              id="cedula"
              className="campo"
              type="text"
              inputMode="numeric"
              autoComplete="off"
              placeholder="Ej: 1098765432"
              maxLength={12}
              value={cedula}
              onChange={e => setCedula(e.target.value.replace(/\D/g, ''))}
            />
            <button className="boton" type="submit" disabled={cargando || !cedula}>
              {cargando && (
                <svg className="giro" width="16" height="16" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="2.5" aria-hidden="true"><path d="M21 12a9 9 0 11-6.219-8.56" /></svg>
              )}
              {cargando ? 'Consultando...' : 'Consultar estado'}
            </button>
          </form>
        </section>

        <div aria-live="polite">
          {error && <div className="error">{error}</div>}

          {resultado && (
            <section className="tarjeta resultado">
              <div className="resultado-top">
                <div>
                  <h2>{resultado.nombre_completo}</h2>
                  <p className="cedula">C.C. {resultado.cedula}</p>
                </div>
                <span className={`estado ${activo ? 'si' : 'no'}`}>{activo ? 'Activo' : 'Inactivo'}</span>
              </div>

              {resultado.vigente_hasta && (
                <div className="vigencia">
                  <span>{vencida ? 'Venció el' : 'Vigente hasta'}</span>
                  <strong>{resultado.vigente_hasta}</strong>
                </div>
              )}

              {yaRenovo && activo && !porVencer && (
                <div className="nueva">Tu afiliación ya está renovada. No necesitas pagar de nuevo.</div>
              )}

              {mostrarPago && (
                <div className="renovar">
                  <h3>{porVencer ? 'Tu afiliación está por vencer' : vencida ? 'Tu afiliación está vencida' : 'Tu afiliación está inactiva'}</h3>
                  <p className="lema">{porVencer ? 'Renueva tu anualidad y sigue con tus beneficios' : 'Paga tu anualidad para volver a activarla'}</p>
                  {porVencer && (
                    <div className="nueva">Tu vigencia actual va hasta el {renovacion.actual}. Si renuevas, tendrás vigencia hasta el <strong>{renovacion.nueva}</strong></div>
                  )}
                  <p className="texto">Después de pagar, el equipo de ASEDUIS actualizará tu estado manualmente. Puede tardar unos minutos en verse reflejado aquí.</p>
                  <a className="boton" href={URL_ANUALIDAD} target="_blank" rel="noopener noreferrer">Presiona acá para pagar</a>
                </div>
              )}

              {mostrarRenovacion && (
                <div className="renovar">
                  <h3>Renovación anticipada ASEDUIS</h3>
                  <p className="lema">¡Tu afiliación 2027 al precio de 2026!</p>

                  <div className="precios">
                    <div>
                      <small>Tarifa 2027</small>
                      <del>$127.000</del>
                    </div>
                    <div>
                      <small>Renueva por solo</small>
                      <div className="oferta">$116.000</div>
                    </div>
                    <span className="ahorro">¡Ahorra $11.000!</span>
                  </div>

                  <div className="nueva">
                    {renovacion.vigente
                      ? <>Tu vigencia actual va hasta el {renovacion.actual}. Si renuevas, tendrás vigencia hasta el <strong>{renovacion.nueva}</strong></>
                      : <>Si renuevas hoy, tendrás vigencia hasta el <strong>{renovacion.nueva}</strong></>}
                  </div>

                  <p className="texto"><strong>Hasta el 31 de diciembre de 2026.</strong> Renueva anticipadamente y sigue disfrutando de todos los beneficios de ser asociado ASEDUIS.</p>
                  <a className="boton" href={URL_RENOVACION} target="_blank" rel="noopener noreferrer">Presiona acá para renovar</a>
                  <p className="nota">Nota: El pago de la anualidad asegura la vigencia de tus beneficios y convenios comerciales durante otros 12 meses.</p>
                </div>
              )}
            </section>
          )}
        </div>

        {noRegistrada && <SolicitudRenovacion cedulaInicial={noRegistrada.cedula} yaSolicitada={noRegistrada.yaSolicitada} />}
      </div>

      <footer className="pie">
        <div>¿Inconvenientes? <a href="https://wa.me/573242606004" target="_blank" rel="noopener noreferrer">Escríbenos al 324 260 6004</a></div>
        <div>© 2026 ASEDUIS · Diseñado y desarrollado por Alejandro Sierra</div>
      </footer>
    </main>
  )
}