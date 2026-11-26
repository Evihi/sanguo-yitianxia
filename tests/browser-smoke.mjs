import assert from 'node:assert/strict';
import { writeFileSync } from 'node:fs';

const targets = await (await fetch(`http://127.0.0.1:${process.env.CDP_PORT ?? '9223'}/json/list`)).json();
const target = targets.find((entry) => entry.type === 'page');
assert.ok(target, 'Chrome page target exists');
const socket = new WebSocket(target.webSocketDebuggerUrl);
await new Promise((resolve, reject) => { socket.onopen = resolve; socket.onerror = reject; });

let sequence = 0;
const pending = new Map();
const errors = [];
const networkRequests = [];
socket.onmessage = ({ data }) => {
  const message = JSON.parse(data);
  if (message.id && pending.has(message.id)) {
    const { resolve, reject } = pending.get(message.id);
    pending.delete(message.id);
    if (message.error) reject(new Error(message.error.message)); else resolve(message.result);
  }
  if (message.method === 'Runtime.exceptionThrown') errors.push(`${message.params.exceptionDetails.text}: ${message.params.exceptionDetails.exception?.description ?? ''}`);
  if (message.method === 'Runtime.consoleAPICalled' && message.params.type === 'error') errors.push(message.params.args.map((item) => item.value ?? item.description).join(' '));
  if (message.method === 'Log.entryAdded' && message.params.entry.level === 'error') errors.push(`${message.params.entry.url ?? ''} ${message.params.entry.text}`);
  if (message.method === 'Network.requestWillBeSent') networkRequests.push(message.params.request.url);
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
  if (result.exceptionDetails) throw new Error(`${result.exceptionDetails.text}: ${result.exceptionDetails.exception?.description ?? ''}; console=${JSON.stringify(errors)}`);
  return result.result.value;
}

async function waitFor(expression) {
  for (let index = 0; index < 60; index++) {
    if (await evaluate(expression)) return;
    await new Promise((resolve) => setTimeout(resolve, 200));
  }
  const state = await evaluate('({url:location.href,title:document.title,body:document.body.innerText.slice(0,180)})');
  throw new Error(`Timed out waiting for ${expression}; state=${JSON.stringify(state)}; errors=${JSON.stringify(errors)}`);
}

