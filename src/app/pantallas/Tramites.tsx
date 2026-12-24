import { enlaces } from '../../vista/rutas.ts';
import { AVISO_TRAMITES, DONDE_BAJARLOS, GRUPOS_TRAMITES, type Tramite } from '../../vista/tramites.ts';

function Ficha({ t }: { t: Tramite }) {
  return (
    <div class="tramite">
      <h3>{t.formulario}</h3>
      <p>{t.cuando}</p>
      {t.para && <p class="fila__detalle">Dirigido a: {t.para}</p>}
      <p class="fila__detalle">Tené a mano:</p>
      <ul class="razones">{t.tene.map(x => <li key={x}>{x}</li>)}</ul>
      {t.requisitos && (
        <>
          <p class="fila__detalle">Requisitos:</p>
          <ul class="razones">{t.requisitos.map(x => <li key={x}>{x}</li>)}</ul>
        </>
      )}
      {t.aclaracion && <p class="nota-ayuda">{t.aclaracion}</p>}
      {t.mail && <p class="nota-ayuda">Se manda por mail a <a href={`mailto:${t.mail}`}>{t.mail}</a>.</p>}
    </div>
  );
}

export function Tramites() {
  return (
    <div class="pagina">
      <h1 class="pagina__titulo">Trámites</h1>
      <p class="seccion__texto">{DONDE_BAJARLOS} {AVISO_TRAMITES}</p>
      <div class="lista">
        {GRUPOS_TRAMITES.map(g => (
          <details key={g.titulo} class="plegable">
            <summary>{g.titulo}</summary>
            <div class="plegable__cuerpo">
              {g.tramites.map(t => <Ficha key={t.archivo} t={t} />)}
            </div>
          </details>
        ))}
      </div>
      <p><a class="enlace-seccion" href={enlaces.contanos({ desde: 'regla', titulo: 'Guía de trámites' })}>Avisar que algo está mal</a></p>
    </div>
  );
}
