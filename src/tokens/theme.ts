export type DioramTheme = 'light' | 'dark' | 'auto';

export function setDioramTheme(target: HTMLElement, theme: DioramTheme): void {
  if (target === document.documentElement) {
    if (theme === 'auto') {
      target.removeAttribute('data-theme');
      target.setAttribute('data-dio-theme', 'auto');
    } else {
      target.setAttribute('data-theme', theme);
      target.setAttribute('data-dio-theme', theme);
    }
    return;
  }
  target.setAttribute('data-dio-theme', theme);
}

export function getDioramTheme(target: HTMLElement): DioramTheme {
  const attr = target.getAttribute('data-dio-theme') ?? target.getAttribute('data-theme');
  if (attr === 'dark' || attr === 'light' || attr === 'auto') return attr;
  return 'light';
}
