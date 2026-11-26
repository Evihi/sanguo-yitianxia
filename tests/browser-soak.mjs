import assert from 'node:assert/strict';

const port = process.env.CDP_PORT ?? '9224';
const gamePort = process.env.TEST_PORT ?? '4173';
const target = (await (await fetch(`http://127.0.0.1:${port}/json/list`)).json()).find((entry) => entry.type === 'page');
assert.ok(target, 'browser page target exists');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });
let sequence = 0;
const pending = new Map(), errors = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id); pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(message.params.exceptionDetails.text);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map((item) => item.value ?? item.description).join(' '));
};
const call = (method, params = {}) => new Promise((resolve, reject) => {
  const id = ++sequence; pending.set(id, { resolve, reject }); socket.send(JSON.stringify({ id, method, params }));
});
const evaluate = async (expression) => {
  const result = await call('Runtime.evaluate', { expression, returnByValue: true, awaitPromise: true });
  if (result.exceptionDetails) throw new Error(result.exceptionDetails.exception?.description ?? result.exceptionDetails.text);
  return result.result.value;
};
const waitFor = async (expression) => {
  for (let i = 0; i < 150; i++) { if (await evaluate(expression)) return; await new Promise((resolve) => setTimeout(resolve, 200)); }
  const state = await evaluate('({moves:document.querySelector("#battle-moves")?.textContent,message:document.querySelector("#battle-message")?.textContent,modalHidden:document.querySelector("#battle-modal")?.hidden,board:document.querySelectorAll("#battle-board .battle-tile").length,scrollY,rect:document.querySelector("#battle-board")?.getBoundingClientRect().toJSON()})');
  throw new Error(`Timed out: ${expression}; state=${JSON.stringify(state)}; errors=${JSON.stringify(errors)}`);
};
const heapMB = async () => {
  await call('HeapProfiler.collectGarbage');
  const metrics = await call('Performance.getMetrics');
  return Math.round((metrics.metrics.find((entry) => entry.name === 'JSHeapUsedSize')?.value ?? 0) / 1048576);
};
const moveExpression = `(() => {
  const tiles=[...document.querySelectorAll('#battle-board .battle-tile')];
  const board=Array.from({length:7},(_,r)=>Array.from({length:7},(_,c)=>tiles[r*7+c].getAttribute('aria-label')));
  const matches=()=>{for(let r=0;r<7;r++)for(let c=0;c<7;c++){
    if(c<5&&board[r][c]===board[r][c+1]&&board[r][c]===board[r][c+2])return true;
    if(r<5&&board[r][c]===board[r+1][c]&&board[r][c]===board[r+2][c])return true;
  }return false};
  const center=(r,c)=>{const box=tiles[r*7+c].getBoundingClientRect();return{x:box.x+box.width/2,y:box.y+box.height/2}};
  for(let r=0;r<7;r++)for(let c=0;c<7;c++)for(const[nr,nc]of[[r+1,c],[r,c+1]]){
    if(nr>=7||nc>=7)continue;
    [board[r][c],board[nr][nc]]=[board[nr][nc],board[r][c]];
    const valid=matches();[board[r][c],board[nr][nc]]=[board[nr][nc],board[r][c]];
    if(valid||tiles[r*7+c].getAttribute('aria-label').includes('特殊棋子'))return{a:center(r,c),b:center(nr,nc)};
  }return null;
})()`;

await call('Runtime.enable'); await call('Page.enable'); await call('Performance.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await call('Page.navigate', { url: `http://127.0.0.1:${gamePort}/` });
await waitFor('document.readyState === "complete"');
await evaluate('localStorage.removeItem("sanguo-yitianxia-save-v1"); localStorage.removeItem("sanguo-yitianxia-battle-v1"); localStorage.removeItem("sanguo-yitianxia-campaign-v1")');
await call('Page.reload');
await waitFor('document.querySelector(".loading-curtain")?.classList.contains("done")');
await evaluate('document.querySelector("button[data-view=factions]").click(); document.querySelector("button[data-select=shu]").click(); document.querySelector("button[data-action=confirm-faction]").click()');
await waitFor('document.querySelector(".campaign-page") !== null');
await evaluate('document.querySelector("button[data-view=battle]").click()');
await waitFor('document.querySelectorAll("#battle-board .battle-tile").length === 49');
await evaluate('document.querySelector("button[data-tutorial-skip]")?.click(); window.confirm=()=>true');
await waitFor('document.querySelector("#battle-modal").hidden');
const startHeap = await heapMB(), started = Date.now();
let restarts = 0, turns = 0;
const requestedTurns = Number(process.env.SOAK_TURNS ?? '30');
for (let i = 0; i < requestedTurns; i++) {
  const saved = await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1"))');
  if (saved?.ended || saved?.moves === 0) {
    await evaluate('document.querySelector("#battle-restart").click()');
    await waitFor('document.querySelector("#battle-moves")?.textContent === "18"');
    restarts++;
  }
  const move = await evaluate(moveExpression);
  assert.ok(move, 'available move exists');
  const before = Number(await evaluate('document.querySelector("#battle-moves").textContent'));
  for (const point of [move.a, move.b]) {
    await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await waitFor(`document.querySelector("#battle-moves")?.textContent === "${before - 1}"`);
  turns++;
  if (i % 5 === 4) {
    await evaluate('document.querySelector("button[data-view=team]").click()');
    await waitFor('document.querySelector(".team-card") !== null');
    await evaluate('document.querySelector("button[data-view=battle]").click()');
    await waitFor('document.querySelectorAll("#battle-board .battle-tile").length === 49');
  }
}
const endHeap = await heapMB();
assert.deepEqual(errors, []);
assert.ok(endHeap <= startHeap + 60, `heap growth too high: ${startHeap} -> ${endHeap} MB`);
socket.close();
console.log(JSON.stringify({ turns, restarts, elapsedSeconds: Math.round((Date.now() - started) / 1000), heapStartMB: startHeap, heapEndMB: endHeap, errors: errors.length }));
