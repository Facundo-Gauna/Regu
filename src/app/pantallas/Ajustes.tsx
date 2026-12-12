import { useEffect, useRef, useState } from 'preact/hooks';
import type { DatosUsuario } from '../../motor/index.ts';
import * as A from '../../datos/acciones.ts';
import { crearBackup, leerBackupTexto, nombreRespaldo, serializarBackup } from '../../datos/backup.ts';
import { claveDrive, copiaMuyGrande, descargarCopia, ErrorDrive, guardarCopia, listarCopias, type RegistroDrive } from '../../datos/drive.ts';
import { botonesDrive, compararCopia, decidirGuardado, elegirCopiaParaCargar, mensajeErrorDrive, textoComparacion, textoPisar, type AccionDrive, type MotivoPisar } from '../../vista/drive.ts';
import { conectarDrive, desconectarDrive, olvidarToken, tokenDrive } from '../drive.tsx';
import { fechaLocal } from '../../datos/hoy.ts';
import { fechaCorta } from '../../vista/formato.ts';
import { nombreParaCompartir, resultadoCompartir, TIPO_PARA_COMPARTIR, type ResultadoCompartir } from '../../vista/compartir.ts';
import { TEMAS } from '../../vista/temas.ts';
import { ETIQUETA_AVISOS, INTERVALO_AVISOS_MS } from '../../vista/avisos.ts';
import { Aviso, Boton, Campo, Icono, Seccion } from '../componentes.tsx';
import { useInstalacion } from '../instalacion.ts';
import { ImportarPaginas } from '../importar.tsx';
import type { Modelo } from '../modelo.ts';
import { catalogoPlanes, registro } from '../registro-planes.ts';
import { cargarReferencia } from '../referencia.ts';
import { avisoCambioDeCarrera } from '../../vista/planes.ts';
import { actualizar, borrarTodo, guardarPrefs, obtenerEstado, pedirProteccion, reemplazarDatos, salirModoEjemplo, useStore } from '../store.ts';

function descargar(nombre: string, texto: string): void {
  const url = URL.createObjectURL(new Blob([texto], { type: 'application/json' }));
  const a = document.createElement('a');
  a.href = url;
  a.download = nombre;
  document.body.append(a);
  a.click();
  a.remove();
  setTimeout(() => URL.revokeObjectURL(url), 2000);
}

// ---------- Avisos con la app cerrada (Periodic Background Sync, solo Chromium con la app instalada) ----------

/** Periodic Background Sync todavía no está en los tipos de TypeScript. */
type RegistroConSync = ServiceWorkerRegistration & {
  periodicSync?: { register(tag: string, opciones: { minInterval: number }): Promise<void>; unregister(tag: string): Promise<void> };
};

/** 'sin-soporte': el navegador no tiene la función (Firefox, Safari) o la app no está instalada. */
type SoporteAvisos = 'comprobando' | 'si' | 'sin-soporte';

const TEXTO_SIN_SOPORTE = 'Funciona solo con Regu instalada en Chrome, Brave o Edge. Los mensajes te siguen apareciendo en Inicio.';

function tieneSyncPeriodico(): boolean {
  return typeof ServiceWorkerRegistration !== 'undefined' && 'periodicSync' in ServiceWorkerRegistration.prototype && typeof Notification !== 'undefined';
}

async function comprobarSoporte(): Promise<SoporteAvisos> {
  if (!tieneSyncPeriodico()) return 'sin-soporte';
  try {
    // Chromium solo da este permiso con la app instalada
    const p = await navigator.permissions.query({ name: 'periodic-background-sync' as PermissionName });
    return p.state === 'granted' ? 'si' : 'sin-soporte';
  } catch {
    return 'sin-soporte';
  }
}

async function registroSw(): Promise<RegistroConSync | null> {
  return ((await navigator.serviceWorker?.getRegistration()) as RegistroConSync | undefined) ?? null;
}

