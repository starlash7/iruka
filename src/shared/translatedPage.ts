/**
 * A browser that translates the page puts our words into tags of its own. React then takes away, or writes next to,
 * a piece of text that is no longer where it left it, and the error takes the whole page down (facebook/react#11538).
 * Such a call is let go instead: at worst an old word stays until the page is opened again.
 */
export function surviveTranslation(node: Node = Node.prototype) {
  const { removeChild, insertBefore } = node;
  node.removeChild = function <T extends Node>(this: Node, child: T): T {
    return child.parentNode === this ? (removeChild.call(this, child) as T) : child;
  };
  node.insertBefore = function <T extends Node>(this: Node, added: T, next: Node | null): T {
    return insertBefore.call(this, added, next?.parentNode === this ? next : null) as T;
  };
}
