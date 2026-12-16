import { createRequire } from "node:module";
import path from "node:path";

const require = createRequire(import.meta.url);
const distDir = path.resolve(import.meta.dir, "..", "dist");

const WRAPPERS = [
	{ cjs: "index.cjs", mjs: "index.mjs" },
	{ cjs: "zod.cjs", mjs: "zod.mjs" },
] as const;

const IDENTIFIER = /^[A-Za-z_$][A-Za-z0-9_$]*$/;

for (const { cjs, mjs } of WRAPPERS) {
	const cjsPath = path.join(distDir, cjs);
	const exportsObject = require(cjsPath) as Record<string, unknown>;
	const keys = Object.keys(exportsObject)
		.filter((key) => key !== "__esModule" && key !== "default")
		.sort();

	if (keys.length === 0) {
		throw new Error(`No named exports found in ${cjsPath}`);
	}

	const lines = [`import cjs from "./${cjs}";`, ""];
	for (const key of keys) {
		if (!IDENTIFIER.test(key)) {
			throw new Error(`Unsupported export identifier "${key}" in ${cjsPath}`);
		}
		lines.push(`export const ${key} = cjs.${key};`);
	}
	lines.push("");

	await Bun.write(path.join(distDir, mjs), lines.join("\n"));
}
