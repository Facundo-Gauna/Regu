import { test } from 'node:test';
import assert from 'node:assert/strict';
import {
  claveDrive, consultaCopias, descargarCopia, ErrorDrive, errorDeGoogle, guardarCopia, ID_CLIENTE_GOOGLE, listarCopias, permisoConcedido, PERMISO_DRIVE, SCRIPT_GOOGLE,
} from '../src/datos/drive.ts';
import { botonesDrive, compararCopia, decidirGuardado, elegirCopiaParaCargar, mensajeErrorDrive, textoComparacion, tokenVigente } from '../src/vista/drive.ts';
import { leerBackupTexto } from '../src/datos/backup.ts';
import { usuario } from './ayuda.ts';

const datos = usuario([], { perfil: { planId: 'utn-frvm-isi-2023', calendarioId: 'x', anioIngreso: 2024 } });

/** fetch falso: anota cada pedido y contesta con la respuesta que se le pasa. */
function fetchFalso(respuestas: Array<Response | Error>) {
  const pedidos: Array<{ url: string; init: RequestInit | undefined }> = [];
  const f = (async (url: string | URL | Request, init?: RequestInit) => {
    pedidos.push({ url: String(url), init });
    const r = respuestas.shift();
    if (!r) throw new Error('sin respuesta preparada');
    if (r instanceof Error) throw r;
    return r;
  }) as typeof fetch;
  return { f, pedidos };
}
const json = (cuerpo: unknown, status = 200) => new Response(JSON.stringify(cuerpo), { status, headers: { 'Content-Type': 'application/json' } });

test('drive: constantes públicas, permiso mínimo y sin secreto', () => {
  assert.equal(ID_CLIENTE_GOOGLE, '176324339169-p01hrplj17n4h5guetg8c5vavtggce09.apps.googleusercontent.com');
  assert.equal(PERMISO_DRIVE, 'https://www.googleapis.com/auth/drive.file');
  assert.equal(SCRIPT_GOOGLE, 'https://accounts.google.com/gsi/client');
});

