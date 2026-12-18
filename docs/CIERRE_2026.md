# Cierre de año 2026 — estado de Aquora

Estado de producción para dejar antes de vacaciones (23/12/2026). Sirve para operar o volver atrás sin
depender de nadie del equipo de desarrollo. Lo que no se pudo comprobar va marcado
**[VERIFICAR]**; al 18/12/2026 no queda ninguno.

Cada bloque de comandos dice dónde se ejecuta:
- **PC:** Windows, PowerShell, en `C:\monitor-ptap-ramas`.
- **VM:** sesión SSH como `xpertic_app`. **Una línea a la vez**, revisando la salida antes de seguir.
  Si un comando lleva `sudo`, ejecutar `sudo -v` justo antes de ese comando, no al empezar.

Fuentes:
- `docs/DESPLIEGUE_VM.md`;
- el `.ptap-release.json` de cada release, que guarda `archiveSha256`, `firebaseSha256`, `lockSha256`,
  `project`, `commit` y `preparedAt`;
- el `git log` de diciembre;
- los datos de producción confirmados el 18/12/2026.

---

## 1. Estado actual

### Producción

| Qué | Valor |
|---|---|
| Release activa | `~/android-build/releases/release-b303e793117a-YoLwJQ`, commit `22c107c` (`22c107c87060a7096a816dd099439d384b118b06`) |
| Activación (PM2) | `~/.config/aquora-push/v-20261217b` |
| Proceso | PM2 `ptap-api`, cwd `~/monitor-ptap/apps/api` |
| Mapping | `~/monitor-ptap/apps/api/config/opc_mapping.json`: **editado a mano en la VM, no versionado** |
| Schema del mapping | `~/monitor-ptap/apps/api/config/opc_mapping.schema.json` (misma carpeta; la API lo usa al editar el mapeo desde la app) |
| Variables de la base (`DB_*`) | `~/monitor-ptap/.env`. No hacer `cat` del archivo |
| Web | `https://aquora.xpertic.co`, publicada en `/var/www/ptap-web` |
| OPC UA | 42/42 NodeIds resueltos tras el reinicio del 18/12/2026 |
| App Android | **1.4.2 / versionCode 11**, publicada el 17/12/2026 en `/var/www/ptap-download` y anunciada por `GET /api/app/version` |
| APK anterior | respaldo en `/var/backups/aquora-apk/manual-20261217-132141` |

El nombre de cada release lleva los primeros 12 caracteres del sha256 de su tar. `b303e793117a`
corresponde al tar `yosh-20261217b.tar` del commit `22c107c`.

### Releases conservadas para volver atrás

| Release | Activación | Commit |
|---|---|---|
| `release-b303e793117a-YoLwJQ` (**activa**) | `~/.config/aquora-push/v-20261217b` | `22c107c` |
| `release-21fba9a97abe-e142sP` | `~/.config/aquora-push/v-20261217` | `b5ad794` (sha del tar `21fba9a9…`); también es la release con la que se compiló el APK 1.4.2 |
| `release-4a3b16c48ace-6wFb8S` | `~/.config/aquora-push/v-20261216` | `411d87e357457b348dc81d733092a126f61b7b72` (leído en su `.ptap-release.json` el 18/12) |

Todas las releases viven en `~/android-build/releases/`. Las activaciones `v-20261217` y `v-20261216`
tienen su `next.config.json` y su `runtime.cjs` (comprobado el 18/12).

**No borrar** estas carpetas ni sus activaciones mientras sean la vuelta atrás.

### Qué entró en diciembre (resumen del `git log`)

| Fecha | Cambio |
|---|---|
| 03–04/12 | Caudales de Cabuyo corregidos; rangos operativos de los operadores (La Vorágine, La Sirena, Montebello, Carbonero, Cascajal); San Antonio y El Quijote pasan a ser tanques lejanos de Soledad; avisos de planta abren Alertas |
| 10–11/12 | El usuario edita su nombre y celular; el admin restablece contraseñas y eso cierra las sesiones abiertas; el rol civil deja de ver notificaciones |
| 14–15/12 | Versión 1.4.2: novedades, tema «Según el sistema» en Android, commit de la release en `.ptap-release.json` |
| 16/12 | Tanque de Cabuyo (nivel y volumen en `REAL_IN_CABUYO[5]`/`[6]`), volumen y caudal con 2 decimales y coma, avisos intermedios de nivel, apertura de Cabuyo «sin dato del PLC», arreglos de dependencias |
| 17/12 | Gravedad por umbral en los avisos de nivel; Cabuyo: 0,65 m «tanque bajo» en amarillo y 0,25 m «estado crítico»; borrador de La Luisa, La Leonera y Gloria |
| 18/12 | Procedimiento para conectar La Luisa, La Leonera y Gloria (solo documentación) |

