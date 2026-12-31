/** Leaves a note on a middleware about what it asks for, so openapi/ can read it from the routers. Nothing else uses it. */
export const noted = (fn, docs) => Object.assign(fn, { docs });
