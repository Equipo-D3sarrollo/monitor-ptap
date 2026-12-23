/**
 * Escena 3D del gemelo (solo web). Este módulo importa `three` y SOLO se carga con `import()` desde
 * `GemeloPlanta.web.tsx`: queda en un trozo aparte del bundle web y nunca entra al de Android.
 *
 * Plataforma, tuberías con partículas (velocidad según el caudal real; quietas si es 0), balizas de
 * instrumentos con el color de su estado, tanques de vidrio con el nivel real, anillos de mín/máx,
 * luz en el agua, burbujas, espuma, ola en la superficie y, si pasa del máximo, derrame por el borde
 * y anillo rojo que late. Cámara con paralaje del ratón.
 */
import * as THREE from 'three';
import { agregarOnda, alturaOnda, VEL_ONDA, VIDA_ONDA, type Onda } from '../services/gemelo';

export type EstadoBaliza = 'ok' | 'mal' | 'sin_dato';

export interface DatosEscena {
  /** Fracciones 0–1 de la altura (ver `nivelTanque`); null = sin máximo o sin lectura: sin agua. */
  tanques: {
    nivel: { agua: number; max: number; min: number | null; rebose: boolean } | null;
    alarma: boolean;
    /** Hay lectura pero no máximo confirmado: vidrio esmerilado, sin agua dibujada. */
    esmerilado: boolean;
  }[];
  balizas: { lado: 'inlet' | 'outlet'; estado: EstadoBaliza }[];
  ritmoEntrada: number;
  ritmoSalida: number;
}

export interface Anclas {
  balizas: { x: number; y: number }[];
  tanques: { x: number; y: number }[];
}

export interface Escena {
  actualizar(d: DatosEscena): void;
  tema(oscuro: boolean): void;
  animar(si: boolean): void;
  mover(x: number, y: number): void;
  /** Espacio en px que ocupan las etiquetas (arriba y columnas): la cámara encuadra en el resto. */
  reservar(m: { arriba?: number; izq?: number; der?: number }): void;
  /** Posición en px (sobre el canvas) de cada baliza y del techo de cada tanque, en cada cuadro. */
  alCuadro(fn: (anclas: Anclas) => void): void;
  destruir(): void;
}

const FONDO_AGUA = 0.3;
const ALTO_AGUA = 4.2;
/** Radio del tanque según cuántos hay (índice = cantidad). */
const RADIO = [2, 2, 1.5, 1.2, 1.05, 0.95, 0.9];
export const COLOR = {
  oscuro: {
    ok: 0x3ddc97,
    mal: 0xff5a61,
    sin_dato: 0x7d8ea3,
    deck: 0x0d1d33,
    tubo: 0x29496f,
    borde: 0x38d6ff,
  },
  claro: {
    ok: 0x0b7a51,
    mal: 0xc62d35,
    sin_dato: 0x8a9bb0,
    deck: 0xdfe6ee,
    tubo: 0x9fb0c3,
    borde: 0x0072a3,
  },
};

/** Textura de luz en el agua (cáusticas) pintada una vez en un canvas. */
function texturaCausticas(): THREE.CanvasTexture {
  const c = document.createElement('canvas');
  c.width = c.height = 256;
  const x = c.getContext('2d') as CanvasRenderingContext2D;
  x.fillStyle = '#0a4fa8';
  x.fillRect(0, 0, 256, 256);
  x.globalCompositeOperation = 'lighter';
  for (let k = 0; k < 140; k++) {
    x.strokeStyle = `rgba(160,230,255,${0.05 + Math.random() * 0.12})`;
    x.lineWidth = 1 + Math.random() * 2.5;
    x.beginPath();
    const x0 = Math.random() * 256;
    const y0 = Math.random() * 256;
    const r = () => Math.random() * 60 - 30;
    x.moveTo(x0, y0);
    x.bezierCurveTo(x0 + r(), y0 + r(), x0 + r(), y0 + r(), x0 + r() * 1.3, y0 + r() * 1.3);
    x.stroke();
  }
  const t = new THREE.CanvasTexture(c);
  t.wrapS = t.wrapT = THREE.RepeatWrapping;
  t.repeat.set(3, 2);
  return t;
}

/**
 * Crea la escena sobre `canvas`. Lanza un error si el navegador no tiene WebGL (quien llama muestra
 * entonces la versión SVG). La estructura (cuántos tanques y balizas) es fija: si cambia, se crea otra.
 */
