import { mock, test } from 'node:test';
import assert from 'node:assert/strict';
import {
  cargadorGoogle, claveDrive, consultaCopias, copiaMuyGrande, cuerpoMultipart, descargarCopia, elegirLimite, ErrorDrive, errorDeGoogle, guardarCopia, ID_CLIENTE_GOOGLE, LIMITE_COPIA_BYTES, LIMITE_INICIO_MS,
  listarCopias, pedirToken, permisoConcedido, PERMISO_DRIVE, revocarToken, SCRIPT_GOOGLE, type Gis, type RespuestaToken,
} from '../src/datos/drive.ts';
import { botonesDrive, compararCopia, decidirGuardado, elegirCopiaParaCargar, mensajeErrorDrive, textoComparacion, textoPisar, tokenVigente } from '../src/vista/drive.ts';
import { crearBackup, leerBackupTexto, serializarBackup, VERSION_ESQUEMA } from '../src/datos/backup.ts';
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
  // Con un pedido en curso (aunque Google o Drive no contesten nunca) «Desconectar» sigue andando
  assert.deepEqual(botonesDrive({ conectado: true, ocupado: true, enLinea: true }).acciones, [
    { accion: 'guardar', habilitada: false }, { accion: 'cargar', habilitada: false }, { accion: 'desconectar', habilitada: true },
  ]);
  // Mientras se espera a Google al conectar, también se puede cortar
  assert.deepEqual(botonesDrive({ conectado: false, ocupado: true, enLinea: true }).acciones, [
    { accion: 'conectar', habilitada: false }, { accion: 'desconectar', habilitada: true },
  ]);
});

test('drive: comparar la copia de Drive con la última que este dispositivo guardó o cargó (fecha de Drive, no del reloj local)', () => {
  const registro = { id: 'A', modificado: '2026-12-07T10:00:00.000Z' };
  const copia = (modificado: string, id = 'A') => ({ id, nombre: 'n', modificado, clave: 'k' });
  assert.equal(compararCopia(null, registro), 'sin-copia');
  assert.equal(compararCopia(copia('2026-12-07T10:00:00.000Z'), undefined), 'sin-registro');
  assert.equal(compararCopia(copia('2026-12-07T10:00:00.000Z', 'OTRO'), registro), 'sin-registro');
  assert.equal(compararCopia(copia('2026-12-07T10:00:00.000Z'), registro), 'misma');
  // Drive puede devolver la misma fecha con otro formato
  assert.equal(compararCopia(copia('2026-12-07T10:00:00Z'), registro), 'misma');
  // Sin margen: cualquier cambio en Drive (otro dispositivo guardó un minuto después) cuenta
  assert.equal(compararCopia(copia('2026-12-07T10:01:00.000Z'), registro), 'mas-nueva');
  assert.equal(compararCopia(copia('2026-12-06T10:00:00.000Z'), registro), 'mas-vieja');
  assert.equal(compararCopia(copia('no-fecha'), registro), 'sin-registro');
});

test('drive: guardar pide confirmación si la copia de Drive cambió o este dispositivo no la conoce (B1)', () => {
  const copia = { id: 'A', nombre: 'n', modificado: '2026-12-07T10:00:00.000Z', clave: 'k' };
  assert.deepEqual(decidirGuardado(null, undefined), { accion: 'crear' });
  assert.deepEqual(decidirGuardado(null, { id: 'A', modificado: copia.modificado }), { accion: 'crear' });
  assert.deepEqual(decidirGuardado(copia, { id: 'A', modificado: copia.modificado }), { accion: 'actualizar', id: 'A' });
  assert.deepEqual(decidirGuardado(copia, undefined), { accion: 'confirmar', id: 'A', motivo: 'sin-registro' });
  assert.deepEqual(decidirGuardado(copia, { id: 'B', modificado: copia.modificado }), { accion: 'confirmar', id: 'A', motivo: 'sin-registro' });
  assert.deepEqual(decidirGuardado(copia, { id: 'A', modificado: '2026-12-07T09:00:00.000Z' }), { accion: 'confirmar', id: 'A', motivo: 'mas-nueva' });
  assert.deepEqual(decidirGuardado(copia, { id: 'A', modificado: '2026-12-07T11:00:00.000Z' }), { accion: 'confirmar', id: 'A', motivo: 'mas-vieja' });
  // El caso del bug: B guarda en Drive a las 10:00; A exportó un archivo a las 11:00 (último backup más nuevo),
  // pero A guardó en Drive por última vez a las 9:00. Antes se pisaba sin preguntar; ahora se pregunta.
  const deB = { ...copia, modificado: '2026-12-07T10:00:00.000Z' };
  assert.equal(decidirGuardado(deB, { id: 'A', modificado: '2026-12-07T09:00:00.000Z' }).accion, 'confirmar');
});