/** Pide permiso y registra el despertar periódico. Devuelve el motivo si no se pudo. */
async function activarAvisos(): Promise<string | null> {
  const permiso = await Notification.requestPermission();
  if (permiso !== 'granted') return 'Sin permiso para mostrar notificaciones. Lo podés dar desde los ajustes del navegador.';
  const registro = await registroSw();
  if (!registro?.periodicSync) return TEXTO_SIN_SOPORTE;
  try {
    await registro.periodicSync.register(ETIQUETA_AVISOS, { minInterval: INTERVALO_AVISOS_MS });
    return null;
  } catch {
    return TEXTO_SIN_SOPORTE;
  }
}

async function desactivarAvisos(): Promise<void> {
  try {
    await (await registroSw())?.periodicSync?.unregister(ETIQUETA_AVISOS);
  } catch {
    /* si no estaba registrado, no hay nada que sacar; el service worker igual mira la preferencia */
  }
}

function Avisos() {
  const s = useStore();
  const [soporte, setSoporte] = useState<SoporteAvisos>(() => (tieneSyncPeriodico() ? 'comprobando' : 'sin-soporte'));
  const [error, setError] = useState('');
  const [ocupado, setOcupado] = useState(false);
  const activos = s.prefs.avisosActivos === true;

  useEffect(() => {
    if (soporte === 'comprobando') void comprobarSoporte().then(setSoporte);
  }, []);

  const cambiar = async (activar: boolean) => {
    setOcupado(true);
    setError('');
    try {
      if (activar) {
        const motivo = await activarAvisos();
        if (motivo) setError(motivo);
        else guardarPrefs({ avisosActivos: true });
      } else {
        guardarPrefs({ avisosActivos: false });
        await desactivarAvisos();
      }
    } catch {
      setError('No se pudieron cambiar los avisos. Probá de nuevo.');
    } finally {
      setOcupado(false);
    }
  };

  const disponible = soporte === 'si';
  return (
    <Seccion titulo="Avisos">
      <label class="casilla">
        <input type="checkbox" checked={disponible && activos} disabled={!disponible || ocupado} onChange={e => void cambiar(e.currentTarget.checked)} />
        <span>Avisarme con la app cerrada</span>
      </label>
      <p class="nota-ayuda avisos__nota">
        {soporte === 'sin-soporte'
          ? TEXTO_SIN_SOPORTE
          : 'Lo mismo que ves arriba en Inicio (inscripciones, fin de cuatri, balance del año), una vez por aviso. Se calcula en tu dispositivo: no sale nada.'}
      </p>
      {error && <Aviso tipo="alerta">{error}</Aviso>}
    </Seccion>
  );
}

export type LecturaBackup = { nombre: string; r: ReturnType<typeof leerBackupTexto> };

/** Resultado de validar un backup (de un archivo o de Drive) y la confirmación antes de reemplazar los datos. */
export function ResultadoImportacion({ resultado, reemplaza, onCerrar, onListo }: { resultado: LecturaBackup; reemplaza: boolean; onCerrar: () => void; onListo?: () => void }) {
  // Si el backup es de otro plan registrado, importarlo cambia la carrera: se avisa con nombres legibles.
  const cambio = resultado.r.ok ? avisoCambioDeCarrera(registro.planes, resultado.r.datos.perfil.planId, obtenerEstado().datos?.perfil.planId) : null;
  const avisosImport = resultado.r.ok ? [...(cambio ? [cambio] : []), ...resultado.r.avisos] : [];
  return (
    <>
      {!resultado.r.ok && (
        <Aviso tipo="error" titulo={`No se pudo importar «${resultado.nombre}»`}>
          <ul class="razones">{resultado.r.errores.slice(0, 8).map(t => <li key={t}>{t}</li>)}</ul>
          {resultado.r.errores.length > 8 && `y ${resultado.r.errores.length - 8} errores más`}
        </Aviso>
      )}
      {resultado.r.ok && (
        <Aviso tipo={avisosImport.length ? 'alerta' : 'ok'} titulo={`«${resultado.nombre}» es válido`}>
          {resultado.r.datos.materias.length} materias con datos, {resultado.r.datos.electivasElegidas.length} electivas elegidas.
          {avisosImport.length > 0 && <ul class="razones">{avisosImport.slice(0, 6).map(t => <li key={t}>{t}</li>)}</ul>}
          <div class="botonera">
            <Boton
              variante="primario"
              chico
              onClick={() => {
                if (resultado.r.ok) reemplazarDatos(resultado.r.datos);
                onCerrar();
                onListo?.();
              }}
            >
              {reemplaza ? 'Reemplazar mis datos' : 'Importar'}
            </Boton>
            <Boton chico variante="texto" onClick={onCerrar}>Cancelar</Boton>
          </div>
        </Aviso>
      )}
    </>
  );
}

