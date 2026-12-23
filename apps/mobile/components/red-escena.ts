/**
 * Mapa 3D de la red de plantas (solo web). Importa `three` y SOLO se carga con `import()` desde
 * `PanelPlantas.web.tsx`, igual que `gemelo-escena`: nunca entra al bundle de Android.
 *
 * Una torre por planta en anillo (posiciones ilustrativas: no hay coordenadas reales). Alto = agua
 * del tanque principal, color = estado, anillo que late si hay alarma, haz sobre la seleccionada y
 * giro lento de la cámara. Quien la monta decide si hay movimiento: sin él no se carga.
 */
import * as THREE from 'three';
import { COLOR } from './gemelo-escena';

export type EstadoTorre = 'ok' | 'mal' | 'sin_dato';

export interface TorreRed {
  /** Fracción 0–1 de la altura del tanque principal; null = sin dato (torre mínima). */
  nivel: number | null;
  estado: EstadoTorre;
}

export interface EscenaRed {
  actualizar(torres: TorreRed[], sel: number): void;
  tema(oscuro: boolean): void;
  /** Índice bajo el puntero (-1 = ninguno) y clic sobre una torre. */
  alApuntar(fn: (i: number) => void): void;
  alElegir(fn: (i: number) => void): void;
  /** Cuadros por segundo del último segundo medido. */
  fps(): number;
  destruir(): void;
}

const ALTO_MIN = 0.35;
const ALTO_MAX = 2.3;
const alto = (t: TorreRed) => (t.nivel === null ? ALTO_MIN : 0.5 + t.nivel * (ALTO_MAX - 0.5));

