import { useRef, useState } from 'preact/hooks';
import { leerBackupTexto } from '../../datos/backup.ts';
import { copiaMuyGrande, descargarCopia, ErrorDrive, listarCopias, type CopiaDrive } from '../../datos/drive.ts';
import { botonesDrive, mensajeErrorDrive, MENSAJE_SIN_COPIAS, opcionesParaCargar, type OpcionCarga } from '../../vista/drive.ts';
import { conectarDrive, desconectarDrive, olvidarToken, tokenDrive } from '../drive.tsx';
import { guardarPrefs } from '../store.ts';
import '../estilos-drive.css';
import { Aviso, Boton, Campo, Icono, Logo } from '../componentes.tsx';
import { Selector } from '../selector.tsx';
import { PLAN_POR_DEFECTO, catalogoPlanes, registro } from '../registro-planes.ts';
import { enlaces } from '../../vista/rutas.ts';
import { argumentosPerfil, nombreDePlan, planDeBienvenida } from '../../vista/planes.ts';
import { crearPerfil, entrarModoEjemplo } from '../store.ts';
import { ImportarBackup, ResultadoImportacion, useEnLinea, type LecturaBackup } from './Ajustes.tsx';

/**
 * «Cargar desde Drive» para quien todavía no tiene perfil. Google se carga y se pide el acceso recién al tocar el botón.
 * La copia elegida pasa por la misma validación y confirmación que un archivo (ResultadoImportacion).
 */
const nombrePlan = (id: string): string | undefined => nombreDePlan(registro.planes, id);

function CargarDesdeDrive() {
  const enLinea = useEnLinea();
  const [abierto, setAbierto] = useState(false);
  const [ocupado, setOcupado] = useState(false);
  const [mensaje, setMensaje] = useState<{ tipo: 'info' | 'alerta'; texto: string } | null>(null);
  const [lista, setLista] = useState<{ copias: CopiaDrive[]; opciones: OpcionCarga[] } | null>(null);
  const [cargado, setCargado] = useState<(LecturaBackup & { registro: { id: string; modificado: string } }) | null>(null);
  const [reintento, setReintento] = useState<(() => void) | null>(null);
  const vuelta = useRef(0);
  const plan = catalogoPlanes;
  const { aviso } = botonesDrive({ conectado: false, ocupado, enLinea });

  const fallar = (e: unknown, repetir: () => void) => {
    const { mensaje: texto, reconectar } = mensajeErrorDrive(e instanceof ErrorDrive ? e.tipo : 'desconocido', 'Cargar desde Drive', false);
    if (reconectar) olvidarToken();
    setMensaje({ tipo: 'alerta', texto });
    // Con el acceso todavía en memoria se repite el paso que falló, sin pedir otro permiso a Google; si no, se reconecta
    setReintento(() => (tokenDrive() ? repetir : buscar));
  };

  /** Corre un paso con una «vuelta» propia: si se cancela o se desconecta, lo que contesta tarde no toca la pantalla. */
  const correr = (paso: (vigente: () => boolean) => Promise<void>, repetir: () => void) => {
    const n = ++vuelta.current;
    const vigente = () => vuelta.current === n;
    setOcupado(true);
    setMensaje(null);
    setReintento(null);
    void paso(vigente)
      .catch(e => { if (vigente()) fallar(e, repetir); })
      .finally(() => { if (vigente()) setOcupado(false); });
  };

  const buscar = () => {
    setAbierto(true);
    setLista(null);
    setCargado(null);
    correr(async vigente => {
      if (!tokenDrive()) await conectarDrive();
      if (!vigente()) return;
      const token = tokenDrive();
      if (!token) throw new ErrorDrive('token-vencido');
      const copias = await listarCopias(fetch.bind(window), token);
      if (!vigente()) return;
      if (copias.length === 0) setMensaje({ tipo: 'info', texto: MENSAJE_SIN_COPIAS });
      else setLista({ copias, opciones: opcionesParaCargar(copias, nombrePlan) });
    }, buscar);
  };

  const elegir = (id: string) => {
    const copia = lista?.copias.find(c => c.id === id);
    if (!copia) return;
    correr(async vigente => {
      const token = tokenDrive();
      if (!token) throw new ErrorDrive('token-vencido');
      if (copiaMuyGrande(copia)) throw new ErrorDrive('muy-grande');
      const texto = await descargarCopia(fetch.bind(window), token, copia.id);
      if (vigente()) setCargado({ nombre: copia.nombre, r: leerBackupTexto(texto, plan), registro: { id: copia.id, modificado: copia.modificado } });
    }, () => elegir(id));
  };

  const cerrar = () => {
    // Anda siempre, incluso con algo en curso: corta la espera, revoca el acceso y borra el token de la memoria
    vuelta.current++;
    setAbierto(false);
    setOcupado(false);
    setLista(null);
    setCargado(null);
    setMensaje(null);
    setReintento(null);
    void desconectarDrive();
  };

  return (
    <div class="drive-inicio">
      {!abierto && <Boton variante="secundario" disabled={!enLinea} onClick={buscar}>Cargar desde Drive</Boton>}
      {!abierto && aviso && <Aviso tipo="alerta">{aviso}</Aviso>}
      {abierto && (
        <>
          {ocupado && <p class="nota-ayuda" role="status">Hablando con Google Drive…</p>}
          {mensaje && <Aviso tipo={mensaje.tipo}>{mensaje.texto}</Aviso>}
          {reintento && !ocupado && <Boton variante="secundario" chico disabled={!enLinea} onClick={reintento}>Reintentar</Boton>}
          {lista && !cargado && (
            <>
              <p class="nota-ayuda">Elegí la copia que querés cargar (la más nueva primero):</p>
              <ul class="drive-inicio__lista">
                {lista.opciones.map(o => (
                  <li key={o.id}>
                    <Boton variante="secundario" disabled={!o.cargable || ocupado} onClick={() => elegir(o.id)}>
                      {o.titulo} · {o.fecha}
                    </Boton>
                    {o.aviso && <p class="nota-ayuda">{o.aviso}</p>}
                  </li>
                ))}
              </ul>
            </>
          )}
          {cargado && (
            <ResultadoImportacion
              resultado={cargado}
              reemplaza={false}
              onCerrar={() => setCargado(null)}
              onListo={() => { guardarPrefs({ copiaDrive: cargado.registro }); }}
            />
          )}
          <Boton variante="texto" chico onClick={cerrar}>{ocupado ? 'Cancelar' : 'Cerrar y desconectar'}</Boton>
        </>
      )}
    </div>
  );
}