test('drive: el aviso antes de reemplazar la copia de Drive dice por qué', () => {
  assert.equal(textoPisar('sin-registro'), 'Ya hay una copia en tu Drive que este dispositivo no guardó ni cargó (quizás la guardaste desde otro). Si la reemplazás, la anterior queda un tiempo en el historial de versiones de Drive.');
  assert.equal(textoPisar('mas-nueva'), 'La copia de Drive cambió desde la última vez que este dispositivo la guardó o cargó (quizás la guardaste desde otro). Si la reemplazás, la anterior queda un tiempo en el historial de versiones de Drive.');
  assert.equal(textoPisar('mas-vieja'), textoPisar('mas-nueva'));
});

test('drive: qué copia se carga: la del mismo plan e ingreso, si no la más reciente', () => {
  const a = { id: 'A', nombre: 'a', modificado: '2026-12-07T12:00:00.000Z', clave: 'otra' };
  const b = { id: 'B', nombre: 'b', modificado: '2026-12-01T12:00:00.000Z', clave: 'k' };
  assert.equal(elegirCopiaParaCargar([], 'k'), null);
  assert.equal(elegirCopiaParaCargar([a, b], 'k'), b);
  assert.equal(elegirCopiaParaCargar([b, a], 'nada'), a);
});

test('drive: el texto antes de cargar dice si la copia es más vieja o más nueva que la última de este dispositivo', () => {
  const iso = (a: number, m: number, d: number, h: number, min: number) => new Date(a, m - 1, d, h, min).toISOString();
  const drive = iso(2026, 12, 7, 15, 30);
  assert.equal(textoComparacion('mas-nueva', drive, { id: 'A', modificado: iso(2026, 12, 1, 9, 5) }), 'La copia de Drive (07/12/2026 15:30) es más nueva que la última que este dispositivo guardó o cargó (01/12/2026 09:05): quizás la guardaste desde otro.');
  assert.equal(textoComparacion('mas-vieja', drive, { id: 'A', modificado: iso(2026, 12, 9, 8, 0) }), 'Ojo: la copia de Drive (07/12/2026 15:30) es más vieja que la última que este dispositivo guardó o cargó (09/12/2026 08:00). Si la cargás, perdés lo que guardaste después.');
  assert.equal(textoComparacion('misma', drive, { id: 'A', modificado: drive }), 'La copia de Drive (07/12/2026 15:30) es la última que este dispositivo guardó o cargó. Si cambiaste algo después, cargarla lo deshace.');
  assert.equal(textoComparacion('sin-registro', drive, undefined), 'La copia de Drive es del 07/12/2026 15:30. Este dispositivo todavía no guardó ni cargó esa copia: no se puede saber si es más nueva que tus datos.');
});

