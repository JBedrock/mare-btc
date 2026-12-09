/**
 * Paleta lida das variáveis CSS do tema (claro ou escuro), para uso em SVG/Recharts,
 * que não aceitam var() em atributos. Atualiza quando o tema muda.
 */
import { useEffect, useState } from 'react';

export interface Palette {
  ink: string;
  paper: string;
  muted: string;
  rule: string;
  hair: string;
  blue: string;
  blueSoft: string;
  yellow: string;
  red: string;
  grey: string;
}

const KEYS: (keyof Palette)[] = ['ink', 'paper', 'muted', 'rule', 'hair', 'blue', 'blueSoft', 'yellow', 'red', 'grey'];

function read(): Palette {
  const cs = getComputedStyle(document.documentElement);
  const out = {} as Palette;
  for (const k of KEYS) out[k] = cs.getPropertyValue(`--${k.replace(/[A-Z]/g, (c) => '-' + c.toLowerCase())}`).trim() || '#888';
  return out;
}

export function usePalette(): Palette {
  const [p, setP] = useState<Palette>(read);
  useEffect(() => {
    const update = () => setP(read());
    const mo = new MutationObserver(update);
    mo.observe(document.documentElement, { attributes: true, attributeFilter: ['data-theme', 'class', 'style'] });
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    mq.addEventListener('change', update);
    return () => {
      mo.disconnect();
      mq.removeEventListener('change', update);
    };
  }, []);
  return p;
}

/** Cor de cada fase, a partir da paleta */
export const phaseColor = (p: Palette, phase: string) =>
  phase === 'acumulacao' ? p.blue : phase === 'markup' ? p.yellow : phase === 'distribuicao' ? p.red : p.grey;
