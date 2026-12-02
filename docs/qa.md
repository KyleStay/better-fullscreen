# Verification

## Current candidate 0.3.4

All 42 local tests pass. They cover platform-independent site settings, dev priority in both script load orders, release fallback, unchanged tab/window identity, session recovery, reversible player styles, native controls, the controls' idle timeout, activity relayed from embedded players, and rejection of stale captures. These tests simulate browser APIs and DOM objects.

The fullscreen control changes still need a live Chrome check. The sandbox denied the fixture's loopback port, and automatic review declined the retry.

## Chrome evidence for 0.3.1 on 2026-11-20

The release ZIP passed all 11 fixture checks in visible Chrome for Testing **153.0.8010.12** on **macOS 26.7.1**. The [capture receipt](../store/screenshots/capture.json) records hashes of the packaged files and screenshots. A second run passed 12 checks with the dev and release copies loaded side by side. The dev copy opened one session and one toolbar, the release reported that it yielded, and the embedded player still worked. Both runs confirmed zero leftover browser processes and profiles. Windows, Linux, and ChromeOS had no runtime test in this workspace.

| Area | Observed result |
| --- | --- |
| Stable viewport | Same viewport dimensions, browser-window bounds, tab/window identity and tab count; player fills viewport without popup |
| Playback | Demo video remains playing and its time advances across viewport entry |
| Native control | A real input click enters native fullscreen; the toggle returns to viewport mode |
| Escape | Restores page layout after the player receives keyboard focus |
| Player exit | Player exit-fullscreen control restores the page |
| Return control | Returns to the page from both viewport and native fullscreen |
| Style restoration | Real CSSOM preserves partial longhands, priorities, variables and logical/physical declaration order; unrelated color updates survive |
| Navigation | Clears the viewport session |
| Site override | Disabled site passes media requests through to native fullscreen |
| Non-media | Slide fullscreen keeps native behavior |
| Cross-origin embed | Child video fills the parent viewport; focused-child Escape restores the page |

Captured and visually inspected three genuine **1280×800** PNGs:

- [Viewport media view](../store/screenshots/01-viewport.png)
- [Native fullscreen](../store/screenshots/02-native-fullscreen.png)
- [Returned page](../store/screenshots/03-return-to-page.png)

The fixture waits for both session clearance and visible restoration because layout rollback follows the background broadcast. The toolbar test waits for macOS fullscreen animation to settle before clicking, and the embed test scrolls the iframe and button into view before sending input. Window identity, bounds and state must match across entry. Real input can change browser focus.

The workspace sandbox initially denied localhost with `EPERM`. The exact repository entry point subsequently ran through automatic approval review under Kyle's updated workspace instructions. Both runs cleaned up their owned processes and profiles. No personal Chrome profile, CUA or GUI alternative was used.

`npm run store:prepare` passed and checked the release ZIP against the refreshed screenshot receipt. Regenerate the captures with `npm run store:capture` whenever packaged extension files change.

## Checks still required before store submission

| Area | Remaining observation |
| --- | --- |
| macOS native Escape | Exercise Escape while native fullscreen is active; fixture verifies native toggle and Return to page, not this OS-managed behavior |
| Real media playback | Audio, seeking, captions, quality and protected-media behavior on actual sites; demo evidence covers playing canvas video only |
| YouTube | Public video, captions, settings, exit and next-video navigation |
| X/Twitter | Public/signed-in video where accessible, captions and feed navigation |
| Facebook | Public/signed-in video where accessible, captions and feed navigation |
| Embeds | Broader nested/third-party frame coverage beyond the cross-origin fixture |
| Public URLs | Homepage, support and privacy URLs work while signed out |

Authentication, DRM, availability and bot checks are gates to report, not work around. Record URLs, date, access state and actual results; a fixture pass does not establish third-party compatibility.
