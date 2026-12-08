// «Importar de autogestión o del campus»: la persona sube el .html o pega el texto, ve qué se entendió materia por materia
// y recién al confirmar se guarda, pasando por la misma validación que un backup. Nada sale del dispositivo.

import { useState } from 'preact/hooks';
import type { Cursada, DatosUsuario, Plan } from '../motor/tipos.ts';
import { fechaLista, nombreCuatrimestre } from '../vista/formato.ts';
import { formatearNota } from '../vista/seguimiento.ts';
import {
  aplicarImportacion, cuatrimestreDelPlan, decisionInicial, leerPagina, revisarMateria, validarImportacion, AVISO_FINALES,
  type Decision, type Eleccion, type Lectura, type MateriaImportada, type Revision,
} from '../vista/importar/propuesta.ts';
import { Aviso, Boton, Hoja, Icono } from './componentes.tsx';
import { idNuevo } from './formulario-evaluacion.tsx';
import { reemplazarDatos } from './store.ts';
import './estilos-importar.css';

const TITULO_PAGINA: Record<string, string> = {
  campus: 'Notas del campus',
  examenes: 'Exámenes de autogestión',
  cursando: 'Materias cursando de autogestión',
};

type Paso =
  | { paso: 'elegir'; modo: 'archivo' | 'texto' }
  | { paso: 'revisar'; lectura: Lectura; decisiones: Record<string, Decision> }
  | { paso: 'listo'; texto: string };

const TAMANIO_MAXIMO = 5 * 1024 * 1024;

export function ImportarPaginas({ datos, plan, hoy }: { datos: DatosUsuario; plan: Plan; hoy: string }) {
  const [abierta, setAbierta] = useState(false);
  const [paso, setPaso] = useState<Paso>({ paso: 'elegir', modo: 'archivo' });
  const [texto, setTexto] = useState('');
  const [error, setError] = useState('');
  const cerrar = () => { setAbierta(false); setPaso({ paso: 'elegir', modo: 'archivo' }); setTexto(''); setError(''); };
  const ciclo = Number(hoy.slice(0, 4));

  const leer = (contenido: string) => {
    setError('');
    const lectura = leerPagina(contenido, plan, ciclo);
    const decisiones = Object.fromEntries(lectura.materias.map(m => [m.clave, decisionInicial(m, plan)]));
    setPaso({ paso: 'revisar', lectura, decisiones });
  };

  const elegirArchivo = async (e: Event) => {
    const entrada = e.currentTarget as HTMLInputElement;
    const archivo = entrada.files?.[0];
    entrada.value = '';
    if (!archivo) return;
    if (archivo.size > TAMANIO_MAXIMO) { setError('El archivo es muy grande para ser una página del campus o de autogestión.'); return; }
    leer(await archivo.text());
  };

  return (
    <div class="importar">
      <Boton variante="secundario" onClick={() => setAbierta(true)}><Icono nombre="subir" /> Importar de autogestión o del campus</Boton>
      <Hoja abierta={abierta} titulo="Importar de autogestión o del campus" onCerrar={cerrar}>
        {paso.paso === 'elegir' && (
          <>
            <p class="seccion__texto">
              Del campus: «Calificaciones → Usuario» de una materia, guardada como .html o su código. De autogestión: el texto de «Exámenes» o de «Materias cursando».
              Todo se lee en este dispositivo; no se manda nada a ningún lado.
            </p>
            <div class="botonera" role="group" aria-label="Cómo lo traés">
              <Boton chico variante={paso.modo === 'archivo' ? 'primario' : 'secundario'} aria-pressed={paso.modo === 'archivo'} onClick={() => setPaso({ paso: 'elegir', modo: 'archivo' })}>Subir .html</Boton>
              <Boton chico variante={paso.modo === 'texto' ? 'primario' : 'secundario'} aria-pressed={paso.modo === 'texto'} onClick={() => setPaso({ paso: 'elegir', modo: 'texto' })}>Pegar texto</Boton>
            </div>
            {paso.modo === 'archivo' ? (
              <label class="boton boton--secundario">
                <Icono nombre="subir" /> Elegir la página guardada
                <input type="file" accept=".html,.htm,text/html,text/plain,.txt" class="oculto" onChange={elegirArchivo} />
              </label>
            ) : (
              <>
                <label class="campo">
                  <span class="campo__etiqueta">Texto o código de la página</span>
                  <textarea class="importar-paginas__texto" rows={8} value={texto} onInput={e => setTexto(e.currentTarget.value)} placeholder="Seleccioná todo en la página, copiá y pegá acá" />
                </label>
                <Boton variante="primario" disabled={!texto.trim()} onClick={() => leer(texto)}>Leer</Boton>
              </>
            )}
            {error && <Aviso tipo="error">{error}</Aviso>}
          </>
        )}
        {paso.paso === 'revisar' && (
          <Revisar
            lectura={paso.lectura}
            decisiones={paso.decisiones}
            datos={datos}
            plan={plan}
            hoy={hoy}
            onCambiar={decisiones => setPaso({ ...paso, decisiones })}
            onVolver={() => setPaso({ paso: 'elegir', modo: 'texto' })}
            onCancelar={cerrar}
            onListo={t => setPaso({ paso: 'listo', texto: t })}
          />
        )}
        {paso.paso === 'listo' && (
          <>
            <Aviso tipo="ok" titulo="Listo">{paso.texto}</Aviso>
            <Boton variante="primario" onClick={cerrar}>Cerrar</Boton>
          </>
        )}
      </Hoja>
    </div>
  );
}

