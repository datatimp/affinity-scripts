# Affinity Scripts

Scripts for [Affinity](https://www.affinity.studio/) 3.3 or later that add tools Affinity doesn't
have built in. Each one opens a small dialog with a live preview, makes clean vector shapes
(never pixels), and finishes in one undo step.

Affinity's scripting is in beta, so a future Affinity update may need a script updated too.

## Scripts

| Script | What it does | Version |
|---|---|---|
| [Block Shadow](#block-shadow) | A solid, flat block shadow (a "long shadow") for each selected object | 1.6.1 |
| [Make Pill](#make-pill) | A rounded pill with set padding around its text, wraps selected text, or refits selected pills | 1.1 |
| [Rosette Halftone](#rosette-halftone) | Turns an object into a black halftone of true vector dots | 1.4.0 |
| [Sticker Outline](#sticker-outline) | One solid, round-cornered sticker or die-cut shape around your artwork | 1.2.1 |

## Install

Each script comes two ways, and either one works:

- **`afscript/`** holds each script exported from Affinity, ready to import.
- **`src/`** holds the same script as plain JavaScript, to paste into Affinity's Script Editor.

None of these scripts reads your files, uses the network or uses Canva AI, so they need none of
those permissions.

The steps below follow Affinity's own help pages, [Running scripts](https://www.affinity.studio/help/running-scripts/)
and [Trusting scripts](https://www.affinity.studio/help/trusting-scripts/). Affinity's scripting is
in beta, so if a menu or button below doesn't match your copy of Affinity, those pages have the
current steps.

### Turn on scripting (once)

Scripting is off in Affinity until you turn it on.

1. Select **Affinity ▸ Settings** (Mac) or **Edit ▸ Settings** (Windows).
2. Select **Scripting**, then select **Enable Affinity Scripting**.

The scripting panels are on the **Window** menu under **Scripting**: you'll use the **Scripts
Library** panel and, for the paste method, the **Script Editor** panel.

### Method 1: import the .afscript file

1. Download the script's `.afscript` file from [`afscript/`](afscript/).
2. On the **Scripts Library** panel, open the options menu of the category you want it in (the icon
   next to the category name), then select **Import Script**.
3. Select the `.afscript` file, then select **Open**.

Affinity marks every imported script as untrusted, shown by an alert icon beside it. The first time
you run it, Affinity asks what to do: select **Trust & Run**. Or trust it ahead of time: right-click
it (⌃-click on Mac) on the Scripts Library panel and select **Mark as Trusted**. If you'd like to read
the code first, select **Show in Editor** in that same dialog.

### Method 2: paste the JavaScript

1. Open the script's `.js` file in [`src/`](src/) and copy all of it.
2. On the **Script Editor** panel, select **New Script**, then paste into the code area.
3. Select **Save As**, give the script a name and a description, choose a category, then select
   **Save**.

The script appears on the Scripts Library panel. A script you paste and save yourself is trusted
straight away.

### Run a script

Select the object or artwork, then click the script on the **Scripts Library** panel.

## Block Shadow

![The words "Block Shadow" and a star, each with a dark block shadow running down and to the right](images/block-shadow.webp)

Adds a solid shadow that runs from each object's edge in one direction, like a 3D extrusion seen
flat on.

1. Select one or more objects: shapes, curves, text or groups. A group gets one shadow for
   everything in it.
2. Run **Block Shadow**. The dialog previews the shadow live on the canvas:
   - **Depth:** how far the shadow reaches.
   - **Direction (°):** which way it falls. 0° is right, 90° is up, -45° is down and to the right.
   - **Gap:** an empty band between the object and its shadow, 0 by default. It can't be more
     than the depth. See below.
   - **Colour:** the shadow's colour.
3. Click **OK**. Each object is grouped with its shadow, a curve named "Block shadow" at the
   bottom of the group.

**Changing a shadow:** run Block Shadow again on the group, on the object inside it or on the old
shadow. The old shadow is replaced inside the same group, so groups don't pile up inside each
other. Hidden objects in the group don't count: they cast no shadow.

**The gap** is the same width on every edge, whatever the direction, and its corners follow the
object's own: a sharp corner keeps a sharp (mitered) corner, a rounded one stays rounded. A very
sharp point, like a thin star tip, would push its corner far out, so past four times the gap it's
cut off flat instead, like Affinity's miter limit on strokes. The gap is empty, not white, so
whatever is behind shows through it.

**How it works:** the shadow is the exact area the object's outline sweeps as it slides in the
shadow's direction, built from the outline's own curves and joined with Add. It's one clean
shape, not a stack of copies, so the edges never step. For a gap, the object is grown outward by
the gap, with mitered corners, and that grown shape is cut out of the shadow with Subtract.

**Limits:**

- Strokes don't cast a shadow, only fills. To shadow a thick stroke, use Layer ▸ Expand Stroke
  first.
- The shadow doesn't update when the object changes. Run the script again to replace it.

## Make Pill

![The words "Make Pill" on a rounded pill shape with even padding around the text](images/make-pill.webp)

Makes a pill, a rounded shape with a line of text on it, with exact padding between the text and
the edge, like padding in web and UI design. Affinity doesn't keep a shape fitted to its text, so
the same script also refits pills after you change their words, font or size.

**To make a pill:**

1. Select nothing.
2. Run **Make Pill**. The dialog previews the pill live on the canvas:
   - **Text:** the pill's words.
   - **Left**, **Right**, **Top** and **Bottom:** the padding on each side, in pixels.
3. Click **OK**. A group named "Pill" appears in the middle of the spread: a fully rounded
   rectangle with a 2 px black stroke and no fill, and the text, centred, on top, in Affinity's
   default text style.

The rectangle is an ordinary shape, so you can change its corners, fill and stroke afterwards.

**To turn text you already have into a pill:** select one or more pieces of text and run **Make
Pill**. The dialog is the same without the Text box. Click **OK** and each text gets a pill shape
behind it, grouped with it as "Pill". The text stays where it is, with its own font, size and fill.

**To refit pills:** select one or more pills and run **Make Pill**. The dialog is the same without
the Text box. Click **OK** and each pill's shape resizes around its text; the text doesn't move. A
pill is a group of one shape and one piece of text, artistic or frame, so your own shapes work
too. A shape and a text selected on their own, ungrouped, count as one pill. You can select pills
and loose text together. Anything else in the selection is left alone, and a message names what
was skipped.

**How a pill is fitted:**

- **Width:** the letters themselves plus the left and right padding, so every pill gets the same
  visible gap whatever its words.
- **Height:** the font's cap height plus the top and bottom padding. The font is measured, not
  the word, so every pill with the same font and size comes out the same height.
- **Up and down:** the shape is centred on the letters, descenders included, just as Affinity's
  Align Vertical Centre centres text. A word in capitals gets the top and bottom padding exactly;
  a word with descenders, like "Vegan", rises a little so it's centred as a whole.

The padding runs to the shape's path, and a stroke sits half inside it.

**How it works:** Affinity's scripting doesn't report a font's cap height, so the script measures
it. It adds a few hidden test texts in the pill's font and size, reads
their outlines, and undoes the step. Refitting scales the shape, and Affinity redraws a shape from
its settings, so round ends stay round.

**Limits:**

- One line of text per pill.
- Rotated or skewed pills and text are skipped.
- Text typed into a shape itself is skipped, because Affinity places that text, not the script.
  Select it on its own and run **Make Pill** to make a new pill in the same font, just below it.

## Rosette Halftone

![The words "Pure Vector Halftones" beside a large letter "a" made of halftone dots that are solid in the middle and shrink toward its soft edges](images/rosette-halftone.webp)

Turns the selected object into a black halftone made of true vector circles, using the dot math of
[Rosette](https://github.com/datatimp/rosette-halftone), a halftone tool for the command line. It
doesn't rasterize the result or trace it: every dot is an exact ellipse at the size Rosette
calculates.

![Four steps in Affinity: draw a box, give it a gradient, run Rosette Halftone to get vector dots, then bend the dots with Affinity's warp tools.](images/rosette-script-demo.png)

Because the dots are real shapes, Affinity's vector tools keep working on them: the warp in step 4
was made with Affinity's warp tools, straight from the script's dots.

1. Select one object: a shape, a gradient, a placed image or a group. To halftone several objects
   together, group them first. Turn off the object's layer effects first unless you want them in
   the dots: the script halftones the object as it shows on the canvas, so an inner shadow or glow
   changes the tone, and with **Clip to object** off, a drop shadow gets dots of its own.
2. Run **Rosette Halftone**. The dialog previews the dots live on the canvas:
   - **Cell size:** the distance between dot centers.
   - **Angle:** the screen angle; 45° is the usual angle for black.
   - **Dot shape:** **Round** (Rosette's circles) or **Euclidean**, the checkerboard dot of manga
     screentone. Euclidean dots grow from round to square, meet as a checkerboard at 50%, and past
     that the white gaps close into round white dots that shrink away. The dark half mirrors the
     light half, and full black prints solid. This is the script's own option.
   - **Gamma:** above 1 opens up the highlights (smaller dots in light areas); below 1 makes
     the dots heavier. 1.5 is Rosette's default.
   - **Minimum dot (%):** the smallest dot drawn in any inked area, as a percentage of the largest
     dot. White stays bare paper either way.
   - **Dots can touch:** off by default. Normally the largest dot covers about 69% of its cell, so
     solid black prints as a dark dot pattern. On, the dots grow until they merge, and full black
     prints solid. Use it when the darks should stay dark. This is the script's own option; Rosette
     doesn't have it. Euclidean dots always meet, so it's grayed out for them.
   - **Hybrid screening:** off by default. On, light areas fade out as fewer dots instead of ever
     smaller ones, for a cleaner fade to nothing. Also the script's own option.
   - **Drop-out size (%):** with hybrid screening on, the dot size where the dots stop shrinking
     and start dropping out, as a percentage of the largest dot. 25 is the default.
   - **Dots as:** one compound shape (lightest, easiest to recolor) or separate dots in a group.
   - **Clip to object:** on by default. The dots are cut along the object's outline, the way
     screentone is cut along the drawn line, so the edge stays crisp. Off, the dots along the edge
     can poke out past it. The clip follows the object's fill outline, and only ink inside it
     counts, so a drop shadow or outer stroke can't lighten the dots along the edge. Turn it off
     when a stroke or effect outside that outline should get dots too.
3. Click **OK**. The dots are added above the object, named "Rosette halftone", in one undo step.
   With **Clip to object** on, "Rosette halftone" is an invisible copy of the object's outline,
   with the dots inside it as "Halftone dots", and nothing is left selected: Affinity outlines
   every dot of a selected object inside a clip, which would hide the result. The object itself
   is unchanged; hide or delete it if you only want the dots.

**How it works:** the script renders the object to pixels in memory, with its fills and effects as
they show on the canvas, without changing the document. Very large art is rendered at a reduced
scale, up to about 4 million pixels, which keeps it fast. Then it runs Rosette's math:

- a Gaussian blur of half a cell,
- a square grid rotated to the screen angle and centered on the object,
- one sample per dot, with gamma, and
- a dot whose area grows with the ink, up to 0.47 of a cell so that dots never touch (unless
  **Dots can touch** is on).

With **Euclidean** dots, each dot follows the classic Euclidean spot function, cos(πx) + cos(πy),
drawn as four Bezier curves sized to the ink. Past 50% each cell is a solid square with a quarter
of a white dot cut from each corner, and the squares join into one shape with no seams. Each white
dot is sized from the ink at its own center, so its four quarters match and it stays round, even
across a gradient.

With **Hybrid screening** on, a regular 4 × 4 pattern decides which light cells keep a dot.

Partly transparent areas print lighter, as they would over white paper. Outside the object there
are no dots, and near its edge the blur takes in the object's own ink only, not the bare paper
around it. So a black shape stays black right to its edge, and the edge never gets a ring of
heavy dots, unlike Affinity's Live Halftone filter. With **Clip to object** on, the object's extent
comes from its outline rather than from the render, so anything the render shows outside the
outline is left out, and cells that straddle the edge are drawn too and then cut along it, so the
edge has no bare notches. A dot that would
keep less than a quarter of itself is left out, so the edge has no thin slivers either; dots that
join into a solid dark area all stay, so the dark parts keep a clean edge. With it off, dots
along the edge can poke out past it by up to half a dot (half a cell with Euclidean dots).

**Limits:**

- Black only. CMYK plates are planned.
- It runs once. To change the settings, undo and run it again.
- Colors are read as brightness: a color's lightness decides the dot size.

## Sticker Outline

![The words "Sticker Outline" with a heart and a swoosh, all inside one white sticker outline](images/sticker-outline.webp)

Draws the shape you'd cut a sticker along: everything within a set distance of your artwork, with
round corners, as one solid piece.

1. Select the artwork: any number of objects or groups.
2. Run **Sticker Outline**. The dialog previews the outline live on the canvas:
   - **Offset:** how far the outline sits outside the artwork.
   - **Fill holes:** off by default. Fills the counters of letters, the gaps between parts and any
     other holes, so the sticker is solid.
   - **Colour:** the outline's colour, white by default.
3. Click **OK**. The artwork and the outline are grouped together, with the outline, a curve named
   "Sticker outline", at the bottom of the group.

**Only the selection is outlined.** Anything you haven't selected is left alone, including an older
sticker outline. To layer outlines, select an outline along with the artwork (or the group holding
both) and run the script again with a larger offset: the new outline goes around both.

**What counts as artwork:** every filled shape, curve and piece of text, and every visible stroke
at its full width, whatever its alignment. A stroke with a pressure profile, tapered in the
Stroke panel or drawn with a pen, counts at the width the pressure gives it along its length. An
open line with only a stroke, like a spiral, gets an
outline around the stroke. Images and adjustments are skipped.

**How it works:** the outline is everything within the offset of the artwork, built from short
bands along every curve plus circles at the corners and ends, all joined with Add.

**Limits:**

- Parts of the artwork that are further apart than twice the offset stay separate pieces. Raise
  the offset to join them.
- The outline doesn't update when the artwork changes. Delete it and run the script again.
- The in-between steps of a blend aren't real objects, so the script doesn't see them. Convert
  the blend group to curves first (**Vector > Convert to Curves**, or Ctrl+Enter), then run the
  script.
- The outline has far more nodes than an offset path drawn by hand. Affinity's scripting has no
  offset path or Expand Stroke command, so the script builds the outline from many small pieces,
  and each joined edge leaves nodes behind.

## Grouping

Block Shadow and Sticker Outline group their result with the objects you selected. If the selected objects weren't
next to each other in the Layers panel, grouping brings them together, and anything unselected
that sat between them ends up outside the group. That's how Affinity's own Group works.

## Repo layout

```
affinity-scripts/
├── afscript/   scripts exported from Affinity, ready to import
├── src/        the same scripts as JavaScript source
├── images/     images for this README and the site
├── index.html  the GitHub Pages site
├── css/        the site's styles
├── .nojekyll   serves the site as plain files
├── LICENSE
├── README.md
└── ROADMAP.md  planned changes and what they're waiting on
```

## License

[GNU Affero General Public License v3.0 or later](LICENSE). Copyright (C) 2026 datatimp.
