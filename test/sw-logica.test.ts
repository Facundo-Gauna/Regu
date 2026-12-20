import { test } from 'node:test';
import assert from 'node:assert/strict';
import { construirNotificacion, rutasDeNavegacion, urlDeNotificacion, ventanaAEnfocar } from '../src/vista/sw-logica.ts';

const SCOPE = 'https://regu.example/app/';

test('urlDeNotificacion usa la url del aviso si es de la app', () => {
  assert.equal(urlDeNotificacion({ url: SCOPE + '#/finales' }, SCOPE), SCOPE + '#/finales');
});

test('urlDeNotificacion vuelve al inicio de la app sin datos, con datos raros o con una url de otro sitio', () => {
  assert.equal(urlDeNotificacion(null, SCOPE), SCOPE);
  assert.equal(urlDeNotificacion(undefined, SCOPE), SCOPE);
  assert.equal(urlDeNotificacion({}, SCOPE), SCOPE);
  assert.equal(urlDeNotificacion({ url: 42 }, SCOPE), SCOPE);
  assert.equal(urlDeNotificacion({ url: 'https://otro.example/' }, SCOPE), SCOPE);
  assert.equal(urlDeNotificacion({ url: 'https://regu.example/app-falsa/' }, SCOPE), SCOPE);
});

test('ventanaAEnfocar elige la primera ventana de la app y deja de lado las de otras apps', () => {
  const ventanas = [{ url: 'https://regu.example/otra/' }, { url: SCOPE + '#/plan' }, { url: SCOPE }];
  assert.equal(ventanaAEnfocar(ventanas, SCOPE), ventanas[1]);
  assert.equal(ventanaAEnfocar([{ url: 'https://regu.example/otra/' }], SCOPE), undefined);
  assert.equal(ventanaAEnfocar([], SCOPE), undefined);
});

test('construirNotificacion arma título, texto, etiqueta, íconos y destino dentro de la app', () => {
  const n = construirNotificacion({ id: 'inscripcion-final', titulo: 'Se abren las inscripciones', texto: 'Mirá las mesas', ruta: '#/finales' }, SCOPE);
  assert.equal(n.titulo, 'Se abren las inscripciones');
  assert.equal(n.opciones.body, 'Mirá las mesas');
  assert.equal(n.opciones.tag, 'inscripcion-final');
  assert.equal(n.opciones.icon, SCOPE + 'icon-192.png');
  assert.equal(n.opciones.badge, SCOPE + 'icon-192.png');
  assert.deepEqual(n.opciones.data, { url: SCOPE + '#/finales' });
});

test('rutasDeNavegacion: /privacidad va a su página y /api/ queda afuera, en la raíz y en una subcarpeta', () => {
  const casos: [string, string][] = [['https://regu.example/', '/'], ['https://regu.example/sub/carpeta/', '/sub/carpeta/']];
  for (const [scope, base] of casos) {
    const r = rutasDeNavegacion(scope);
    const esPrivacidad = (p: string) => r.privacidad.test(p);
    const excluida = (p: string) => r.excluidas.some(x => x.test(p));
    assert.ok(esPrivacidad(base + 'privacidad'), scope);
    assert.ok(esPrivacidad(base + 'privacidad/'), scope);
    assert.ok(!esPrivacidad(base + 'privacidades'), scope);
    assert.ok(!esPrivacidad(base), scope);
    assert.ok(excluida(base + 'privacidad'), scope);
    assert.ok(excluida(base + 'api/feedback'), scope);
    assert.ok(excluida('/api/feedback'), scope);
    assert.ok(!excluida(base), scope);
    assert.ok(!excluida(base + 'index.html'), scope);
  }
  // Un punto u otro carácter especial de la carpeta no se toma como comodín
  assert.ok(!rutasDeNavegacion('https://regu.example/a.b/').privacidad.test('/axb/privacidad'));
});
