// A small driver for the installed Chrome, so the tests need no extra packages.
import { spawn } from "node:child_process";
import { mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";

const CHROME = process.env.CHROME ?? "/Applications/Google Chrome.app/Contents/MacOS/Google Chrome";
export const BASE = process.env.HAQ_TEST_URL ?? "http://localhost:3100";
const SHOTS = process.env.HAQ_TEST_SHOTS; // a folder, to keep pictures
export const sleep = (ms) => new Promise((done) => setTimeout(done, ms));

export async function open({ width, height = 740, reducedMotion = false }) {
  const profile = mkdtempSync(join(tmpdir(), "haq-chrome-"));
  const chrome = spawn(CHROME, ["--headless=new", "--remote-debugging-port=0", `--user-data-dir=${profile}`, "--no-first-run", "--use-fake-device-for-media-stream", "--use-fake-ui-for-media-stream", "about:blank"], { stdio: ["ignore", "ignore", "pipe"] });
  const port = await new Promise((done, fail) => {
    let text = "";
    chrome.stderr.on("data", (part) => {
      const found = (text += part).match(/127\.0\.0\.1:(\d+)/);
      if (found) done(found[1]);
    });
    chrome.on("error", fail);
  });
  const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
  const socket = new WebSocket(targets.find(({ type }) => type === "page").webSocketDebuggerUrl);
  await new Promise((done) => (socket.onopen = done));

  let last = 0;
  const waiting = new Map();
  const problems = []; // console errors and exceptions
  const outside = []; // addresses opened on a site that standIn() replaces
  socket.onmessage = ({ data }) => {
    const message = JSON.parse(data);
    if (message.id) {
      waiting.get(message.id)(message.result ?? message);
      waiting.delete(message.id);
    } else if (message.method === "Fetch.requestPaused") {
      outside.push(message.params.request.url);
      void send("Fetch.fulfillRequest", { requestId: message.params.requestId, responseCode: 200, responseHeaders: [{ name: "Content-Type", value: "text/html" }], body: btoa("<title>stand-in</title><button>stand-in</button>") });
    } else if (message.method === "Runtime.exceptionThrown") problems.push(message.params.exceptionDetails.exception?.description ?? "exception");
    else if (message.method === "Runtime.consoleAPICalled" && message.params.type === "error") problems.push(message.params.args.map(({ value, description }) => value ?? description).join(" "));
  };
  const send = (method, params = {}) =>
    new Promise((done) => {
      waiting.set(++last, done);
      socket.send(JSON.stringify({ id: last, method, params }));
    });
  const js = async (expression) => {
    const { result, exceptionDetails } = await send("Runtime.evaluate", { expression, awaitPromise: true, returnByValue: true, userGesture: true });
    if (exceptionDetails) throw new Error(`${exceptionDetails.exception?.description}\nin ${expression}`);
    return result.value;
  };
  async function until(expression, what = expression) {
    for (const end = Date.now() + 9000; Date.now() < end; await sleep(50)) if (await js(`!!(${expression})`).catch(() => false)) return;
    throw new Error(`timed out waiting for: ${what}`);
  }

  await send("Runtime.enable");
  await send("Page.enable");
  // Anything the page's own security policy blocks counts as a problem.
  await send("Page.addScriptToEvaluateOnNewDocument", { source: 'addEventListener("securitypolicyviolation", (e) => console.error("blocked by policy: " + e.effectiveDirective + " " + e.blockedURI))' });
  await send("Emulation.setFocusEmulationEnabled", { enabled: true });
  await send("Emulation.setDeviceMetricsOverride", { width, height, deviceScaleFactor: 1, mobile: width < 700 });
  if (reducedMotion) await send("Emulation.setEmulatedMedia", { features: [{ name: "prefers-reduced-motion", value: "reduce" }] });

  const page = {
    js,
    until,
    problems,
    outside,
    standIn: (site) => send("Fetch.enable", { patterns: [{ urlPattern: `${site}/*` }] }), // never reaches the real site
    async go(path, ready = "document.querySelector('button, a')") {
      await js("window.leaving = true");
      await send("Page.navigate", { url: BASE + path });
      await until(`!window.leaving && document.readyState === 'complete' && ${ready}`, `${path} to open`);
    },
    // A real mouse click at the middle of a visible element, so anything covering it would show.
    // The page may still be scrolling to a new answer, so it waits until the element stops moving.
    async click(find) {
      const place = () => js(`(() => { const e = ${find}; if (!e) return null; e.scrollIntoView({ block: "nearest", behavior: "instant" }); const r = e.getBoundingClientRect(); return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
      let at = await place();
      for (let still = 0, tries = 0; at && still < 3 && tries < 40; tries++) {
        await sleep(40);
        const now = await place();
        still = now && now.x === at.x && now.y === at.y ? still + 1 : 0;
        at = now;
      }
      if (!at) throw new Error(`nothing to click: ${find}`);
      for (const type of ["mousePressed", "mouseReleased"]) await send("Input.dispatchMouseEvent", { type, ...at, button: "left", clickCount: 1 });
      await sleep(120);
    },
    async key(key, code = { Escape: 27, Enter: 13, Tab: 9, ArrowLeft: 37, ArrowRight: 39, ArrowDown: 40, ArrowUp: 38 }[key]) {
      await send("Input.dispatchKeyEvent", { type: "keyDown", key, code: key, windowsVirtualKeyCode: code, ...(key === "Enter" && { text: "\r" }) });
      await send("Input.dispatchKeyEvent", { type: "keyUp", key, code: key, windowsVirtualKeyCode: code });
      await sleep(80);
    },
    // Real scrolling input in the middle of the window, as from a mouse wheel or trackpad, or a finger. Positive is down.
    async wheel(by) {
      await send("Input.dispatchMouseEvent", { type: "mouseWheel", x: width / 2, y: height / 2, deltaX: 0, deltaY: by });
      await sleep(180);
    },
    async swipe(by) {
      const [x, from] = [width / 2, height / 2 + by / 2];
      await send("Input.dispatchTouchEvent", { type: "touchStart", touchPoints: [{ x, y: from }] });
      for (let i = 1; i <= 8; i++) { // slow enough not to become a fling
        await send("Input.dispatchTouchEvent", { type: "touchMove", touchPoints: [{ x, y: from - (by * i) / 8 }] });
        await sleep(16);
      }
      await send("Input.dispatchTouchEvent", { type: "touchEnd", touchPoints: [] });
      await sleep(250);
    },
    touch: () => send("Emulation.setTouchEmulationEnabled", { enabled: true, maxTouchPoints: 1 }),
    write: (text) => send("Input.insertText", { text }), // into the focused field, replacing a selection
    capture: async () => (await send("Page.captureScreenshot")).data,
    // Average change per colour channel between two captures, from 0 to 255.
    difference: (one, two) =>
      js(`(async () => {
        const [a, b] = await Promise.all(${JSON.stringify([one, two])}.map(async (data) => {
          const image = await createImageBitmap(new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))]));
          const canvas = new OffscreenCanvas(image.width, image.height).getContext("2d");
          canvas.drawImage(image, 0, 0);
          return canvas.getImageData(0, 0, image.width, image.height).data;
        }));
        return a.reduce((sum, value, i) => sum + Math.abs(value - b[i]), 0) / a.length;
      })()`),
    overflow: () => js("document.documentElement.scrollWidth - innerWidth"),
    async shot(name) {
      if (SHOTS) writeFileSync(join(SHOTS, `${name}.png`), Buffer.from((await send("Page.captureScreenshot")).data, "base64"));
    },
    async close() {
      socket.close();
      chrome.kill();
      await new Promise((done) => chrome.once("exit", done));
      chrome.stderr.destroy(); // Chrome's updater can outlive it and hold this open, and the tests would never end
      rmSync(profile, { recursive: true, force: true, maxRetries: 5 });
    },
  };
  return page;
}

export const button = (text, within = "document") => `[...${within}.querySelectorAll("button, a")].find((e) => e.offsetParent !== null && (e.getAttribute("aria-label") ?? e.innerText).trim().startsWith(${JSON.stringify(text)}))`;

export async function ask(page, text) {
  const before = await page.js("document.querySelectorAll('main article').length");
  await page.js("document.querySelector('textarea').focus()");
  await page.write(text);
  await sleep(60);
  await page.click(button("Get my answer"));
  await page.until(`document.querySelectorAll('main article').length === ${before + 1} && !document.querySelector('span.opacity-0')`, `an answer to "${text}"`);
}

export const questions = (page) => page.js("[...document.querySelectorAll('main section.turn h2')].map((e) => e.innerText)");