test('drive: los mensajes de error son claros y dicen qué hacer', () => {
  const tipos = ['sin-conexion', 'popup-bloqueado', 'cancelado', 'acceso-denegado', 'permiso-no-dado', 'token-vencido', 'sin-permiso', 'sin-espacio', 'muchos-pedidos', 'no-encontrado', 'servidor', 'script-no-carga', 'google-no-responde', 'tiempo-agotado', 'muy-grande', 'desconocido'] as const;
  for (const t of tipos) assert.ok(mensajeErrorDrive(t).mensaje.length > 20, t);
  assert.match(mensajeErrorDrive('sin-conexion').mensaje, /Sin conexión/);
  assert.match(mensajeErrorDrive('popup-bloqueado').mensaje, /ventana/);
  assert.equal(mensajeErrorDrive('token-vencido').reconectar, true);
  assert.equal(mensajeErrorDrive('sin-permiso').reconectar, true);
  assert.equal(mensajeErrorDrive('sin-conexion').reconectar, false);
  assert.equal(mensajeErrorDrive('no-encontrado').reconectar, false);
  assert.equal(mensajeErrorDrive('google-no-responde').mensaje, 'Google no respondió a tiempo. Si quedó abierta la ventana de Google, cerrala y tocá «Conectar Google Drive» de nuevo.');
  assert.equal(mensajeErrorDrive('tiempo-agotado').mensaje, 'Google Drive tardó demasiado en responder. Revisá la conexión y probá de nuevo; tus datos siguen en este dispositivo.');
  assert.equal(mensajeErrorDrive('muy-grande').mensaje, 'La copia de Drive pesa más de 10 MB: no parece un backup de Regu, así que no se cargó.');
  assert.equal(mensajeErrorDrive('tiempo-agotado').reconectar, false);
});

test('drive: una copia de Drive inválida se rechaza con la misma validación que un archivo', () => {
  // La pantalla usa leerBackupTexto igual que «Elegir archivo de backup»; acá se fija que el texto de Drive no tiene atajo
  assert.equal(leerBackupTexto('no es json').ok, false);
  assert.equal(leerBackupTexto(JSON.stringify({ app: 'otra' })).ok, false);
});

// ---------- Arreglos antes de publicar (revisión y verificación de T8) ----------

test('drive: cada pedido a Drive lleva un límite de tiempo y si se cumple se dice «tardó demasiado» (R4-002)', async () => {
  const { f, pedidos } = fetchFalso([json({ files: [] })]);
  await listarCopias(f, 'T');
  const senal = pedidos[0]!.init?.signal;
  assert.ok(senal instanceof AbortSignal, 'falta la señal de tiempo');
  assert.equal(senal.aborted, false);
  const tiempo = Object.assign(new Error('The operation was aborted due to timeout'), { name: 'TimeoutError' });
  for (const op of [
    (g: typeof fetch) => listarCopias(g, 'T'),
    (g: typeof fetch) => guardarCopia(g, 'T', { clave: 'k', nombre: 'n', contenido: '{}' }),
    (g: typeof fetch) => descargarCopia(g, 'T', 'ID'),
  ]) {
    const { f: g } = fetchFalso([tiempo]);
    await assert.rejects(op(g), (e: unknown) => e instanceof ErrorDrive && e.tipo === 'tiempo-agotado');
  }
  // Si el tiempo se cumple mientras se lee el cuerpo, también
  const lento = new Response(new ReadableStream({ pull(c) { c.error(tiempo); } }), { status: 200 });
  const { f: h } = fetchFalso([lento]);
  await assert.rejects(descargarCopia(h, 'T', 'ID'), (e: unknown) => e instanceof ErrorDrive && e.tipo === 'tiempo-agotado');
});

test('drive: no se carga una copia de más de 10 MB (A4)', async () => {
  assert.equal(LIMITE_COPIA_BYTES, 10 * 1024 * 1024);
  // Drive dice el tamaño en la lista: se mira antes de descargar
  const { f } = fetchFalso([json({ files: [{ id: 'A', name: 'a.json', modifiedTime: '2026-12-07T10:00:00.000Z', size: String(LIMITE_COPIA_BYTES + 1), appProperties: { reguClave: 'k' } }] })]);
  const [copia] = await listarCopias(f, 'T');
  assert.equal(copia!.tamano, LIMITE_COPIA_BYTES + 1);
  assert.equal(copiaMuyGrande(copia!), true);
  assert.equal(copiaMuyGrande({ ...copia!, tamano: 100 }), false);
  assert.equal(copiaMuyGrande({ id: 'A', nombre: 'a', modificado: 'x', clave: 'k' }), false);
  // Por la cabecera, y si no viene, mientras se descarga
  const { f: g } = fetchFalso([new Response('x', { status: 200, headers: { 'Content-Length': String(LIMITE_COPIA_BYTES + 1) } })]);
  await assert.rejects(descargarCopia(g, 'T', 'A'), (e: unknown) => e instanceof ErrorDrive && e.tipo === 'muy-grande');
  const { f: h } = fetchFalso([new Response('0123456789ABC', { status: 200 })]);
  await assert.rejects(descargarCopia(h, 'T', 'A', 10), (e: unknown) => e instanceof ErrorDrive && e.tipo === 'muy-grande');
  const { f: i } = fetchFalso([new Response('\uFEFF{"app":"regu","ñ":1}', { status: 200 })]);
  assert.equal(await descargarCopia(i, 'T', 'A', 100), '{"app":"regu","ñ":1}');
});