function Revisar({ lectura, decisiones, datos, plan, hoy, onCambiar, onVolver, onCancelar, onListo }: {
  lectura: Lectura; decisiones: Record<string, Decision>; datos: DatosUsuario; plan: Plan; hoy: string;
  onCambiar: (d: Record<string, Decision>) => void; onVolver: () => void; onCancelar: () => void; onListo: (texto: string) => void;
}) {
  const [errores, setErrores] = useState<string[]>([]);
  if (lectura.mensaje) {
    return (
      <>
        <Aviso tipo="alerta" titulo="No hay nada para importar">{lectura.mensaje}</Aviso>
        <Boton variante="secundario" onClick={onVolver}>Probar con otra página</Boton>
      </>
    );
  }
  const cambiar = (clave: string, d: Decision) => onCambiar({ ...decisiones, [clave]: d });
  const elegidas = lectura.materias.filter(m => decisiones[m.clave]?.materiaId);

  const confirmar = () => {
    const nuevos = aplicarImportacion(datos, elegidas.map(m => ({ m, d: decisiones[m.clave]! })), idNuevo);
    const v = validarImportacion(nuevos, plan);
    if (!v.ok) { setErrores(v.errores); return; }
    reemplazarDatos(v.datos);
    onListo(`Se importaron ${elegidas.length === 1 ? '1 materia' : `${elegidas.length} materias`}. Revisá en cada una el cuatrimestre y el resultado: son una propuesta.`);
  };

  return (
    <>
      <h3 class="importar-paginas__tipo">{TITULO_PAGINA[lectura.tipo] ?? 'Página'}</h3>
      <p class="nota-ayuda">Nada se guarda hasta que toques «Importar». El cuatrimestre y los resultados son una propuesta: revisalos. Si algo ya lo tenías cargado, por defecto queda lo tuyo.</p>
      {lectura.tipo === 'examenes' && <Aviso tipo="info">{AVISO_FINALES}</Aviso>}
      {lectura.materias.length === 0 && <Aviso tipo="alerta">No encontramos filas para importar en esta página.</Aviso>}
      {lectura.noImportables.length > 0 && <NoImportables filas={lectura.noImportables} />}
      {lectura.materias.map(m => (
        <TarjetaMateria key={m.clave} m={m} d={decisiones[m.clave]!} datos={datos} plan={plan} hoy={hoy} onCambio={d => cambiar(m.clave, d)} />
      ))}
      {errores.length > 0 && (
        <Aviso tipo="error" titulo="No se pudo importar">
          <ul class="razones">{errores.slice(0, 6).map(t => <li key={t}>{t}</li>)}</ul>
        </Aviso>
      )}
      <div class="botonera">
        <Boton variante="primario" disabled={!elegidas.length} onClick={confirmar}>Importar</Boton>
        <Boton variante="texto" onClick={onCancelar}>Cancelar</Boton>
      </div>
    </>
  );
}

