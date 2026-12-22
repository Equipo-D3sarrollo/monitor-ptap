import { useEffect, useRef, useState } from 'react';
import { useWindowDimensions } from 'react-native';
import { LOGIN_INMERSIVO } from '../constants/inmersivo';
import type { NombreTema } from '../constants/theme';
import { useTheme } from '../context/ThemeContext';
import type { Mar } from './gemelo-escena';
import { FondoLoginSvg, type PropsFondoLogin } from './FondoLoginSvg';

/** Desde este ancho el fondo es el mar 3D; más angosto, las olas SVG como en el celular. */
const ANCHO_3D = 900;

function hayWebGL() {
  try {
    const c = document.createElement('canvas');
    return !!(c.getContext('webgl2') ?? c.getContext('webgl'));
  } catch {
    return false;
  }
}

const coloresDe = (n: NombreTema) => ({
  mar: LOGIN_INMERSIVO[n].mar,
  marEmisivo: LOGIN_INMERSIVO[n].marEmisivo,
  niebla: LOGIN_INMERSIVO[n].niebla,
  oscuro: n === 'oscuro',
});

/**
 * Fondo del login inmersivo en web: mar 3D (three, cargado con `import()` en el mismo trozo que el
 * gemelo). Sin WebGL, sin movimiento permitido, pantalla angosta o si falla la carga: SVG quieto.
 */
export function FondoLogin(props: PropsFondoLogin) {
  const { nombre } = useTheme();
  const L = LOGIN_INMERSIVO[nombre];
  const ancho = useWindowDimensions().width;
  const [webgl] = useState(hayWebGL);
  const [falla, setFalla] = useState(false);
  const canvas = useRef<HTMLCanvasElement | null>(null);
  const mar = useRef<Mar | null>(null);
  const usar3D = props.animar && webgl && !falla && ancho >= ANCHO_3D;
  const nombreRef = useRef(nombre);

  useEffect(() => {
    if (!usar3D || !canvas.current) return;
    let vivo = true;
    const lienzo = canvas.current;
    import('./gemelo-escena')
      .then((m) => {
        if (vivo) mar.current = m.crearMar(lienzo, coloresDe(nombreRef.current));
      })
      .catch(() => vivo && setFalla(true));
    return () => {
      vivo = false;
      mar.current?.destruir();
      mar.current = null;
    };
  }, [usar3D]);

  useEffect(() => {
    nombreRef.current = nombre;
    mar.current?.tema(coloresDe(nombre));
  }, [nombre]);

  if (!usar3D) return <FondoLoginSvg {...props} />;
  return (
    <div
      aria-hidden
      style={{
        position: 'absolute',
        inset: 0,
        pointerEvents: 'none',
        background: `radial-gradient(1200px 700px at 30% 10%, ${L.cielo[0]} 0%, ${L.cielo[1]} 60%, ${L.cielo[2]} 100%)`,
      }}
    >
      <canvas
        ref={canvas}
        style={{ position: 'absolute', inset: 0, width: '100%', height: '100%' }}
      />
      {/* Velo: el titular y la tarjeta siempre se leen, también sobre la cresta de una ola. */}
      <div
        style={{
          position: 'absolute',
          inset: 0,
          // Más denso a la izquierda, detrás del titular: el reflejo del mar no le quita contraste.
          background: `linear-gradient(90deg, ${L.cielo[1]}E0 0%, ${L.cielo[1]}A6 45%, ${L.cielo[1]}40 100%)`,
        }}
      />
    </div>
  );
}