/** Importación de un backup: valida, muestra el resultado y pide confirmación antes de reemplazar los datos. */
export function ImportarBackup({ onListo, reemplaza = true }: { onListo?: () => void; reemplaza?: boolean }) {
  const [resultado, setResultado] = useState<LecturaBackup | null>(null);
  const plan = catalogoPlanes;

  const elegir = async (e: Event) => {
    // currentTarget vale null después de un await: se guarda antes.
    const entrada = e.currentTarget as HTMLInputElement;
    const archivo = entrada.files?.[0];
    if (!archivo) return;
    setResultado({ nombre: archivo.name, r: leerBackupTexto(await archivo.text(), plan) });
    entrada.value = ''; // permite volver a elegir el mismo archivo
  };

  return (
    <div class="importar">
      <label class="boton boton--secundario">
        <Icono nombre="subir" /> Elegir archivo de backup
        <input type="file" accept="application/json,.json,text/plain,.txt" class="oculto" onChange={elegir} />
      </label>
      {resultado && <ResultadoImportacion resultado={resultado} reemplaza={reemplaza} onCerrar={() => setResultado(null)} onListo={onListo} />}
    </div>
  );
}

// ---------- Copia opcional en Google Drive ----------

const ETIQUETA_DRIVE: Record<AccionDrive, string> = {
  conectar: 'Conectar Google Drive',
  guardar: 'Guardar en Drive',
  cargar: 'Cargar desde Drive',
  desconectar: 'Desconectar',
};

export function useEnLinea(): boolean {
  const [enLinea, setEnLinea] = useState(() => navigator.onLine !== false);
  useEffect(() => {
    const cambiar = () => setEnLinea(navigator.onLine !== false);
    window.addEventListener('online', cambiar);
    window.addEventListener('offline', cambiar);
    return () => {
      window.removeEventListener('online', cambiar);
      window.removeEventListener('offline', cambiar);
    };
  }, []);
  return enLinea;
}

