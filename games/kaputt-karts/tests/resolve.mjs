import { registerHooks } from "node:module";
import { existsSync } from "node:fs";

registerHooks({
  resolve(id, context, next) {
    if (id.startsWith(".") && context.parentURL?.endsWith(".ts")) {
      if (id.endsWith(".glb")) return next("data:text/javascript,export default ''", context);
      if (existsSync(new URL(id + ".ts", context.parentURL))) return next(id + ".ts", context);
      if (existsSync(new URL(id + "/index.ts", context.parentURL))) return next(id + "/index.ts", context);
    }
    return next(id, context);
  },
});
