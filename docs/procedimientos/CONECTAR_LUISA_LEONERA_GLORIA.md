# Conectar La Luisa, La Leonera y Gloria

Procedimiento para pasar estas plantas de **borrador** a **conectadas**, cuando el integrador
publique sus tags en el PLC maestro / OPC UA. Se puede hacer una planta a la vez.

**Material de partida:**
- El bloque `borrador` de cada planta en `apps/api/config/opc_mapping.json`: ya trae los buffers,
  los índices y las señales, con los GUID en `null`.
- Los tags que se pidieron al integrador: `docs/plc/TAGS_LUISA_LEONERA_GLORIA.md`.
- El precedente de Cabuyo (diciembre de 2026):
  - `0923667`: nivel y volumen del tanque.
  - `cefcaaf`: rango operativo.
  - `8e03177`: avisos intermedios de nivel.
  - `411d87e`: apertura que el PLC no envía.

**Reglas que no cambian:**
- **No correr `npm run generate:mapping`.** Borra las válvulas de Cabuyo y devuelve el nsUri a `AQUATECH`.
- **No escribir nada en el PLC.** UaExpert se usa solo para leer.
- **No usar `ptap-deploy.sh`.**
- Las válvulas quedan **sin mando** (`writable: false`). Encender el mando es otro paso, con prueba en
  campo y autorización de Operación, como la Fase 4 de Cabuyo.

| Planta | `plantId` | Token | Tanque |
|---|---|---|---|
| La Luisa | `luisa` | `LUISA` | no |
| La Leonera | `leonera` | `LEONERA` | sí: `tank1Level` en `[5]`, `tank1Volume` en `[6]` |
| Gloria | `gloria` | `GLORIA` | no |

En los comandos, `<SITIO>` es el token y `<planta>` es el `plantId`.

---

## A. Antes de empezar

### Paso 1. Comprobar los requisitos

- El integrador avisó que los tags están publicados, y entregó lo pedido en
  `TAGS_LUISA_LEONERA_GLORIA.md` (sección 3).
- El operador de la planta entregó los datos de campo (sección G de este documento). Sin rangos, la
  planta se conecta igual, pero sin avisos de rango ni % de llenado.
- **La API de la VM debe estar desplegada desde `22c107c` o un commit posterior.** Los motivos:
  - el mapping lleva el bloque `borrador` de las plantas que aún no se conectan;
  - lleva los `opWarnLevels` de Cabuyo;
  - una API anterior no los entiende, y su schema rechaza el mapping al editarlo desde la app.

  Cómo comprobarlo está en el paso 13.

---

## B. Verificar en UaExpert que los tags existen y tienen datos

### Paso 2. Conectarse y ubicar el namespace

1. Conectarse al servidor OPC UA del PLC maestro por la VPN. Usar, si existe, un usuario **de solo lectura**.
2. En *Address Space*, ir a `Root › Objects › Server › NamespaceArray` y arrastrarlo a *Data Access View*.
3. Anotar en qué posición está `AQUATECH4`, por ejemplo la 3. Es el número `ns=` que mostrará UaExpert.
   **En el mapping no se escribe**: el mapping guarda `nsUri: "AQUATECH4"`, y la API resuelve el número
   en cada conexión.

> En *Data Access View* no hagas doble clic sobre la columna *Value*: así se escribe un valor en el PLC.

### Paso 3. Buscar los 6 tags de la planta y anotar su NodeId

Buscar en el árbol (o con *Find*) cada nombre exacto:

| Tag | Tipo y tamaño esperados |
|---|---|
| `REAL_IN_<SITIO>` | Float, arreglo de 30 |
| `INT_IN_<SITIO>` | Int16, arreglo de 10 |
| `INT_OUT_<SITIO>` | Int16, arreglo de 10 |
| `MSG_READ_<SITIO>` | MESSAGE |
| `MSG_READ_INT_<SITIO>` | MESSAGE |
| `MSG_WRITE_INT_<SITIO>` | MESSAGE |

Para cada uno, seleccionarlo y leer el panel *Attributes*:

- **NodeId:** aparece como `ns=3;g=95602685-4CD8-F2A1-4522-AA3CA25C6850`. En el mapping va **sin**
  `ns=3;` y con el prefijo `g=`: `"identifier": "g=95602685-4CD8-F2A1-4522-AA3CA25C6850"`.
  El validador rechaza un identifier con `ns=`.
