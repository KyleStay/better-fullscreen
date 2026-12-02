import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {readFile} from "node:fs/promises";
import {siteKey} from "../extension/policy.js";

const code=(await readFile(new URL("../extension/background.js",import.meta.url),"utf8")).replace(/^import[^\n]+\n/,"");
const clone=value=>structuredClone(value);
function setup({superseded=false,build="dev"}={}) {
  const tabs=new Map([[2,{id:2,windowId:1,index:0,active:true,pinned:true,groupId:3,url:"https://www.youtube.com/watch?v=test"}]]);
  const storage={local:{},session:{}},messages=[],events={};
  let devActive=false;
  const event=name=>({addListener:fn=>events[name]=fn});
  const area=name=>({
    async get(key){return clone(key in storage[name]?{[key]:storage[name][key]}:{});},
    async set(value){Object.assign(storage[name],clone(value));},
    async remove(key){delete storage[name][key];}
  });
  // Window, tab-move and tab-create APIs are deliberately absent: viewport mode must never call them.
  const chrome={
    runtime:{getURL:p=>`chrome-extension://test/${p}`,onMessage:event("message"),async sendMessage(id,message){
      assert.equal(id,"jhegdjimnbmljbdegififnjkdmdioilp");
      assert.equal(message.type,"dev-presence");
      if (!devActive) throw Error("Could not establish connection");
      return true;
    }},
    storage:{local:area("local"),session:area("session")},
    tabs:{async get(id){if(!tabs.has(id))throw Error("No tab");return clone(tabs.get(id));},async sendMessage(id,message){messages.push({id,...clone(message)});if(message.type==="superseded")return superseded;},onRemoved:event("removed"),onUpdated:event("updated")}
  };
  function restart(){const context=vm.createContext({chrome,siteKey,crypto,console,Map,Set});vm.runInContext(code.replace('const BUILD = "dev";',`const BUILD = "${build}";`),context);return vm.runInContext("handle",context);}
  const sender={tab:clone(tabs.get(2)),frameId:0,documentId:"doc-1",url:tabs.get(2).url};
  return {tabs,storage,messages,events,handle:restart(),sender,restart,setDevActive:active=>{devActive=active;}};
}

