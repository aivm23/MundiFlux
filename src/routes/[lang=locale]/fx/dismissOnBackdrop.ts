export function dismissOnBackdrop(dialog: HTMLDialogElement) {
  let startedOutside = false;

  function outside(event: MouseEvent) {
    // Both the backdrop and the dialog's own padding target the dialog.
    if (event.target !== dialog) return false;
    const { left, right, top, bottom } = dialog.getBoundingClientRect();
    return event.clientX < left || event.clientX >= right || event.clientY < top || event.clientY >= bottom;
  }

  function start(event: PointerEvent) {
    startedOutside = event.isPrimary && event.button === 0 && outside(event);
  }

  function dismiss(event: MouseEvent) {
    if (startedOutside && outside(event)) dialog.close();
    startedOutside = false;
  }

  dialog.addEventListener('pointerdown', start);
  dialog.addEventListener('click', dismiss);
  return () => {
    dialog.removeEventListener('pointerdown', start);
    dialog.removeEventListener('click', dismiss);
  };
}
