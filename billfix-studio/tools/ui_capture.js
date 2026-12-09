// Billfix Studio – nimmt Abschnitte der Billfix-Oberfläche (assets/ui.html) als Einzelbilder auf.
// node ui_capture.js <jobs.json>   jobs: [{seg, t0, t1, n, out}]
const { chromium } = require("playwright");
const fs = require("fs");
const path = require("path");
(async () => {
  const jobs = JSON.parse(fs.readFileSync(process.argv[2], "utf8"));
  const html = "file://" + path.resolve(__dirname, "../assets/ui.html");
  const b = await chromium.launch();
  const p = await b.newPage({ viewport: { width: 1920, height: 1080 }, deviceScaleFactor: 1.5 });
  await p.goto(html);
  await p.evaluate(() => setup("bf"));
  for (const j of jobs) {
    fs.mkdirSync(j.out, { recursive: true });
    for (let i = 0; i < j.n; i++) {
      const t = j.t0 + ((j.t1 - j.t0) * i) / Math.max(1, j.n - 1);
      await p.evaluate((t) => seek(t), t);
      await p.screenshot({ path: path.join(j.out, String(i + 1).padStart(4, "0") + ".jpg"), quality: 90, type: "jpeg" });
    }
    console.log(j.seg, j.n);
  }
  await b.close();
})();
