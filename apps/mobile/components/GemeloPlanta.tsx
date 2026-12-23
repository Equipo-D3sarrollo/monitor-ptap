/**
 * Gemelo de la planta, versión nativa (Android): SVG + Animated. En web, Metro toma
 * `GemeloPlanta.web.tsx`, que carga la escena 3D bajo demanda y usa esta misma versión de respaldo.
 */
export { GemeloPlantaSvg as GemeloPlanta, type PropsGemelo } from './GemeloPlantaSvg';

/** En Android no hay escena 3D. */
export const hayWebGL = () => false;