### Mantenimiento del 18/12/2026

- 30 actualizaciones de Ubuntu instaladas. Kernel `6.8.0-155-generic`.
- Reinicio de la VM sin problemas. PM2, nginx y MySQL arrancan solos.
- OPC UA: 42/42 NodeIds resueltos después del reinicio.
- **Disco al 88 % (5,4 GB libres).** Antes de compilar un APK o preparar otra release, liberar espacio:
  borrar releases viejas que **no** estén en la tabla de arriba, como se hizo el 14/12 (`docs/DESPLIEGUE_VM.md`).

---

## 2. Cómo verificar que todo está bien

### Servicios y salud (VM)

```sh
uptime
pm2 status
pm2 describe ptap-api | grep -E 'status|exec cwd|script path'
systemctl is-active nginx
systemctl is-active mysql
curl -s http://127.0.0.1:4000/api/health
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4000/api/health/db
curl -s -o /dev/null -w '%{http_code}\n' http://127.0.0.1:4000/api/health/opc
curl -s https://aquora.xpertic.co/api/health
df -h /
uname -r
```

- `pm2 describe`: `status` en `online`, `exec cwd` en `/home/xpertic_app/monitor-ptap/apps/api` y
  `script path` dentro de `~/.config/aquora-push/v-20261217b/`.
- `systemctl is-active`: `active` en `nginx` y en `mysql`.
- `uname -r`: `6.8.0-155-generic`.
- Salud: `200` en las tres rutas locales y `{"status":"ok"…}` en la pública.
- Disco: si pasa del 90 %, liberar espacio antes de cualquier otra cosa.

### OPC UA (VM)

```sh
pm2 logs ptap-api --lines 300 --nostream --no-color | grep "NodeIds resueltos" | tail -1
pm2 logs ptap-api --lines 300 --nostream --no-color | grep "BridgeStatus" | tail -3
pm2 logs ptap-api --lines 300 --nostream --no-color | grep -cE "BadNodeId|faulted: [1-9]"
```

Debe salir `NodeIds resueltos: 42/42 (faulted: 0)`, el último `BridgeStatus … → Connected` y un `0`
en la tercera línea. Si el log ya no tiene el arranque, la cifra sale solo después del próximo reinicio
de `ptap-api`.

### Release activa (VM)

```sh
cat ~/android-build/releases/release-b303e793117a-YoLwJQ/.ptap-release.json
```

`commit` debe ser `22c107c87060a7096a816dd099439d384b118b06` y `archiveSha256` debe empezar por `b303e793117a`.

### App Android publicada (VM)

```sh
curl -s https://aquora.xpertic.co/api/app/version
cat /var/www/ptap-download/version.json
sha256sum /var/www/ptap-download/monitor-ptap.apk
```

Debe decir `"version":"1.4.2"` y `"versionCode":11`. El sha256 del APK publicado es
`3fa479269e8a8f7538c6d6b6fec34cd03f2770436168ceaaf5e38ae32538f089`.

### Mapping de producción contra el repo

El mapping de la VM está editado a mano, así que **puede no coincidir** con ningún commit. Hay que
compararlo antes de cualquier despliegue que lo reemplace.

**VM:**

```sh
sha256sum ~/monitor-ptap/apps/api/config/opc_mapping.json
```

**PC** (el del repo, sacado del commit para que no cambien los saltos de línea):

```powershell
cmd /c "git show 22c107c:apps/api/config/opc_mapping.json > C:\temp\opc_mapping.repo.json"
Get-FileHash C:\temp\opc_mapping.repo.json -Algorithm SHA256
```

El de `22c107c` es `5ff2b5d620a4f85bb158dcdee55f166f24b2035fdfbc0371266f69993ef5ddb5`.

- Si los dos sha256 coinciden, producción usa el mapping del repo.
- Si no coinciden, ver qué cambió. **PC**, subir la copia del repo:

  ```powershell
  scp -O -P 7401 C:\temp\opc_mapping.repo.json xpertic_app@181.204.165.66:~/
  ```

  **VM:**

  ```sh
  diff ~/monitor-ptap/apps/api/config/opc_mapping.json ~/opc_mapping.repo.json | less
  ```

  Todo cambio hecho a mano en la VM hay que llevarlo al repo, con commit, antes de reemplazar el archivo.

### Web (navegador)

