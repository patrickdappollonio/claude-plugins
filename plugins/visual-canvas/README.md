# visual-canvas

Review local HTML documents, fixed canvases, side-by-side design comparisons, and click-through walkthroughs in a browser. The agent creates a workspace, starts a local server, and reads and replies to pinned feedback on pages or the board. Changes reload in the viewer.

Ask for a visual plan before implementation or a visual recap of a change. **Visual Canvas takes precedence when both plugins are installed**, even for requests that name `visual-plan` or `visual-recap`. Either plugin works on its own.

[![Watch the Visual Canvas demo. A comment pin marks a spot on a lake.](../../assets/visual-canvas-demo.jpg)](../../assets/visual-canvas-demo.mp4)

[Watch the 22-second demo](../../assets/visual-canvas-demo.mp4) to see how your agent gets feedback in context. Comment on a heading, a button, or an exact spot in an image. During a live review, your agent can read the comment and its location without another chat prompt.

## Install

```text
# Claude Code
/plugin marketplace add patrickdappollonio/claude-plugins
/plugin install visual-canvas@patrickdappollonio

# Codex CLI
codex plugin marketplace add patrickdappollonio/claude-plugins
codex plugin add visual-canvas@patrickdappollonio

# Standalone skill
npx skills add patrickdappollonio/claude-plugins --skill visual-canvas
```

The skill includes its runtime and requires Node.js 22 or newer, with no dependency installation. Ask your agent to show a visual comparison or review a design. Copy the bundled `examples/demo` into a writable workspace to explore it.

## Build a click-through walkthrough

For the most realistic walkthrough, start with **one canvas**. The viewer adds no animation between steps. In the workshop example, the header stays put while the HTML animates just the workshop details. The whole walkthrough takes one entry in the page selector, keeping other documents easy to find.

Choose **separate canvases** for screen-by-screen review. The viewer slides the whole page, header included, and each discussion links back to its screen. Each canvas adds a menu entry, so keep small variations like an open dropdown on the same canvas.

### Separate canvas pages

Use a fixed `canvas` for each screen. Draw the visible controls in HTML and give each page a `hotspots` array in `canvas.json` for its navigation. The viewer uses these entries to make controls clickable and keyboard accessible.

```json
"hotspots": [
  { "x": 81, "y": 507, "width": 224, "height": 48, "to": "screen-printing", "label": "Explore screen printing" }
]
```

Measure the rectangle in CSS pixels from the top left of the original canvas. All four numbers must be finite. The origin must be nonnegative, the width and height must be positive, and the rectangle must fit inside the canvas. Set `to` to a different canvas page ID in the same workspace. Use a nonblank `label` that names the action for screen readers.

Put the first screen at the start of `pages` and set `"board": false` to open it directly. With the board enabled, open a preview to try its controls. Select a control or focus it with Tab and press Enter. Following a hotspot updates the page selector and browser history. Reduced motion makes navigation immediate. Use **Comment** to pin feedback on a screen or preview.

### One fixed canvas

Put native controls, styles, and step state inside one self-contained HTML file. Switching steps inside the canvas keeps the viewer title and URL steady. With one page and the board disabled, the viewer hides the page selector. Visual Canvas captures the visible context of a pin automatically, without step IDs or tracking code.

Offer the reviewer a click-through and tell them to choose **Interact** if the canvas is in Pan mode. Touch-first devices start in Pan. Mouse-first devices with touch open ready for clicks. On either type of touch device, select **Pan** to return to panning and pinching.

### Run either example

Copy either the [separate-page example](skills/visual-canvas/examples/walkthrough) or the [single-canvas example](skills/visual-canvas/examples/walkthrough-single) from the skill directory into a writable workspace. In the directory containing `canvas.mjs`, run these commands with the path to your copy.

```sh
node canvas.mjs --lint "/path/to/workshop-review"
node canvas.mjs --serve "/path/to/workshop-review"
```

