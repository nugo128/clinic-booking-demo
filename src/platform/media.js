// Layout breakpoints as MediaQueryLists (640px grid/tabs, 1100px sidebar/master-detail).

export const mqWide = window.matchMedia('(min-width: 640px)');

export const mqDesk = window.matchMedia('(min-width: 1100px)');

/** Wide enough for the 6-column visit-history table next to the client list. */
export const mqXL = window.matchMedia('(min-width: 1400px)');