export function crearEscena(
  canvas: HTMLCanvasElement,
  inicial: DatosEscena,
  oscuro: boolean,
): Escena {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  r.shadowMap.enabled = true;
  r.shadowMap.type = THREE.PCFShadowMap;

  const S = new THREE.Scene();
  // Lente larga: con varios tanques, los de los extremos no se ven inclinados.
  const cam = new THREE.PerspectiveCamera(22, 1, 0.1, 400);
  const hemi = new THREE.HemisphereLight(0x9fd8ff, 0x061022, 0.6);
  S.add(hemi);

  // --- Reparto: tanques en fila (arco suave con 4+), radio según cuántos son. ---
  const nT = inicial.tanques.length;
  const n = Math.max(1, nT);
  const R = RADIO[Math.min(n, RADIO.length - 1)];
  const paso = 2 * R + 0.9;
  const xs = Array.from({ length: nT }, (_, j) => (j - (n - 1) / 2) * paso);
  const mitad = ((n - 1) / 2) * paso || 1;
  const arco = n >= 4 ? 1.1 : 0;
  // Los del centro un poco más atrás: el arco abraza a la cámara.
  const zs = xs.map((x) => -arco * (1 - (x / mitad) ** 2));
  const entradas = inicial.balizas.filter((b) => b.lado === 'inlet').length;
  const salidas = inicial.balizas.length - entradas;
  const lado = (k: number) => (k ? Math.max(3, 1.2 + k * 1.3) : 0);
  const izq = nT ? xs[0] - R : -1;
  const der = nT ? xs[nT - 1] + R : 1;
  const xIn = izq - lado(entradas);
  const xOut = der + lado(salidas);
  const Y = 0.7;
  const zDetras = (j: number) => (nT ? zs[j] - R - 0.55 : 0);
  const zIn = zDetras(0);
  const zOut = zDetras(nT - 1);

  const DX = Math.max(-xIn, xOut, der + 1, -izq + 1) + 0.8;
  const zMin = Math.min(zIn, zOut, ...xs.map((_, j) => zDetras(j))) - 0.8;
  const zMax = Math.max(0, ...zs.map((z) => z + R)) + 2.2;
  const mDeck = new THREE.MeshStandardMaterial({ metalness: 0.3, roughness: 0.8 });
  const deck = new THREE.Mesh(new THREE.BoxGeometry(2 * DX, 0.4, zMax - zMin), mDeck);
  deck.position.set(0, -0.2, (zMin + zMax) / 2);
  deck.receiveShadow = true;
  S.add(deck);
  const mBorde = new THREE.LineBasicMaterial();
  const borde = new THREE.LineSegments(new THREE.EdgesGeometry(deck.geometry), mBorde);
  borde.position.copy(deck.position);
  S.add(borde);

  const foco = new THREE.SpotLight(0xffffff, 1.2, 80, Math.min(1, Math.atan((DX + 2) / 16)), 0.6);
  foco.position.set(6, 16, 10);
  foco.castShadow = true;
  foco.shadow.mapSize.set(1024, 1024);
  S.add(foco);

  // --- Colector: entrada → detrás de cada tanque → salida. Sin entrada, empieza en los tanques. ---
  const mTubo = new THREE.MeshStandardMaterial({ metalness: 0.7, roughness: 0.3 });
  const puntos: THREE.Vector3[] = [];
  if (entradas) puntos.push(new THREE.Vector3(xIn, Y, zIn));
  xs.forEach((x, j) => puntos.push(new THREE.Vector3(x, Y, zDetras(j))));
  if (salidas) puntos.push(new THREE.Vector3(xOut, Y, zOut));
  if (!nT && puntos.length === 2) puntos.splice(1, 0, new THREE.Vector3(0, Y, 0));
  const curva =
    puntos.length >= 2 ? new THREE.CatmullRomCurve3(puntos, false, 'centripetal') : null;
  if (curva) {
    const tubo = new THREE.Mesh(
      new THREE.TubeGeometry(curva, 48 * puntos.length, 0.26, 20, false),
      mTubo,
    );
    tubo.castShadow = true;
    S.add(tubo);
  }
  // Ramal corto de cada tanque al colector.
  xs.forEach((x, j) => {
    const largo = zs[j] - R + 0.1 - zDetras(j);
    const ramal = new THREE.Mesh(new THREE.CylinderGeometry(0.2, 0.2, largo, 16), mTubo);
    ramal.rotation.x = Math.PI / 2;
    ramal.position.set(x, Y, zDetras(j) + largo / 2);
    S.add(ramal);
  });

  // Partículas a lo largo del colector. Antes del primer tanque corren al ritmo de la entrada,
  // después del último al de la salida, y entre tanques al mayor de los dos.
  const tramos = Math.max(1, puntos.length - 1);
  const tPrimero = entradas ? 1 / tramos : 0;
  const tUltimo = salidas ? 1 - 1 / tramos : 1;
  const NP = curva ? 30 * tramos : 0;
  const gFlujo = new THREE.BufferGeometry();
  const aFlujo = new Float32Array(NP * 3);
  const fases = Array.from({ length: NP }, () => Math.random());
  gFlujo.setAttribute('position', new THREE.BufferAttribute(aFlujo, 3));
  S.add(
    new THREE.Points(
      gFlujo,
      new THREE.PointsMaterial({
        color: 0xbff2ff,
        size: 0.12,
        transparent: true,
        opacity: 0.85,
        depthWrite: false,
      }),
    ),
  );
  const pFlujo = new THREE.Vector3();

  // --- Balizas: sobre su tubería, delante del colector. ---
  const repartir = (cuantas: number, a: number, b: number) =>
    Array.from({ length: cuantas }, (_, k) => a + ((k + 0.5) / cuantas) * (b - a));
  const posBalizas = [
    ...repartir(entradas, xIn + 0.6, izq - 0.6).map((x) => new THREE.Vector3(x, 0, zIn + 1.3)),
    ...repartir(salidas, der + 0.6, xOut - 0.6).map((x) => new THREE.Vector3(x, 0, zOut + 1.3)),
  ];
  const cabezas = posBalizas.map((p) => {
    const g = new THREE.Group();
    g.position.copy(p);
    const poste = new THREE.Mesh(new THREE.CylinderGeometry(0.08, 0.08, 1.6, 12), mTubo);
    poste.position.y = 0.8;
    g.add(poste);
    const m = new THREE.MeshStandardMaterial({ emissiveIntensity: 0.9 });
    const cabeza = new THREE.Mesh(new THREE.CylinderGeometry(0.42, 0.42, 0.22, 32), m);
    cabeza.rotation.x = Math.PI / 2;
    cabeza.position.y = 1.7;
    g.add(cabeza);
    const luz = new THREE.PointLight(0xffffff, 0.8, 3);
    luz.position.y = 1.8;
    g.add(luz);
    S.add(g);
    return { m, luz };
  });

  // --- Tanques ---
  const caus = texturaCausticas();
  const mVidrio = new THREE.MeshStandardMaterial({
    color: 0xbfe6ff,
    transparent: true,
    roughness: 0.05,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  // Sin altura confirmada: vidrio esmerilado opaco, sin agua (no hay escala de la que sacarla).
  const mEsmerilado = new THREE.MeshStandardMaterial({
    color: 0xd6e4ee,
    transparent: true,
    roughness: 0.95,
    metalness: 0,
    emissive: 0x9fb8cc,
    side: THREE.DoubleSide,
    depthWrite: false,
  });
  const tanques = xs.map((x, j) => {
    const z = zs[j];
    const gVidrio = new THREE.CylinderGeometry(R, R, 4.4, 72, 1, true);
    const vidrio = new THREE.Mesh(gVidrio, mVidrio);
    vidrio.position.set(x, 2.4, z);
    S.add(vidrio);
    const esmerilado = new THREE.Mesh(gVidrio, mEsmerilado);
    esmerilado.position.copy(vidrio.position);
    S.add(esmerilado);
    const tapa = new THREE.Mesh(new THREE.CircleGeometry(R, 72), mEsmerilado);
    tapa.rotation.x = -Math.PI / 2;
    tapa.position.set(x, 4.6, z);
    S.add(tapa);
    const base = new THREE.Mesh(new THREE.CylinderGeometry(R + 0.25, R + 0.35, 0.3, 72), mTubo);
    base.position.set(x, 0.15, z);
    base.castShadow = true;
    S.add(base);
    const mAgua = new THREE.MeshStandardMaterial({
      map: caus,
      emissiveMap: caus,
      emissive: 0x3a8fd8,
      emissiveIntensity: 0.6,
      transparent: true,
      opacity: 0.8,
    });
    const agua = new THREE.Mesh(new THREE.CylinderGeometry(R - 0.08, R - 0.08, 1, 72), mAgua);
    agua.position.set(x, 0, z);
    S.add(agua);
    const sg = new THREE.RingGeometry(0.01, R - 0.1, 72, 10);
    sg.rotateX(-Math.PI / 2);
    const sg0 = Float32Array.from(sg.attributes.position.array);
    const sup = new THREE.Mesh(
      sg,
      new THREE.MeshStandardMaterial({
        color: 0x7fe0ff,
        emissive: 0x38d6ff,
        emissiveIntensity: 0.4,
        transparent: true,
        opacity: 0.9,
        side: THREE.DoubleSide,
      }),
    );
    sup.position.set(x, 0, z);
    S.add(sup);
    const espuma = new THREE.Mesh(
      new THREE.TorusGeometry(R - 0.12, 0.09, 10, 96),
      new THREE.MeshStandardMaterial({
        color: 0xffffff,
        transparent: true,
        opacity: 0.55,
        roughness: 0.6,
      }),
    );
    espuma.rotation.x = Math.PI / 2;
    espuma.position.set(x, 0, z);
    S.add(espuma);
    const anillo = (color: number, grueso: number, radio: number) => {
      const m = new THREE.Mesh(
        new THREE.TorusGeometry(radio, grueso, 8, 96),
        new THREE.MeshBasicMaterial({ color, transparent: true }),
      );
      m.rotation.x = Math.PI / 2;
      m.position.set(x, 0, z);
      S.add(m);
      return m;
    };
    const anilloMax = anillo(0xf5c462, 0.035, R + 0.06);
    const anilloMin = anillo(0xf5c462, 0.035, R + 0.06);
    const aviso = anillo(0xff5a61, 0.07, R + 0.15);
    aviso.position.y = 4.6;
    const alarma = new THREE.PointLight(0xff5a61, 1.5, 12);
    alarma.position.set(x, 5.2, z);
    S.add(alarma);

    const NB = Math.round(60 * (R / 2) ** 2) + 20;
    const bg = new THREE.BufferGeometry();
    const barr = new Float32Array(NB * 3);
    bg.setAttribute('position', new THREE.BufferAttribute(barr, 3));
    const burbujas = Array.from({ length: NB }, () => {
      const a = Math.random() * 6.28;
      const rr = Math.random() * (R - 0.25);
      return [Math.cos(a) * rr, Math.sin(a) * rr, Math.random(), 0.5 + Math.random()];
    });
    const pBurbujas = new THREE.Points(
      bg,
      new THREE.PointsMaterial({
        color: 0xe8fbff,
        size: 0.14,
        transparent: true,
        opacity: 0.9,
        depthWrite: false,
      }),
    );
    S.add(pBurbujas);

    const NS = 110;
    const dg = new THREE.BufferGeometry();
    const darr = new Float32Array(NS * 3);
    dg.setAttribute('position', new THREE.BufferAttribute(darr, 3));
    const gotas = Array.from({ length: NS }, (_, k) => [
      (k / NS) * 6.28 + Math.random() * 0.1,
      Math.random(),
      0.6 + Math.random() * 0.8,
    ]);
    const derrame = new THREE.Points(
      dg,
      new THREE.PointsMaterial({
        color: 0x9fe4ff,
        size: 0.1,
        transparent: true,
        opacity: 0.8,
        depthWrite: false,
      }),
    );
    S.add(derrame);

    return {
      x,
      z,
      vidrio,
      esmerilado,
      tapa,
      mAgua,
      agua,
      sg,
      sg0,
      sup,
      espuma,
      anilloMax,
      anilloMin,
      aviso,
      alarma,
      pBurbujas,
      burbujas,
      barr,
      bg,
      derrame,
      gotas,
      darr,
      dg,
      sup0: FONDO_AGUA,
    };
  });

  // --- Encuadre: la cámara se aleja lo justo para que tanques, balizas y tuberías quepan en el
  // hueco que dejan las etiquetas (arriba y columnas a los lados), y se centra en ese hueco. ---
  const encuadre: THREE.Vector3[] = [
    ...xs.flatMap((x, j) =>
      [0, 4.6].flatMap((y) => [
        new THREE.Vector3(x - R, y, zs[j]),
        new THREE.Vector3(x + R, y, zs[j]),
        new THREE.Vector3(x, y, zs[j] + R),
      ]),
    ),
    ...posBalizas.flatMap((p) => [
      new THREE.Vector3(p.x - 0.45, 1.95, p.z),
      new THREE.Vector3(p.x + 0.45, 0, p.z),
    ]),
    ...puntos.map((p) => p.clone()),
  ];
  const centro = new THREE.Box3().setFromPoints(encuadre).getCenter(new THREE.Vector3());
  const DIR = new THREE.Vector3(0, 0.36, 1).normalize();
  const camBase = new THREE.Vector3();
  let reserva = { arriba: 70, izq: 8, der: 8, abajo: 8 };
  const v = new THREE.Vector3();
  const encuadrar = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    cam.clearViewOffset();
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
    const anchoLibre = Math.max(60, w - reserva.izq - reserva.der);
    const altoLibre = Math.max(60, h - reserva.arriba - reserva.abajo);
    const medir = (D: number) => {
      cam.position.copy(centro).addScaledVector(DIR, D);
      cam.lookAt(centro);
      cam.updateMatrixWorld();
      let x0 = Infinity;
      let x1 = -Infinity;
      let y0 = Infinity;
      let y1 = -Infinity;
      for (const p of encuadre) {
        v.copy(p).project(cam);
        const px = ((v.x + 1) / 2) * w;
        const py = ((1 - v.y) / 2) * h;
        x0 = Math.min(x0, px);
        x1 = Math.max(x1, px);
        y0 = Math.min(y0, py);
        y1 = Math.max(y1, py);
      }
      return { x0, x1, y0, y1 };
    };
    let cerca = 4;
    let lejos = 300;
    for (let k = 0; k < 26; k++) {
      const D = (cerca + lejos) / 2;
      const b = medir(D);
      if (b.x1 - b.x0 <= anchoLibre && b.y1 - b.y0 <= altoLibre) lejos = D;
      else cerca = D;
    }
    const b = medir(lejos);
    camBase.copy(cam.position);
    // Corre la imagen para que el contenido quede en el centro del hueco libre.
    cam.setViewOffset(
      w,
      h,
      (b.x0 + b.x1) / 2 - (reserva.izq + anchoLibre / 2),
      (b.y0 + b.y1) / 2 - (reserva.arriba + altoLibre / 2),
      w,
      h,
    );
  };

  let datos = inicial;
  let t = 0;
  let mx = 0;
  let my = 0;
  let animando = false;
  let raf = 0;
  let ultimo = 0;
  let alCuadro: ((a: Anclas) => void) | null = null;

  const aplicarDatos = () => {
    const c = colores();
    datos.balizas.forEach((b, k) => {
      const cab = cabezas[k];
      if (!cab) return;
      cab.m.color.set(c[b.estado]);
      cab.m.emissive.set(c[b.estado]);
      cab.luz.color.set(c[b.estado]);
    });
    tanques.forEach((k, j) => {
      const d = datos.tanques[j];
      const nv = d?.nivel ?? null;
      const esm = !!d?.esmerilado;
      k.vidrio.visible = !esm;
      k.esmerilado.visible = k.tapa.visible = esm;
      const alto = nv ? Math.max(0.02, ALTO_AGUA * nv.agua) : 0;
      k.agua.visible = k.sup.visible = k.espuma.visible = k.pBurbujas.visible = !!nv && alto > 0.02;
      k.agua.scale.y = alto;
      k.agua.position.y = FONDO_AGUA + alto / 2;
      k.sup0 = FONDO_AGUA + alto;
      k.anilloMax.visible = !!nv;
      if (nv) k.anilloMax.position.y = FONDO_AGUA + ALTO_AGUA * nv.max;
      k.anilloMin.visible = !!nv && nv.min !== null;
      if (nv && nv.min !== null) k.anilloMin.position.y = FONDO_AGUA + ALTO_AGUA * nv.min;
      const rebose = !!nv?.rebose;
      k.aviso.visible = k.derrame.visible = rebose;
      k.alarma.visible = rebose || !!d?.alarma;
    });
  };
  let oscuroActual = oscuro;
  const colores = () => (oscuroActual ? COLOR.oscuro : COLOR.claro);
  const aplicarTema = () => {
    const c = colores();
    mDeck.color.set(c.deck);
    mTubo.color.set(c.tubo);
    mBorde.color.set(c.borde);
    hemi.intensity = oscuroActual ? 0.6 : 1.1;
    mVidrio.opacity = oscuroActual ? 0.16 : 0.28;
    mEsmerilado.opacity = oscuroActual ? 0.5 : 0.7;
    mEsmerilado.color.set(oscuroActual ? 0xa9bfd2 : 0xe4edf4);
    mEsmerilado.emissiveIntensity = oscuroActual ? 0.22 : 0.08;
    aplicarDatos();
  };

  const tamano = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    encuadrar();
  };

  const cuadro = (dt: number) => {
    t += dt;
    // Paralaje suave del ratón alrededor del encuadre.
    cam.position.set(camBase.x + mx * 0.6, camBase.y - my * 0.4, camBase.z);
    cam.lookAt(centro);
    const pulso = animando ? 0.5 + 0.5 * Math.sin(t * 3.4) : 1;

    datos.balizas.forEach((b, k) => {
      const cab = cabezas[k];
      if (cab) cab.m.emissiveIntensity = b.estado === 'mal' ? 0.4 + 0.8 * pulso : 0.9;
    });
    if (curva) {
      fases.forEach((p, k) => {
        const ritmo =
          p < tPrimero
            ? datos.ritmoEntrada
            : p > tUltimo
              ? datos.ritmoSalida
              : Math.max(datos.ritmoEntrada, datos.ritmoSalida);
        if (ritmo > 0) fases[k] = (p + (dt * (0.15 + 0.6 * ritmo)) / tramos) % 1;
        curva.getPoint(fases[k], pFlujo);
        aFlujo[k * 3] = pFlujo.x;
        aFlujo[k * 3 + 1] = pFlujo.y + 0.12 * Math.sin(k * 2.3);
        aFlujo[k * 3 + 2] = pFlujo.z + 0.12 * Math.cos(k * 1.7);
      });
      gFlujo.attributes.position.needsUpdate = true;
    }

    caus.offset.set(t * 0.03, t * 0.045);
    tanques.forEach((k) => {
      if (k.agua.visible) {
        const pos = k.sg.attributes.position;
        for (let i = 0; i < pos.count; i++) {
          const x = k.sg0[i * 3];
          const z = k.sg0[i * 3 + 2];
          const d = Math.hypot(x, z);
          pos.setY(
            i,
            0.09 * Math.sin(d * 3.2 - t * 3) +
              0.04 * Math.sin(x * 2.6 + t * 2.2) +
              0.03 * Math.cos(z * 3.1 - t * 1.6),
          );
        }
        pos.needsUpdate = true;
        k.sg.computeVertexNormals();
        k.sup.position.y = k.sup0;
        k.espuma.position.y = k.sup0 + 0.04 * Math.sin(t * 3);
        k.espuma.scale.set(1 + 0.02 * Math.sin(t * 2.4), 1 + 0.02 * Math.cos(t * 2.1), 1);
        k.mAgua.emissiveIntensity = 0.55 + 0.15 * Math.sin(t * 2.1);
        const altoB = Math.max(0.1, k.sup0 - 0.45);
        k.burbujas.forEach((b, i) => {
          const ph = (b[2] + t * 0.18 * b[3]) % 1;
          k.barr[i * 3] = k.x + b[0] + 0.05 * Math.sin(t * 3 + i);
          k.barr[i * 3 + 1] = 0.45 + ph * altoB;
          k.barr[i * 3 + 2] = k.z + b[1];
        });
        k.bg.attributes.position.needsUpdate = true;
      }
      if (k.derrame.visible) {
        (k.aviso.material as THREE.MeshBasicMaterial).opacity = 0.35 + 0.65 * pulso;
        k.aviso.position.y = Math.min(4.6, k.sup0 + 0.1);
        k.alarma.intensity = 0.6 + 1.6 * pulso;
        k.gotas.forEach((q, i) => {
          const ph = (q[1] + t * 0.55 * q[2]) % 1;
          const r0 = R + 0.02 + ph * 0.35;
          k.darr[i * 3] = k.x + Math.cos(q[0]) * r0;
          k.darr[i * 3 + 1] = k.sup0 + 0.05 - ph * ph * k.sup0;
          k.darr[i * 3 + 2] = k.z + Math.sin(q[0]) * r0;
        });
        k.dg.attributes.position.needsUpdate = true;
      }
    });

    r.render(S, cam);
    if (alCuadro) {
      const w = canvas.clientWidth;
      const h = canvas.clientHeight;
      const proy = (p: THREE.Vector3) => {
        v.copy(p).project(cam);
        return { x: ((v.x + 1) / 2) * w, y: ((1 - v.y) / 2) * h };
      };
      alCuadro({
        balizas: posBalizas.map((p) => proy(v.set(p.x, 1.7, p.z))),
        // Techo del tanque, del lado de la cámara: ahí apunta la línea guía.
        tanques: xs.map((x, j) => proy(v.set(x, 4.6, zs[j]))),
      });
    }
  };

  const bucle = (ahora: number) => {
    raf = 0;
    if (!animando || document.hidden) return;
    const dt = ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 1 / 60;
    ultimo = ahora;
    // Pantalla inactiva (Tabs la deja montada e `inert` detrás de la activa): no se dibuja.
    if (!canvas.closest('[inert]')) cuadro(dt);
    raf = requestAnimationFrame(bucle);
  };
  const arrancar = () => {
    if (animando && !raf && !document.hidden) {
      ultimo = 0;
      raf = requestAnimationFrame(bucle);
    }
  };
  // Pestaña oculta: se para el bucle; al volver, sigue.
  const visibilidad = () => (document.hidden ? (cancelAnimationFrame(raf), (raf = 0)) : arrancar());
  document.addEventListener('visibilitychange', visibilidad);
  const ro = new ResizeObserver(() => {
    tamano();
    if (!animando) cuadro(0);
  });
  ro.observe(canvas);

  tamano();
  aplicarTema();
  cuadro(0);

  return {
    actualizar(d) {
      datos = d;
      aplicarDatos();
      if (!animando) cuadro(0);
    },
    tema(o) {
      oscuroActual = o;
      aplicarTema();
      if (!animando) cuadro(0);
    },
    animar(si) {
      animando = si;
      if (si) arrancar();
      else {
        cancelAnimationFrame(raf);
        raf = 0;
        mx = my = 0;
        cuadro(0);
      }
    },
    mover(x, y) {
      // Sin animación (Reducido o «reducir movimiento») la cámara no se mueve.
      if (!animando) return;
      mx = x;
      my = y;
    },
    reservar(m) {
      reserva = { ...reserva, ...m };
      encuadrar();
      if (!animando) cuadro(0);
    },
    alCuadro(fn) {
      alCuadro = fn;
      cuadro(0);
    },
    destruir() {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', visibilidad);
      ro.disconnect();
      S.traverse((o) => {
        const m = o as THREE.Mesh;
        m.geometry?.dispose();
        const mat = m.material as THREE.Material | THREE.Material[] | undefined;
        (Array.isArray(mat) ? mat : mat ? [mat] : []).forEach((x) => x.dispose());
      });
      caus.dispose();
      r.dispose();
    },
  };
}