- **DataType** y **ArrayDimensions**: deben coincidir con `dataType` y `arrayLength` del borrador. Si el
  tamaño es otro, se corrige `arrayLength`, y ningún índice puede quedar fuera.
- Si un nombre no existe o es distinto (por ejemplo `LA_LUISA`), parar y pedir al integrador el nombre
  exacto. No adivinarlo.

### Paso 4. Comprobar que llegan datos y que los índices son los de la ficha

1. Arrastrar `REAL_IN_<SITIO>`, `INT_IN_<SITIO>` e `INT_OUT_<SITIO>` a *Data Access View*.
2. Comprobar:
   - *StatusCode* en `Good`;
   - *SourceTimestamp* reciente, y que se mueve con el periodo de la MSG;
   - que no está todo en cero.
3. **Con el operador al teléfono, o con una foto de la HMI del mismo momento**, comparar índice por índice:

   | Índice | Qué debe ser | Lo que pasó en Cabuyo |
   |---|---|---|
   | `REAL_IN[0]` | caudal de salida (l/s) | la ficha decía [7]: estaban cruzados (2026-12-03) |
   | `REAL_IN[7]` | caudal de entrada (l/s) | |
   | `REAL_IN[12]` | presión de entrada (psi) | |
   | `REAL_IN[16]` | apertura de la válvula de salida (%) | llega en 0 con agua saliendo |
   | `REAL_IN[5]` / `[6]` | nivel (m) / volumen (m³), solo La Leonera | se confirmó con dos lecturas: volumen / nivel daba ≈ 10,3 m² los dos días |
   | `INT_IN[1]` | estado de la válvula de entrada: 1 abierta, 2 cerrada, 16 falla | |
   | `INT_OUT[0]` / `[1]` | mando de la entrada / consigna de la salida | anotar el valor; **no escribir** |

4. Anotar fecha, hora y los valores leídos: van a la `_nota` de cada señal.
5. Si un índice no cuadra, se corrige en el mapping solo con la confirmación del operador o del
   integrador, como en Cabuyo.

### Paso 5. Anotar los bits de estado de la MSG principal

Expandir `MSG_READ_<SITIO>` y buscar sus miembros `DN`, `ER` y `TO`, que son los bits de hecho, error y
tiempo agotado. Anotar el NodeId de cada uno, como en el paso 3.

- Si aparecen los tres, la conexión de la planta se declara `mapped` (paso 7).
- Si no aparecen, se deja `unmapped`, igual que Cabuyo hoy, y se pide al integrador.

---

## C. Cambiar el mapping (en el PC, rama `guido`)

### Paso 6. Subir el borrador al nivel de la planta

> ⚠ comando no probado: verificar antes de usar.

Desde `C:\monitor-ptap-ramas\apps\api`, en PowerShell (cambiar `luisa` por la planta que se conecta):

```powershell
node -e "const fs=require('fs'),f='config/opc_mapping.json';const d=JSON.parse(fs.readFileSync(f,'utf8'));const p=d.plants.find(x=>x.plantId==='luisa');if(!p.borrador)throw new Error('sin borrador');p.opcBuffers=p.borrador.opcBuffers;p.connection=p.borrador.connection;p.signals=p.borrador.signals;delete p.borrador;fs.writeFileSync(f,JSON.stringify(d,null,2)+'\n')"
git diff --stat
```

El comando mueve `opcBuffers`, `connection` y `signals` del borrador a la planta y borra el bloque
`borrador`. Los GUID siguen en `null`, así que **`validate:mapping` falla a propósito** hasta completar
el paso 7. Eso impide publicar una planta con nodos vacíos.

### Paso 7. Completar los campos

**Buffers:** poner el `identifier` de cada uno con el GUID del paso 3. Revisar `arrayLength` y `dataType`.

**Conexión:** si hay DN, ER y TO (paso 5):

```json
"connection": {
  "sourceBuffer": "MSG_READ_LUISA",
  "done":    { "nsUri": "AQUATECH4", "identifier": "g=<GUID de DN>" },
  "error":   { "nsUri": "AQUATECH4", "identifier": "g=<GUID de ER>" },
  "timeout": { "nsUri": "AQUATECH4", "identifier": "g=<GUID de TO>" },
  "mappingStatus": "mapped",
  "confidence": "confirmed"
}
```