test("viewport session leaves the original tab, window, pin and group intact without creating tabs",async()=>{
  const app=setup(),before=clone(app.tabs.get(2));
  const entered=await app.handle({type:"enter"},app.sender);
  assert.equal(typeof entered.token,"string");assert.equal(app.messages.at(-1).session.token,entered.token);
  await app.handle({type:"exit"},app.sender);
  assert.deepEqual(app.tabs.get(2),before);assert.equal(app.tabs.size,1);
  assert.equal(app.storage.session["media:2"],undefined);assert.equal(app.messages.at(-1).session,null);
});
test("the session uses the video frame's platform for fade timing",async()=>{
  const app=setup();
  for (const [url,playerSite] of [
    [app.sender.url,"youtube"],
    ["https://www.youtube-nocookie.com/embed/test","youtube"],
    ["https://player.vimeo.com/video/123","vimeo"],
    ["https://vimeo.com.example.com/video/123",null],
    ["https://x.com/video/123",null],
    ["https://facebook.com/video/123",null]
  ]) {
    const sender={...app.sender,url,frameId:1};
    await app.handle({type:"enter",playerSite:"youtube"},sender);
    assert.equal(app.messages.at(-1).session.playerSite,playerSite);
    await app.handle({type:"exit"},sender);
  }
});
test("concurrent enter and Escape requests share a single session and exit cleanly",async()=>{
  const app=setup();const entered=await Promise.all([app.handle({type:"enter"},app.sender),app.handle({type:"enter"},app.sender)]);
  assert.equal(entered[0].token,entered[1].token);
  await Promise.all([app.handle({type:"exit"},app.sender),app.handle({type:"exit"},app.sender)]);
  assert.equal(app.storage.session["media:2"],undefined);
});
test("the active fullscreen session belongs to its initiating document",async()=>{
  const app=setup();
  const entered=await app.handle({type:"enter"},app.sender);
  assert.deepEqual(Object.keys(entered),["token"]);
  assert.equal(typeof app.storage.session["media:2"].frameProof,"string");
  const otherDocument={...app.sender,frameId:1,documentId:"doc-2"};
  await assert.rejects(app.handle({type:"enter"},otherDocument),/different player/);
  assert.equal((await app.handle({type:"enter"},app.sender)).token,entered.token);
});
test("page messages cannot modify preferences or act on another tab",async()=>{
  const app=setup();app.storage.local.disabledSites=["youtube.com"];
  await assert.rejects(app.handle({type:"enter",tabId:123},app.sender),/disabled/);
  await assert.rejects(app.handle({type:"set-enabled",enabled:true,tabId:2},app.sender),/Unknown page request/);
  assert.deepEqual(app.storage.local.disabledSites,["youtube.com"]);
  app.storage.local.disabledSites=[];await app.handle({type:"enter",tabId:123},app.sender);
  assert.ok(app.storage.session["media:2"]);assert.equal(app.storage.session["media:123"],undefined);
});
test("per-site off switch persists override and ends viewport session",async()=>{
  const app=setup();await app.handle({type:"enter"},app.sender);
  await app.handle({type:"set-enabled",tabId:2,enabled:false},{url:"chrome-extension://test/popup.html"});
  assert.deepEqual(app.storage.local.disabledSites,["youtube.com"]);assert.equal(app.storage.session["media:2"],undefined);
});
test("session and return survive service worker restart",async()=>{
  const app=setup();const entered=await app.handle({type:"enter"},app.sender);const restarted=app.restart();
  const config=await restarted({type:"config"},app.sender);assert.equal(config.session.token,entered.token);
  await restarted({type:"exit"},app.sender);assert.equal(app.storage.session["media:2"],undefined);
});
test("navigation and closing the tab clear viewport sessions",async()=>{
  const app=setup();await app.handle({type:"enter"},app.sender);app.events.updated(2,{status:"loading"});
  await new Promise(resolve=>setImmediate(resolve));assert.equal(app.storage.session["media:2"],undefined);
  await app.handle({type:"enter"},app.sender);app.events.removed(2);
  await new Promise(resolve=>setImmediate(resolve));assert.equal(app.storage.session["media:2"],undefined);
});
test("replacement is platform independent and still requires an active HTTP(S) tab",async()=>{
  const app=setup();app.tabs.get(2).active=false;await assert.rejects(app.handle({type:"enter"},app.sender),/disabled/);
  app.tabs.get(2).active=true;
  assert.equal((await app.handle({type:"config"},app.sender)).enabled,true);
  await app.handle({type:"enter"},app.sender);
  app.tabs.get(2).url="chrome://extensions";
  assert.equal((await app.handle({type:"config"},app.sender)).enabled,false);
});
test("popup reports when the dev page hook supersedes the release without changing site preferences",async()=>{
  const app=setup({superseded:true});
  const status=await app.handle({type:"status",tabId:2},{url:"chrome-extension://test/popup.html"});
  assert.equal(status.superseded,true);
  assert.equal(status.enabled,true);
  assert.deepEqual(app.storage.local,{});
});

test("Production yields in this profile while Dev responds and resumes when Dev goes away",async()=>{
  const app=setup({build:"release"});
  const popup={url:"chrome-extension://test/popup.html"};
  app.setDevActive(true);
  assert.equal((await app.handle({type:"config"},app.sender)).enabled,false);
  assert.equal((await app.handle({type:"status",tabId:2},popup)).superseded,true);
  await assert.rejects(app.handle({type:"enter"},app.sender),/Dev is active/);
  await assert.rejects(app.handle({type:"exit",tabId:2},popup),/Dev is active/);
  await assert.rejects(app.handle({type:"set-enabled",tabId:2,enabled:false},popup),/Dev is active/);
  assert.deepEqual(app.storage.local,{});
  assert.deepEqual(app.storage.session,{});
  app.setDevActive(false);
  assert.equal((await app.handle({type:"status",tabId:2},popup)).superseded,false);
  assert.equal((await app.handle({type:"config"},app.sender)).enabled,true);
  assert.ok((await app.handle({type:"enter"},app.sender)).token);
});
