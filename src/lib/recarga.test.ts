import { describe, expect, it } from 'vitest';
import { esErrorDeCarga } from './recarga';

describe('recarga por versión nueva', () => {
  it('reconoce los errores de descarga de módulos de cada navegador', () => {
    expect(esErrorDeCarga(new TypeError('Failed to fetch dynamically imported module: https://x/assets/A-1.js'))).toBe(true); // Chrome
    expect(esErrorDeCarga(new TypeError('error loading dynamically imported module: https://x/assets/A-1.js'))).toBe(true); // Firefox
    expect(esErrorDeCarga(new TypeError('Importing a module script failed.'))).toBe(true); // Safari
    expect(esErrorDeCarga(new Error('Unable to preload CSS for /assets/A-1.css'))).toBe(true); // Vite
  });
  it('no confunde un fallo del código con una versión vieja', () => {
    expect(esErrorDeCarga(new TypeError("Cannot read properties of undefined (reading 'map')"))).toBe(false);
    expect(esErrorDeCarga(null)).toBe(false);
  });
});