function NoImportables({ filas }: { filas: { nombre: string; motivo: string; valor?: string }[] }) {
  return (
    <Aviso tipo="alerta" titulo={filas.length === 1 ? '1 fila no se puede importar' : `${filas.length} filas no se pueden importar`}>
      <ul class="razones">{filas.map((f, i) => <li key={i}><strong>{f.nombre}</strong>{f.valor ? ` (${f.valor})` : ''}: {f.motivo.replace(/^No se puede importar: /, '')}</li>)}</ul>
    </Aviso>
  );
}

const TEXTO_RESULTADO: Record<'aprobado' | 'insuficiente', string> = { aprobado: 'Aprobado', insuficiente: 'Insuficiente' };

function Choque({ nombre, valor, mio, importado, onCambio }: { nombre: string; valor: Eleccion; mio: string; importado: string; onCambio: (e: Eleccion) => void }) {
  return (
    <fieldset class="importar-paginas__choque">
      <legend>Ya tenías otro dato</legend>
      <label><input type="radio" name={nombre} checked={valor === 'mio'} onChange={() => onCambio('mio')} /> Conservar lo mío ({mio})</label>
      <label><input type="radio" name={nombre} checked={valor === 'importado'} onChange={() => onCambio('importado')} /> Usar lo importado ({importado})</label>
    </fieldset>
  );
}