export interface Mar {
  tema(c: { mar: number; marEmisivo: number; niebla: number; oscuro: boolean }): void;
  destruir(): void;
}

/**
 * Fondo del login inmersivo: mar con olas, partículas que suben y cámara que deriva despacio. Solo
 * se crea con movimiento permitido (si no, el login usa las olas SVG quietas). Lanza si no hay WebGL.
 */
export function crearMar(
  canvas: HTMLCanvasElement,
  c: { mar: number; marEmisivo: number; niebla: number; oscuro: boolean },
): Mar {
  const r = new THREE.WebGLRenderer({ canvas, antialias: true, alpha: true });
  r.setPixelRatio(Math.min(2, window.devicePixelRatio || 1));
  const S = new THREE.Scene();
  const niebla = new THREE.Fog(c.niebla, 18, 70);
  S.fog = niebla;
  const cam = new THREE.PerspectiveCamera(50, 1, 0.1, 200);
  const hemi = new THREE.HemisphereLight(0x8fd0ff, 0x020812, 0.5);
  S.add(hemi);
  const sol = new THREE.DirectionalLight(0xbfe9ff, 0.9);
  sol.position.set(-8, 10, -20);
  S.add(sol);
  // Reflejo que sigue al cursor sobre el agua (apagado hasta que el ratón entra).
  const reflejo = new THREE.PointLight(0x9fe8ff, 0, 9, 1.6);
  reflejo.position.set(0, 1.6, 0);
  S.add(reflejo);
  let reflejoMeta = 0;
  const reflejoPos = new THREE.Vector3(0, 1.6, 0);

  const g = new THREE.PlaneGeometry(90, 90, 110, 110);
  g.rotateX(-Math.PI / 2);
  const g0 = Float32Array.from(g.attributes.position.array);
  const mMar = new THREE.MeshStandardMaterial({ metalness: 0.55, roughness: 0.18 });
  S.add(new THREE.Mesh(g, mMar));

  const N = 260;
  const pg = new THREE.BufferGeometry();
  const pa = new Float32Array(N * 3);
  const ps = Array.from({ length: N }, () => [
    (Math.random() - 0.5) * 50,
    Math.random() * 8,
    -Math.random() * 40,
    0.3 + Math.random(),
  ]);
  pg.setAttribute('position', new THREE.BufferAttribute(pa, 3));
  const mPts = new THREE.PointsMaterial({
    size: 0.09,
    transparent: true,
    opacity: 0.8,
    blending: THREE.AdditiveBlending,
    depthWrite: false,
  });
  S.add(new THREE.Points(pg, mPts));

  const pintar = (x: typeof c) => {
    mMar.color.set(x.mar);
    mMar.emissive.set(x.marEmisivo);
    niebla.color.set(x.niebla);
    hemi.intensity = x.oscuro ? 0.5 : 1.2;
    mPts.color.set(x.oscuro ? 0x9fe8ff : 0xffffff);
  };
  pintar(c);

  const tamano = () => {
    const w = canvas.clientWidth;
    const h = canvas.clientHeight;
    if (!w || !h) return;
    r.setSize(w, h, false);
    cam.aspect = w / h;
    cam.updateProjectionMatrix();
  };
  const ro = new ResizeObserver(tamano);
  ro.observe(canvas);
  tamano();

  let t = 0;
  let ultimo = 0;
  let raf = 0;
  const cuadro = (ahora: number) => {
    raf = 0;
    if (document.hidden) return;
    t += ultimo ? Math.min(0.05, (ahora - ultimo) / 1000) : 1 / 60;
    ultimo = ahora;
    const p = g.attributes.position;
    ondas = ondas.filter((o) => t - o.t0 < VIDA_ONDA);
    const frentes = ondas.map((o) => VEL_ONDA * (t - o.t0));
    for (let i = 0; i < p.count; i++) {
      const x = g0[i * 3];
      const z = g0[i * 3 + 2];
      let y =
        0.45 * Math.sin(x * 0.25 + t * 0.9) +
        0.35 * Math.cos(z * 0.3 + t * 1.1) +
        0.15 * Math.sin((x + z) * 0.6 + t * 1.7);
      for (let k = 0; k < ondas.length; k++) {
        const o = ondas[k];
        const dx = x - o.x;
        const dz = z - o.z;
        const d = Math.sqrt(dx * dx + dz * dz);
        // Lejos del anillo la onda no suma nada: se salta (es casi todo el mar).
        if (Math.abs(d - frentes[k]) < 5) y += alturaOnda(d, t - o.t0, o.amp);
      }
      p.setY(i, y);
    }
    reflejo.position.lerp(reflejoPos, 0.15);
    reflejo.intensity += (reflejoMeta - reflejo.intensity) * 0.08;
    p.needsUpdate = true;
    g.computeVertexNormals();
    ps.forEach((q, i) => {
      pa[i * 3] = q[0] + Math.sin(t * 0.3 + i) * 0.4;
      pa[i * 3 + 1] = ((q[1] + t * 0.25 * q[3]) % 8) + 0.3;
      pa[i * 3 + 2] = q[2];
    });
    pg.attributes.position.needsUpdate = true;
    cam.position.set(Math.sin(t * 0.08) * 2.5, 4.2, 14);
    cam.lookAt(0, 0, -10);
    r.render(S, cam);
    raf = requestAnimationFrame(cuadro);
  };
  const arrancar = () => {
    if (!raf && !document.hidden) {
      ultimo = 0;
      raf = requestAnimationFrame(cuadro);
    }
  };
  // Pestaña oculta: se para; al volver, sigue.
  const visibilidad = () => (document.hidden ? (cancelAnimationFrame(raf), (raf = 0)) : arrancar());
  document.addEventListener('visibilitychange', visibilidad);

  // Ratón sobre el fondo: raycast al plano del agua → ondas desde ese punto y reflejo encima.
  // El canvas no recibe eventos (el formulario va encima): se escucha en la ventana.
  let ondas: Onda[] = [];
  let ultimaOnda = -1;
  const rayo = new THREE.Raycaster();
  const plano = new THREE.Plane(new THREE.Vector3(0, 1, 0), 0);
  const punto = new THREE.Vector3();
  const alAgua = (e: PointerEvent) => {
    const b = canvas.getBoundingClientRect();
    if (!b.width || !b.height) return null;
    const ndc = new THREE.Vector2(
      ((e.clientX - b.left) / b.width) * 2 - 1,
      -((e.clientY - b.top) / b.height) * 2 + 1,
    );
    rayo.setFromCamera(ndc, cam);
    return rayo.ray.intersectPlane(plano, punto);
  };
  const mover = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    const p = alAgua(e);
    if (!p) {
      reflejoMeta = 0;
      return;
    }
    reflejoPos.set(p.x, 1.6, p.z);
    reflejoMeta = 2.2;
    // Una onda suave cada 0,35 s como mucho mientras el ratón se mueve.
    if (t - ultimaOnda > 0.35) {
      ultimaOnda = t;
      ondas = agregarOnda(ondas, { x: p.x, z: p.z, t0: t, amp: 0.22 });
    }
  };
  const tocar = (e: PointerEvent) => {
    if (e.pointerType !== 'mouse') return;
    // Un clic en un campo, botón o enlace es para el formulario, no para el agua.
    if (
      (e.target as Element | null)?.closest?.(
        'input,button,a,[role=button],[role=link],[role=radio],[role=checkbox]',
      )
    )
      return;
    const p = alAgua(e);
    if (p) ondas = agregarOnda(ondas, { x: p.x, z: p.z, t0: t, amp: 0.7 });
  };
  const salir = () => {
    reflejoMeta = 0;
  };
  window.addEventListener('pointermove', mover);
  window.addEventListener('pointerdown', tocar);
  document.documentElement.addEventListener('pointerleave', salir);
  arrancar();

  return {
    tema: pintar,
    destruir() {
      cancelAnimationFrame(raf);
      document.removeEventListener('visibilitychange', visibilidad);
      window.removeEventListener('pointermove', mover);
      window.removeEventListener('pointerdown', tocar);
      document.documentElement.removeEventListener('pointerleave', salir);
      ro.disconnect();
      g.dispose();
      pg.dispose();
      mMar.dispose();
      mPts.dispose();
      r.dispose();
    },
  };
}
