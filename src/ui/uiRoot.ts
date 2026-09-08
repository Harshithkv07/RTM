export function getUIFrame(): HTMLElement {
  const frame = document.getElementById("ui-frame");
  if (!frame) throw new Error("#ui-frame not found - is it in index.html?");
  return frame;
}

export function clearUIFrame(): void {
  getUIFrame().replaceChildren();
}