export function crearRed(
  canvas: HTMLCanvasElement,
  inicial: TorreRed[],
  selInicial: number,
  oscuroInicial: boolean,
): EscenaRed {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const escena = new THREE.Scene();
  const cam = new THREE.PerspectiveCamera(32, 1, 0.1, 100);
  escena.add(new THREE.HemisphereLight(0xaedcff, 0x061022, 0.9));
  const luz = new THREE.DirectionalLight(0xffffff, 0.7);
  luz.position.set(4, 10, 6);
  escena.add(luz);

  const desechar: { dispose(): void }[] = [];
  const geo = <G extends THREE.BufferGeometry>(g: G) => (desechar.push(g), g);
  const mat = <M extends THREE.Material>(m: M) => (desechar.push(m), m);

  let oscuro = oscuroInicial;
  const pal = () => COLOR[oscuro ? 'oscuro' : 'claro'];
  const deckMat = mat(new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.7 }));
  const deck = new THREE.Mesh(geo(new THREE.CylinderGeometry(7.2, 7.4, 0.3, 64)), deckMat);
  deck.position.y = -0.15;
  escena.add(deck);
  const bordeMat = mat(new THREE.MeshBasicMaterial());
  const borde = new THREE.Mesh(geo(new THREE.TorusGeometry(7.3, 0.04, 8, 120)), bordeMat);
  borde.rotation.x = Math.PI / 2;
  escena.add(borde);

  const gTorre = geo(new THREE.CylinderGeometry(0.42, 0.42, 1, 28));
  gTorre.translate(0, 0.5, 0); // base en el piso: escalar en Y la hace crecer hacia arriba
  const gVidrio = geo(new THREE.CylinderGeometry(0.5, 0.5, ALTO_MAX + 0.1, 28, 1, true));
  const gAnillo = geo(new THREE.RingGeometry(0.65, 0.78, 40));
  const vidrioMat = mat(
    new THREE.MeshStandardMaterial({
      color: 0xbfe6ff,
      transparent: true,
      opacity: 0.12,
      side: THREE.DoubleSide,
      depthWrite: false,
    }),
  );

  const n = inicial.length;
  const torres = inicial.map((_, i) => {
    const a = (i / n) * Math.PI * 2;
    const rad = i % 2 ? 5.1 : 3.4;
    const x = Math.cos(a) * rad;
    const z = Math.sin(a) * rad;
    const m = mat(new THREE.MeshStandardMaterial({ emissiveIntensity: 0.45 }));
    const torre = new THREE.Mesh(gTorre, m);
    torre.position.set(x, 0, z);
    torre.userData.i = i;
    escena.add(torre);
    const vidrio = new THREE.Mesh(gVidrio, vidrioMat);
    vidrio.position.set(x, (ALTO_MAX + 0.1) / 2, z);
    escena.add(vidrio);
    const am = mat(
      new THREE.MeshBasicMaterial({ transparent: true, opacity: 0, side: THREE.DoubleSide }),
    );
    const anillo = new THREE.Mesh(gAnillo, am);
    anillo.rotation.x = -Math.PI / 2;
    anillo.position.set(x, 0.02, z);
    escena.add(anillo);
    return { torre, m, anillo, am, h: ALTO_MIN };
  });

  const hazMat = mat(
    new THREE.MeshBasicMaterial({
      transparent: true,
      opacity: 0.2,
      blending: THREE.AdditiveBlending,
      depthWrite: false,
    }),
  );
  const haz = new THREE.Mesh(geo(new THREE.CylinderGeometry(0.05, 0.6, 6, 20, 1, true)), hazMat);
  escena.add(haz);

  let datos = inicial;
  let sel = selInicial;
  let hover = -1;
  const pintar = () => {
    const p = pal();
    deckMat.color.set(p.deck);
    bordeMat.color.set(p.borde);
    hazMat.color.set(p.borde);
    datos.forEach((d, i) => {
      const c = p[d.estado];
      torres[i].m.color.set(c);
      torres[i].m.emissive.set(c);
      torres[i].am.color.set(c);
    });
  };
  pintar();

  // Puntero: hover y clic con un rayo contra las torres.
  const rayo = new THREE.Raycaster();
  const v2 = new THREE.Vector2();
  const tocada = (e: PointerEvent | MouseEvent) => {
    const b = canvas.getBoundingClientRect();
    v2.set(((e.clientX - b.left) / b.width) * 2 - 1, -((e.clientY - b.top) / b.height) * 2 + 1);
    rayo.setFromCamera(v2, cam);
    const h = rayo.intersectObjects(
      torres.map((t) => t.torre),
      false,
    );
    return h.length ? (h[0].object.userData.i as number) : -1;
  };
  let onApuntar = (_: number) => {};
  let onElegir = (_: number) => {};
  const mover = (e: PointerEvent) => {
    const i = tocada(e);
    if (i === hover) return;
    hover = i;
    canvas.style.cursor = i >= 0 ? 'pointer' : 'default';
    onApuntar(i);
  };
  const salir = () => {
    hover = -1;
    onApuntar(-1);
  };
  const clic = (e: MouseEvent) => {
    const i = tocada(e);
    if (i >= 0) onElegir(i);
  };
  canvas.addEventListener('pointermove', mover);
  canvas.addEventListener('pointerleave', salir);
  canvas.addEventListener('click', clic);

  const ro = new ResizeObserver(() => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  });
  ro.observe(canvas);

  let raf = 0;
  let previo = performance.now();
  let t = 0;
  let cuadros = 0;
  let desde = previo;
  let fps = 0;
  const cuadro = (ahora: number) => {
    raf = requestAnimationFrame(cuadro);
    // Pestaña del navegador oculta, o pantalla inactiva (Tabs la deja montada e `inert` detrás).
    if (document.hidden || !canvas.isConnected || canvas.closest('[inert]')) {
      previo = ahora;
      return;
    }
    const dt = Math.min(0.1, (ahora - previo) / 1000);
    previo = ahora;
    t += dt;
    const ang = 0.6 + t * 0.12;
    cam.position.set(Math.sin(ang) * 17, 12, Math.cos(ang) * 17);
    cam.lookAt(0, 0.2, 0);
    torres.forEach((o, i) => {
      const d = datos[i];
      // El alto sube o baja hacia el nivel real, sin saltos.
      o.h += (alto(d) - o.h) * Math.min(1, dt * 4);
      const on = i === sel || i === hover;
      const k = on ? 1.25 : 1;
      o.torre.scale.set(k, o.h, k);
      o.m.emissiveIntensity = on ? 0.95 : 0.45;
      const fase = (t * 0.8 + i * 0.1) % 1;
      const s = 1 + 0.35 * fase;
      o.anillo.scale.set(s, s, s);
      o.am.opacity = d.estado === 'mal' ? 0.8 * (1 - fase) : i === sel ? 0.7 : 0;
    });
    const st = torres[sel]?.torre;
    haz.visible = !!st;
    if (st) haz.position.set(st.position.x, 3, st.position.z);
    r.render(escena, cam);
    cuadros++;
    if (ahora - desde >= 1000) {
      fps = (cuadros * 1000) / (ahora - desde);
      cuadros = 0;
      desde = ahora;
    }
  };
  raf = requestAnimationFrame(cuadro);

  return {
    actualizar(nuevas, s) {
      datos = nuevas;
      sel = s;
      pintar();
    },
    tema(o) {
      oscuro = o;
      pintar();
    },
    alApuntar(fn) {
      onApuntar = fn;
    },
    alElegir(fn) {
      onElegir = fn;
    },
    fps: () => fps,
    destruir() {
      cancelAnimationFrame(raf);
      ro.disconnect();
      canvas.removeEventListener('pointermove', mover);
      canvas.removeEventListener('pointerleave', salir);
      canvas.removeEventListener('click', clic);
      desechar.forEach((d) => d.dispose());
      r.dispose();
    },
  };
}