Si no los hay, se deja como viene del borrador: `done`, `error` y `timeout` en `null`, con `unmapped`.

**Señales.** Revisar campo por campo:

| Campo | Qué poner |
|---|---|
| `index` | el confirmado en el paso 4 |
| `unit` | `l/s`, `psi`, `m`, `m³` o `%`. Si el PLC manda otra unidad (bar, mA, cuentas), parar: Aquora no escala |
| `min` / `max` | validez física, **no** el rango operativo: caudal 0–1000, presión −15–232, nivel 0–5 (o la altura del sensor), apertura 0–100 |
| `opMin` / `opMax` | solo si el operador los entregó (sección G). En el nivel del tanque, `opMax` es la altura de tanque lleno: da el % de llenado |
| `opWarnLevels` | solo en `tank1Level` y solo si el operador pide alarmas intermedias (como Cabuyo, `8e03177`) |
| `confidence` | `confirmed` si se verificó en el paso 4; si no, `estimated` |
| `writable` | **`false`** en `valve1` y `valve2`. En `write.readBack`, **`stateVerified: false`** |
| `stateTrusted` | `valve2State`: `false` hasta que el integrador confirme la codificación en campo. `valve1Position`: `false` si `[16]` llega en 0 con agua saliendo (como Cabuyo, `411d87e`) |
| `_nota` | quién lo confirmó, cuándo y qué se leyó. Sin `_nota` nadie sabrá de dónde salió el dato |

**Ejemplo: La Luisa** (fragmento, después de los pasos 6 y 7):

```json
{
  "plantId": "luisa",
  "displayName": "La Luisa",
  "displayNameProvisional": true,
  "opcBuffers": {
    "realIn":  [{ "browseName": "REAL_IN_LUISA",  "node": { "nsUri": "AQUATECH4", "identifier": "g=<GUID>" }, "arrayLength": 30, "dataType": "Float" }],
    "intIn":   [{ "browseName": "INT_IN_LUISA",   "node": { "nsUri": "AQUATECH4", "identifier": "g=<GUID>" }, "arrayLength": 10, "dataType": "Int16" }],
    "intOut":  [{ "browseName": "INT_OUT_LUISA",  "node": { "nsUri": "AQUATECH4", "identifier": "g=<GUID>" }, "arrayLength": 10, "dataType": "Int16" }],
    "msgRead": [
      { "browseName": "MSG_READ_LUISA",     "node": { "nsUri": "AQUATECH4", "identifier": "g=<GUID>" }, "arrayLength": null, "dataType": "MESSAGE" },
      { "browseName": "MSG_READ_INT_LUISA", "node": { "nsUri": "AQUATECH4", "identifier": "g=<GUID>" }, "arrayLength": null, "dataType": "MESSAGE" }
    ],
    "msgWrite": [{ "browseName": "MSG_WRITE_INT_LUISA", "node": { "nsUri": "AQUATECH4", "identifier": "g=<GUID>" }, "arrayLength": null, "dataType": "MESSAGE" }]
  },
  "connection": { "sourceBuffer": "MSG_READ_LUISA", "done": null, "error": null, "timeout": null, "mappingStatus": "unmapped", "confidence": "estimated" },
  "signals": [
    { "buffer": "realIn", "index": 7, "domainKey": "inletFlow1", "label": "Caudal de entrada",
      "_nota": "Confirmado con la HMI de campo el <fecha> (<quién>): REAL_IN_LUISA[7] = <valor> l/s.",
      "unit": "l/s", "min": 0, "max": 1000, "opMin": <del operador>, "opMax": <del operador>,
      "mappingStatus": "mapped", "confidence": "confirmed", "writable": false },
    { "buffer": "realIn", "index": 0, "domainKey": "outletFlow1", "label": "Caudal de salida",
      "unit": "l/s", "min": 0, "max": 1000, "mappingStatus": "mapped", "confidence": "confirmed", "writable": false },
    "… inletPressure1 [12], valve1Position [16], valve2State INT_IN_LUISA[1], valve2 INT_OUT_LUISA[0] y valve1 INT_OUT_LUISA[1], tal como vienen del borrador …"
  ]
}
```

**Ejemplo: La Leonera.** Igual que La Luisa con el token `LEONERA`, más el tanque:

