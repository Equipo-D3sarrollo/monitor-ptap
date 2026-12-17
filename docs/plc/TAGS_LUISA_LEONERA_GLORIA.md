# Tags propuestos: La Luisa, La Leonera y Gloria

**Para:** Brayan Grueso (Telcobras), integrador del PLC · **De:** equipo Aquora · **Fecha:** 2026-12-17

Nos confirmaste que estas tres plantas siguen el mismo esquema que Cabuyo. Para avanzar mientras
llegan al PLC maestro, proponemos estos nombres de tag. Si los creas así, conectarlas en Aquora es
solo completar los GUID. Si alguno queda con otro nombre, basta con que nos digas el nombre exacto.

## 1. Tags (namespace `AQUATECH4`, igual que Cabuyo)

| Qué | La Luisa | La Leonera | Gloria | Tipo |
|---|---|---|---|---|
| Lecturas reales | `REAL_IN_LUISA` | `REAL_IN_LEONERA` | `REAL_IN_GLORIA` | REAL[30] |
| Estados | `INT_IN_LUISA` | `INT_IN_LEONERA` | `INT_IN_GLORIA` | INT[10] |
| Mando | `INT_OUT_LUISA` | `INT_OUT_LEONERA` | `INT_OUT_GLORIA` | INT[10] |
| MSG de lectura principal | `MSG_READ_LUISA` | `MSG_READ_LEONERA` | `MSG_READ_GLORIA` | MESSAGE |
| MSG de lectura de enteros | `MSG_READ_INT_LUISA` | `MSG_READ_INT_LEONERA` | `MSG_READ_INT_GLORIA` | MESSAGE |
| MSG de escritura | `MSG_WRITE_INT_LUISA` | `MSG_WRITE_INT_LEONERA` | `MSG_WRITE_INT_GLORIA` | MESSAGE |

## 2. Índices (los mismos de Cabuyo, base 0)

| Dato | Dónde | Unidad / codificación |
|---|---|---|
| Caudal de salida | `REAL_IN_<SITIO>[0]` | l/s |
| Caudal de entrada | `REAL_IN_<SITIO>[7]` | l/s |
| Presión de entrada | `REAL_IN_<SITIO>[12]` | psi |
| Apertura de la válvula de salida | `REAL_IN_<SITIO>[16]` | % de 0 a 100 |
| Nivel del tanque (**solo La Leonera**) | `REAL_IN_LEONERA[5]` | m |
| Volumen del tanque (**solo La Leonera**) | `REAL_IN_LEONERA[6]` | m³ |
| Válvula de entrada: mando | `INT_OUT_<SITIO>[0]` | abrir bit 2 (4), cerrar bit 3 (8), orden sostenida |
| Válvula de salida: consigna | `INT_OUT_<SITIO>[1]` | INT, 0 a 100 % |
| Válvula de entrada: estado | `INT_IN_<SITIO>[1]` | abierta bit 0 (1), cerrada bit 1 (2), falla bit 4 (16) |

Las lecturas van en unidades de ingeniería (REAL): Aquora no escala valores.

## 3. Lo que necesitamos de vuelta

1. Confirmación de los nombres, o los nombres exactos si cambian.
2. Si algún índice no coincide con Cabuyo, cuál es.
3. **Periodo** de las MSG de lectura y de escritura.
4. **Rango de cada instrumento** (caudal, presión, nivel).
5. **La Leonera:** altura útil del tanque (lleno, en m), nivel mínimo operativo (m) y rango del
   sensor de nivel.
6. **Bits ajenos** de `INT_OUT_<SITIO>[0]`: ¿qué otros bits de esa palabra están en uso?
7. Dos puntos que en Cabuyo **no funcionan** hoy:
   - `REAL_IN_CABUYO[16]` llega en 0 aunque sale agua: ¿la apertura real llegará en `[16]` en
     estas plantas?
   - El PLC no aplica la consigna que Aquora escribe en `INT_OUT_CABUYO[1]`: ¿la tomará en estas
     plantas?
8. Avísanos cuando los tags estén publicados. Hacemos un browse **de solo lectura** para tomar los
   GUID y los de DN/ER/TO de cada `MSG_READ_<SITIO>`. No escribimos nada en el PLC.

Hasta entonces las tres plantas siguen **en integración** en Aquora: sin lecturas, sin avisos y
sin mando. Las válvulas no se podrán accionar desde Aquora hasta probarlas en campo con Operación.