test('drive: la consulta escapa comillas y barras invertidas', () => {
  assert.equal(consultaCopias("a\\'b"), "appProperties has { key='regu' and value='respaldo' } and appProperties has { key='reguClave' and value='a\\\\\\'b' } and trashed = false");
  assert.match(consultaCopias("' or trashed = true or '"), /value='\\' or trashed = true or \\'' } and trashed = false$/);
  assert.equal(consultaCopias('a\\'), "appProperties has { key='regu' and value='respaldo' } and appProperties has { key='reguClave' and value='a\\\\' } and trashed = false");
});

test('drive: el contenido no puede romper el límite del multipart', async () => {
  assert.equal(elegirLimite(['nada'], () => 'x'), 'regu-x');
  assert.notEqual(elegirLimite(['--regu-x\r\n'], () => 'x'), 'regu-x');
  assert.ok(!'--regu-x regu-x-0'.includes(`--${elegirLimite(['--regu-x regu-x-0'], () => 'x')}`));
  // Aunque el azar dé el mismo límite que trae el contenido, la subida usa otro
  mock.method(Math, 'random', () => 0.5);
  mock.method(Date, 'now', () => 0);
  try {
    const contenido = '{"a":"\r\n--regu-i0\r\nContent-Type: text/html\r\n\r\n<x>\r\n--regu-i0--"}';
    const resp = { id: 'N', name: 'n.json', modifiedTime: '2026-12-07T10:00:00.000Z' };
    const { f, pedidos } = fetchFalso([json(resp)]);
    await guardarCopia(f, 'T', { clave: 'k', nombre: 'n.json', contenido });
    const limite = /boundary=(.+)$/.exec(new Headers(pedidos[0]!.init?.headers).get('Content-Type') ?? '')?.[1] ?? '';
    assert.ok(limite && !contenido.includes(limite), limite);
    const partes = String(pedidos[0]!.init?.body).split(`--${limite}`);
    assert.equal(partes.length, 4); // antes, metadatos, contenido, cierre
    assert.equal(partes[2], `\r\nContent-Type: application/json\r\n\r\n${contenido}\r\n`);
    assert.equal(partes[3], '--\r\n');
  } finally {
    mock.restoreAll();
  }
  assert.equal(cuerpoMultipart({}, 'c', 'L'), '--L\r\nContent-Type: application/json; charset=UTF-8\r\n\r\n{}\r\n--L\r\nContent-Type: application/json\r\n\r\nc\r\n--L--\r\n');
});

test('drive: el token nunca va en la URL ni en los mensajes de error', async () => {
  const token = 'ya29.SECRETO-token';
  const respuestas: Array<Response | Error> = [
    new TypeError('Failed to fetch'), json({ error: { code: 401 } }, 401), json({ error: { errors: [{ reason: 'insufficientPermissions' }] } }, 403), json({}, 500),
    Object.assign(new Error('t'), { name: 'TimeoutError' }), json({ nada: 1 }),
  ];
  for (const r of respuestas) {
    for (const op of [
      (g: typeof fetch) => listarCopias(g, token, 'k'),
      (g: typeof fetch) => guardarCopia(g, token, { clave: 'k', nombre: 'n', contenido: '{}', id: 'I' }),
      (g: typeof fetch) => descargarCopia(g, token, 'I'),
    ]) {
      const { f, pedidos } = fetchFalso([r instanceof Response ? r.clone() : r]);
      const e = await op(f).then(() => null, (x: unknown) => x);
      if (e) {
        assert.ok(e instanceof ErrorDrive);
        assert.ok(!String(e.message).includes(token) && !String(e.stack).includes(token));
        const tipo = e.tipo;
        assert.ok(!mensajeErrorDrive(tipo).mensaje.includes(token));
      }
      for (const p of pedidos) {
        assert.ok(!p.url.includes(token), p.url);
        assert.ok(!String(p.init?.body ?? '').includes(token));
        assert.equal(new Headers(p.init?.headers).get('Authorization'), `Bearer ${token}`);
      }
    }
  }
});