```json
{ "buffer": "realIn", "index": 5, "domainKey": "tank1Level", "label": "Nivel tanque 1",
  "_nota": "FUENTE: <operador>, <fecha>. REAL_IN_LEONERA[5] = <nivel> m y [6] = <volumen> m³ (razón ≈ <área> m²). opMax <altura lleno> m y opMin <mínimo> m entregados por <encargado>.",
  "unit": "m", "min": 0, "max": <altura del sensor>, "opMin": <mínimo de servicio>, "opMax": <altura de tanque lleno>,
  "opWarnLevels": [<nivel de aviso amarillo>, { "level": <nivel>, "severity": "critical", "label": "estado crítico" }],
  "mappingStatus": "mapped", "confidence": "confirmed", "writable": false },
{ "buffer": "realIn", "index": 6, "domainKey": "tank1Volume", "label": "Volumen tanque 1",
  "unit": "m³", "min": 0, "max": 10000, "mappingStatus": "mapped", "confidence": "confirmed", "writable": false }
```

`opMin` tiene que ser menor que `opMax`, y cada `opWarnLevels` tiene que quedar entre los dos. Si el
operador no pidió alarmas intermedias, se quita `opWarnLevels`.

**Ejemplo: Gloria.** Igual que La Luisa con el token `GLORIA` y sin tanque. Si la HMI muestra la
válvula de entrada cerrada, `INT_IN_GLORIA[1]` debe leer `2`. Si lee otra cosa, `valve2State` queda
con `stateTrusted: false` y se anota en la `_nota`.

### Paso 8. Ajustar el escenario del simulador y los tests con listas fijas

| Archivo | Cambio |
|---|---|
| `apps/api/fixtures/sim-scenarios/produccion.json` | quitar la planta de `promoverBorradores` (si queda vacía, quitar la clave). Sus `initialValues` siguen valiendo |
| `apps/api/test/plantas-en-integracion.test.ts` | pasarla de `PENDIENTES` a `INTEGRADAS` |
| `apps/api/test/borrador-plantas.test.ts` | quitarla de `EN_INTEGRACION` |
| `apps/api/test/ficha-integrador-sim.test.ts` | revisar las plantas pendientes y sus aserciones |
| `apps/api/test/command-mapping.test.ts` | `conCanal` sube de 11 a 12, 13 o 14, y revisar las listas de válvulas |
| `apps/api/test/tank-autonomy.test.ts` | con La Leonera conectada, 18 tanques en vez de 17 |
| `apps/api/test/rangos-operativos.test.ts` | añadir los `opMin`/`opMax` entregados por el operador |
| `apps/api/scripts/generate-mapping.ts` | añadir el sitio a `SITES`, `ORDER`, `SLUG` y `DISPLAY`, para que una regeneración futura no la borre |
| `tools/plc-discovery` | tokens del sitio (ficha `PLANTAS_NUEVAS…`, sección 6) |

---

## D. Validar en local

### Paso 9. Validación y tests

Desde `C:\monitor-ptap-ramas`, en PowerShell:

```powershell
npm run validate:mapping -w @ptap/api      # debe decir: opc_mapping.json válido (14 plantas)
npm run lint
npm run typecheck
npm test                                    # seguridad, API y app
```

- Si `validate:mapping` falla, el mensaje dice la planta y la señal. Los errores típicos son:
  - un GUID en `null` o con `ns=`;
  - un índice repetido;
  - `opMin >= opMax`;
  - un `opWarnLevels` fuera de rango.
- `npm run generate:catalog -w @ptap/api` regenera `docs/DATA_CATALOG.md`. **Revisar su diff antes de
  guardarlo**: hoy borra un texto escrito a mano sobre San Antonio y El Quijote.

### Paso 10. Ver la planta en la app local, con el simulador

En dos ventanas de PowerShell, desde `C:\monitor-ptap-ramas`:

```powershell
npm run dev:sim -- produccion     # ventana 1: API contra el PLC SIMULADO (pide MySQL local)
npm run web                       # ventana 2: web en http://localhost:8082
```

Entrar con un usuario local y comprobar la planta:
- **Tablero:** ya no dice «EN INTEGRACIÓN». Las tarjetas muestran los valores de prueba del escenario
  (en La Leonera, el tanque con su %).
- **Electroválvulas:** las dos válvulas se ven con su estado y **sin botones de mando**.

