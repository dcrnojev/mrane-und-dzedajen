export interface Keyboard {
  /** -1, 0 or 1 from two sets of keys, e.g. `axis(["KeyA", "ArrowLeft"], ["KeyD", "ArrowRight"])`. */
  axis(negative: readonly string[], positive: readonly string[]): number;
  /** Takes a physical key code (`KeyW`, `Space`), so layouts such as QWERTZ and AZERTY play the same. */
  isDown(code: string): boolean;
  /** True once per key press, for one-shot actions: the first call after the key goes down, then false until it is pressed again. */
  wasPressed(code: string): boolean;
}

export function createKeyboard(target: Window = window): Keyboard {
  const pressed = new Set<string>();
  const pressedSinceLastCheck = new Set<string>();

  target.addEventListener("keydown", (event) => {
    pressed.add(event.code);

    if (!event.repeat) pressedSinceLastCheck.add(event.code);
  });
  target.addEventListener("keyup", (event) => pressed.delete(event.code));
  target.addEventListener("blur", () => {
    pressed.clear();
    pressedSinceLastCheck.clear();
  });

  const anyDown = (codes: readonly string[]) =>
    codes.some((code) => pressed.has(code));

  return {
    axis: (negative, positive) =>
      Number(anyDown(positive)) - Number(anyDown(negative)),
    isDown: (code) => pressed.has(code),
    wasPressed: (code) => pressedSinceLastCheck.delete(code),
  };
}