Open the printed URL to choose a workshop, then select **Back to workshops** and try the other choice. When you finish, run `node canvas.mjs --stop "/path/to/workshop-review"`. For both authoring recipes, see the [walkthrough guide](skills/visual-canvas/walkthroughs.md).

## Add a local image

A workspace can open directly on one page or show a board of direct children. Each child is a document or a fixed canvas. Keep all pages in the top-level `pages` list. An iframe inside a page stays part of its HTML.

For example, add `<img id="lake" alt="Pines beside the lake">` to a page with ID `overview`. From the skill directory, run the following command with your workspace and image paths.

```sh
node canvas.mjs --embed-image ./review overview lake ./photos/lake.jpg
```

Use a unique image ID in a standalone `<img>` in the page source. The command accepts PNG, JPEG, GIF, WebP, AVIF, SVG, BMP, and ICO. It skips dynamic markup and rejects `<picture>` and `srcset` targets.

The command embeds the complete image file in the page as a base64 data URL. You can replace it later with the same command. Anyone who can open the page can access the image and its metadata.

## Link to a section or a spot

Ask your agent to link directly to a heading, design element, or spot on a large canvas. The viewer briefly highlights the destination without creating a comment. A fixed canvas centers the target at 100% zoom or zooms out enough to fit a large item. A document scrolls to the target.

With the viewer running, these commands print links for a workspace containing the bundled demo.

```sh
node canvas.mjs --link ./review lake-walk --element follow-the-water
node canvas.mjs --link ./review studio-settings --point 0.75 0.25
```

The first link follows the unique HTML ID `follow-the-water` in the page itself, even if the heading moves. Use the ID without a leading `#`. If the ID is missing or duplicated, the page opens without a highlight. The second link marks a spot 75% across and 25% down the full canvas. Both coordinates range from 0 to 1. On a document they refer to the full scrollable page, so use IDs for content that can reflow. The recipient needs access to the running viewer and can open the whole workspace.

## Review a page

![Visual Canvas showing three pins, the Threads sidebar, and an agent replying to a request for sunlight on the lake](../../assets/visual-canvas-viewer.png)

Select the **Visual Canvas** logo to return to the top of the workspace. To switch pages, select the current page title and start typing. The list filters documents and canvases by title as you type. Select a result or press Enter to open the first match. Press Escape to close the list.

When you open a page, its contents zoom in from the board preview. They shrink back into the same preview when you return. Pages slide left or right in board order when you switch between them. Selecting a thread on another page uses the same transitions. If its preview is offscreen, the page opens from the center. Navigation is immediate when reduced motion is on or the browser lacks view transition support.

On desktop, **Threads** opens alongside the artifact, even before anyone leaves a comment. The list covers the board and its pages. Select a thread to open its page, jump to its pin, and start reading the latest message. Collapse the sidebar for a full-width view. On a phone, tap **Threads** to open the list. Drag the top of the drawer down or tap the page above it to close it.

A dot by the page selector means another page has unseen changes. Open the selector to find new pages, updated content, or changes to conversations. Visiting a page clears its dot. The open thread count stays visible until those threads are resolved.

While the agent works on the shared canvas, three dots appear at the bottom center. The indicator can describe a task or show how many items the agent is handling. Click to minimize it, then click the dots in the lower right to reopen it. While the agent works and the indicator is open, a soft halo pulsates around it; the halo stays steady when your system asks for reduced motion. On phones, the dots sit beside the board and document zoom controls when space allows. A green check marks completion for six seconds of viewing time. Switching tabs or focusing another window pauses the countdown.

The skill signals activity with `node <skill-dir>/canvas.mjs --activity DIR working`, optionally adding `--label "Adjusting the page headings"` or `--count 7`. It sends `done` on success or `idle` to clear the indicator. Activity is shared across the workspace. The comment listener and thread statuses do not trigger it. An interrupted task clears after 15 minutes without a refresh.

For a clean screenshot, use the eye icon beside **Threads** to hide pins and floating comments. You can then collapse the sidebar or browse other pages with the markers hidden. Use the eye again, select a thread, or start a comment to bring them back. Reloading the viewer also restores the markers.