`dev:sim` nunca toca el PLC real ni la VM. Los dos scripts existen con esos nombres en el `package.json` de
la raíz: `dev:sim` llama a `tsx scripts/dev-sim.ts` de `apps/api`, y `web` a `expo start --web --port 8082`
de `apps/mobile`.

### Paso 11. Commit y paquete

> ⚠ comando no probado: verificar antes de usar.

Con el OK del responsable:
1. Commit en `guido`, por ejemplo `feat(mapping): conectar La Luisa al PLC maestro`.
2. Push.
3. `yosh --ff-only` y push.

Después, sacar los dos archivos **del commit**, no de la carpeta de trabajo:

```powershell
$C = git rev-parse HEAD
cmd /c "git show ${C}:apps/api/config/opc_mapping.json > C:\temp\opc_mapping.json"
cmd /c "git show ${C}:apps/api/config/opc_mapping.schema.json > C:\temp\opc_mapping.schema.json"
Get-FileHash C:\temp\opc_mapping.json, C:\temp\opc_mapping.schema.json -Algorithm SHA256
```

> La redirección va por `cmd`, que copia los bytes tal cual. En PowerShell 5.1, `>` y `Set-Content`
> cambian la codificación (UTF-16 o BOM) y el JSON dejaría de ser el del commit. Anotar los dos sha256:
> se comprueban en la VM.

---

## E. Publicar en la VM

Solo cambian el mapping y, si hace falta, el schema. **No** hay release nueva, migración ni web.

**Cómo ejecutar en la VM:**
- Copiar y ejecutar **una línea a la vez**, y revisar su salida antes de pasar a la siguiente.
- Ningún comando de este procedimiento usa `sudo`. Si alguna vez hiciera falta uno, ejecutar `sudo -v`
  **justo antes de ese comando**, no al empezar la sesión.
- Las variables (`PROD`, `CFG`, `E`, `B`, `v`) viven en la sesión: si se abre otra, repetir las líneas
  de variables del paso 13.

**Rutas de producción (confirmadas el 2026-12-18):**
- La API corre en PM2 con cwd `~/monitor-ptap/apps/api`.
- Lee el mapping de `~/monitor-ptap/apps/api/config/opc_mapping.json`. Ese archivo está **editado a mano
  en la VM y no está versionado**.
- Lee el schema de la misma carpeta: `~/monitor-ptap/apps/api/config/opc_mapping.schema.json`. El código
  (`mapping-override.service.ts` y `opc-mapping.loader.ts`) busca primero las variables
  `OPC_MAPPING_SCHEMA_PATH` y `OPC_MAPPING_PATH`, y si no existen usa `config/` bajo el cwd.

### Paso 12. PC: subir los archivos (PowerShell)

```powershell
scp -O -P 7401 C:\temp\opc_mapping.json C:\temp\opc_mapping.schema.json xpertic_app@181.204.165.66:~/
```

Sin `-O` falla, porque SFTP está deshabilitado en la VM.

### Paso 13. VM: comprobar la API activa y el mapping actual

Todo lo que sigue va en la VM, como `xpertic_app`:

Variables de la sesión:

```sh
umask 077
PROD=~/monitor-ptap
CFG=~/monitor-ptap/apps/api/config
E=~/monitor-ptap/.env
v(){ grep -E "^$1=" "$E" | tail -1 | cut -d= -f2- | tr -d "\"'"; }
B=~/backups/$(date +%Y%m%d)-conectar
mkdir -p -m 700 "$B"
```

Comprobaciones:

```sh
pm2 describe ptap-api | grep -E 'status|exec cwd'
grep -c '^OPC_MAPPING' ~/monitor-ptap/.env
sha256sum "$CFG/opc_mapping.json" "$CFG/opc_mapping.schema.json"
sha256sum ~/opc_mapping.json ~/opc_mapping.schema.json
diff "$CFG/opc_mapping.json" ~/opc_mapping.json | less
pm2 logs ptap-api --lines 300 --nostream --no-color | grep "NodeIds resueltos" | tail -1
```

- `pm2 describe`: `status` en `online` y `exec cwd` en `/home/xpertic_app/monitor-ptap/apps/api`. Solo se
  usa para **comprobar** el cwd: la ruta del mapping es fija, la de arriba.
- `grep -c '^OPC_MAPPING'` debe dar `0`: ninguna variable cambia la ruta del mapping ni la del schema.
  Si da otro número, parar: la API lee otro archivo.