/** Guardar y cargar el backup en Drive solo cuando la persona toca un botón. Cargar pasa por la misma validación y confirmación que un archivo. */
function CopiaDrive({ datos }: { datos: DatosUsuario }) {
  const s = useStore();
  const enLinea = useEnLinea();
  const [conectado, setConectado] = useState(() => tokenDrive() !== null);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'ok' | 'info' | 'alerta'; texto: string } | null>(null);
  const [pisar, setPisar] = useState<{ id: string; motivo: MotivoPisar } | null>(null);
  const [cargado, setCargado] = useState<(LecturaBackup & { comparacion: string; registro: RegistroDrive }) | null>(null);
  // Sube con cada acción y con «Desconectar»: lo que contesta tarde una operación vieja no toca la pantalla
  const vuelta = useRef(0);
  const plan = catalogoPlanes;
  const { acciones, aviso } = botonesDrive({ conectado, ocupado, enLinea });

  const fallar = (e: unknown) => {
    const { mensaje: texto, reconectar } = mensajeErrorDrive(e instanceof ErrorDrive ? e.tipo : 'desconocido');
    if (reconectar) {
      olvidarToken(); // y lo revoca si todavía sirve
      setConectado(false);
    }
    setMensaje({ tipo: 'alerta', texto });
  };

  /** Corre una operación con el token vigente; si se venció, pide reconectar en vez de fallar callado. */
  const conToken = async (op: (token: string, vigente: () => boolean) => Promise<void>) => {
    const n = ++vuelta.current;
    const vigente = () => vuelta.current === n;
    setOcupado(true);
    setMensaje(null);
    try {
      const token = tokenDrive();
      if (!token) throw new ErrorDrive('token-vencido');
      await op(token, vigente);
    } catch (e) {
      if (vigente()) fallar(e);
    } finally {
      if (vigente()) setOcupado(false);
    }
  };

  const subir = async (token: string, vigente: () => boolean, id?: string) => {
    const ahora = new Date();
    const nombre = nombreRespaldo(datos, ahora);
    const copia = await guardarCopia(fetch.bind(window), token, { clave: claveDrive(datos), nombre, contenido: serializarBackup(crearBackup(datos, ahora)), ...(id ? { id } : {}) });
    // La fecha que devolvió Drive (no la del dispositivo) es la que se compara la próxima vez
    guardarPrefs({ ultimoBackup: ahora.toISOString(), copiaDrive: { id: copia.id, modificado: copia.modificado } });
    if (vigente()) setMensaje({ tipo: 'ok', texto: `Se guardó «${nombre}» en tu Drive.` });
  };

  const hacer = (accion: AccionDrive) => {
    setPisar(null);
    setCargado(null);
    if (accion === 'conectar') {
      const n = ++vuelta.current;
      setOcupado(true);
      setMensaje(null);
      void conectarDrive()
        .then(() => {
          if (vuelta.current !== n) return;
          setConectado(true);
          setMensaje({ tipo: 'ok', texto: 'Drive conectado hasta que cierres la app. Ahora podés guardar o cargar tu copia.' });
        })
        .catch(e => { if (vuelta.current === n) fallar(e); })
        .finally(() => { if (vuelta.current === n) setOcupado(false); });
    } else if (accion === 'desconectar') {
      // Anda aunque haya algo en curso: corta la espera y libera los botones ya
      const n = ++vuelta.current;
      setConectado(false);
      setOcupado(false);
      setMensaje(null);
      void desconectarDrive().then(ok => {
        if (vuelta.current !== n) return;
        setMensaje(ok
          ? { tipo: 'ok', texto: 'Drive desconectado. Regu ya no tiene acceso a tu Drive.' }
          : { tipo: 'alerta', texto: 'Se desconectó en este dispositivo, pero Google no confirmó que se quitó el acceso. Podés quitarlo desde tu cuenta de Google (Seguridad → Conexiones con apps de terceros).' });
      });
    } else if (accion === 'guardar') {
      void conToken(async (token, vigente) => {
        const [copia] = await listarCopias(fetch.bind(window), token, claveDrive(datos));
        const d = decidirGuardado(copia ?? null, s.prefs.copiaDrive);
        if (d.accion === 'confirmar') {
          if (vigente()) setPisar({ id: d.id, motivo: d.motivo });
        } else await subir(token, vigente, d.accion === 'actualizar' ? d.id : undefined);
      });
    } else {
      void conToken(async (token, vigente) => {
        const copia = elegirCopiaParaCargar(await listarCopias(fetch.bind(window), token), claveDrive(datos));
        if (!copia) {
          if (vigente()) setMensaje({ tipo: 'info', texto: 'Todavía no hay ninguna copia de Regu en tu Drive. Guardá una con «Guardar en Drive».' });
          return;
        }
        if (copiaMuyGrande(copia)) throw new ErrorDrive('muy-grande');
        const texto = await descargarCopia(fetch.bind(window), token, copia.id);
        const registro = s.prefs.copiaDrive;
        if (vigente()) setCargado({
          nombre: copia.nombre,
          r: leerBackupTexto(texto, plan),
          comparacion: textoComparacion(compararCopia(copia, registro), copia.modificado, registro),
          registro: { id: copia.id, modificado: copia.modificado },
        });
      });
    }
  };

  return (
    <div class="drive">
      <h3 class="drive__titulo">Copia en Google Drive</h3>
      <p class="nota-ayuda">
        Opcional. Es solo una copia que vos guardás o cargás con estos botones: la app no sube nada sola y tus datos siguen en este dispositivo.
        Usar Drive significa iniciar sesión con tu cuenta de Google (Regu no tiene cuentas propias), y Regu solo ve los archivos que crea ella, no el resto de tu Drive.
        {' '}<a href="/privacidad" target="_blank" rel="noopener">Política de privacidad</a>.
      </p>
      <div class="botonera botonera--apilada">
        {acciones.map(a => (
          <Boton key={a.accion} variante={a.accion === 'desconectar' ? 'texto' : 'secundario'} disabled={!a.habilitada} onClick={() => hacer(a.accion)}>{ETIQUETA_DRIVE[a.accion]}</Boton>
        ))}
      </div>
      {aviso && <Aviso tipo="alerta">{aviso}</Aviso>}
      {ocupado && <p class="nota-ayuda" role="status">Hablando con Google Drive…</p>}
      {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
      {pisar && (
        <Aviso tipo="alerta" titulo="¿Reemplazar la copia de Drive?">
          {textoPisar(pisar.motivo)}
          <div class="botonera">
            <Boton variante="primario" chico onClick={() => { const id = pisar.id; setPisar(null); void conToken((token, vigente) => subir(token, vigente, id)); }}>Reemplazar en Drive</Boton>
            <Boton chico variante="texto" onClick={() => setPisar(null)}>Cancelar</Boton>
          </div>
        </Aviso>
      )}
      {cargado && (
        <div class="importar">
          {cargado.r.ok && <Aviso tipo="info">{cargado.comparacion}</Aviso>}
          <ResultadoImportacion resultado={cargado} reemplaza onCerrar={() => setCargado(null)} onListo={() => guardarPrefs({ copiaDrive: cargado.registro })} />
        </div>
      )}
    </div>
  );
}

