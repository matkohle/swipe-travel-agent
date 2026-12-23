// Lets Node run the TypeScript sources directly, resolving the "@/" alias and
// extensionless imports the way the app's bundler does.
import { existsSync } from "node:fs";
import { registerHooks } from "node:module";
import { pathToFileURL } from "node:url";

const sourceRoot = `${process.cwd()}/src/`;

registerHooks({
  resolve(specifier, context, nextResolve) {
    if (specifier.startsWith("@/")) {
      const path = `${sourceRoot}${specifier.slice(2)}`;
      const file = [`${path}.ts`, `${path}/index.ts`].find((name) => existsSync(name));
      if (file) return nextResolve(pathToFileURL(file).href, context);
    }
    if (specifier.startsWith("./") && context.parentURL?.endsWith(".ts")) {
      const file = new URL(`${specifier}.ts`, context.parentURL);
      if (existsSync(file)) return nextResolve(file.href, context);
    }
    return nextResolve(specifier, context);
  },
});