Choose **Comment**, then click or tap anywhere. A hint follows your pointer, and a purple outline shows which element will receive the pin. On a phone, a brief message explains where to tap. The highlighted crosshair stays active after the message disappears. Scroll a document with the wheel or swipe while choosing a spot. To exit placement, tap the crosshair, choose **Cancel** on desktop, or press Escape. Press Enter to send or Shift+Enter for a new line. Ctrl+Enter and Cmd+Enter also send.

To place a pin with the keyboard, Tab to **Comment** and press Enter or Space. The crosshair starts in the center of the visible canvas. Its coordinates are displayed in screen CSS pixels within the canvas. A pin on an image records the corresponding pixel in the source image, including when the image is mirrored.

| Key | Action |
| --- | --- |
| Arrow | Move 8 pixels |
| Shift + Arrow | Move 48 pixels |
| Ctrl + Arrow | Move 1 pixel |
| Page Up or Page Down | Scroll vertically |
| Shift + Page Up or Page Down | Scroll horizontally |
| Enter | Place the pin and start typing |
| Enter (while typing) | Send the comment |
| Shift + Enter (while typing) | Insert a new line |
| Ctrl + Enter or Cmd + Enter (while typing) | Send the comment |
| Escape | Cancel placement |

On the board, you can pin a comment to a card’s title, its description, or a spot in the preview. The agent sees which part you selected. Pins on previews record the exact position within the preview. A document preview keeps the layout width of its first preview pin, even after resolution, so the pin stays in place across screen sizes. Open the page first to target an HTML element or a specific image pixel.

Use **−** and **+** to zoom, or select the percentage and type a value like `125` or `125%`. Press Enter or click away to apply it. Press Escape to cancel. Zoom uses the center of the visible content area. The top bar, Threads sidebar, and pins keep their size. Choose **Reset** to return a board or document to 100%, or **Fit** to fit a fixed canvas in the available space. Documents reflow at the new zoom level. On phones, tap the arrow to move board or document zoom controls between the top and bottom of the screen.

Hold Space and drag with the left mouse button, or hold the middle mouse button and drag. In a document, drag up or down to scroll. Drag sideways whenever the content extends beyond the visible width, even at 100% zoom. If both directions overflow, drag diagonally. Documents stop at their edges. On a board or fixed canvas, pan freely in any direction.

Use **Reset** on the board or **Fit** on a fixed canvas to get back to the starting view. On a touchscreen, swipe to scroll the board. On a fixed canvas in Pan mode, pan and pinch to explore, then choose **Interact** to operate the embedded app. Select **Pan** when you want to pan and pinch again.

Open a pin to read the conversation and reply. The info icon opens **Thread details**, where you can check the status and see what the comment refers to, including the HTML selector or the marked image pixel. Select the checkmark to resolve the thread. If someone replies while you’re resolving it, the thread stays open so you can review the new message.

The reply field receives focus after you send a comment or reply, so you can keep typing. New comments, replies, and edits format code as soon as you type matching backticks. Fenced code blocks and flat numbered or bulleted lists format in the same field. Press Shift+Enter on a list item to add the next bullet or number. Press it on an empty item to continue on a plain line. HTML appears as text, and the saved comment keeps its Markdown.

When the agent asks a question in a thread, select a numbered choice or reply in your own words. A reply with just the number or exact choice label works when it clearly matches one option in the thread’s only open question. The agent can also record a choice from a clear written reply. Your original reply stays in the conversation.

When you place a pin, Visual Canvas saves a short text snapshot of visible headings and control labels when available. The agent sees it in the ordinary comment report alongside the target and coordinates. For example, a pin on the shared studio header can identify **Bookbinding** even after you return to the workshop list. The snapshot stays with the thread. Opening the thread does not replay your clicks.

For new pins on embedded images, the agent gets the original pixel coordinates and a marked close-up. Larger images also include a marked overview when available. These snapshots stay with the thread if the image changes. The comment report flags a changed page revision, including edits to a page shown in a board preview. A file timestamp change alone can trigger that reminder.