- Los sha256 de `~/` deben ser los anotados en el paso 11.
- **El `diff`**: como el mapping de producción está editado a mano, **revisar cada diferencia**. Deben
  aparecer solo los cambios de las plantas que se conectan. Si hay ajustes hechos a mano en la VM que no
  están en el repo, **parar**: llevarlos primero al repo, con commit, y volver a armar el archivo. Si no,
  el paso 15 los borraría.
- La última línea da la cifra de «NodeIds resueltos» de **antes**: anotarla.
- La API activa tiene que ser de `22c107c` o posterior (paso 1). Confirmarlo en el registro del último
  despliegue de `docs/DESPLIEGUE_VM.md`. Si es anterior, **parar** y desplegar primero API y web con ese
  procedimiento.

### Paso 14. VM: respaldo

```sh
cp -a "$CFG/opc_mapping.json" "$B/opc_mapping.antes.json"
cp -a "$CFG/opc_mapping.schema.json" "$B/opc_mapping.schema.antes.json"
pm2 describe ptap-api > "$B/pm2-describe.txt"
cp -a ~/.pm2/dump.pm2 "$B/"
MYSQL_PWD=$(v DB_PASSWORD) mysqldump --no-tablespaces -h "$(v DB_HOST)" -P "$(v DB_PORT)" -u "$(v DB_USER)" --single-transaction --routines "$(v DB_NAME)" | gzip > $B/db.sql.gz && zcat $B/db.sql.gz | tail -1
chmod -R go-rwx "$B"
ls -l "$B"
sha256sum "$B/opc_mapping.antes.json"
```

- Las variables `DB_*` salen de `~/monitor-ptap/.env` con la función `v` del paso 13. Si una clave
  aparece repetida, se toma la última.
- La línea del `mysqldump` debe terminar mostrando `-- Dump completed …`. Si no lo muestra, el respaldo
  está incompleto: **parar** y no seguir al paso 15.
- Sin `--no-tablespaces` falla, porque el usuario no tiene el privilegio `PROCESS`.
- El comando no imprime la contraseña. **No** hacer `cat` del `.env`.

### Paso 15. VM: instalar el mapping

```sh
~/.local/node-v26.12.1/bin/node -e "JSON.parse(require('fs').readFileSync(process.argv[1],'utf8'))" ~/opc_mapping.json && echo "JSON ok"
install -m 644 ~/opc_mapping.json "$CFG/opc_mapping.json"
install -m 644 ~/opc_mapping.schema.json "$CFG/opc_mapping.schema.json"
sha256sum "$CFG/opc_mapping.json" "$CFG/opc_mapping.schema.json"     # los del paso 11
```

La API en marcha no lee el archivo hasta reiniciarse. **Entre este paso y el siguiente no guardar
correcciones de mapeo desde la app.**

### Paso 16. VM: reiniciar `ptap-api` y revisar el log

```sh
pm2 restart ptap-api                     # conserva el entorno con el que arrancó
sleep 30
pm2 status ptap-api
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4000/api/health     # 200
pm2 logs ptap-api --lines 300 --nostream --no-color | grep -E "NodeIds resueltos|Subscription lista|BridgeStatus|faulted|BadNodeId|LUISA|LEONERA|GLORIA"
```

Debe salir:
- «NodeIds resueltos: **N/N (faulted: 0)**», donde N es la cifra de antes (paso 13) **más 3 por cada
  planta conectada**: REAL_IN, INT_IN e INT_OUT, porque las MSG no se suscriben. En el repo de hoy son
  42, así que serían 45, 48 o 51.
- «Subscription lista: … MonitoredItems» con la cifra que corresponde.
- `BridgeStatus … → Connected`.
- **Ningún** `BadNodeIdUnknown` ni buffer `faulted` con `LUISA`, `LEONERA` o `GLORIA`.

Si aparece un buffer `faulted`, el GUID de ese tag está mal: ir al paso 18.

### Paso 17. Revisar la web

En `https://aquora.xpertic.co`, con recarga forzada. **Solo mirar, no pulsar botones de mando:**

- La planta ya no dice «EN INTEGRACIÓN»: muestra «EN VIVO» o «ESTABLE».
- **Tablero:** caudal de entrada y de salida, presión y (en La Leonera) el tanque con nivel, volumen y %.
  Comparar con la HMI en el mismo momento.