await call('Runtime.enable');
await call('Log.enable');
await call('Page.enable');
await call('Network.enable');
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
await call('Page.navigate', { url: `http://127.0.0.1:${process.env.TEST_PORT ?? '5173'}/` });
await waitFor('document.readyState === "complete"');
await evaluate('localStorage.removeItem("sanguo-yitianxia-save-v1"); localStorage.removeItem("sanguo-yitianxia-battle-v1"); localStorage.removeItem("sanguo-yitianxia-campaign-v1")');
await call('Page.reload');
errors.length = 0;
await waitFor('document.querySelector(".hero-title-wrap h1")?.textContent.includes("弈天下")');
await waitFor('Boolean(document.querySelector("#phaser-layer canvas"))');
await waitFor('document.querySelector(".loading-curtain")?.classList.contains("done")');
const startup = await evaluate('({interactive:Math.round(performance.getEntriesByType("navigation")[0]?.domInteractive ?? 0),loaded:Math.round(performance.getEntriesByType("navigation")[0]?.loadEventEnd ?? 0),resources:performance.getEntriesByType("resource").length,heapMB:Math.round((performance.memory?.usedJSHeapSize ?? 0)/1048576)})');
writeFileSync('.browser-mobile.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
const dimensions = await evaluate('({width:document.documentElement.scrollWidth, viewport:innerWidth})');
assert.ok(dimensions.width <= dimensions.viewport, `horizontal overflow: ${JSON.stringify(dimensions)}`);
const startButton = await evaluate('(() => { const r = document.querySelector(".primary-button[data-view=factions]").getBoundingClientRect(); return {x:r.x+r.width/2,y:r.y+r.height/2}; })()');
await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [startButton] });
await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
await waitFor('document.querySelectorAll(".faction-card").length === 4');
writeFileSync('.browser-factions.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
await evaluate('document.querySelector("button[data-select=shu]").click()');
await evaluate('document.querySelector("button[data-action=confirm-faction]").click()');
await waitFor('document.querySelector(".campaign-page")?.textContent.includes("蜀汉")');
writeFileSync('.browser-journey.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
assert.equal(await evaluate('document.querySelectorAll(".campaign-card").length'), 3);
assert.equal(await evaluate('document.querySelectorAll(".campaign-card button:disabled").length'), 2);
assert.equal(await evaluate('document.querySelectorAll(".legacy-trial button[data-level=opening]").length'), 1);
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).factionId'), 'shu');
await evaluate('document.querySelector("button[data-view=heroes]").click()');
await waitFor('document.querySelectorAll(".hero-detail-card").length === 12');
await evaluate('document.querySelector("button[data-filter=wei]").click()');
assert.equal(await evaluate('document.querySelectorAll(".hero-detail-card").length'), 3);
await evaluate('document.querySelector("button[data-filter=all]").click()');
assert.equal(await evaluate('document.querySelectorAll(".hero-detail-card").length'), 12);
assert.equal(await evaluate('document.querySelectorAll(".hero-detail-card .art-portrait img").length'), 12);
assert.equal(await evaluate('Promise.all([...document.querySelectorAll(".hero-detail-card .art-portrait img")].map(image => fetch(image.src).then(response => response.ok))).then(results => results.every(Boolean))'), true);
await waitFor('[...document.querySelectorAll(".hero-detail-card .art-portrait img")].slice(0,2).every(image => image.complete && image.naturalWidth > 0)');
assert.equal(await evaluate('Promise.all([...document.querySelectorAll(".hero-detail-card .art-portrait img")].map(image => image.decode().then(()=>true).catch(()=>false))).then(results => results.every(Boolean))'), true);
const artLoad = await evaluate('(() => { const entries=performance.getEntriesByType("resource").filter(entry=>new URL(entry.name).pathname.startsWith("/art/")); return {requests:entries.length,slowestMs:Math.round(Math.max(0,...entries.map(entry=>entry.duration))),transferKB:Math.round(entries.reduce((sum,entry)=>sum+entry.transferSize,0)/1024)}; })()');
writeFileSync('.browser-gallery.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
assert.equal(await evaluate('(() => { const wrapper=document.createElement("span"); wrapper.className="art-portrait"; wrapper.innerHTML="<span class=portrait-fallback>测</span><img>"; document.querySelector("#screen").append(wrapper); wrapper.querySelector("img").dispatchEvent(new Event("error")); const passed=wrapper.classList.contains("portrait-missing") && !wrapper.querySelector("img"); wrapper.remove(); return passed; })()'), true);
assert.equal(await evaluate('document.querySelector(".hero-training-entry button")?.textContent.includes("武将培养")'), true);
await evaluate('document.querySelector("button[data-train=liu-bei]").click()');
await waitFor('document.querySelector(".team-cultivation-intro") !== null');
await waitFor('document.querySelector(".team-card[data-hero-card=liu-bei]")?.getBoundingClientRect().top < 40');
assert.equal(await evaluate('document.querySelector(".team-card[data-hero-card=liu-bei] button[data-upgrade=stars]") !== null'), true);
await evaluate('document.querySelector("button[data-view=journey]").click()');
await waitFor('document.querySelector(".campaign-page") !== null');
await evaluate('document.querySelector("button[data-view=team]").click()');
await waitFor('document.querySelectorAll(".team-card").length === 12');
await waitFor('[...document.querySelectorAll(".team-card .art-portrait img")].slice(0,2).every(image => image.complete && image.naturalWidth > 0)');
const teamWidth = await evaluate('({width:document.documentElement.scrollWidth, viewport:innerWidth})');
assert.ok(teamWidth.width <= teamWidth.viewport, `team overflow: ${JSON.stringify(teamWidth)}`);
writeFileSync('.browser-team.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
await evaluate('document.querySelector("button[data-slot=\'0\']").click(); document.querySelector("button[data-pick=sun-shangxiang]").click()');
await evaluate('window.confirm = () => true; document.querySelector("button[data-confirm-team]").click()');
await waitFor('document.querySelector("#team-names")?.textContent.includes("孙尚香")');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).combat.team[0]'), 'sun-shangxiang');
await evaluate('document.querySelector("button[data-view=battle]").click()');
await waitFor('document.querySelectorAll("#battle-board .battle-tile").length === 49');
assert.equal(await evaluate('document.querySelector("#battle-modal").hidden'), false);
await evaluate('document.querySelector("button[data-tutorial-skip]").click()');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).tutorialSeen'), true);
await evaluate('document.querySelector("#battle-pause").click()');
assert.equal(await evaluate('document.querySelector("#battle-modal").hidden'), false);
assert.equal(await evaluate('document.querySelector("#battle-moves").textContent'), '18');
await evaluate('document.querySelector("#battle-restart").click()');
assert.equal(await evaluate('document.querySelector("#battle-modal").hidden'), false);
assert.equal(await evaluate('document.querySelector("#battle-moves").textContent'), '18');
await evaluate('document.querySelector("button[data-resume]").click()');
assert.equal(await evaluate('document.querySelector("#battle-modal").hidden'), true);
writeFileSync('.browser-battle.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
const battleWidth = await evaluate('({width:document.documentElement.scrollWidth, viewport:innerWidth})');
assert.ok(battleWidth.width <= battleWidth.viewport, `battle overflow: ${JSON.stringify(battleWidth)}`);
for (const [width, height] of [[360, 800], [390, 844], [430, 932], [768, 1024], [1366, 768], [1920, 1080]]) {
  await call('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: width < 768 ? 2 : 1, mobile: width < 1024 });
  const geometry = await evaluate('({documentWidth:document.documentElement.scrollWidth,viewport:innerWidth,board:document.querySelector("#battle-board").getBoundingClientRect().width,skill:document.querySelector("#cast-skill").getBoundingClientRect().width})');
  assert.ok(geometry.documentWidth <= geometry.viewport && geometry.board >= 280 && geometry.skill >= 90, `battle layout ${width}x${height}: ${JSON.stringify(geometry)}`);
  writeFileSync(`.browser-battle-${width}x${height}.png`, Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
}
await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
const moveExpression = `(() => {
  const tiles = [...document.querySelectorAll('#battle-board .battle-tile')];
  const board = Array.from({length:7},(_,r)=>Array.from({length:7},(_,c)=>tiles[r*7+c].getAttribute('aria-label')));
  const matches = () => { for(let r=0;r<7;r++) for(let c=0;c<7;c++) {
    if(c<5 && board[r][c]===board[r][c+1] && board[r][c]===board[r][c+2]) return true;
    if(r<5 && board[r][c]===board[r+1][c] && board[r][c]===board[r+2][c]) return true;
  } return false; };
  const center = (r,c) => {const box=tiles[r*7+c].getBoundingClientRect();return {x:box.x+box.width/2,y:box.y+box.height/2};};
  for(let r=0;r<7;r++) for(let c=0;c<7;c++) for(const [nr,nc] of [[r+1,c],[r,c+1]]) {
    if(nr>=7||nc>=7) continue;
    [board[r][c],board[nr][nc]]=[board[nr][nc],board[r][c]];
    const valid=matches();
    [board[r][c],board[nr][nc]]=[board[nr][nc],board[r][c]];
    if(valid || tiles[r*7+c].getAttribute('aria-label').includes('特殊棋子')) return {a:center(r,c),b:center(nr,nc)};
  }
  return null;
})()`;
const move = await evaluate(moveExpression);
assert.ok(move, 'battle has an available move');
for (const point of [move.a, move.b, move.a, move.b]) {
  await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
await waitFor('document.querySelector("#battle-moves")?.textContent === "17"');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).moves'), 17);
assert.ok(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).combat.energy > 0'));
assert.ok(await evaluate('document.querySelector("#battle-message").textContent.includes("施展") || JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).combat.outcome === "victory"'));
if (await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).combat.outcome !== "ongoing"')) {
  await evaluate('window.confirm=()=>true; document.querySelector("#battle-restart").click()');
  await waitFor('document.querySelector("#battle-moves")?.textContent === "18"');
}
if (await evaluate('document.querySelector("#cast-skill")?.disabled')) {
  await evaluate('(() => { const saved=JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")); saved.combat.energy=100; localStorage.setItem("sanguo-yitianxia-battle-v1",JSON.stringify(saved)); })()');
  await call('Page.reload');
  await waitFor('document.querySelector(".home-layout") !== null');
  await evaluate('document.querySelector("button[data-view=battle]").click()');
}
assert.equal(await evaluate('document.querySelector("#cast-skill")?.disabled'), false);
const movesAtSkill = Number(await evaluate('document.querySelector("#battle-moves").textContent'));
const energyAtSkill = await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).combat.energy');
await evaluate('document.querySelector("#cast-skill").click()');
await waitFor(`JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).combat.energy < ${energyAtSkill}`);
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).moves'), movesAtSkill);
if (!await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-campaign-v1")).records["shu-yellow"]')) {
  await evaluate('(() => { const s=JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")); s.combat.enemyIndex=2; s.combat.enemyHp=1; s.combat.energy=100; localStorage.setItem("sanguo-yitianxia-battle-v1",JSON.stringify(s)); })()');
  await call('Page.reload');
  await waitFor('document.querySelector(".home-layout") !== null');
  await evaluate('document.querySelector("button[data-view=battle]").click()');
  await waitFor('document.querySelector("#cast-skill")?.disabled === false');
  await evaluate('document.querySelector("#cast-skill").click()');
  await waitFor('Boolean(JSON.parse(localStorage.getItem("sanguo-yitianxia-campaign-v1")).records["shu-yellow"])');
}
await evaluate('window.confirm=()=>true; document.querySelector("#battle-restart").click()');
await waitFor('document.querySelector("#battle-moves")?.textContent === "18"');
const replayMove = await evaluate(moveExpression);
assert.ok(replayMove, 'restarted battle has an available move');
for (const point of [replayMove.a, replayMove.b]) {
  await call('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
  await call('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
}
await waitFor('document.querySelector("#battle-moves")?.textContent === "17"');
await evaluate('document.querySelector("button[data-view=journey]").click()');
await waitFor('document.querySelectorAll(".campaign-card button:disabled").length === 1');
assert.ok(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-campaign-v1")).shards["liu-bei"] > 0'));
await evaluate('document.querySelector("button[data-view=team]").click()');
await waitFor('document.querySelectorAll(".team-card").length === 12');
assert.equal(await evaluate('document.querySelector("button[data-upgrade=stars][data-hero=liu-bei]").disabled'), false);
await evaluate('document.querySelector("button[data-upgrade=stars][data-hero=liu-bei]").click()');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-campaign-v1")).upgrades["liu-bei"].stars'), 2);
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1")).combat.upgrades["liu-bei"].stars'), 2);
const legacySnapshot = await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-battle-v1"))');
await evaluate('document.querySelector("button[data-view=factions]").click(); document.querySelector("button[data-select=wei]").click(); document.querySelector("button[data-action=confirm-faction]").click()');
await waitFor('document.querySelector(".campaign-page h1")?.textContent.includes("魏国")');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-campaign-v1")).records["shu-yellow"].stars > 0'), true);
await evaluate('document.querySelector("button[data-view=factions]").click(); document.querySelector("button[data-select=shu]").click(); document.querySelector("button[data-action=confirm-faction]").click()');
await waitFor('document.querySelector(".campaign-page h1")?.textContent.includes("蜀汉")');
assert.equal(await evaluate('document.querySelectorAll(".campaign-card button:disabled").length'), 1);
await evaluate('document.querySelector("button[data-view=achievements]").click()');
await waitFor('document.querySelector(".achievement-card.unlocked") !== null');
await evaluate('document.querySelector("button[data-claim=first-battle]").click()');
assert.ok(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-campaign-v1")).claimed.includes("first-battle")'));
await evaluate('document.querySelector("button[data-view=settings]").click()');
await evaluate('document.querySelector("button[data-action=toggle-sound]").click()');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).soundEnabled'), false);
await evaluate('document.querySelector("button[data-action=toggle-music]").click()');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).musicEnabled'), true);
await evaluate('document.querySelector("button[data-action=toggle-music]").click()');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).musicEnabled'), false);
await evaluate('document.querySelector("button[data-action=replay-tutorial]").click()');
await waitFor('document.querySelector("button[data-tutorial-skip]") !== null');
await evaluate('document.querySelector("button[data-tutorial-skip]").click(); document.querySelector("button[data-view=settings]").click()');
await waitFor('document.querySelector(".settings-panel") !== null');
await evaluate('window.confirmCount=0; window.confirm = () => ++window.confirmCount < 2; document.querySelector("button[data-action=reset-progress]").click()');
assert.equal(await evaluate('window.confirmCount'), 2);
assert.ok(await evaluate('localStorage.getItem("sanguo-yitianxia-campaign-v1") !== null'));
await evaluate('localStorage.setItem("sanguo-yitianxia-import-backup-v1", "test-backup")');
await evaluate('window.confirm = () => true; window.confirmCount=0; window.confirm = () => { window.confirmCount++; return true; }; document.querySelector("button[data-action=reset-progress]").click()');
assert.equal(await evaluate('window.confirmCount'), 2);
assert.equal(await evaluate('localStorage.getItem("sanguo-yitianxia-save-v1")'), null);
assert.equal(await evaluate('localStorage.getItem("sanguo-yitianxia-battle-v1")'), null);
assert.equal(await evaluate('localStorage.getItem("sanguo-yitianxia-campaign-v1")'), null);
assert.equal(await evaluate('localStorage.getItem("sanguo-yitianxia-import-backup-v1")'), null);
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
delete legacySnapshot.levelId;
delete legacySnapshot.rewarded;
delete legacySnapshot.combat.enemyIds;
delete legacySnapshot.combat.objective;
delete legacySnapshot.combat.turns;
legacySnapshot.moves = 20;
legacySnapshot.ended = false;
legacySnapshot.combat.outcome = 'ongoing';
legacySnapshot.combat.enemyIndex = 0;
legacySnapshot.combat.enemyHp = 300;
await evaluate('localStorage.setItem("sanguo-yitianxia-save-v1", ' + JSON.stringify(JSON.stringify({ factionId: 'shu', achievements: ['first-allegiance'], soundEnabled: true })) + ')');
await evaluate('localStorage.setItem("sanguo-yitianxia-battle-v1", ' + JSON.stringify(JSON.stringify(legacySnapshot)) + ')');
await call('Page.reload');
await waitFor('document.querySelector(".home-layout") !== null');
await waitFor('document.querySelector("button[data-view=battle]") !== null');
await evaluate('document.querySelector("button[data-view=battle]").click()');
await waitFor('document.querySelector(".battle-heading h1")?.textContent === "虎牢关前"');
assert.equal(await evaluate('document.querySelector("#battle-moves").textContent'), '20');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-campaign-v1")).upgrades["liu-bei"].stars'), 2);
await evaluate('document.querySelector("button[data-view=settings]").click()');
await waitFor('document.querySelector("button[data-save-export]") !== null');
assert.equal(await evaluate('document.querySelector("button[data-save-import]") !== null'), true);
const exported = await evaluate('(async()=>{let blob=null,filename="";const originalUrl=URL.createObjectURL,originalClick=HTMLAnchorElement.prototype.click;URL.createObjectURL=(value)=>{blob=value;return "blob:test-save"};HTMLAnchorElement.prototype.click=function(){filename=this.download};try{document.querySelector("button[data-save-export]").click();return {filename,format:JSON.parse(await blob.text()).format}}finally{URL.createObjectURL=originalUrl;HTMLAnchorElement.prototype.click=originalClick}})()');
assert.deepEqual(exported, { filename: 'sanguo-yitianxia-save.json', format: 'sanguo-yitianxia-save' });
await evaluate('(() => { window.alertMessage=""; window.alert=(message)=>{window.alertMessage=message}; const input=document.querySelector("#save-import-file"); const transfer=new DataTransfer(); transfer.items.add(new File(["{\\"format\\":\\"bad\\"}"],"bad.json",{type:"application/json"})); input.files=transfer.files; input.dispatchEvent(new Event("change",{bubbles:true})); })()');
await waitFor('window.alertMessage.includes("校验未通过")');
assert.equal(await evaluate('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1")).factionId'), 'shu');
await evaluate('(() => { const keys=["sanguo-yitianxia-save-v1","sanguo-yitianxia-battle-v1","sanguo-yitianxia-campaign-v1"]; const saves=Object.fromEntries(keys.map(key=>[key,localStorage.getItem(key)])); const file=JSON.stringify({format:"sanguo-yitianxia-save",version:2,exportedAt:new Date().toISOString(),saves}); window.confirm=()=>true; const input=document.querySelector("#save-import-file"); const transfer=new DataTransfer(); transfer.items.add(new File([file],"valid.json",{type:"application/json"})); input.files=transfer.files; input.dispatchEvent(new Event("change",{bubbles:true})); })()');
await waitFor('Boolean(localStorage.getItem("sanguo-yitianxia-import-backup-v1"))');
await waitFor('document.querySelector(".home-layout") !== null');
await evaluate('localStorage.setItem("sanguo-yitianxia-battle-v1", JSON.stringify({levelId:"shu-yellow",board:[[{kind:"invalid"}]],moves:Infinity}))');
await call('Page.reload');
await waitFor('document.querySelector(".home-layout") !== null');
await evaluate('document.querySelector("button[data-view=battle]").click()');
await waitFor('document.querySelectorAll("#battle-board .battle-tile").length === 49');
if (process.env.RECOVERY_PORT) {
  const oldPort = Number(process.env.RECOVERY_PORT);
  await call('Page.navigate', { url: `http://127.0.0.1:${oldPort}/` });
  await waitFor(`location.port === "${oldPort}" && document.readyState === "complete"`);
  await evaluate('localStorage.setItem("sanguo-yitianxia-save-v1", JSON.stringify({factionId:"wei",achievements:["first-allegiance"],soundEnabled:true})); localStorage.setItem("sanguo-yitianxia-campaign-v1", JSON.stringify({records:{"wei-yellow":{stars:3}}})); localStorage.removeItem("sanguo-yitianxia-battle-v1")');
  await call('Page.navigate', { url: `http://127.0.0.1:${process.env.TEST_PORT ?? '5173'}/` });
  await waitFor('location.port === "5173" && document.querySelector("button[data-view=settings]") !== null');
  await evaluate('document.querySelector("button[data-view=settings]").click()');
  await waitFor('document.querySelector("#save-recovery-panel") !== null');
  await evaluate('document.querySelector("button[data-recovery-scan]").click()');
  await waitFor(`document.querySelector("button[data-recover-port='${oldPort}']") !== null`);
  await call('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
  await waitFor('document.querySelector(".loading-curtain")?.classList.contains("done")');
  await evaluate('document.querySelector("#save-recovery-panel").scrollIntoView()');
  await new Promise((resolve) => setTimeout(resolve, 600));
  assert.ok(await evaluate('document.documentElement.scrollWidth <= innerWidth'));
  writeFileSync('.browser-recovery.png', Buffer.from((await call('Page.captureScreenshot', { format: 'png' })).data, 'base64'));
  await evaluate('window.confirm = () => true');
  await evaluate(`document.querySelector("button[data-recover-port='${oldPort}']").click()`);
  await waitFor('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1"))?.factionId === "wei"');
  assert.ok(await evaluate('localStorage.getItem("sanguo-yitianxia-import-backup-v1")'));
  await waitFor('document.querySelector(".home-layout") !== null');
  await evaluate('document.querySelector("button[data-view=settings]").click()');
  await evaluate('window.confirm = () => true');
  await evaluate('document.querySelector("button[data-recovery-undo]").click()');
  await waitFor('JSON.parse(localStorage.getItem("sanguo-yitianxia-save-v1"))?.factionId === "shu"');
}
assert.deepEqual(errors, []);
assert.deepEqual(networkRequests.filter((url) => /^https?:/.test(url) && !['127.0.0.1', 'localhost'].includes(new URL(url).hostname)), [], 'runtime must not request third-party hosts');
socket.close();
console.log(`Browser smoke passed: six responsive battle sizes, gallery, routes, touch/mouse combat, rewards, star upgrade, faction switching, achievement claim, double-confirm reset, save import validation and backup, corrupt battle recovery, legacy save migration${process.env.RECOVERY_PORT ? ', cross-port recovery and undo' : ''}, console. Startup=${JSON.stringify(startup)}. ArtLoad=${JSON.stringify(artLoad)}.`);
