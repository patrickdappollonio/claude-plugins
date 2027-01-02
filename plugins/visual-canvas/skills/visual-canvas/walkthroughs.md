# Author a click-through walkthrough

Prefer **one fixed canvas** for a realistic, pixel-perfect walkthrough. Steps change in place without triggering the viewer’s page transition or changing the page selector. Add motion only where the app would use it. In the workshop example, the studio header stays fixed while the details slide into view.

Keep options and temporary states inside that canvas. For example, a recorder with two capture sources, a microphone toggle, and a camera toggle has eight combinations. Giving each combination its own setup, recording, and review pages puts 24 entries in the page selector. A document alongside them is easy to miss. One canvas keeps the same walkthrough under a single entry.

Choose **separate canvas pages** when each screen needs its own discussion. Give each screen a distinct, searchable title so reviewers can find it in the page selector and tell conversations apart in the thread list. Opening a thread takes them to its screen. The viewer slides the whole page left or right according to the order in `pages`.

## One fixed canvas

Give the canvas one self-contained HTML file. The single page and `"board": false` keep the viewer title and URL steady and hide the page selector. Native HTML buttons control which step is visible.

```json
{
  "title": "Morrow Print Studio",
  "board": false,
  "pages": [
    { "id": "workshops", "title": "Workshops", "type": "canvas", "file": "workshops.html", "width": 960, "height": 640 }
  ]
}
```

Start with a visible choice and a hidden detail step in `workshops.html`.

```html
<section id="choices" aria-labelledby="choices-title">
  <h1 id="choices-title">Choose a workshop</h1>
  <button id="explore-printing" type="button" aria-controls="printing">Explore screen printing</button>
</section>
<section id="printing" aria-labelledby="printing-title" hidden>
  <h1 id="printing-title" tabindex="-1">Screen printing</h1>
  <button id="back-to-choices" type="button" aria-controls="choices">Back to workshops</button>
</section>
<script>
  const choices = document.getElementById('choices');
  const printing = document.getElementById('printing');
  const explore = document.getElementById('explore-printing');
  explore.addEventListener('click', () => {
    choices.hidden = true;
    printing.hidden = false;
    document.getElementById('printing-title').focus({ preventScroll: true });
  });
  document.getElementById('back-to-choices').addEventListener('click', () => {
    printing.hidden = true;
    choices.hidden = false;
    explore.focus({ preventScroll: true });
  });
</script>
```

For a directional slide, place the states side by side in a clipped container and translate the track. Keep the offscreen panel `inert` while it slides so its controls stay out of the keyboard order. Turn off the transition under `@media (prefers-reduced-motion: reduce)`. See the complete implementation with two choices in [`examples/walkthrough-single`](examples/walkthrough-single).

## Separate canvas pages

Use one fixed `canvas` per screen. Reviewers can jump to a screen from the page selector, follow browser history, or open a direct link. Draw the controls in each screen's HTML. In `canvas.json`, add a `hotspots` array to each page that needs click targets.

```json
{
  "title": "Morrow Print Studio",
  "board": false,
  "pages": [
    {
      "id": "workshops", "title": "Workshops", "type": "canvas", "file": "workshops.html", "width": 960, "height": 640,
      "hotspots": [{ "x": 81, "y": 507, "width": 224, "height": 48, "to": "screen-printing", "label": "Explore screen printing" }]
    },
    {
      "id": "screen-printing", "title": "Screen printing", "type": "canvas", "file": "screen-printing.html", "width": 960, "height": 640,
      "hotspots": [{ "x": 56, "y": 112, "width": 176, "height": 44, "to": "workshops", "label": "Back to workshops" }]
    }
  ]
}
```

Measure each rectangle in CSS pixels from the top left at the original canvas dimensions. Use finite values, nonnegative `x` and `y`, and positive `width` and `height`. Keep the whole rectangle inside the canvas. Set `to` to a different canvas page ID in the same workspace and give `label` a nonblank action name for screen readers. Use a styled `span` or another presentational element in the HTML for each visible hotspot control so the viewer is the only keyboard target for it.

Put the starting screen first in `pages` and set `"board": false` to open there. With the board enabled, open a screen from its preview before following hotspots. The viewer supplies keyboard controls and browser history. Reduced motion makes screen changes immediate. See both workshops and their return paths in [`examples/walkthrough`](examples/walkthrough).

## Try the controls and leave feedback

Copy either example into a writable workspace. Run `node <skill-dir>/canvas.mjs --lint DIR` and `node <skill-dir>/canvas.mjs --serve DIR`, then open the printed URL. Choose either workshop and select **Back to workshops** to try the other one.

Offer the reviewer a click-through. For native HTML controls, select **Interact** when the fixed canvas is in Pan mode. Touch-first devices start in Pan. Mouse-first devices with touch open ready for clicks. Choose **Pan** to return to panning and pinching on touch.

Use **Comment** to pin feedback on the current screen. In the single-canvas example, pin the shared **Morrow Print Studio** header while **Bookbinding** is open and submit a comment. Return to the list and run `node <skill-dir>/canvas.mjs --comments DIR`. The report includes **Bookbinding** and **Back to workshops** from the moment you placed the pin. Visual Canvas collects visible labels automatically, even for a point without a matching element. You don't need to track steps in the HTML. A reload can reset the live walkthrough, so use the saved text to identify the original screen.

When you finish exploring the copied example, run `node <skill-dir>/canvas.mjs --stop DIR`.
