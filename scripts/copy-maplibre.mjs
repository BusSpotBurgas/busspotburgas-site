// Работникът на 3D картата трябва да стои до сайта като отделен файл – копира се от пакета преди всеки build.
import { cpSync, mkdirSync } from "node:fs";

mkdirSync("public/maplibre", { recursive: true });
for (const f of ["maplibre-gl-worker.mjs", "maplibre-gl-shared.mjs"]) cpSync(`node_modules/maplibre-gl/dist/${f}`, `public/maplibre/${f}`);