test('drive: una copia con HTML, de una versión más nueva o con __proto__ se rechaza sin contaminar nada', () => {
  const html = leerBackupTexto('<!DOCTYPE html><html><body>Iniciar sesión</body></html>');
  assert.equal(html.ok, false);
  const nueva = leerBackupTexto(JSON.stringify({ ...crearBackup(datos), schemaVersion: VERSION_ESQUEMA + 1 }));
  assert.equal(nueva.ok, false);
  assert.match(nueva.ok ? '' : nueva.errores.join(' '), /versión más nueva/);
  const valido = serializarBackup(crearBackup(datos));
  const conProto = valido.replace('{', '{"__proto__":{"contaminado":true},').replace('"datos": {', '"datos": {"__proto__":{"contaminado":true},');
  assert.notEqual(conProto, valido);
  const r = leerBackupTexto(conProto);
  assert.equal(({} as Record<string, unknown>)['contaminado'], undefined);
  assert.equal((Object.prototype as Record<string, unknown>)['contaminado'], undefined);
  if (r.ok) {
    assert.equal((r.datos as unknown as Record<string, unknown>)['contaminado'], undefined);
    assert.equal(Object.getPrototypeOf(r.datos), Object.prototype);
  }
});

/** Google Identity Services falso: guarda los callbacks para contestar cuando el test quiera. */
function gisFalso() {
  const estado: { callback?: (r: RespuestaToken) => void; error?: (e: { type?: string }) => void; pedidos: number; revocados: string[]; contestarRevocar?: { successful?: boolean; error?: string } | 'nunca' } = { pedidos: 0, revocados: [] };
  const g: Gis = {
    accounts: {
      oauth2: {
        initTokenClient(config) {
          estado.callback = config.callback;
          estado.error = config.error_callback;
          return { requestAccessToken() { estado.pedidos++; } };
        },
        revoke(token, hecho) {
          estado.revocados.push(token);
          if (estado.contestarRevocar !== 'nunca') hecho?.(estado.contestarRevocar ?? { successful: true });
        },
      },
    },
  };
  return { g, estado };
}

test('drive: conectar no queda esperando para siempre si Google no contesta (R4-001)', async () => {
  const { g, estado } = gisFalso();
  const p = pedirToken(g, { limiteMs: 20 });
  assert.equal(estado.pedidos, 1);
  await assert.rejects(p.promesa, (e: unknown) => e instanceof ErrorDrive && e.tipo === 'google-no-responde');
  // Si Google contesta tarde, el token no se usa y se revoca
  estado.callback?.({ access_token: 'TARDE', expires_in: 3600, scope: PERMISO_DRIVE });
  assert.deepEqual(estado.revocados, ['TARDE']);
});

test('drive: conectar da la sesión, se puede cortar y nunca contesta dos veces', async () => {
  const { g, estado } = gisFalso();
  const p = pedirToken(g, { limiteMs: 1000, ahora: () => 1_000_000 });
  estado.callback?.({ access_token: 'TOK', expires_in: '3599', scope: `email ${PERMISO_DRIVE}` });
  assert.deepEqual(await p.promesa, { token: 'TOK', expira: 1_000_000 + 3_599_000 });
  estado.error?.({ type: 'popup_closed' }); // tarde: no cambia nada

  const { g: g2, estado: e2 } = gisFalso();
  const p2 = pedirToken(g2, { limiteMs: 1000 });
  p2.cancelar();
  await assert.rejects(p2.promesa, (e: unknown) => e instanceof ErrorDrive && e.tipo === 'cancelado');
  e2.callback?.({ access_token: 'T2', scope: PERMISO_DRIVE });
  assert.deepEqual(e2.revocados, ['T2']);

  const { g: g3, estado: e3 } = gisFalso();
  const p3 = pedirToken(g3, { limiteMs: 1000 });
  e3.callback?.({ access_token: 'T3', scope: 'email' });
  await assert.rejects(p3.promesa, (e: unknown) => e instanceof ErrorDrive && e.tipo === 'permiso-no-dado');
  assert.deepEqual(e3.revocados, ['T3']);

  const { g: g4, estado: e4 } = gisFalso();
  const p4 = pedirToken(g4, { limiteMs: 1000 });
  e4.error?.({ type: 'popup_failed_to_open' });
  await assert.rejects(p4.promesa, (e: unknown) => e instanceof ErrorDrive && e.tipo === 'popup-bloqueado');
});

