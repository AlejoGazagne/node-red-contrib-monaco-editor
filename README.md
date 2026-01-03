# node-red-contrib-monaco-editor

Nodo para Node-RED que **genera una página HTML** con Monaco Editor (un “editor completo”) y permite:

- Resaltado y validación nativa de Monaco para **JavaScript / JSON / HTML / CSS**.
- Selector de archivos (dropdown) alimentado por un endpoint `.../files`.
- Carga y guardado mediante endpoints HTTP configurables.
- Autenticación opcional para esos endpoints: **none / basic / bearer / querytoken**.

Este repositorio incluye un flujo de ejemplo listo para importar: `flujo-editor-completo.json`.

## Requisitos

- Node-RED `>= 2.0.0`
- Node.js `>= 12`

## Instalación

```bash
cd ~/.node-red
npm install node-red-contrib-monaco-editor
```

Reinicia Node-RED y busca el nodo `monaco-editor`.

### Dependencias opcionales (Monaco local vs CDN)

En `package.json`, `express` y `monaco-editor` están como `optionalDependencies`.

- Si están instaladas, el nodo monta Monaco localmente desde `node_modules` en `/monaco-vs` y define workers locales.
- Si no están (por ejemplo, instalaste con `--no-optional`), el editor carga Monaco desde CDN (cdnjs) automáticamente.

## Qué genera el nodo

El nodo produce en `msg.payload` un HTML completo (una página) que incluye:

- Monaco editor con tema `vs-dark`
- Indicador de estado (cargando / listo / error)
- Indicador de lenguaje
- Selector de archivos
- Botones **Guardar** y **Recargar**
- Aviso de “cambios sin guardar”

## Configuración del nodo

### Precedencia de configuración

Para cada campo, el nodo aplica esta precedencia:

1. `msg.<campo>` (tiempo de ejecución)
2. Campo configurado en la UI del nodo
3. Default / heurística

### Campos usados por el código

| Campo UI | `msg.*` | Descripción |
|---|---|---|
| Tipo de contenido | `msg.type` | `js`, `json`, `html`, `css` o `none` (sin definir) |
| Endpoint GET | `msg.endpointget` | Endpoint para cargar contenido (ej: `/api/load`) |
| Endpoint SET | `msg.endpointset` | Endpoint para guardar contenido (ej: `/api/save`) |
| Archivo de contenido | `msg.pathtocontent` | Ruta local a un archivo para precargar (server-side) |
| Tipo de autenticación | `msg.authtype` | `none`, `basic`, `bearer`, `querytoken` |
| Usuario | `msg.basicuser` | Para Basic Auth |
| Contraseña | `msg.basicpass` | Para Basic Auth |
| Token | `msg.authtoken` | Para Bearer o Query Token |
| Parámetro token | `msg.tokenParam` | Nombre del parámetro en query string (default `token`) |

Notas:

- `msg.payload` (o `msg.content`) se usa como **contenido inicial** del editor. Si `msg.payload` está definido aunque sea `''`, se respeta.
- Si **no** viene `msg.payload` ni `msg.content` y sí existe `pathtocontent`, el nodo intenta leer ese archivo con `fs.readFileSync()` para precargar.

### Campos presentes en la UI pero no usados aún

En la UI existen `syntaxprovider` y `extension`, pero **no tienen efecto actualmente** en el runtime del nodo (quedan como placeholders para futuras mejoras).

## Contrato de endpoints (lo que espera el editor)

### 1) Endpoint de lista (derivado)

El HTML deriva automáticamente un endpoint de lista así:

```js
endpointFiles = endpointGet.replace('/load', '/files')
```

Por eso, el patrón recomendado es usar un `endpointget` que termine en `/load` y tener `/files` en el mismo “namespace”.

Respuesta aceptada:

- `{ "files": [...] }`, o
- `[...]` directamente

Donde cada item puede ser un string (`"script.js"`) o un objeto con `name` (`{ "name": "script.js" }`).

### 2) GET de carga

`GET <endpointget>?filename=<nombre>`

La respuesta JSON puede ser:

- `{ "content": "..." }` (recomendado)
- `{ "code": "..." }` (compatibilidad)
- o un string/JSON que el editor convertirá a string

