import assert from "node:assert/strict";
import { spawn } from "node:child_process";
import { once } from "node:events";
import { createRequire } from "node:module";
import { fileURLToPath } from "node:url";
import test from "node:test";

const require = createRequire(import.meta.url);
const appDirectory = fileURLToPath(new URL("../", import.meta.url));

// Exercise the production artifact, without touching the development server.
test(
  "the built public application serves its page, assets and not-found response",
  { timeout: 30000 },
  async (t) => {
    const child = spawn(
      process.execPath,
      [
        require.resolve("next/dist/bin/next"),
        "start",
        "--hostname",
        "127.0.0.1",
        "--port",
        "0",
      ],
      {
        cwd: appDirectory,
        env: {
          ...process.env,
          NEXT_TELEMETRY_DISABLED: "1",
          NODE_ENV: "production",
          FORCE_COLOR: "0",
        },
        stdio: ["ignore", "pipe", "pipe"],
      },
    );

    t.after(async () => {
      if (child.exitCode !== null || child.signalCode !== null) return;
      const exited = once(child, "exit");
      child.kill("SIGTERM");
      const forceExit = setTimeout(() => child.kill("SIGKILL"), 2000);
      try {
        await exited;
      } finally {
        clearTimeout(forceExit);
      }
    });

    const baseUrl = await new Promise((resolve, reject) => {
      let output = "";
      const timer = setTimeout(
        () =>
          reject(
            new Error(
              `Production server did not become ready. Run npm run build first.\n${output}`,
            ),
          ),
        15000,
      );
      const fail = (error) => {
        clearTimeout(timer);
        reject(error);
      };
      child.once("error", fail);
      child.once("exit", (code, signal) =>
        fail(
          new Error(`Production server exited (${code ?? signal}).\n${output}`),
        ),
      );
      const capture = (data) => {
        output = (output + data.toString()).slice(-16000);
        const address = output.match(/http:\/\/127\.0\.0\.1:(\d+)/);
        if (address && output.includes("Ready in")) {
          clearTimeout(timer);
          resolve(address[0]);
        }
      };
      child.stdout.on("data", capture);
      child.stderr.on("data", capture);
    });

    const get = (path) =>
      fetch(new URL(path, baseUrl), { signal: AbortSignal.timeout(5000) });
    let html;
    await t.test(
      "home identifies the application and its development scope",
      async () => {
        const response = await get("/");
        assert.equal(response.status, 200);
        assert.match(response.headers.get("content-type") ?? "", /text\/html/);
        html = await response.text();
        assert.match(html, /<html[^>]*lang="en"/);
        assert.match(html, /<title>Legal Workspace<\/title>/);
        assert.match(html, /<h1\b[^>]*>[^<]+/);
        assert.match(html, /No accounts or matter data are connected/);
      },
    );

    await t.test(
      "page CSS and JavaScript assets are served successfully",
      async () => {
        assert.ok(html, "Home page must be served before checking its assets");
        const css = [...html.matchAll(/href="([^"]+\.css[^"]*)"/g)].map(
          (match) => match[1],
        );
        const js = [...html.matchAll(/src="([^"]+\.js[^"]*)"/g)].map(
          (match) => match[1],
        );
        assert.ok(css.length > 0, "Page must reference a stylesheet");
        assert.ok(js.length > 0, "Page must reference application JavaScript");
        for (const [path, type] of [
          ...css.map((path) => [path, /text\/css/]),
          ...js.map((path) => [path, /(?:javascript|ecmascript)/]),
        ]) {
          assert.ok(
            path.startsWith("/_next/static/"),
            "Foundation assets should be served by the app",
          );
          const response = await get(path.replaceAll("&amp;", "&"));
          assert.equal(response.status, 200, `Asset did not load: ${path}`);
          assert.match(response.headers.get("content-type") ?? "", type);
          assert.ok(
            (await response.text()).length > 0,
            `Asset is empty: ${path}`,
          );
        }
      },
    );

    await t.test("unknown routes return 404", async () => {
      const response = await get("/__smoke_missing_route__");
      assert.equal(response.status, 404);
      await response.arrayBuffer();
    });
  },
);
