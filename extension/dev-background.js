import "./background.js";

const productionId = "kafmeofjcelaphbnbcemcilfhkcigbmd";

async function injectIntoTab(tabId, world, file) {
  const script = {target: {tabId, allFrames: true}, world, files: [file], injectImmediately: true};
  try {
    await chrome.scripting.executeScript(script);
  } catch {
    // An inaccessible iframe can prevent injection into the entire tab.
    await chrome.scripting.executeScript({...script, target: {tabId}});
  }
}

async function takeOver() {
  const tabs = await chrome.tabs.query({url: ["http://*/*", "https://*/*"]});
  await Promise.allSettled(tabs.map(async ({id}) => {
    await injectIntoTab(id, "MAIN", "page.js");
    await injectIntoTab(id, "ISOLATED", "bridge.js");
  }));
}

chrome.runtime.onInstalled.addListener(() => takeOver().catch(console.warn));
chrome.runtime.onStartup.addListener(() => takeOver().catch(console.warn));

chrome.runtime.onMessageExternal.addListener((message, sender, reply) => {
  if (sender.id === productionId && message?.type === "dev-presence") reply(true);
});
