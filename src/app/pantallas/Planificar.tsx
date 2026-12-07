// Planificar: «¿qué pasa si…?». Marcás resultados hipotéticos y ves qué se habilita. Nada se guarda.

import { useMemo, useState } from 'preact/hooks';
import { opcionesPara, planificar, type Cambio, type Hipotesis, type ResultadoHipotetico } from '../../vista/planificador.ts';
import type { ItemLista } from '../../vista/materias.ts';
import { fechaLista } from '../../vista/formato.ts';
import { enlaces } from '../../vista/rutas.ts';
import { Aviso, Boton, Icono, Insignia, Seccion, Vacio } from '../componentes.tsx';
import type { Modelo } from '../modelo.ts';
import { AvisoSuperposicion } from '../horarios.tsx';
import { SugerenciasOferta } from '../oferta.tsx';
import '../planificar.css';

const ETIQUETA: Record<ResultadoHipotetico, string> = { 'cursada-regular': 'Regular', promocion: 'Promoción', 'final-aprobado': 'Final' };
const VERBO: Record<ResultadoHipotetico, string> = { 'cursada-regular': 'regularizás', promocion: 'promocionás', 'final-aprobado': 'aprobás el final de' };

export function Planificar({ m }: { m: Modelo }) {
  const [elegidos, setElegidos] = useState<Record<string, ResultadoHipotetico>>({});
  const hipotesis: Hipotesis[] = useMemo(() => Object.entries(elegidos).map(([materiaId, resultado]) => ({ materiaId, resultado })), [elegidos]);
  const r = useMemo(() => planificar(m.plan, m.calendario, m.datos, hipotesis, m.hoy), [m, hipotesis]);

  const nombre = (id: string) => m.items.find(i => i.id === id)?.nombre ?? id;
  const elegir = (id: string, res: ResultadoHipotetico) =>
    setElegidos(prev => {
      const nuevo = { ...prev };
      if (nuevo[id] === res) delete nuevo[id];
      else nuevo[id] = res;
      return nuevo;
    });

  const planteables = m.items.filter(i => opcionesPara(i.resumen.estado.estado).length > 0);
  const ahora = planteables.filter(i => ['cursando', 'regular'].includes(i.resumen.estado.estado));
  const otras = planteables.filter(i => !ahora.includes(i) && i.clase === 'materia' && i.resumen.cursar.puede);
  const marcadas = hipotesis.length;

  const porque = (c: Cambio) => {
    const partes = c.gracias.filter(g => elegidos[g]).map(g => `${VERBO[elegidos[g]!]} ${nombre(g)}`);
    return partes.length ? `Si ${partes.join(' y ')}` : 'Con lo que marcaste';
  };

  const fila = (i: ItemLista) => (
    <li key={i.id} class={`planificar__materia${elegidos[i.id] ? ' planificar__materia--marcada' : ''}`}>
      <div class="planificar__cab">
        <a class="fila__nombre" href={enlaces.materia(i.id)}>{i.nombre}</a>
        <Insignia p={i.presentacion} chica />
      </div>
      <div class="chips" role="group" aria-label={`Qué pasa si en ${i.nombre}…`}>
        {opcionesPara(i.resumen.estado.estado).map(o => (
          <button key={o} type="button" class={`chip${elegidos[i.id] === o ? ' chip--activo' : ''}`} aria-pressed={elegidos[i.id] === o} onClick={() => elegir(i.id, o)}>
            {elegidos[i.id] === o && <Icono nombre="check" tam={14} />}
            {ETIQUETA[o]}
          </button>
        ))}
      </div>
    </li>
  );

  const tarjetas = (lista: Cambio[], tono: 'habilitada' | 'bloqueada', icono: 'candado-abierto' | 'candado') => (
    <ul class="planificar__cambios">
      {lista.map(c => (
        <li key={c.id} class={`planificar__cambio t-${tono}`}>
          <Icono nombre={icono} tam={18} />
          <span>
            <strong>{c.nombre}</strong>
            {tono === 'habilitada' && <span class="fila__detalle">{porque(c)}</span>}
          </span>
        </li>
      ))}
    </ul>
  );

  return (
    <div class="pagina">
      <h1 class="pagina__titulo">Planificar</h1>
      <p class="seccion__texto">Marcá cómo te podría ir y mirá qué se habilita. Es una prueba: tus datos no cambian.</p>

      <div class="planificar__fecha">
        <Icono nombre="calendario" tam={16} />
        <span>Al {fechaLista(r.fecha, m.hoy)}{r.estimada ? ' (estimado)' : ''} · inicio del próximo cuatrimestre</span>
      </div>

      <AvisoSuperposicion lista={r.superposiciones} />

      <SugerenciasOferta m={m} />

      <Seccion titulo="¿Qué pasa si…?" acciones={marcadas > 0 && <Boton chico variante="texto" onClick={() => setElegidos({})}>Empezar de nuevo</Boton>}>
        {ahora.length > 0 ? (
          <ul class="planificar__lista">{ahora.map(fila)}</ul>
        ) : (
          <p class="seccion__texto">No tenés materias en curso ni regulares.</p>
        )}
        {otras.length > 0 && (
          <details class="plegable" open={ahora.length === 0}>
            <summary>Otras que podés cursar ({otras.length})</summary>
            <div class="plegable__cuerpo"><ul class="planificar__lista">{otras.map(fila)}</ul></div>
          </details>
        )}
      </Seccion>

      <Seccion titulo="Qué cambia">
        {marcadas === 0 ? (
          <Vacio icono="plan" titulo="Marcá al menos un resultado">Arriba elegís Regular, Promoción o Final.</Vacio>
        ) : !r.hayCambios ? (
          <Vacio icono="info" titulo="No cambia nada más">Con eso no se habilitan otras materias.</Vacio>
        ) : (
          <>
            {r.habilitaCursar.length > 0 && (
              <div class="planificar__grupo">
                <h3 class="planificar__subtitulo">Se habilita para cursar</h3>
                {tarjetas(r.habilitaCursar, 'habilitada', 'candado-abierto')}
              </div>
            )}
            {r.habilitaRendir.length > 0 && (
              <div class="planificar__grupo">
                <h3 class="planificar__subtitulo">Se habilita para rendir</h3>
                {tarjetas(r.habilitaRendir, 'habilitada', 'candado-abierto')}
              </div>
            )}
            {(r.pierdeCursar.length > 0 || r.pierdeRendir.length > 0) && (
              <Aviso tipo="alerta" titulo="Dejarías de poder">
                {tarjetas([...r.pierdeCursar, ...r.pierdeRendir], 'bloqueada', 'candado')}
              </Aviso>
            )}
          </>
        )}
      </Seccion>

      <Seccion titulo="Hacia el título">
        <ul class="lista">
          {r.titulos.map(t => {
            const suma = t.despues.aprobadas - t.antes.aprobadas;
            const pct = (n: number) => (t.despues.total > 0 ? Math.min(100, (n / t.despues.total) * 100) : 0);
            return (
              <li key={t.id} class="tarjeta">
                <div class="paquete__cab">
                  <strong>{t.nombre}</strong>
                  <span class="etiqueta">{t.tipo === 'intermedio' ? 'Intermedio' : 'Final'}</span>
                </div>
                <div class="planificar__barra" role="img" aria-label={`${t.antes.aprobadas} de ${t.antes.total} materias hoy${suma > 0 ? `, ${t.despues.aprobadas} con lo que marcaste` : ''}`}>
                  <span class="planificar__barra-hoy t-aprobada" style={{ width: `${pct(t.antes.aprobadas)}%` }} />
                  {suma > 0 && <span class="planificar__barra-suma t-habilitada" style={{ width: `${pct(suma)}%` }} />}
                </div>
                <p class="fila__detalle">
                  {t.antes.aprobadas}{suma > 0 ? <> → <strong>{t.despues.aprobadas}</strong></> : ''} de {t.despues.total} materias
                  {t.despues.completo && !t.antes.completo ? ' · quedaría completo' : ''}
                </p>
              </li>
            );
          })}
        </ul>
      </Seccion>

      <p class="planificar__nota">Según las correlativas del plan. No es una promesa: lo que vale es lo que diga la facultad.</p>
    </div>
  );
}
