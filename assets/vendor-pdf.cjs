const fs = require("node:fs");
const path = require("node:path");

const source = path.dirname(require.resolve("pdfjs-dist/package.json"));
const version = require("pdfjs-dist/package.json").version;
const target = path.join(__dirname, "dist", "pdfjs", version);
fs.mkdirSync(target, { recursive: true });
for (const file of ["pdf.min.mjs", "pdf.worker.min.mjs"]) {
  fs.copyFileSync(path.join(source, "legacy", "build", file), path.join(target, file));
}
for (const directory of ["cmaps", "standard_fonts", "iccs"]) {
  fs.cpSync(path.join(source, directory), path.join(target, directory), { recursive: true });
}
fs.copyFileSync(path.join(source, "LICENSE"), path.join(target, "LICENSE"));

const decoders = path.join(target, "wasm");
fs.mkdirSync(decoders, { recursive: true });
for (const format of ["jbig2", "openjpeg"]) {
  const filename = format + "_nowasm_fallback.js";
  fs.copyFileSync(path.join(source, "wasm", filename), path.join(decoders, filename));
  for (const prefix of ["LICENSE_", "LICENSE_PDFJS_"]) {
    const license = prefix + format.toUpperCase();
    fs.copyFileSync(path.join(source, "wasm", license), path.join(decoders, license));
  }
}
for (const directory of ["cmaps", "standard_fonts", "iccs", "wasm"]) {
  for (const name of fs.readdirSync(path.join(target, directory))) {
    if (!name.startsWith("LICENSE")) continue;
    const file = path.join(target, directory, name);
    fs.writeFileSync(file, fs.readFileSync(file, "utf8").replace(/[ \t]+$/gm, ""));
  }
}
