import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const targets = await (await fetch('http://127.0.0.1:9223/json/list')).json();
const target = targets.find((entry) => entry.type === 'page');
assert.ok(target, 'Chrome page target exists');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

let sequence = 0;
const pending = new Map();
const errors = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map((item) => item.value ?? item.description).join(' '));
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push(`${message.params.entry.url ?? ''} ${message.params.entry.text}`);
};

function call(method, params = {}) {
  return new Promise((resolve, reject) => {
    const id = ++sequence;
    pending.set(id, { resolve, reject });
    socket.send(JSON.stringify({ id, method, params }));
  });
}

async function evaluate(expression) {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.text);
  return result.result.value;
}

async function waitFor(expression) {
  for (let index = 0; index < 30; index++) {
    if (await evaluate(expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const state = await evaluate('({url:location.href,title:document.title,body:document.body.innerText.slice(0,180)})');
  throw new Error(`Timed out waiting for ${expression}; state=${JSON.stringify(state)}; errors=${JSON.stringify(errors)}`);
}

await call('Runtime.enable');
await call('Log.enable');
await call('Page.enable');
await call('Page.addScriptToEvaluateOnNewDocument', { source: 'localStorage.removeItem("sanguo-yitianxia-save-v1")' });
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await call('Page.navigate', { url: 'http://127.0.0.1:5173/' });
await waitFor('document.querySelector(".hero-title-wrap h1")?.textContent.includes("弈天下")');
await waitFor('Boolean(document.querySelector("#phaser-layer canvas"))');
writeFileSync('.browser-mobile.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
const dimensions = await evaluate('({width:document.documentElement.scrollWidth, viewport:innerWidth})');
assert.ok(dimensions.width <= dimensions.viewport, `horizontal overflow: ${JSON.stringify(dimensions)}`);
const startButton = await evaluate('(() => { const r = document.querySelector(".primary-button[data-view=factions]").getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()');
await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [startButton] });
await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await waitFor('document.querySelectorAll(".faction-card").length === 4');
await evaluate('document.querySelector("button[data-select=shu]").click()');
await evaluate('document.querySelector("button[data-action=confirm-faction]").click()');
await waitFor('document.querySelector(".journey-page")?.textContent.includes("蜀汉")');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).factionId'), 'shu');
await evaluate('document.querySelector("button[data-view=achievements]").click()');
await waitFor('document.querySelector(".achievement-card.unlocked") !== null');
await evaluate('document.querySelector("button[data-view=settings]").click()');
await evaluate('document.querySelector("button[data-action=toggle-sound]").click()');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).soundEnabled'), false);
await call('Emulation.setDeviceMetricsOverride', { width: 768, height: 1024, deviceScaleFactor: 1, mobile: true });
const tablet = await evaluate('({width:document.documentElement.scrollWidth, viewport:innerWidth})');
assert.ok(tablet.width <= tablet.viewport, `tablet overflow: ${JSON.stringify(tablet)}`);
await call('Emulation.setDeviceMetricsOverride', { width: 1280, height: 800, deviceScaleFactor: 1, mobile: false });
const desktop = await evaluate('({width:document.documentElement.scrollWidth, viewport:innerWidth})');
assert.ok(desktop.width <= desktop.viewport, `desktop overflow: ${JSON.stringify(desktop)}`);
const homeButton = await evaluate('(() => { const r = document.querySelector(".desktop-nav button[data-view=home]").getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()');
await call('Input.dispatchMouseEvent', { type: 'mousePressed', x: homeButton.x, y: homeButton.y, button: 'left', clickCount: 1 });
await call('Input.dispatchMouseEvent', { type: 'mouseReleased', x: homeButton.x, y: homeButton.y, button: 'left', clickCount: 1 });
await waitFor('document.querySelector(".home-layout") !== null');
assert.deepEqual(errors, []);
socket.close();
console.log('Browser smoke passed: mobile/tablet/desktop layout, touch/mouse, Phaser canvas, navigation, faction save, achievement, settings, console.');
