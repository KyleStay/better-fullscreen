# Better Fullscreen

A desktop Chrome extension that fills the **current browser viewport** with a website's video player. The tab stays in its window without resizing it. Choose **Native fullscreen** when you want the whole display.

## Install

[Install Better Fullscreen from the Chrome Web Store](https://chromewebstore.google.com/detail/better-fullscreen/kafmeofjcelaphbnbcemcilfhkcigbmd). Reload any open video pages after installing.

### Install or update locally

1. Open `chrome://extensions` in Chrome and enable **Developer mode**.
2. Choose **Load unpacked** and select this repository's `extension` folder. Chrome lists it as **Better Fullscreen Dev**. If already installed from that folder, exit any media view and click its **Reload** button instead.
3. Reload open video pages.
4. Use the video's fullscreen button. Press **Esc** or choose **Return to page** to go back.

`npm run package` creates the **Better Fullscreen** release ZIP in `artifacts` after verifying that the local version is higher than the published Chrome Web Store version. Packaging stops if the store version is unavailable or the version files disagree. Extract the ZIP and select the extracted folder to install it locally.

**Better Fullscreen Dev** takes over in the current Chrome profile. The Web Store copy stays enabled in Chrome, and the handoff uses no synced settings. Dev takes over open video tabs it can access. Reload a page if Chrome blocks the handoff. To return to Production, disable or remove the unpacked Dev copy and reload your video tabs.

Dev now has a fixed Chrome extension ID. If Chrome cannot reload an older Dev entry, remove that unpacked entry and load the `extension` folder again. Site overrides from the old Dev ID may need to be set again.

Click the extension's toolbar icon to turn replacement off for the current site. Overrides apply to the displayed hostname (with `www.` treated as the same host); other subdomains have separate settings.

## Media view

- Website media fullscreen fills the current tab without moving it, creating a popup, or resizing its window.
- **Escape** and **Return to page** restore the page layout. Compatible player exit controls also restore it.
- **Native fullscreen** enters Chrome's real fullscreen using the current view. The button changes to **Exit native fullscreen** to return to viewport mode. Chrome handles Escape while native fullscreen is active.
- **Return to page** also leaves native fullscreen if active.
- Media-view controls use corner icons for entering/leaving native fullscreen and **×** for Return to page. Hover for action names; keyboard and screen-reader labels remain available.
- Navigating away ends the view. The original player document stays alive while changing modes.

## Compatibility and current status

Better Fullscreen targets desktop Chrome 119 or newer. See the Chrome Web Store listing for the published version and the QA notes for local verification. **Live YouTube, X/Twitter and Facebook compatibility remains unverified.** [Chrome Web Store](https://chromewebstore.google.com/detail/better-fullscreen/kafmeofjcelaphbnbcemcilfhkcigbmd) · [QA](docs/qa.md)

The extension wraps website JavaScript Fullscreen API calls and recognizes video players. It expands the requested element, mirrors readable fullscreen CSS, and notifies page controls. Embedded players are supported when Chrome grants content-script access to the frames.

Compatibility is best effort. Browser-provided video controls, protected/internal Chrome pages, inaccessible frames, closed shadow-root players, and players requiring genuine fullscreen may use native fullscreen or need the site override. Chrome's fullscreen command and the macOS green window button retain their normal behavior.

Known unsupported requests pass through immediately. If the media view cannot start, the extension attempts native fullscreen; Chrome may require another click on **Use browser fullscreen**. No claim of thirty verified sites is made.

## Local development

No build step or runtime dependencies are required. Chrome loads `extension/manifest.json` directly. Node.js 22 or newer and Python 3 are needed for the local tools. Release packaging also uses curl to check the public Chrome Web Store update feed.

```sh
npm test
npm run test:browser
npm run package
```

`npm test` checks viewport sessions, unchanged tabs/windows, failure recovery, the page hook, Escape, native fullscreen button activation, and trust boundaries using simulated browser APIs and DOM objects. It does not replace a real-browser check.

`npm run test:browser` uses Kyle's Chrome for Testing runner in a disposable profile. Run `npm run test:browser -- --coinstall` to check Dev's takeover, and add `--production-first` to reverse the load order. Use `RELEASE_BUILD=1 npm run test:browser` for the release alone. Override `CHROME_TEST_RUNNER_DIR` to point to the runner's scripts directory on another machine. The fixtures cover video playback, native fullscreen, return controls, cross-origin embeds, and the original window and tab. The runner verifies process shutdown and removes its disposable profile. Use a visible run to validate macOS native fullscreen.

All checks are local. There are no hosted CI workflows.

## Permissions and privacy

HTTP and HTTPS site access installs the fullscreen hook before player scripts, including in permitted frames. `storage` keeps site overrides and temporary session tokens. Display and tab-group permissions are no longer requested. The extension makes no network requests, collects no analytics, and sends no browsing data to a server.

The unpacked Dev build uses `scripting` to take over open pages. Production checks for Dev through a local Chrome message that carries no browsing data. The release ZIP uses only its feature permissions.

Read the [privacy policy](PRIVACY.md) or [open an issue](https://github.com/KyleStay/better-fullscreen/issues) for support.

## Chrome Web Store preparation

`npm run store:prepare` writes the package, listing copy, privacy instructions, icons and promotional images into `artifacts/chrome-web-store/`. It validates the included authentic screenshots against the current extension source and fails if they are missing or stale.

To refresh the captures, run `npm run store:capture && npm run store:prepare` to exercise the real extension and generate three 1280×800 screenshots from original demo content. `store:assets` renders extension icons from `store/assets/icon-gold.png` through its SVG wrapper, and renders the SVG promotional artwork with `rsvg-convert`; the ready PNGs are already included. See [publishing instructions](store/PUBLISHING.md). No hosted CI, Pages build, developer credentials or account registration is needed for preparation.

See the [design](docs/design.md), [glossary](GLOSSARY.md), and [viewport decision](docs/adr/0002-fill-the-current-viewport.md).