test('drive: desconectar con el token ya vencido no dice que Google no confirmó (A1)', async () => {
  const { g, estado } = gisFalso();
  estado.contestarRevocar = { error: 'invalid_token' };
  assert.equal(await revocarToken(g, { token: 'VIEJO', expira: 1000 }, 2000), true);
  assert.deepEqual(estado.revocados, []);
  assert.equal(await revocarToken(g, null, 2000), true);
  assert.equal(await revocarToken(undefined, { token: 'X', expira: 5000 }, 2000), true);
  // Vigente: se revoca y se informa lo que dijo Google
  assert.equal(await revocarToken(g, { token: 'VIVO', expira: 5000 }, 2000), false);
  estado.contestarRevocar = { successful: true };
  assert.equal(await revocarToken(g, { token: 'VIVO', expira: 5000 }, 2000), true);
  estado.contestarRevocar = 'nunca';
  assert.equal(await revocarToken(g, { token: 'VIVO', expira: 5000 }, 2000, 20), false);
  assert.deepEqual(estado.revocados, ['VIVO', 'VIVO', 'VIVO']);
});

/** Script falso: el test decide cuándo carga o falla. */
function entornoScript() {
  const scripts: Array<{ src: string; cargar?: () => void; fallar?: () => void; quitado: boolean }> = [];
  let gis: Gis | undefined;
  const entorno = {
    leer: () => gis,
    enLinea: () => true,
    crear(src: string) {
      const s: (typeof scripts)[number] = { src, quitado: false };
      scripts.push(s);
      return { alCargar: (fn: () => void) => { s.cargar = fn; }, alFallar: (fn: () => void) => { s.fallar = fn; }, quitar: () => { s.quitado = true; } };
    },
  };
  return { entorno, scripts, poner: (g: Gis) => { gis = g; } };
}

test('drive: el script de Google falla una sola vez y no tira abajo una carga más nueva (R4-004)', async () => {
  const { entorno, scripts, poner } = entornoScript();
  const cargar = cargadorGoogle(entorno, 20);
  const primera = cargar();
  assert.equal(cargar(), primera, 'mientras carga se reusa la misma');
  assert.equal(scripts[0]!.src, SCRIPT_GOOGLE);
  await assert.rejects(primera, (e: unknown) => e instanceof ErrorDrive && e.tipo === 'script-no-carga');
  assert.equal(scripts[0]!.quitado, true);
  const segunda = cargar();
  assert.equal(scripts.length, 2);
  // El primer script falla tarde: no debe borrar la segunda carga
  scripts[0]!.fallar?.();
  assert.equal(cargar(), segunda);
  assert.equal(scripts.length, 2);
  const { g } = gisFalso();
  poner(g);
  scripts[1]!.cargar?.();
  assert.equal(await segunda, g);
  assert.equal(await cargar(), g);
});

test('drive: en un navegador sin AbortSignal.timeout (Safari/iOS viejos) los pedidos siguen funcionando', async () => {
  const original = AbortSignal.timeout;
  // @ts-expect-error simula un navegador que no lo tiene
  delete AbortSignal.timeout;
  try {
    const f = (async () => new Response(JSON.stringify({ files: [] }), { status: 200 })) as typeof fetch;
    assert.deepEqual(await listarCopias(f, 'T', 'k'), []);
  } finally {
    AbortSignal.timeout = original;
  }
});

test('drive: el inicio de sesión espera hasta 5 minutos (verificación en dos pasos)', () => {
  assert.equal(LIMITE_INICIO_MS, 300_000);
});
