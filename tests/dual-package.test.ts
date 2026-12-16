import { beforeAll, describe, expect, test } from "bun:test";
import { spawnSync } from "node:child_process";
import path from "node:path";

const repoRoot = path.resolve(import.meta.dir, "..");

function runCommand(command: string, args: string[]): string {
	const result = spawnSync(command, args, {
		cwd: repoRoot,
		encoding: "utf8",
	});
	if (result.error) {
		throw result.error;
	}
	if (result.status !== 0) {
		throw new Error(
			`${command} ${args.join(" ")} exited with ${result.status}\nstdout:\n${result.stdout}\nstderr:\n${result.stderr}`,
		);
	}
	return result.stdout.trim();
}

describe("dual-package CJS/ESM interop", () => {
	beforeAll(() => {
		runCommand("bun", ["run", "build"]);
	});

	test("Node CJS and ESM entries share one Money class, Zod schemas, and currency cache", () => {
		const script = `
			const assert = require("node:assert/strict");
			const cjs = require("@storepass/money");
			const cjsZod = require("@storepass/money/zod");

			(async () => {
				const esm = await import("@storepass/money");
				const esmZod = await import("@storepass/money/zod");

				assert.deepEqual(
					Object.keys(esm).sort(),
					Object.keys(cjs).sort(),
					"root ESM and CJS exports must match",
				);
				assert.deepEqual(
					Object.keys(esmZod).sort(),
					Object.keys(cjsZod).sort(),
					"zod ESM and CJS exports must match",
				);

				assert.strictEqual(esm.Money, cjs.Money, "Money class identity must match");
				assert.strictEqual(esm.Currency, cjs.Currency, "Currency table must match");
				assert.strictEqual(
					esmZod.moneyInstanceSchema,
					cjsZod.moneyInstanceSchema,
					"moneyInstanceSchema must match",
				);
				assert.strictEqual(
					esmZod.moneyCodec,
					cjsZod.moneyCodec,
					"moneyCodec must match",
				);

				const fromCjs = cjs.Money.fromMinor(cjs.Currency.USD, 1250);
				const fromEsm = esm.Money.fromMinor(esm.Currency.USD, 1250);

				assert.ok(fromCjs instanceof esm.Money);
				assert.ok(fromEsm instanceof cjs.Money);
				assert.ok(fromCjs.equals(fromEsm));
				assert.ok(fromEsm.equals(fromCjs));

				const converted = esm.Money.convert(fromCjs, esm.Currency.EUR, 0.9);
				assert.ok(converted instanceof cjs.Money);
				assert.strictEqual(converted.toJSON().amount, 1125);

				assert.strictEqual(esmZod.moneyInstanceSchema.safeParse(fromCjs).success, true);
				assert.strictEqual(cjsZod.moneyInstanceSchema.safeParse(fromEsm).success, true);

				const decodedFromEsm = esmZod.moneyCodec.decode({ amount: 500, currency: "USD" });
				const decodedFromCjs = cjsZod.moneyCodec.decode({ amount: 500, currency: "USD" });
				assert.ok(decodedFromEsm instanceof cjs.Money);
				assert.ok(decodedFromCjs instanceof esm.Money);
				assert.deepEqual(esmZod.moneyCodec.encode(fromCjs), { amount: 1250, currency: "USD" });
				assert.deepEqual(cjsZod.moneyCodec.encode(fromEsm), { amount: 1250, currency: "USD" });

				const esmFallback = esm.resolveCurrency("ZZZ", { fallbackDecimalPlaces: 2 });
				const cjsFallback = cjs.resolveCurrency("ZZZ", { fallbackDecimalPlaces: 2 });
				assert.ok(esmFallback);
				assert.strictEqual(
					esmFallback,
					cjsFallback,
					"fallback currency cache must be shared",
				);

				console.log("DUAL_PACKAGE_OK");
			})().catch((err) => {
				console.error(err);
				process.exit(1);
			});
		`;

		const output = runCommand("node", ["-e", script]);
		expect(output).toBe("DUAL_PACKAGE_OK");
	});
});
