import { useEffect, useRef, useState } from 'react';

/**
 * Número que cuenta hasta su valor en `ms` (curva que frena al final). Con `ms` 0 devuelve el valor
 * tal cual, sin estado intermedio: es lo que pasa en Android y en «Reducido».
 *
 * Solo para mostrar: la etiqueta accesible y cualquier lógica usan siempre el valor real.
 */
export function useCountUp(valor: number, ms: number): number {
  const desde = useRef(ms > 0 ? 0 : valor);
  const [mostrado, setMostrado] = useState(ms > 0 ? 0 : valor);

  useEffect(() => {
    if (ms <= 0 || desde.current === valor) {
      desde.current = valor;
      setMostrado(valor);
      return;
    }
    const inicio = desde.current;
    const t0 = Date.now();
    let id = 0;
    const paso = () => {
      const p = Math.min(1, (Date.now() - t0) / ms);
      const v = inicio + (valor - inicio) * (1 - (1 - p) ** 3);
      desde.current = v;
      setMostrado(v);
      if (p < 1) id = requestAnimationFrame(paso);
    };
    id = requestAnimationFrame(paso);
    return () => cancelAnimationFrame(id);
  }, [valor, ms]);

  return ms > 0 ? mostrado : valor;
}