export function Ajustes({ m }: { m: Modelo }) {
  const s = useStore();
  const [confirmarBorrado, setConfirmarBorrado] = useState(false);
  const instalacion = useInstalacion();
  const [exportado, setExportado] = useState('');
  const [compartido, setCompartido] = useState<ResultadoCompartir | null>(null);
  const ejemplo = s.modo === 'ejemplo';


  const exportar = () => {
    const ahora = new Date();
    const nombre = nombreRespaldo(m.datos, ahora);
    descargar(nombre, serializarBackup(crearBackup(m.datos, ahora)));
    guardarPrefs({ ultimoBackup: ahora.toISOString() });
    setExportado(nombre);
  };

  const compartir = async () => {
    const ahora = new Date();
    const archivo = new File([serializarBackup(crearBackup(m.datos, ahora))], nombreParaCompartir(nombreRespaldo(m.datos, ahora)), { type: TIPO_PARA_COMPARTIR });
    setCompartido(null);
    try {
      await navigator.share({ files: [archivo], title: 'Respaldo de Regu', text: 'Mis datos de Regu. Para recuperarlos, cargá este archivo desde la bienvenida.' });
      guardarPrefs({ ultimoBackup: ahora.toISOString() });
      setCompartido(resultadoCompartir(null));
    } catch (e) {
      // Cancelar no es un error; cualquier otra falla se le dice a la persona en vez de callarla
      setCompartido(resultadoCompartir(e as { name?: string }));
    }
  };
  const puedeCompartir = typeof navigator.canShare === 'function' && navigator.canShare({ files: [new File([''], 'x.txt', { type: TIPO_PARA_COMPARTIR })] });

  const ref = cargarReferencia(m.datos.perfil.planId);
  const avisosOferta = ref.ok ? ref.avisosOferta : [];
  const avisosReferencia = [...(ref.ok ? ref.avisos : []), ...registro.excluidos.flatMap(x => x.errores.map(e => `Plan desactivado: ${e}`))];

  return (
    <div class="pagina">
      <h1 class="pagina__titulo">Ajustes</h1>

      <Seccion titulo="Tu carrera">
        <div class="tarjeta">
          <strong>{m.plan.carrera.nombre}</strong>
          <span class="fila__detalle">Plan {m.plan.anioPlan} · {m.plan.institucion.facultad}</span>
        </div>
        <Campo etiqueta="Año de ingreso" ayuda="El ciclo de ingreso no cuenta para la condición de estudiante regular">
          <input type="number" inputMode="numeric" value={m.datos.perfil.anioIngreso} min={1990} max={2200} onChange={e => { const n = Number(e.currentTarget.value); if (Number.isInteger(n) && n >= 1990 && n <= 2200) actualizar(d => A.fijarAnioIngreso(d, n)); }} />
        </Campo>
      </Seccion>

      <Seccion titulo="Apariencia">
        <fieldset class="temas">
          <legend class="campo__etiqueta">Tema</legend>
          {TEMAS.map(x => {
            const activo = (s.prefs.tema ?? 'auto') === x.clave;
            return (
              <label key={x.clave} class={`segmentado__opcion${activo ? ' segmentado__opcion--activa' : ''}`}>
                <input type="radio" name="tema" value={x.clave} checked={activo} onChange={() => guardarPrefs({ tema: x.clave })} />
                <span class="temas__muestra" aria-hidden="true">{x.muestra.map((c, i) => <span key={i} style={{ background: c }} />)}</span>
                <span>{x.nombre}</span>
              </label>
            );
          })}
        </fieldset>
      </Seccion>

      <Seccion titulo="Fecha de hoy">
        <p class="seccion__texto">Simulá otro día para ver, por ejemplo, qué vas a poder rendir en diciembre.</p>
        <Campo etiqueta="Simular fecha" ayuda={s.prefs.fechaSimulada ? `Hoy real: ${fechaCorta(s.hoyReal)}` : 'Usando la fecha real'}>
          <input type="date" value={s.prefs.fechaSimulada ?? ''} onInput={e => guardarPrefs({ fechaSimulada: e.currentTarget.value || null })} />
        </Campo>
        {s.prefs.fechaSimulada && <Boton chico onClick={() => guardarPrefs({ fechaSimulada: null })}>Volver a la fecha real</Boton>}
      </Seccion>

      {/* El modo ejemplo nunca avisa: los avisos son de tus datos guardados */}
      {!ejemplo && <Avisos />}

      {!ejemplo && (
        <Seccion titulo="Tus datos">
          {!s.persistente && (
            <Aviso tipo="alerta" titulo="Este navegador no guarda datos">
              Todo se pierde al cerrar la app. Descargá un backup seguido, o abrí Regu en una ventana normal.
            </Aviso>
          )}
          <p class="seccion__texto">
            Todo queda en este dispositivo; solo sale lo que vos mandás desde «Contanos» o guardás en tu Drive. {s.prefs.ultimoBackup ? `Último backup: ${fechaCorta(fechaLocal(new Date(s.prefs.ultimoBackup)))}.` : 'Todavía no hiciste un backup.'}
          </p>
          <div class="botonera botonera--apilada">
            {puedeCompartir && <Boton variante="primario" onClick={() => void compartir()}>Compartir el backup</Boton>}
            <Boton variante={puedeCompartir ? 'secundario' : 'primario'} onClick={exportar}><Icono nombre="descargar" /> Descargar backup</Boton>
          </div>
          <p class="nota-ayuda">
            {puedeCompartir
              ? 'Mandalo por WhatsApp o mail, o guardalo en Drive desde ahí. Si cambiás de celu, cargás ese archivo desde la bienvenida.'
              : 'Subí el archivo a tu Drive o mandátelo por mail. Si cambiás de compu o de celu, lo cargás desde la bienvenida.'}
          </p>
          {compartido?.estado === 'error' && <Aviso tipo="alerta">{compartido.mensaje}</Aviso>}
          {exportado && <Aviso tipo="ok">Se descargó {exportado}. Guardalo en un lugar seguro (Drive, mail, otra carpeta).</Aviso>}
          <ImportarBackup />
          <ImportarPaginas datos={m.datos} plan={m.plan} hoy={m.hoy} />
          <CopiaDrive datos={m.datos} />
          <Campo etiqueta="Recordarme el backup cada (días)">
            <input type="number" inputMode="numeric" min={1} max={365} value={s.prefs.recordatorioBackupDias ?? 14} onChange={e => { const n = Number(e.currentTarget.value); if (Number.isInteger(n) && n >= 1) guardarPrefs({ recordatorioBackupDias: n }); }} />
          </Campo>
          {s.persistente && (
            <p class="fila__detalle">
              Almacenamiento protegido: {s.almacenamientoProtegido === null ? 'sin consultar' : s.almacenamientoProtegido ? 'sí (el navegador no lo borra si falta espacio)' : 'no (el navegador podría borrarlo si falta espacio)'}{' '}
              {s.almacenamientoProtegido !== true && <button type="button" class="enlace-boton" onClick={() => void pedirProteccion()}>Pedir protección</button>}
            </p>
          )}
          <div class="zona-peligro">
            {!confirmarBorrado ? (
              <Boton variante="peligro" chico onClick={() => setConfirmarBorrado(true)}><Icono nombre="borrar" tam={16} /> Borrar todos mis datos</Boton>
            ) : (
              <Aviso tipo="error" titulo="¿Borrar todo?" accion={<div class="botonera"><Boton chico variante="peligro" onClick={() => { void borrarTodo(); setConfirmarBorrado(false); }}>Sí, borrar</Boton><Boton chico onClick={() => setConfirmarBorrado(false)}>Cancelar</Boton></div>}>
                Se borran tus cursadas, finales y elecciones de este dispositivo. Esto no se puede deshacer salvo que tengas un backup.
              </Aviso>
            )}
          </div>
        </Seccion>
      )}

      {instalacion && (
        <Seccion titulo="Instalar Regu">
          {instalacion.guia.tipo === 'boton'
            ? <Boton variante="primario" onClick={instalacion.instalar}><Icono nombre="instalar" /> Instalar en este dispositivo</Boton>
            : <p class="seccion__texto">{instalacion.guia.pasos} Se abre como una app, sin conexión.</p>}
        </Seccion>
      )}

      <Seccion titulo="Datos de referencia">
        <div class="tarjeta">
          <span class="fila__detalle">Plan: versión {m.plan.versionDatos} · Calendario: versión {m.calendario.versionDatos}</span>
          <span class="fila__detalle">Transcriptos a mano de documentos de la facultad. Si ves un error, avisá o corregilo en la materia.</span>
          {avisosReferencia.length > 0 && (
            <details>
              <summary>Ver las {avisosReferencia.length} notas de la transcripción</summary>
              <ul class="razones razones--chico">{avisosReferencia.map(a => <li key={a}>{a}</li>)}</ul>
            </details>
          )}
          {avisosOferta.length > 0 && (
            <details>
              <summary>Ver las {avisosOferta.length} notas de la oferta de otras carreras</summary>
              <ul class="razones razones--chico">{avisosOferta.map(a => <li key={a}>{a}</li>)}</ul>
            </details>
          )}
        </div>
      </Seccion>

      <Seccion titulo="Acerca de Regu">
        <p class="seccion__texto">
          Regu es un proyecto independiente, hecho por un estudiante. <strong>No es una aplicación oficial de la UTN</strong> ni está afiliada a la Facultad Regional Villa María. Los cálculos siguen la Ordenanza 1549 y las planificaciones de cátedra, pero la fuente de verdad siempre es autogestión.
        </p>
      </Seccion>
    </div>
  );
}

export type { DatosUsuario };
