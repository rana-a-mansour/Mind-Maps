// Runs on GitHub before the build: takes the version from the release tag (v1.2.3 -> 1.2.3)
// and points the publisher at this repository, so package.json never needs editing by hand.
const fs = require("fs");
const pkg = JSON.parse(fs.readFileSync("package.json", "utf8"));

const ref = process.env.REF_NAME || "";
const m = /^v(\d+\.\d+\.\d+(?:[-.][0-9A-Za-z.]+)?)$/.exec(ref);
if (m) {
  pkg.version = m[1];
  console.log("Version set to", pkg.version);
} else {
  console.log("Not a version tag; keeping version", pkg.version);
}

const repo = (process.env.REPO || "").split("/");
if (repo.length === 2 && repo[0] && repo[1]) {
  pkg.build.publish = [{ provider: "github", owner: repo[0], repo: repo[1], releaseType: "release" }];
  console.log("Releases will be published to", repo.join("/"));
}

fs.writeFileSync("package.json", JSON.stringify(pkg, null, 2) + "\n");