test('drive: una copia viva por plan e ingreso, con la misma normalización que el nombre del backup', () => {
  assert.equal(claveDrive(datos), 'utn-frvm-isi-2023_ingreso-2024');
  const raro = usuario([], { perfil: { planId: 'Plan/ISI 2023', calendarioId: 'x', anioIngreso: 2025 } });
  assert.equal(claveDrive(raro), 'plan-isi-2023_ingreso-2025');
  assert.equal(consultaCopias('utn-frvm-isi-2023_ingreso-2024'), "appProperties has { key='regu' and value='respaldo' } and appProperties has { key='reguClave' and value='utn-frvm-isi-2023_ingreso-2024' } and trashed = false");
  assert.equal(consultaCopias(), "appProperties has { key='regu' and value='respaldo' } and trashed = false");
  // Una comilla no rompe la consulta
  assert.match(consultaCopias("a'b"), /value='a\\'b'/);
});

test('drive: listar busca solo las copias de Regu, con el token en la cabecera', async () => {
  const { f, pedidos } = fetchFalso([json({ files: [{ id: 'A', name: 'regu-respaldo_x.json', modifiedTime: '2026-12-07T10:00:00.000Z', appProperties: { regu: 'respaldo', reguClave: 'k' } }] })]);
  const copias = await listarCopias(f, 'TOKEN', 'k');
  assert.deepEqual(copias, [{ id: 'A', nombre: 'regu-respaldo_x.json', modificado: '2026-12-07T10:00:00.000Z', clave: 'k' }]);
  const u = new URL(pedidos[0]!.url);
  assert.equal(u.origin + u.pathname, 'https://www.googleapis.com/drive/v3/files');
  assert.equal(u.searchParams.get('q'), consultaCopias('k'));
  assert.equal(u.searchParams.get('spaces'), 'drive');
  assert.equal(u.searchParams.get('orderBy'), 'modifiedTime desc');
  assert.equal(new Headers(pedidos[0]!.init?.headers).get('Authorization'), 'Bearer TOKEN');
});

test('drive: guardar crea la copia si no existe y la actualiza si existe (subida multiparte)', async () => {
  const resp = { id: 'N', name: 'n.json', modifiedTime: '2026-12-07T10:00:00.000Z', appProperties: { regu: 'respaldo', reguClave: 'k' } };
  const { f, pedidos } = fetchFalso([json(resp), json(resp)]);
  const copia = await guardarCopia(f, 'T', { clave: 'k', nombre: 'n.json', contenido: '{"app":"regu"}' });
  assert.deepEqual(copia, { id: 'N', nombre: 'n.json', modificado: '2026-12-07T10:00:00.000Z', clave: 'k' });
  const crear = pedidos[0]!;
  assert.equal(crear.init?.method, 'POST');
  assert.match(crear.url, /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\?uploadType=multipart&fields=/);
  const tipo = new Headers(crear.init?.headers).get('Content-Type') ?? '';
  const limite = /boundary=(.+)$/.exec(tipo)?.[1];
  assert.ok(tipo.startsWith('multipart/related; boundary=') && limite);
  const cuerpo = String(crear.init?.body);
  const metadatos = JSON.parse(cuerpo.split(`--${limite}`)[1]!.split('\r\n\r\n')[1]!.trim());
  assert.deepEqual(metadatos, { name: 'n.json', mimeType: 'application/json', appProperties: { regu: 'respaldo', reguClave: 'k' } });
  assert.ok(cuerpo.includes('{"app":"regu"}'));
  assert.ok(cuerpo.trimEnd().endsWith(`--${limite}--`));

  await guardarCopia(f, 'T', { clave: 'k', nombre: 'n2.json', contenido: '{}', id: 'VIEJO' });
  const act = pedidos[1]!;
  assert.equal(act.init?.method, 'PATCH');
  assert.match(act.url, /^https:\/\/www\.googleapis\.com\/upload\/drive\/v3\/files\/VIEJO\?uploadType=multipart/);
  // Al actualizar no se manda mimeType (Drive no deja cambiarlo), sí el nombre nuevo
  const limite2 = /boundary=(.+)$/.exec(new Headers(act.init?.headers).get('Content-Type') ?? '')?.[1];
  const meta2 = JSON.parse(String(act.init?.body).split(`--${limite2}`)[1]!.split('\r\n\r\n')[1]!.trim());
  assert.deepEqual(meta2, { name: 'n2.json', appProperties: { regu: 'respaldo', reguClave: 'k' } });
});

test('drive: descargar pide el contenido con alt=media', async () => {
  const { f, pedidos } = fetchFalso([new Response('{"app":"regu"}', { status: 200 })]);
  assert.equal(await descargarCopia(f, 'T', 'ID1'), '{"app":"regu"}');
  assert.equal(pedidos[0]!.url, 'https://www.googleapis.com/drive/v3/files/ID1?alt=media');
});

test('drive: cada falla de la red o de Drive se convierte en un error con tipo, nunca se calla', async () => {
  const casos: Array<[Response | Error, string]> = [
    [new TypeError('Failed to fetch'), 'sin-conexion'],
    [json({ error: { code: 401 } }, 401), 'token-vencido'],
    [json({ error: { code: 403, errors: [{ reason: 'insufficientPermissions' }] } }, 403), 'sin-permiso'],
    [json({ error: { code: 403, errors: [{ reason: 'storageQuotaExceeded' }] } }, 403), 'sin-espacio'],
    [json({ error: { code: 403, errors: [{ reason: 'userRateLimitExceeded' }] } }, 403), 'muchos-pedidos'],
    [new Response('no es json', { status: 403 }), 'sin-permiso'],
    [json({}, 404), 'no-encontrado'],
    [json({}, 429), 'muchos-pedidos'],
    [json({}, 503), 'servidor'],
    [json({}, 418), 'desconocido'],
  ];
  for (const [r, tipo] of casos) {
    const { f } = fetchFalso([r]);
    await assert.rejects(listarCopias(f, 'T'), (e: unknown) => e instanceof ErrorDrive && e.tipo === tipo, tipo);
  }
  // Una respuesta 200 que no es la lista esperada tampoco se toma como «no hay copias»
  const { f } = fetchFalso([json({ nada: true })]);
  await assert.rejects(listarCopias(f, 'T'), (e: unknown) => e instanceof ErrorDrive && e.tipo === 'desconocido');
});

test('drive: errores de Google Identity Services', () => {
  assert.equal(errorDeGoogle({ type: 'popup_failed_to_open' }), 'popup-bloqueado');
  assert.equal(errorDeGoogle({ type: 'popup_closed' }), 'cancelado');
  assert.equal(errorDeGoogle({ error: 'access_denied' }), 'acceso-denegado');
  assert.equal(errorDeGoogle({ type: 'unknown' }), 'desconocido');
  assert.equal(errorDeGoogle({ error: 'invalid_request' }), 'desconocido');
  // Con el consentimiento granular la persona puede destildar Drive: sin ese permiso no se usa el token
  assert.equal(permisoConcedido('email https://www.googleapis.com/auth/drive.file'), true);
  assert.equal(permisoConcedido('email profile'), false);
  assert.equal(permisoConcedido(undefined), false);
  assert.equal(permisoConcedido('https://www.googleapis.com/auth/drive.file.x'), false);
});

test('drive: el token vive en memoria y se considera vencido un minuto antes', () => {
  assert.equal(tokenVigente(null, 1000), false);
  assert.equal(tokenVigente(200_000, 100_000), true);
  assert.equal(tokenVigente(150_000, 100_000), false);
});

test('drive: qué botones se ofrecen', () => {
  assert.deepEqual(botonesDrive({ conectado: false, ocupado: false, enLinea: true }), { acciones: [{ accion: 'conectar', habilitada: true }], aviso: null });
  const sinRed = botonesDrive({ conectado: false, ocupado: false, enLinea: false });
  assert.deepEqual(sinRed.acciones, [{ accion: 'conectar', habilitada: false }]);
  assert.match(sinRed.aviso ?? '', /Sin conexión/);
  assert.match(sinRed.aviso ?? '', /siguen en este dispositivo/);
  assert.deepEqual(botonesDrive({ conectado: true, ocupado: false, enLinea: true }).acciones, [
    { accion: 'guardar', habilitada: true }, { accion: 'cargar', habilitada: true }, { accion: 'desconectar', habilitada: true },
  ]);
  // Sin conexión no se puede guardar ni cargar, pero sí olvidar el acceso
  assert.deepEqual(botonesDrive({ conectado: true, ocupado: false, enLinea: false }).acciones, [
    { accion: 'guardar', habilitada: false }, { accion: 'cargar', habilitada: false }, { accion: 'desconectar', habilitada: true },
  ]);
  assert.ok(botonesDrive({ conectado: true, ocupado: true, enLinea: true }).acciones.every(a => !a.habilitada));
});

test('drive: comparar la copia de Drive con el último backup de este dispositivo', () => {
  const local = '2026-12-07T10:00:00.000Z';
  assert.equal(compararCopia(undefined, local), 'sin-copia');
  assert.equal(compararCopia('2026-12-07T10:00:00.000Z', undefined), 'sin-backup-local');
  assert.equal(compararCopia('2026-12-07T12:00:00.000Z', local), 'mas-nueva');
  assert.equal(compararCopia('2026-12-06T10:00:00.000Z', local), 'mas-vieja');
  // Guardar en Drive también anota el backup: unos minutos de diferencia entre relojes es la misma copia
  assert.equal(compararCopia('2026-12-07T10:04:00.000Z', local), 'misma');
  assert.equal(compararCopia('2026-12-07T09:56:00.000Z', local), 'misma');
  assert.equal(compararCopia('no-fecha', local), 'sin-backup-local');
});

test('drive: guardar pide confirmación antes de pisar una copia más nueva o de origen desconocido', () => {
  const copia = { id: 'A', nombre: 'n', modificado: '2026-12-07T12:00:00.000Z', clave: 'k' };
  assert.deepEqual(decidirGuardado(null, undefined), { accion: 'crear' });
  assert.deepEqual(decidirGuardado(copia, '2026-12-07T10:00:00.000Z'), { accion: 'confirmar', id: 'A' });
  assert.deepEqual(decidirGuardado(copia, undefined), { accion: 'confirmar', id: 'A' });
  assert.deepEqual(decidirGuardado(copia, '2026-12-08T10:00:00.000Z'), { accion: 'actualizar', id: 'A' });
  assert.deepEqual(decidirGuardado(copia, '2026-12-07T12:01:00.000Z'), { accion: 'actualizar', id: 'A' });
});

test('drive: qué copia se carga: la del mismo plan e ingreso, si no la más reciente', () => {
  const a = { id: 'A', nombre: 'a', modificado: '2026-12-07T12:00:00.000Z', clave: 'otra' };
  const b = { id: 'B', nombre: 'b', modificado: '2026-12-01T12:00:00.000Z', clave: 'k' };
  assert.equal(elegirCopiaParaCargar([], 'k'), null);
  assert.equal(elegirCopiaParaCargar([a, b], 'k'), b);
  assert.equal(elegirCopiaParaCargar([b, a], 'nada'), a);
});

test('drive: el texto antes de cargar dice si la copia es más vieja o más nueva', () => {
  const iso = (a: number, m: number, d: number, h: number, min: number) => new Date(a, m - 1, d, h, min).toISOString();
  const drive = iso(2026, 12, 7, 15, 30);
  assert.equal(textoComparacion('mas-nueva', drive, iso(2026, 12, 1, 9, 5)), 'La copia de Drive (07/12/2026 15:30) es más nueva que tu último backup en este dispositivo (01/12/2026 09:05).');
  assert.equal(textoComparacion('mas-vieja', drive, iso(2026, 12, 9, 8, 0)), 'Ojo: la copia de Drive (07/12/2026 15:30) es más vieja que tu último backup en este dispositivo (09/12/2026 08:00). Si la cargás, perdés lo que cambiaste después.');
  assert.equal(textoComparacion('misma', drive, drive), 'La copia de Drive (07/12/2026 15:30) es la de tu último backup.');
  assert.equal(textoComparacion('sin-backup-local', drive, undefined), 'La copia de Drive es del 07/12/2026 15:30. En este dispositivo todavía no hiciste un backup.');
});

test('drive: los mensajes de error son claros y dicen qué hacer', () => {
  const tipos = ['sin-conexion', 'popup-bloqueado', 'cancelado', 'acceso-denegado', 'permiso-no-dado', 'token-vencido', 'sin-permiso', 'sin-espacio', 'muchos-pedidos', 'no-encontrado', 'servidor', 'script-no-carga', 'desconocido'] as const;
  for (const t of tipos) assert.ok(mensajeErrorDrive(t).mensaje.length > 20, t);
  assert.match(mensajeErrorDrive('sin-conexion').mensaje, /Sin conexión/);
  assert.match(mensajeErrorDrive('popup-bloqueado').mensaje, /ventana/);
  assert.equal(mensajeErrorDrive('token-vencido').reconectar, true);
  assert.equal(mensajeErrorDrive('sin-permiso').reconectar, true);
  assert.equal(mensajeErrorDrive('sin-conexion').reconectar, false);
  assert.equal(mensajeErrorDrive('no-encontrado').reconectar, false);
});

test('drive: una copia de Drive inválida se rechaza con la misma validación que un archivo', () => {
  // La pantalla usa leerBackupTexto igual que «Elegir archivo de backup»; acá se fija que el texto de Drive no tiene atajo
  assert.equal(leerBackupTexto('no es json').ok, false);
  assert.equal(leerBackupTexto(JSON.stringify({ app: 'otra' })).ok, false);
});
