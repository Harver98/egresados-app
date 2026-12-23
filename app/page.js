'use client'
import { useState } from 'react'

const URL_RENOVACION = 'https://www.aseduis.com/store/product/anualidad-especial/'
const FIN_PROMOCION = new Date('2027-01-01T00:00:00-05:00')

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
  .renovar { margin-top: 20px; padding: 18px; background: #fffaf0; border: 1px solid #f5dfae; border-radius: 12px; }
  .renovar h3 { margin: 0; font-size: 15px; font-weight: 700; color: #713f12; }
  .renovar p { margin: 6px 0 14px; font-size: 14px; line-height: 1.5; color: #713f12; }
  .pie { margin-top: 32px; text-align: center; font-size: 13px; line-height: 1.6; color: #6b6b74; }
  .pie a { color: #3f3f46; font-weight: 600; text-decoration: none; }
  .pie a:hover { color: #be1522; text-decoration: underline; }
  .giro { animation: giro 1s linear infinite; }
  @keyframes giro { to { transform: rotate(360deg); } }
  @media (max-width: 480px) { .pg { padding-top: 20px; } .principal { padding: 24px 20px; } .resultado { padding: 20px; } }
  @media (prefers-reduced-motion: reduce) { .giro { animation-duration: 3s; } }
`

export default function ConsultaPage() {
  const [cedula, setCedula] = useState('')
  const [resultado, setResultado] = useState(null)
  const [error, setError] = useState('')
  const [cargando, setCargando] = useState(false)

  const consultar = async (e) => {
    e.preventDefault()
    setCargando(true)
    setError('')
    setResultado(null)

    try {
      const res = await fetch(`/api/consultar?cedula=${cedula}`)
      const data = await res.json()
      if (!res.ok) setError(data.error)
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
  const porVencer = activo && dias !== null && dias <= 30
  const mostrarRenovacion = resultado && (!activo || porVencer) && new Date() < FIN_PROMOCION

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

              {mostrarRenovacion && (
                <div className="renovar">
                  <h3>Renueva a un precio especial</h3>
                  <p>Renueva tu membresía con ASEDUIS antes del <strong>31 de diciembre</strong>. ¡Aprovecha antes de que cambie el precio!</p>
                  <a className="boton" href={URL_RENOVACION} target="_blank" rel="noopener noreferrer">Presiona acá</a>
                </div>
              )}
            </section>
          )}
        </div>
      </div>

      <footer className="pie">
        <div>¿Inconvenientes? <a href="https://wa.me/573242606004" target="_blank" rel="noopener noreferrer">Escríbenos al 324 260 6004</a></div>
        <div>© 2026 ASEDUIS · Diseñado y desarrollado por Alejandro Sierra</div>
      </footer>
    </main>
  )
}