If wording changes on a pinned element with a unique ID, the pin follows the element and shows a warning. The original quote stays in the thread. If a row moves and the pin may point to a different item, select the notice above the conversation to compare the original label with the current one in **Thread details**. For account or tab controls, include the selection in a visible heading so the label captures it. When the target is missing or ambiguous, use **Threads** to find the conversation.

For embedded HTML, the agent receives the path through the frames to the selected element. Use `iframe srcdoc` or import a folder containing the parent and its local HTML frames together. The importer embeds snapshots of eligible relative HTML files, up to eight levels and 16 MiB of added markup per import. It never fetches remote pages. A frame that cannot report its contents may yield only a position. This can happen if scripts are disabled and the browser lacks iframe CSP support. For dynamic frames, assign HTML through the `iframe.srcdoc` property. Frames created through HTML strings or `setAttribute` may only report a position.

Consecutive messages from the same author share one heading when each arrives within 10 minutes of the previous message. A different author, a status change, or a longer pause starts a new group. Each message keeps its own menu.

Use the three-dot menu beside a message to **Edit comment** or **Delete comment**. You can edit your feedback in place until the agent acknowledges it. After acknowledgment, saving a change keeps the original and adds a new reply labeled **Edited**. To remove the entire conversation and its pin, choose **Delete thread** in the thread header and confirm. A single comment shares the header menu. Deleting that last comment also asks for confirmation. Choose **Undo** within 10 seconds to restore a deletion.

When writing a new comment, close it with the × button or Escape to save the pin and text in this tab. Each page and the board can hold one unsent comment. Choose **Draft** on that page to resume it. **Discard** removes it and frees the page for a different pin. The browser may warn before leaving with unsent comments. Reloading or closing the tab clears them.

Click or tap outside an open conversation to close it. Reopen the same thread to continue your unsent reply. Draft replies stay in memory while the viewer stays open in that tab. Reloading or closing the tab clears them.

To share a conversation, choose **Copy link** in **Thread details** or copy the address bar while the conversation is open. A link such as `/?thread=1` opens the page and jumps to the thread, even after resolution. The recipient needs access to the running viewer. The link gives access to the whole workspace.

New threads start as **Submitted**. Purple **Acknowledged** means the agent has read the feedback and plans to start soon. Amber **In progress** means the agent is working on it. Blue **Responded** means the agent's reply or question needs your attention. Teal **Ready for review** means the work is ready for you to verify. Both handoff statuses stay in **Open** and appear in the conversation history. A reviewer reply or choice returns an acknowledged thread or either handoff status to **Submitted**. Editing acknowledged feedback also returns the thread to **Submitted** even after its status changes and notifies the agent of new feedback.

Use the checkmark to mark a thread **Resolved** once you have reviewed the result. The conversation closes and its pin disappears, leaving you at your place in **Open**. Select the thread in **Resolved** or follow its link to see the conversation and pin again. To reopen a resolved thread, choose **Reopen** or send a reply. A reply from either participant on a resolved thread returns the conversation to **Open** as **Submitted** and keeps its history.

Agents set the handoff statuses with `node <skill-dir>/canvas.mjs --status DIR ID responded --revision N` or `node <skill-dir>/canvas.mjs --status DIR ID ready-for-review --revision N`. Use the revision returned by the reply or question command, or read it with `--comments`.

## Download a page

Choose the download arrow beside a board card’s title or in the toolbar of an open document or canvas. The browser names the file after the page title, with filesystem-reserved characters removed and ampersands spelled out as “and.” For example, **Methodology & Noise Check** downloads as `Methodology and Noise Check.html`. The file contains the latest page source, including embedded images, styles, scripts, and inline frames. The download excludes the review toolbar, pins, thread history, and other pages. For migrated Visual Docs pages, the download also removes question answers, including any stored for questions that have since been deleted.

The file starts in its original state when opened. Temporary changes inside an interactive app are not saved. External dependencies are not bundled. Only open downloads from authors you trust, because scripts run outside the viewer’s sandbox.