En `https://aquora.xpertic.co`, con recarga forzada. **Solo mirar, no pulsar botones de mando:**
- el tablero muestra datos y «EN VIVO» en las plantas conectadas;
- Cabuyo muestra el tanque con su %, y la válvula de salida dice «Apertura sin dato del PLC»;
- La Luisa, La Leonera y Gloria siguen «EN INTEGRACIÓN», con tarjetas «Esperando señal del PLC».

---

## 3. Vuelta atrás

### API: a la release anterior (VM)

A `v-20261217` (commit `b5ad794`):

```sh
pm2 delete ptap-api
pm2 start ~/.config/aquora-push/v-20261217/next.config.json
sleep 30
pm2 status ptap-api
curl -s https://aquora.xpertic.co/api/health
pm2 save
```

Para ir a `v-20261216` (commit `411d87e`), se cambia la ruta de la segunda línea por
`~/.config/aquora-push/v-20261216/next.config.json`.

Es el mismo mecanismo que la vuelta atrás de la 1.4.2 (`docs/DESPLIEGUE_VM.md`). Va sin `--only` porque
`next.config.json` solo contiene `ptap-api`. Las dos activaciones tienen su `next.config.json`; para
comprobarlo otra vez:

```sh
ls -l ~/.config/aquora-push/v-20261217/next.config.json ~/.config/aquora-push/v-20261216/next.config.json
```

Antes de volver atrás, revisar dos cosas:
- **Mapping:** la API vieja no entiende todo lo que tiene el mapping actual. Con `411d87e` faltan los avisos
  por umbral con gravedad (`b5ad794`) y el bloque `borrador` (`22c107c`).
  - El loader ignora los campos que no conoce, así que la API arranca.
  - Pero editar el mapeo desde la app puede fallar contra el schema.
  - **No editar el mapeo desde la app** mientras esté la API vieja.
  - El mapping de producción es el mismo de `22c107c`: sha256
    `5ff2b5d620a4f85bb158dcdee55f166f24b2035fdfbc0371266f69993ef5ddb5` (confirmado el 18/12/2026).
  - En Windows la copia local pesa más (149 142 bytes) porque git le pone CRLF. Para comparar, sacar
    el sha sin `\r`: `tr -d '\r' < apps/api/config/opc_mapping.json | sha256sum`.
- **Web:** la web que está publicada es la de la release activa. Si la vuelta atrás de la API dura más de
  unas horas, publicar también la web de esa release:

```sh
cp -a ~/monitor-ptap/apps/mobile/dist ~/backups/$(date +%Y%m%d)-dist-actual
rm -rf ~/monitor-ptap/apps/mobile/dist
cp -r ~/android-build/releases/release-21fba9a97abe-e142sP/apps/mobile/dist ~/monitor-ptap/apps/mobile/dist
sudo -v
sudo /usr/local/sbin/ptap-web-publish
```

`ptap-web-publish` deja su propio respaldo en `/var/www/ptap-web.bak-<fecha>`. También hay copias de la
web anterior en `~/backups/20261216/dist-anterior/` y `~/backups/20261217/dist-anterior-3plantas/`.
Respaldos de web en la VM el 18/12/2026:

- `/var/www/ptap-web.bak-20261201-155554`
- `/var/www/ptap-web.bak-20261204-160106`
- `/var/www/ptap-web.bak-20261214-143856`
- `/var/www/ptap-web.bak-20261216-152657`
- `/var/www/ptap-web.bak-20261217-135223`

### Mapping (VM)

A la copia de antes del mantenimiento del 18/12:

```sh
ls -l ~/backups/20261218/
install -m 644 ~/backups/20261218/opc_mapping.json ~/monitor-ptap/apps/api/config/opc_mapping.json
sha256sum ~/monitor-ptap/apps/api/config/opc_mapping.json
pm2 restart ptap-api
sleep 30
pm2 logs ptap-api --lines 300 --nostream --no-color | grep "NodeIds resueltos" | tail -1
```

El archivo es `~/backups/20261218/opc_mapping.json`: 144 943 bytes, copiado a las 10:11 del 18/12.

### App Android (VM)

Vuelve a publicar el APK y el `version.json` anteriores. **Los teléfonos que ya instalaron la 1.4.2 se
quedan con ella**: Android no permite volver a una versión anterior encima.

```sh
D=/var/www/ptap-download
R=/var/backups/aquora-apk/manual-20261217-132141
sudo -v
sudo ls -l "$R"
sudo install -o www-data -g www-data -m 644 "$R/version.json" "$D/.version.json.old"
sudo mv "$D/.version.json.old" "$D/version.json"
sudo install -o www-data -g www-data -m 644 "$R/monitor-ptap.apk" "$D/.apk.old"
sudo mv "$D/.apk.old" "$D/monitor-ptap.apk"
sha256sum "$D/monitor-ptap.apk"
curl -s https://aquora.xpertic.co/api/app/version
```

