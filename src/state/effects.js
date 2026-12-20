// UI side-effect ports for the state layer (state never imports ui/app; main.js binds the real implementations).

/** @type {{ render: (opts?: object) => void, toast: { show: (msg: string, opts?: object) => void }, closeStatusMenu: (returnFocus?: boolean) => void }} */
export const effects = {
  render: () => {},
  toast: { show: () => {} },
  closeStatusMenu: () => {}
};

/**
 * Bind the UI implementations once at boot.
 * @param {{ render: Function, toast: object, closeStatusMenu: Function }} impl
 * @returns {void}
 */
export function bindEffects(impl) {
  Object.assign(effects, impl);
}