export function Bienvenida({ compartido = null }: { /** Un enlace que espera a que haya perfil. */ compartido?: string | null }) {
  const [anio, setAnio] = useState(String(new Date().getFullYear()));
  const [error, setError] = useState('');
  const [planId, setPlanId] = useState(PLAN_POR_DEFECTO);
  const calendario = registro.calendario;
  const elegido = planDeBienvenida(registro.planes, planId, PLAN_POR_DEFECTO);
  if (!calendario || !elegido) return null;
  const plan = elegido.plan;

  const empezar = (e: Event) => {
    e.preventDefault();
    const n = Number(anio);
    if (!Number.isInteger(n) || n < 1990 || n > 2200) return setError('Indicá un año válido (por ejemplo, 2026)');
    const args = argumentosPerfil(registro.planes, planId, PLAN_POR_DEFECTO, calendario.id, n);
    if (!args) return;
    crearPerfil(...args);
    location.hash = compartido ? enlaces.usar(compartido) : '#/plan';
  };

  return (
    <main class="bienvenida">
      <div class="bienvenida__marca">
        <Logo alto={44} />
        <p class="bienvenida__lema">Tu cursada en la UTN FRVM, en un solo lugar.</p>
      </div>

      <ul class="bienvenida__puntos">
        <li><Icono nombre="candado-abierto" /> Qué podés cursar y qué podés rendir, según el plan y la Ordenanza 1549</li>
        <li><Icono nombre="calendario" /> Turnos de final, inscripciones y cierres con las 48 h hábiles</li>
        <li><Icono nombre="descargar" /> Tus datos quedan en tu celular: sin cuentas de Regu y sin conexión</li>
      </ul>

      {compartido && <Aviso tipo="info" titulo="Te pasaron cómo se califica una materia">Se abre cuando termines de empezar.</Aviso>}

      <form class="tarjeta formulario" onSubmit={empezar}>
        {registro.planes.length > 1 ? (
          <Campo etiqueta="Carrera y plan">
            <Selector valor={elegido.id} onCambio={setPlanId} opciones={registro.planes.map(p => ({ valor: p.id, etiqueta: `${p.plan.carrera.nombre} · Plan ${p.plan.anioPlan}` }))} />
          </Campo>
        ) : (
          <div>
            <strong>{plan.carrera.nombre}</strong>
            <span class="fila__detalle"> · Plan {plan.anioPlan}</span>
          </div>
        )}
        <Campo etiqueta="¿En qué año ingresaste?" ayuda="El año de ingreso no cuenta para mantener la condición de estudiante regular">
          <input type="number" inputMode="numeric" value={anio} min={1990} max={2200} onInput={e => setAnio(e.currentTarget.value)} required />
        </Campo>
        {error && <Aviso tipo="error">{error}</Aviso>}
        <Boton type="submit" variante="primario">Empezar</Boton>
      </form>

      <div class="bienvenida__otras">
        <Boton variante="secundario" onClick={entrarModoEjemplo}>Probar con datos de ejemplo</Boton>
        <ImportarBackup reemplaza={false} />
        <CargarDesdeDrive />
      </div>

      <p class="bienvenida__legal">
        Proyecto independiente. <strong>No es una aplicación oficial de la UTN</strong> ni de la Facultad Regional Villa María.
      </p>
    </main>
  );
}