## Get replies without a chat prompt

Leave feedback in the viewer while the agent works. When the main conversation receives background notices, the agent reads new comments at the next safe point and incorporates feedback that affects the current edit. It acknowledges submitted requests it plans to handle and keeps separate requests queued in their threads.

In Claude Code, the agent uses `Monitor` when available to run `node <skill-dir>/canvas.mjs --watch-comments DIR 2>&1`. The monitor sends changed thread IDs during edits. The agent renews it when it expires and reads all threads after restarting to catch feedback from the gap. See the [Claude Code Monitor documentation](https://code.claude.com/docs/en/tools-reference#monitor-tool).

A session that delivers notices only when a background task exits can run finite waits with `--wait-comments DIR CURSOR`. The agent starts the next wait as each one returns and reads the result while working. The agent recommends a daemon listener only when the session receives its notices while it runs. The detached viewer server runs separately.

For a single batch, `--watch-comments DIR --once` exits with the changed thread IDs. Run it as a normal task (`IsDaemon: false` in Antigravity). Use cursor-based waits for repeated batches so comments sent between waits are included.

In sessions that cannot receive background notices during work, the agent shares the URL in a visible progress message, waits for feedback while idle, and catches up after edits. It reads the initial threads and cursor with `node <skill-dir>/canvas.mjs --wait-comments DIR`, then waits with `--wait-comments DIR CURSOR` using the last cursor. The command returns the latest threads on reviewer changes or the same cursor after 30 quiet seconds by default. Agent replies and status changes leave the cursor unchanged. Foreground delivery requires an open chat turn with command access.

If you request Codex queue notifications, `--watch-comments DIR --codex` uses `CODEX_THREAD_ID` and a `codex` CLI that supports `queue --resume`. An idle session wakes only when the daemon can resume it. The queue command can succeed while the notice still waits for the next turn. If live delivery is unavailable, the agent tells you and reads all threads on demand or on the next turn.

To end the review, tell the agent to stop listening or interrupt a foreground wait. The agent stops any background monitor separately from the viewer. `node <skill-dir>/canvas.mjs --stop DIR` closes the viewer. The conversation history stays in the workspace and can be read again with `--comments DIR --all`.

## Network access and storage

The server binds to loopback by default and has no authentication. Anyone who can open the viewer can edit or delete comments, including agent replies. An explicit `--host=IP`, `--host=INTERFACE`, or `--host=tailscale` option makes it reachable on an additional address and should only be used on a trusted network. Workspace threads and server state live in `.visual-canvas/` inside the workspace. Feedback can be read after the server stops. The skill documents the commands, content trust limits, and import limitations.

Pages in the viewer cannot make network requests. Blocking WebRTC, which a content security policy does not cover, relies on the `Connection-Allowlist` header in Chrome 152 or later. In a browser without that header, a hostile page could use WebRTC to send out its own content. Pages opened from a download have neither the viewer's sandbox nor this header.

For a throwaway review, `node <skill-dir>/canvas.mjs --docdir` creates a workspace in the system temp directory. When the agent has no scratch directory of its own, it adds `--local`, which creates the workspace under `.agent-scratch/visual-canvas/` at the root of your work tree (the current directory outside a repository) and hides it from git. The command refuses an `.agent-scratch` that is a symbolic link or holds files git tracks.

## Refresh the README screenshot

When the viewer or the lake demo changes appearance, regenerate `assets/visual-canvas-viewer.png` for both READMEs. Set `VISUAL_CANVAS_PLAYWRIGHT` to the absolute path of `playwright-core/index.mjs` and `VISUAL_CANVAS_CHROMIUM` to the Chromium executable, as in the [browser test workflow](../../.github/workflows/visual-canvas.yml). From the repository root, run `node scripts/screenshot-visual-canvas.mjs`. The script opens a temporary copy of the demo on loopback and adds fictional comments. Check that all three pins, the conversation, and the sidebar are visible.
