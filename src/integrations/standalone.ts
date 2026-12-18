import tokensCss from '../tokens/tokens.css?inline';
import stylesCss from '../tokens/styles.css?inline';
import { registerDioramElement } from './element';

function injectStylesOnce(): void {
  if (typeof document === 'undefined') return;
  if (document.getElementById('dioram-standalone-styles')) return;
  const style = document.createElement('style');
  style.id = 'dioram-standalone-styles';
  style.textContent = `${tokensCss}\n${stylesCss}`;
  document.head.appendChild(style);
}

injectStylesOnce();
registerDioramElement();

export * from '../index';
export { DioramSceneElement, registerDioramElement } from './element';
export { attachCueDeck } from './cue';
