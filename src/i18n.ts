/**
 * Idiomas do app (português e inglês).
 *
 * Uso: t('texto em português', 'English text'). O idioma atual fica num módulo,
 * e o App recalcula o modelo e redesenha tudo quando ele muda.
 */
export type Lang = 'pt' | 'en';

let current: Lang = 'pt';

export const setLang = (l: Lang) => {
  current = l;
  if (typeof document !== 'undefined') document.documentElement.lang = l === 'en' ? 'en' : 'pt-BR';
};
export const getLang = () => current;
export const isEn = () => current === 'en';
export const t = (pt: string, en: string) => (current === 'en' ? en : pt);
export const locale = () => (current === 'en' ? 'en-US' : 'pt-BR');

const KEY = 'mare-btc-lang';

/** Idioma salvo neste navegador; se não houver, o idioma do navegador (português → PT, o resto → EN) */
export function initialLang(): Lang {
  try {
    const s = localStorage.getItem(KEY);
    if (s === 'pt' || s === 'en') return s;
  } catch {
    /* armazenamento indisponível */
  }
  const nav = typeof navigator !== 'undefined' ? navigator.language || '' : '';
  return nav.toLowerCase().startsWith('pt') ? 'pt' : 'en';
}

export function saveLang(l: Lang) {
  try {
    localStorage.setItem(KEY, l);
  } catch {
    /* armazenamento indisponível */
  }
}