Primero se restaura `version.json` y después el APK, para no anunciar una versión que todavía no se
puede descargar. La API vuelve a leer los dos archivos en cada petición: no hace falta reiniciarla.

- El respaldo contiene `monitor-ptap.apk` (33 223 264 bytes) y `version.json`, los dos del 2 de noviembre:
  es la **1.4.1**.
- Listarlo requiere `sudo`.
- Después de la vuelta atrás, `/api/app/version` debe decir 1.4.1.

### Base de datos (VM)

Ningún cambio de diciembre posterior al 14/12 tocó la base: la última migración es la `0017`, aplicada el
14/12. Restaurar la base **solo** si se dañaron datos, y con todo el equipo de acuerdo, porque se pierden
los avisos, órdenes y usuarios posteriores al respaldo.

```sh
zcat ~/backups/20261218/db.sql.gz | tail -1
```

Esa línea debe terminar en `-- Dump completed`. La restauración no se documenta aquí a propósito.

> ⚠ **Advertencia:** restaurar la base reemplaza los datos actuales. Acordar el procedimiento con
> Desarrollo antes de hacerlo.

---

## 4. Respaldos

| Dónde (VM) | Qué contiene |
|---|---|
| `~/backups/20261214` | despliegue 1.4.2: mapping (`2499374a…`), `opc_mapping_cabuyo.json`, `env.bak`, `pm2-describe.txt`, `dump.pm2`, copia de la activación `notif-cabuyo-20261204`, base (`db.sql.gz`) y la web anterior (`dist-anterior`) |
| `~/backups/20261216` | `dist-anterior/` (web anterior) y `opc_mapping-antes.json`. **Sin base de datos** |
| `~/backups/20261217` | `dist-anterior-3plantas/` (web anterior), `opc_mapping-antes.json`, `opc_mapping-antes-025.json` y `opc_mapping-antes-3plantas.json`. **Sin base de datos** |
| `~/backups/20261218` | antes del mantenimiento de Ubuntu: `db.sql.gz` (10:55) y `opc_mapping.json` (10:11, 144 943 bytes) |
| `/var/backups/aquora-apk/manual-20261217-132141` | `monitor-ptap.apk` (33 223 264 bytes) y `version.json` de la **1.4.1**, los dos del 2 de noviembre. Se lista con `sudo` |
| `/var/www/ptap-web.bak-*` | web anterior, dejada por `ptap-web-publish` en cada publicación |

Para revisar un respaldo de base (VM):

```sh
ls -l ~/backups/20261218/
zcat ~/backups/20261218/db.sql.gz | tail -1
```

Para hacer uno nuevo (VM; usa `~/monitor-ptap/.env` sin imprimir la contraseña):

```sh
E=~/monitor-ptap/.env
v(){ grep -E "^$1=" "$E" | tail -1 | cut -d= -f2- | tr -d "\"'"; }
B=~/backups/$(date +%Y%m%d)
mkdir -p -m 700 "$B"
MYSQL_PWD=$(v DB_PASSWORD) mysqldump --no-tablespaces -h "$(v DB_HOST)" -P "$(v DB_PORT)" -u "$(v DB_USER)" --single-transaction --routines "$(v DB_NAME)" | gzip > $B/db.sql.gz && zcat $B/db.sql.gz | tail -1
cp -a ~/monitor-ptap/apps/api/config/opc_mapping.json "$B/opc_mapping.json"
```

Sin `--no-tablespaces` falla, porque el usuario no tiene el privilegio `PROCESS`.

### Cómo se publicó el APK 1.4.2 (a mano, 17/12/2026)

`tools/vm/ptap-apk-publish.cjs` **no sirve** para la 1.4.2:
- está fijo para la 1.4.1 / versionCode 10;
- apunta a una release borrada;
- espera que lo publicado sea la 1.4.0.

La publicación se hizo a mano. Estos son los pasos del plan del 17/12 (**plan del 17/12, no registro**:
puede no coincidir paso a paso con lo que se ejecutó):

1. **Compilar (VM, sin `sudo`, 60–120 min):** `build-android` sobre `release-21fba9a97abe-e142sP`, con
   `nice -n 10 ionice -c 2 -n 7`, usando `tools/vm/ptap-stage-release.cjs`.
