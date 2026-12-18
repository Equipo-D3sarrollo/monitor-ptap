# Novedades

Lo que cambió en cada versión de la app, **escrito para quien la usa** — no para quien la programa.
La pestaña «Novedades» de la bandeja de notificaciones lee este archivo a través de
`GET /api/app/novedades`, así que lo que se escriba aquí es lo que lee el operador en su teléfono.

Tres reglas para mantenerlo:

1. **Una entrada por versión publicada**, con el mismo texto que se le pone a
   `~/deploy-scripts/notas-version.txt` en la VM. Son las dos caras del mismo aviso: ese archivo
   viaja junto al APK y alimenta el banner de «hay versión nueva»; este alimenta el historial.
2. **La entrada se añade cuando se publica**, no cuando se escribe el código. Anunciar en la app una
   versión que nadie puede instalar todavía es la manera más rápida de que este listado deje de
   creerse.
3. **En pasado y sin jerga.** «Vuelve el mando de las electroválvulas», no «se reintroduce el
   endpoint de comando con validación de interlock».

El formato lo lee `novedades.parser.ts`: `## <versión> — <fecha>` y debajo los puntos con `-`.
Las secciones de prosa como esta se ignoran, así que se puede escribir con libertad alrededor.

---

## 1.4.2 — 2026-12-14

- Ahora puedes corregir tu nombre y tu número de celular desde Ajustes, en «Tu cuenta», con el botón «Editar mis datos». Tu correo, tu rol y tu planta los sigue gestionando un administrador.
- Si olvidaste tu contraseña, el administrador ya puede asignarte una nueva desde la app. Pídesela en persona o por llamada; nunca te la enviará por un grupo de chat.
- Cuando el administrador te asigna una contraseña nueva, la app cierra tu sesión en todos los teléfonos y navegadores donde estuviera abierta, y te pide entrar otra vez con la nueva.
- En el teléfono, Aquora ya puede seguir el modo claro u oscuro de Android: elige «Según el sistema» en Ajustes, en «Apariencia».
- Las cuentas de consulta ya no ven un mensaje de error al entrar, ni la campana ni los avisos para activar notificaciones, que no les correspondían.

**Actualización del 16–17/12/2026** (sin instalar nada nuevo):

- Cabuyo ya muestra el nivel, el volumen y el porcentaje de su tanque.
- Avisos de nivel del tanque de Cabuyo: «tanque bajo», en amarillo, cuando baja a 0,65 m, y «estado crítico» por debajo de 0,25 m. Cada aviso llega con su gravedad.
- El volumen y el caudal se ven con dos decimales y coma, por ejemplo 12,50 m³ y 3,25 L/s.
- Cuando el equipo de Cabuyo no envía la apertura de la válvula, la app dice «Apertura sin dato del PLC» en lugar de «Cerrada · Apertura 0 %».

## 1.4.1 — 2026-11-02

- Los avisos importantes pueden llegar como notificaciones al teléfono incluso cuando Aquora no está abierta. En la web también se pueden recibir avisos si el navegador lo permite.
- Cada persona recibe avisos de las plantas que tiene asignadas.
- El estado de las válvulas se confirma con la respuesta del equipo; si la respuesta indica una falla, la app bloquea la maniobra.
- La autonomía estimada de los tanques y su presentación se ajustaron para que la lectura sea más clara.

## 1.4.0 — 2026-10-21

- Se incorporaron notificaciones push para que los avisos importantes puedan llegar aunque no estés mirando la app.
- Se mejoró la recepción de avisos en segundo plano y el manejo del permiso de notificaciones.

## 1.3.0 — 2026-08-26

- Vuelve el mando de las electroválvulas, pero solo donde la planta puede obedecer de verdad: cada
  una ofrece únicamente lo que su equipo acepta, y donde no se puede accionar te dice por qué en
  lugar de dejar un botón que no hace nada.
- La barra superior pasa a ser Aquora.
- El diagnóstico de conexión ya no se equivoca al señalar culpables: distingue si el corte es de la
  red, de un cortafuegos o del equipo de la planta, y dice qué pedir en cada caso.
- El aviso de versión nueva también aparece en el tablero, no solo al entrar y en Ajustes.

## 1.2.4 — 2026-08-22

- Ahora puedes comprobar desde la app que el registro de maniobras no ha sido alterado: la bandeja
  de Notificaciones lo dice arriba del todo, y el servidor lo revisa solo cada 6 horas. Si alguna
  vez no cuadra, llega un aviso crítico a los teléfonos de esa planta.
- La autonomía del tanque deja de recalcularse por cambios pequeños: solo si el caudal de salida se
  aparta más de 0,3 l/s del de referencia.
- Se arregló el texto que se salía de las tarjetas en teléfonos estrechos.
