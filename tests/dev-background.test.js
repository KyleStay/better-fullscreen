import test from "node:test";
import assert from "node:assert/strict";
import {createHash} from "node:crypto";
import vm from "node:vm";
import {readFile} from "node:fs/promises";

const source = (await readFile(new URL("../extension/dev-background.js", import.meta.url), "utf8"))
  .replace('import "./background.js";', "");
const manifest = JSON.parse(await readFile(new URL("../extension/manifest.json", import.meta.url), "utf8"));
const productionKey = await readFile(new URL("./fixtures/production-key.txt", import.meta.url), "utf8");
const background = await readFile(new URL("../extension/background.js", import.meta.url), "utf8");

function extensionId(key) {
  const digest = createHash("sha256").update(Buffer.from(key.trim(), "base64")).digest("hex");
  return digest.slice(0, 32).replace(/./g, digit => String.fromCharCode(97 + Number.parseInt(digit, 16)));
}

function setup() {
  const events = {};
  const scripts = [];
  const event = key => ({addListener: listener => { events[key] = listener; }});
  const chrome = {
    runtime: {onInstalled: event("installed"), onStartup: event("startup"), onMessageExternal: event("external")},
    tabs: {async query() { return [{id: 1}, {id: 2}]; }},
    scripting: {
      async executeScript(script) {
        scripts.push(structuredClone(script));
        if (script.target.tabId === 2 && script.target.allFrames) throw new Error("Inaccessible iframe");
      }
    }
  };
  vm.runInNewContext(source, {chrome, console});
  return {events, scripts};
}

test("Dev responds only to the verified Store identity and only to a presence check", () => {
  const productionId = extensionId(productionKey);
  const devId = extensionId(manifest.key);
  assert.notEqual(devId, productionId);
  assert.ok(background.includes(`const devId = "${devId}";`));
  assert.deepEqual(manifest.externally_connectable, {ids: [productionId]});
  const app = setup();
  const responses = [];
  app.events.external({type: "dev-presence"}, {id: "unrelated-extension"}, value => responses.push(value));
  app.events.external({type: "other"}, {id: productionId}, value => responses.push(value));
  assert.deepEqual(responses, []);
  app.events.external({type: "dev-presence"}, {id: productionId}, value => responses.push(value));
  assert.deepEqual(responses, [true]);
});

test("Dev takes over existing browser tabs on install and startup without changing any extension settings", async () => {
  for (const event of ["installed", "startup"]) {
    const app = setup();
    await app.events[event]();
    assert.deepEqual(app.scripts.filter(script => script.target.tabId === 1).map(script => script.world), ["MAIN", "ISOLATED"]);
    assert.deepEqual(app.scripts.filter(script => script.target.tabId === 2).map(script => Boolean(script.target.allFrames)), [true, false, true, false]);
  }
});