- **Electroválvulas:** las dos válvulas con su estado y **sin** botones Abrir, Cerrar ni «Ajustar apertura».
- Las demás plantas, Cabuyo incluida, igual que antes.
- En la campana no deben llegar avisos falsos. Un aviso de rango en los primeros minutos indica un
  `opMin`/`opMax` mal puesto.

Anotar en `docs/DESPLIEGUE_VM.md`: fecha y hora, commit, sha256 de los archivos, cifra de NodeIds y lo
que se vio. Avisar a Operación de que la planta ya se ve en Aquora **sin mando**.

---

## F. Vuelta atrás

### Paso 18. Restaurar el mapping anterior

Si en el paso 16 o 17 algo sale mal (un buffer `faulted`, valores que no cuadran con la HMI, avisos
falsos o la API sin arrancar), en la VM:

```sh
install -m 644 "$B/opc_mapping.antes.json" "$CFG/opc_mapping.json"
install -m 644 "$B/opc_mapping.schema.antes.json" "$CFG/opc_mapping.schema.json"
sha256sum "$CFG/opc_mapping.json"             # el del paso 14
pm2 restart ptap-api
sleep 30
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4000/api/health
pm2 logs ptap-api --lines 200 --nostream --no-color | grep "NodeIds resueltos" | tail -1   # la cifra de ANTES
```

- La planta vuelve a «EN INTEGRACIÓN», con sus tarjetas «Esperando señal del PLC».
- **La base no se restaura:** este cambio no la toca. `db.sql.gz` queda solo por precaución.
- Si PM2 no arranca, restaurar su volcado, también una línea a la vez: `cp "$B/dump.pm2" ~/.pm2/dump.pm2`
  y después `pm2 resurrect`.
- Si la sesión se cerró, repetir primero las líneas de variables del paso 13 con la **misma fecha** del
  respaldo (`B=~/backups/<fecha>-conectar`).
- En el PC, revertir el commit con `git revert`, sin `--force`, y corregir con calma desde el paso 3.

---

## G. Datos de campo que hay que pedir al operador de cada planta

Sin estos datos la planta se conecta, pero sin rangos ni %. Cada dato va a la `_nota` de su señal, con
quién lo dio y la fecha.

**Las tres plantas:**

| Dato | Para qué campo |
|---|---|
| Caudal de entrada normal: mínimo y máximo (l/s) | `inletFlow1.opMin` / `opMax` |
| Caudal de salida normal: mínimo y máximo (l/s); si cambia entre semana y fin de semana, los dos | `outletFlow1.opMin` / `opMax` (u `opRangeByDay`, como La Vorágine) |
| Presión de entrada normal: mínimo y máximo (psi) | `inletPressure1.opMin` / `opMax` |
| Rango de cada instrumento: caudalímetros, transmisor de presión | `min` / `max` (validez física) |
| Foto o lectura de la HMI a una hora exacta: caudales, presión, apertura y estado de la válvula de entrada | verificación de índices (paso 4) |
| ¿La apertura de la válvula de salida en la HMI cambia cuando se mueve? | `valve1Position.stateTrusted` |
| ¿La válvula de entrada en la HMI dice abierta o cerrada igual que `INT_IN[1]`? | `valve2State.stateTrusted` |
| Nombre oficial de la planta, por escrito | `displayName` y `displayNameProvisional: false` |

**Solo La Leonera, tanque 1:**

| Dato | Para qué campo |
|---|---|
| Nivel con el tanque **lleno**, tal como lo marca el sensor (m): la altura del rebosadero | `tank1Level.opMax` (da el % de llenado) |
| Nivel mínimo de servicio: por debajo no llega agua a las casas (m) | `tank1Level.opMin` (aviso crítico y autonomía) |
| Alarmas intermedias que quiere recibir (m) y cuáles son críticas | `tank1Level.opWarnLevels` |
| Rango del sensor de nivel (m) | `tank1Level.min` / `max` |
| Dos lecturas de nivel y volumen en días distintos | comprobar que volumen / nivel da siempre la misma área |

**Del integrador** (ya pedidos en `TAGS_LUISA_LEONERA_GLORIA.md`):
- periodo de las MSG;
- bits ajenos de `INT_OUT[0]`;
- si `REAL_IN[16]` informa la apertura real;
- si el PLC aplica la consigna de `INT_OUT[1]`;
- los NodeId de DN, ER y TO.
