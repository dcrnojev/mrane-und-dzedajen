import { registerHooks } from "node:module";

registerHooks({
  resolve(id, context, next) {
    if (id.startsWith("./") && !id.includes(".", 1) && context.parentURL?.endsWith(".ts")) return next(id + ".ts", context);
    return next(id, context);
  },
});
