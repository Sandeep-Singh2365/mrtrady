// Bundles the API (and every npm package it uses) into dist/main.js, so the production image needs no node_modules.
// tsconfig "paths" and the shared @mrtrady/domain package are resolved by esbuild.
import { build } from "esbuild";
await build({
  entryPoints: ["src/main.ts"],
  bundle: true,
  platform: "node",
  target: "node22",
  format: "esm",
  outfile: "dist/main.js",
  sourcemap: true,
  minifyWhitespace: true,
  tsconfig: "tsconfig.json",
  // Optional NestJS/pg integrations we don't use (loaded lazily by the frameworks if present).
  external: ["@nestjs/microservices", "@nestjs/microservices/*", "@nestjs/websockets", "@nestjs/websockets/*", "class-transformer", "class-validator",
    "@fastify/static", "@fastify/view", "pg-native", "cache-manager", "@nestjs/platform-socket.io", "@mapbox/node-pre-gyp", "mock-aws-s3", "aws-sdk", "nock"],
  banner: { js: "import { createRequire as __cr } from 'module'; import { fileURLToPath as __fu } from 'url'; import { dirname as __dn } from 'path'; const require = __cr(import.meta.url); const __filename = __fu(import.meta.url); const __dirname = __dn(__filename);" },
  logLevel: "warning",
});
// The migration runner, bundled with its pg driver so the image needs no node_modules (copied next to db/ SQL files).
await build({ entryPoints: ["../../db/migrate.mjs"], bundle: true, platform: "node", target: "node22", format: "esm", outfile: "dist/migrate.mjs",
  external: ["pg-native"], banner: { js: "import { createRequire as __cr } from 'module'; const require = __cr(import.meta.url);" }, logLevel: "warning" });
console.log("api: built dist/main.js + dist/migrate.mjs");