function TarjetaMateria({ m, d, datos, plan, hoy, onCambio }: { m: MateriaImportada; d: Decision; datos: DatosUsuario; plan: Plan; hoy: string; onCambio: (d: Decision) => void }) {
  const rev: Revision = revisarMateria(m, d, datos);
  const eleccion = (clave: string): Eleccion => d.elecciones[clave] ?? 'mio';
  const elegir = (clave: string, e: Eleccion) => onCambio({ ...d, elecciones: { ...d.elecciones, [clave]: e } });
  const omitida = (clave: string) => d.omitir?.includes(clave) ?? false;
  const omitir = (clave: string, si: boolean) => onCambio({ ...d, omitir: si ? [...(d.omitir ?? []), clave] : (d.omitir ?? []).filter(x => x !== clave) });
  const grupos = [...new Set(rev.evaluaciones.map(e => e.item.categoria))];
  const revisar = !d.materiaId || (d.materiaId === m.sugerida.id && !m.sugerida.exacto);

  return (
    <article class="importar-materia" aria-label={m.nombre}>
      <p class="importar-materia__origen">En la página: <strong>{m.nombre}</strong></p>
      <label class="campo">
        <span class="campo__etiqueta">Materia del plan</span>
        <select value={d.materiaId ?? ''} onChange={e => { const id = e.currentTarget.value || null; onCambio({ ...d, materiaId: id, cuatrimestre: cuatrimestreDelPlan(id, plan), elecciones: {} }); }}>
          <option value="">No importar esta materia</option>
          <optgroup label="Materias">{plan.materias.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>
          {plan.electivas.length > 0 && <optgroup label="Electivas">{plan.electivas.map(x => <option key={x.id} value={x.id}>{x.nombre}</option>)}</optgroup>}
        </select>
        {revisar && <span class="campo__ayuda importar-materia__revisar">{d.materiaId ? 'El nombre no es igual al del plan: revisá que sea esta.' : 'No la encontramos en el plan: elegí cuál es o queda afuera.'}</span>}
      </label>

      {d.materiaId && rev.cursada && (
        rev.cursada.existente ? (
          <p class="fila__detalle">Ya tenés la cursada {rev.cursada.ciclo} ({nombreCuatrimestre(rev.cursada.cuatrimestre)}): {m.evaluaciones.length ? 'las notas van ahí' : 'no cambia nada'}.</p>
        ) : (
          <label class="campo">
            <span class="campo__etiqueta">Cursada {rev.cursada.ciclo}, en curso: cuatrimestre (sin confirmar)</span>
            <select value={d.cuatrimestre} onChange={e => onCambio({ ...d, cuatrimestre: e.currentTarget.value as Cursada['cuatrimestre'] })}>
              {(['1C', '2C', 'anual'] as const).map(c => <option key={c} value={c}>{nombreCuatrimestre(c)}</option>)}
            </select>
            <span class="campo__ayuda">Sale del plan; la página no lo dice.</span>
          </label>
        )
      )}

      {rev.finales.length > 0 && (
        <div class="importar-materia__bloque">
          <h4>Finales</h4>
          <ul class="importar-materia__lista">
            {rev.finales.map(f => (
              <li key={f.item.clave}>
                <span>{fechaLista(f.item.fecha, hoy)} · {TEXTO_RESULTADO[f.item.resultado]} con {f.item.nota} <span class="importar-materia__marca">a confirmar</span></span>
                {f.estado === 'igual' && <span class="fila__detalle">Ya lo tenías cargado.</span>}
                {f.estado === 'choque' && d.materiaId && (
                  <Choque
                    nombre={`${m.clave}-${f.item.clave}`}
                    valor={eleccion(f.item.clave)}
                    mio={f.mio ? `${f.mio.resultado}${f.mio.nota != null ? ` con ${f.mio.nota}` : ''}` : f.aprobacion ? `aprobada por ${f.aprobacion.forma === 'directa' ? 'promoción' : f.aprobacion.forma} el ${fechaLista(f.aprobacion.fecha, hoy)}` : ''}
                    importado={`${f.item.resultado} con ${f.item.nota}`}
                    onCambio={e => elegir(f.item.clave, e)}
                  />
                )}
              </li>
            ))}
          </ul>
        </div>
      )}

      {rev.evaluaciones.length > 0 && (
        <div class="importar-materia__bloque">
          <h4>Notas</h4>
          {grupos.map(g => (
            <div key={g ?? '-'} class="importar-materia__grupo">
              {g && <h5>{g}</h5>}
              <ul class="importar-materia__lista">
                {rev.evaluaciones.filter(e => e.item.categoria === g).map(e => (
                  <li key={e.item.clave}>
                    {e.estado === 'nueva' ? (
                      <label class="casilla"><input type="checkbox" checked={!omitida(e.item.clave)} onChange={x => omitir(e.item.clave, !x.currentTarget.checked)} /><span>{e.item.nombre}</span></label>
                    ) : <span>{e.item.nombre}</span>}
                    <span class="fila__detalle">
                      Nota {formatearNota(e.item.nota)}{e.item.peso !== undefined ? ` · pesa ${formatearNota(e.item.peso)} %` : ''}{e.item.fecha ? ` · ${fechaLista(e.item.fecha, hoy)}` : ''}
                      {e.estado === 'igual' ? ' · ya la tenías' : ''}
                    </span>
                    {e.estado === 'choque' && e.mia && (
                      <Choque nombre={`${m.clave}-${e.item.clave}`} valor={eleccion(e.item.clave)} mio={e.mia.nota != null ? formatearNota(e.mia.nota) : 'sin nota'} importado={formatearNota(e.item.nota)} onCambio={x => elegir(e.item.clave, x)} />
                    )}
                  </li>
                ))}
              </ul>
            </div>
          ))}
        </div>
      )}

      {(m.estado.length > 0 || m.totales.length > 0 || m.notas.length > 0) && (
        <div class="importar-materia__bloque importar-materia__info">
          <h4>Solo para que lo veas (no se importa)</h4>
          <ul class="importar-materia__lista">
            {m.estado.map((x, i) => <li key={`e${i}`}>Estado en el campus · {x.nombre}: {x.valor}</li>)}
            {m.totales.map((x, i) => <li key={`t${i}`}>Total · {x.nombre}: {x.valor}</li>)}
            {m.notas.map((x, i) => <li key={`n${i}`}>Nota en autogestión: {x}</li>)}
          </ul>
          {m.estado.length > 0 && <p class="fila__detalle">El estado que calcula el campus no se copia: el resultado de la cursada lo marcás vos.</p>}
        </div>
      )}

      {m.noImportables.length > 0 && <NoImportables filas={m.noImportables} />}
      {m.ignorados.length > 0 && (
        <details class="importar-materia__ignorados">
          <summary>{m.ignorados.length === 1 ? '1 fila que no se importa' : `${m.ignorados.length} filas que no se importan`}</summary>
          <ul class="razones razones--chico">{m.ignorados.map((x, i) => <li key={i}>{x.nombre}: {x.motivo}</li>)}</ul>
        </details>
      )}
    </article>
  );
}
