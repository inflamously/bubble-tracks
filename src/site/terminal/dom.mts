/** The element with this id; the page is broken without it, so a missing one throws. */
export function $<T extends HTMLElement = HTMLElement>(id: string): T {
  const node = document.getElementById(id);
  if (!node) throw new Error(`#${id} is missing from the page`);
  return node as T;
}

/**
 * Create a detached element with optional children.
 *
 * @param tag HTML tag name that determines the element type.
 * @param className CSS classes to assign, or an empty string to leave the class unset.
 * @param children Nodes or plain strings to append in order.
 * @returns The populated element, ready to insert into the page.
 */
export function el<K extends keyof HTMLElementTagNameMap>(tag: K, className = '', ...children: (Node | string)[]): HTMLElementTagNameMap[K] {
  const node = document.createElement(tag);
  if (className) node.className = className;
  node.append(...children);
  return node;
}

/**
 * Create a button that does not submit its enclosing form.
 *
 * @param label Visible text on the button.
 * @param onClick Handler attached to the click event.
 * @param className Optional CSS classes for the button.
 * @returns The detached button with its handler registered.
 */
export function button(label: string, onClick: () => void, className = ''): HTMLButtonElement {
  const b = el('button', className, label);
  b.type = 'button';
  b.addEventListener('click', onClick);
  return b;
}
