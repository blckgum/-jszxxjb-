const fs = require("node:fs");
const paths = [
  "echarts/NOTICE",
  "echarts/LICENSE",
  ...fs
    .readdirSync("node_modules/echarts/licenses")
    .sort()
    .map((n) => "echarts/licenses/" + n),
  "zrender/LICENSE",
  "tslib/CopyrightNotice.txt",
  "tslib/LICENSE.txt",
];
fs.writeFileSync(
  "dist/CHARTS-LICENSES.txt",
  paths
    .map(
      (n) =>
        n +
        "\n\n" +
        fs.readFileSync("node_modules/" + n, "utf8").replace(/\s+$/gm, ""),
    )
    .join("\n\n") + "\n",
);
// Normalize empty lines in the bundled license comments.
const bundle = "dist/charts.min.js";
fs.writeFileSync(bundle, fs.readFileSync(bundle, "utf8").replace(/^[ \t]+$/gm, ""));