2. **Verificar (VM, sin `sudo`):**
   - `tools/vm/ptap-android-release-preflight.cjs <APK>`;
   - firma con `apksigner verify --print-certs`, que debe ser `fac61745…3b9c`;
   - `aapt2 dump badging`: `com.ptap.monitor`, versionCode `11`, versionName `1.4.2`;
   - la URL `aquora.xpertic.co` dentro del APK y ningún `trycloudflare`;
   - prueba en un teléfono real.
3. **Respaldo (VM, `sudo`):** copiar `monitor-ptap.apk` y `version.json` de `/var/www/ptap-download` a
   `/var/backups/aquora-apk/manual-<fecha-hora>` (el de esta vez: `manual-20261217-132141`).
4. **Publicar (VM, `sudo`):**
   - `sudo install -o www-data -g www-data -m 644` del APK nuevo a `.monitor-ptap.apk.new`, comprobar su
     sha256 y hacer `sudo mv` a `monitor-ptap.apk`;
   - después, lo mismo con `version.json`: `{"version":"1.4.2","versionCode":11,"notes":"…"}`.

   Primero el APK y después el `version.json`, para no anunciar una versión que aún no se descarga.
5. **Comprobar:** `curl -s https://aquora.xpertic.co/api/app/version` debe decir 1.4.2 / 11, y un teléfono
   con la 1.4.1 debe mostrar «Actualizar ahora».

---

## 5. Pendientes

- **Cabuyo:**
  - el PLC no envía la apertura ni el estado de las válvulas, y no aplica la consigna que escribe Aquora;
  - la corrección ya se entregó al integrador;
  - mientras tanto, la app muestra «Apertura sin dato del PLC» y el resultado de una consigna sale en ámbar;
  - detalle en `docs/RIESGOS_CABUYO.md` y en la `_nota` de `valve1Position`.
- **La Luisa, La Leonera y Gloria:**
  - esperando que el integrador publique los tags propuestos en `docs/plc/TAGS_LUISA_LEONERA_GLORIA.md`;
  - cuando lleguen, seguir `docs/procedimientos/CONECTAR_LUISA_LEONERA_GLORIA.md`;
  - hasta entonces siguen «EN INTEGRACIÓN», sin lecturas, avisos ni mando.
- **Campoalegre:**
  - falta el `opMax` (altura de tanque lleno) de los 3 tanques; sin él la app muestra «Capacidad sin
    confirmar» y no hay % de llenado;
  - el `opMin` de 1 m es genérico (regla general del 15/08/2026), no un dato de la planta;
  - el dato se pidió al operador el 18/12.
- **Límites sin dato:** Soledad, Alto de los Mangos, Campoalegre, Km 18 y Pichindé no tienen los rangos
  operativos (`opMin`/`opMax`) entregados por sus operadores.
- **`tools/vm/ptap-apk-publish.cjs`:** actualizarlo para versiones nuevas. Tiene fijos el STAGE, el sha del
  APK anterior, la versión esperada y los metadatos de la 1.4.1. Lo mismo `tools/vm/ptap-apk-inspect.cjs`,
  que apunta a una release borrada.
- **Disco al 88 %:** liberar espacio antes del próximo APK o release.
- **Mapping de producción sin versionar:** llevar al repo los cambios hechos a mano en la VM (ver la
  sección 2) para que el próximo despliegue no los pise.
  - El respaldo del 18/12 pesa 144 943 bytes, igual que el mapping de `22c107c`.
  - Ningún commit posterior de `guido` cambia el mapping.
  - Los 149 142 bytes de la copia local de Windows son los 4 199 retornos de carro (CRLF) que agrega
    git al sacar el archivo, no otro contenido.
  - Para confirmar que es el mismo, falta el sha256 (sección 2).
- **Notas de la versión:** `docs/NOVEDADES.md` ya cuenta los cambios de Cabuyo del 16–17/12 en la
  1.4.2. `notas-version.txt` está solo en la VM (`~/deploy-scripts/`) y se actualiza con el próximo APK.

---

## 6. Contactos de rol

Solo roles, sin nombres ni teléfonos: los datos de contacto están en los canales internos del equipo.

| Rol | Para qué |
|---|---|
| Desarrollo | decide si se despliega o se vuelve atrás. Tiene el acceso SSH y `sudo` en la VM con el usuario `xpertic_app`: comandos de las secciones 2 a 4, publicación de web y APK y servicios del sistema |
| Integrador del PLC | tags, índices y GUID nuevos; correcciones de Cabuyo |
| Operación | autoriza maniobras y mandos; debe estar presente en la primera orden real; recibe el aviso antes y después de cada despliegue |
| Encargados de planta | rangos operativos, alturas de tanque y alarmas |