### 3) POST de guardado

`POST <endpointset>?filename=<nombre>` con body JSON:

```json
{ "content": "...", "code": "...", "filename": "..." }
```

El editor considera éxito si `response.ok`.

## Autenticación (cómo la aplica el editor)

El editor usa la auth **solo** para hablar con tus endpoints (`files/load/save`).

- `basic`: agrega header `Authorization: Basic ...`
- `bearer`: agrega header `Authorization: Bearer ...`
- `querytoken`: agrega `?<tokenParam>=<token>` a la URL

Si no seteás `authtype`, el nodo hace heurística:

1. Si hay `basicuser` y `basicpass` → `basic`
2. Si hay `authtoken` y se definió `tokenParam` → `querytoken`
3. Si hay `authtoken` → `bearer`
4. Caso contrario → `none`

## Detección de lenguaje por extensión

Cuando seleccionás un archivo en el dropdown, el editor cambia el lenguaje según la extensión:

- `.js` → `javascript`
- `.json` → `json`
- `.html` / `.htm` → `html`
- `.css` → `css`

Cualquier otra extensión cae en `javascript`.

> Nota: esto solo afecta al resaltado/validación del editor. En el flujo de ejemplo se listan extensiones “extra” (p. ej. `.ejs`, `.hbs`), pero el editor las tratará como `javascript`.

## Flujo de ejemplo: `flujo-editor-completo.json`

Este archivo es un export de Node-RED que crea un **mini backend** para:

- Servir la página del editor (`/editor`)
- Listar archivos (`/api/files`)
- Cargar contenido (`/api/load`)
- Guardar contenido (`/api/save`)

### 1) `/editor` (GET)

Cadena:

`http in (/editor)` → `function (Configurar Editor)` → `monaco-editor` → `http response`

La función `Configurar Editor`:

- Setea `msg.endpointget = /api/load` y `msg.endpointset = /api/save`.
- Lee parámetros query para decidir auth:
  - `?authtype=basic&basicuser=...&basicpass=...`
  - `?authtype=bearer&authtoken=...`
  - `?authtype=querytoken&authtoken=...&tokenParam=token`
- Setea `msg.payload = ''` para que el editor arranque vacío.

### 2) `/api/files` (GET)

Devuelve una lista **estática** de archivos (hardcodeada en el function node). El editor acepta:

- `{ "files": [...] }` o
- `[...]`

En el ejemplo, antes de responder pasa por `Validar Autenticación`.

### 3) `/api/load` (GET)

Lee `?filename=...`, valida seguridad (no `..`, no `/`, etc) y restringe extensiones permitidas:

`['.js', '.css', '.html', '.json', '.txt', '.md']`

Luego lee desde disco con un `file in` en:

`/home/alejo/.node-red/user-scripts/<filename>`

y responde:

```json
{ "content": "...", "filename": "...", "isNew": false }
```

### 4) `/api/save` (POST)

Recibe JSON con `content` y el `filename` (por query o body), aplica las mismas validaciones de seguridad/extensión, y escribe el archivo en:

`/home/alejo/.node-red/user-scripts/<filename>`

Luego responde:

```json
{ "success": true, "filename": "..." }
```

### Autenticación del ejemplo

El flujo incluye una “base de credenciales” hardcodeada en los nodos `Validar Autenticación` (se repite para `/api/files`, `/api/load`, `/api/save`). Soporta:

- Basic: `admin/admin123` y `editor/edit456`
- Bearer tokens (ejemplos): `secret-token-123`, `api-key-xyz-789`
- Query tokens (ejemplo): `?token=query-token-aaa` (y otros)

Nota: en el ejemplo, si no hay auth, igualmente permite acceso (“Permitir para pruebas”). En un entorno real, conviene exigir auth o restringir por `httpNodeAuth`/reverse proxy.

## Seguridad y buenas prácticas

- No expongas `/api/save` a internet sin autenticación fuerte.
- Evitá tokens por query string si podés (quedan en logs/historial). Preferí Bearer por header.
- Ajustá `baseDir` del flujo de ejemplo a una ruta adecuada para tu entorno.

## Licencia

MIT
