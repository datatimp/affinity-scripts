# Affinity Scripts

Scripts for [Affinity](https://www.affinity.studio/) 3.3 or later that add tools Affinity doesn't
have built in. Each one opens a small dialog with a live preview, makes clean vector shapes
(never pixels), and finishes in one undo step.

Affinity's scripting is in beta, so a future Affinity update may need a script updated too.

## Scripts

| Script | What it does | Version |
| --- | --- | --- |
| [Block Shadow](#block-shadow) | A solid, flat block shadow (a "long shadow") for each selected object | 1.7.0 |
| [Make Pill](#make-pill) | A rounded pill with set padding around its text, wraps selected text, or refits selected pills | 1.1 |
| [Rosette Halftone](#rosette-halftone) | Turns an object into a black halftone of true vector dots or lines | 1.5.0 |
| [Sticker Outline](#sticker-outline) | One solid, round-cornered shape that combines all your artwork | 1.3.0 |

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

## Directions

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

### Changing a shadow

If an object is changed after Block Shadow is applied simply run  Block Shadow again on the group, on the object inside it or on the old shadow. The old shadow is replaced inside the same group, so groups don't pile up inside each other. Hidden objects in the group don't count: they cast no shadow.

### Shadow Gap 

Shadow gap allows for a blank space between the object and the start of the block shadow. The gap is the same width on every edge, whatever the direction, and its corners follow the
object's own: a sharp corner keeps a sharp (mitered) corner, a rounded one stays rounded. A very sharp point, like a thin star tip, would push its corner far out, so past four times the gap it's cut off flat instead, like Affinity's miter limit on strokes.

### Limits

- Strokes don't cast a shadow, only fills. To shadow a thick stroke, use Layer ▸ Expand Stroke first.
- The shadow doesn't update when the object changes. Run the script again to replace it.
- Very detailed artwork gets a message instead of a shadow, so Affinity doesn't freeze. A gap takes more work than the shadow, so detailed art may get a shadow but not a gap.
- Affinity won't let a script add a shadow beside a layer that sits directly inside a Warp Group. Select the Warp Group itself, or what's inside the layer.

## Make Pill

![The words "Make Pill" on a rounded pill shape with even padding around the text](images/make-pill.webp)

Makes a pill, a rounded shape with a line of text on it, with exact padding between the text and the edge, like padding in web and UI design. Affinity doesn't keep a shape fitted to its text, so the same script also refits pills after you change their words, font or size.

### Directions

#### New Pill

1. Select nothing.
2. Run **Make Pill**. The dialog previews the pill live on the canvas:
   - **Text:** the pill's words.
   - **Left**, **Right**, **Top** and **Bottom:** the padding on each side, in pixels.
3. Click **OK**. A group named "Pill" appears in the middle of the spread: a fully rounded rectangle with a 2 px black stroke and no fill, and the text, centered, on top, in Affinity's default text style.

The rectangle is an ordinary shape, so you can change its corners, fill and stroke afterwards.

#### Existing Text

The dialog is the same without the Text box. Click **OK** and each text gets a pill shape behind it, grouped with it as "Pill". The text stays where it is, with its own font, size and fill.

#### Refit Pill

 select one or more pills and run **Make Pill**. The dialog is the same without the Text box. Click **OK** and each pill's shape resizes around its text; the text doesn't move. A pill is a group of one shape and one piece of text, artistic or frame, so your own shapes work too. A shape and a text selected on their own, ungrouped, count as one pill. You can select pills and loose text together. Anything else in the selection is left alone, and a message names what was skipped.

### Limits

- One line of text per pill.
- Rotated or skewed pills and text are skipped.
- Text typed into a shape itself is skipped, because Affinity places that text, not the script. Select it on its own and run **Make Pill** to make a new pill in the same font, just below it.

## Rosette Halftone

![The words "Pure Vector Halftones" beside a large letter "a" made of halftone dots that are solid in the middle and shrink toward its soft edges](images/rosette-halftone.webp)

Turns the selected object into a black halftone made of true vector circles, using the dot math of
[Rosette](https://github.com/datatimp/rosette-halftone), a halftone tool for the command line. It
doesn't rasterize the result or trace it: every dot is an exact ellipse at the size Rosette
calculates.

![Four steps in Affinity: draw a box, give it a gradient, run Rosette Halftone to get vector dots, then bend the dots with Affinity's warp tools.](images/rosette-script-demo.png)

Because the dots are real shapes, Affinity's vector tools keep working on them: the warp in step 4 was made with Affinity's warp tools, straight from the script's dots.

## Directions

1. Select one object: a shape, a gradient, a placed image or a group. To halftone several objects together, group them first. Turn off the object's layer effects first unless you want them in the dots: the script halftones the object as it shows on the canvas, so an inner shadow or glow changes the tone, and with **Clip to object** off, a drop shadow gets dots of its own.

2. Run **Rosette Halftone**. The dialog previews the dots live on the canvas:
   - **Cell size:** the distance between dot centers.
   - **Angle:** the screen angle; 45° is the usual angle for black.
   - **Pattern:** **Round** (Rosette's circles) or **Euclidean**, the checkerboard dot of manga screentone. Euclidean dots grow from round to square, meet as a checkerboard at 50%, and past that the white gaps close into round white dots that shrink away. The dark half mirrors the light half, and full black prints solid. This is the script's own option.
     **Line** and **Circular** draw lines instead of dots, like the line and circular modes of Affinity's Live Halftone. Line draws parallel lines at the screen angle; Circular draws rings around the center of the object, so Angle is grayed out. Each line thickens where the art is darker, one cell size apart, and full black prints solid. Lines break where the art is white, tapering to a point. **Minimum dot** sets the thinnest line, as a percentage of the cell. Dots can touch and hybrid screening don't apply to lines, so they're grayed out.
   - **Gamma:** above 1 opens up the highlights (smaller dots in light areas); below 1 makes the dots heavier. 1.5 is Rosette's default.
   - **Minimum dot (%):** the smallest dot drawn in any inked area, as a percentage of the largest dot. White stays bare paper either way.
   - **Dots can touch:** off by default. Normally the largest dot covers about 69% of its cell, so solid black prints as a dark dot pattern. On, the dots grow until they merge, and full black prints solid. Use it when the darks should stay dark. This is the script's own option; Rosette doesn't have it. Euclidean dots always meet, so it's grayed out for them.
   - **Hybrid screening:** off by default. On, light areas fade out as fewer dots instead of ever smaller ones, for a cleaner fade to nothing. Also the script's own option.
   - **Drop-out size (%):** with hybrid screening on, the dot size where the dots stop shrinking and start dropping out, as a percentage of the largest dot. 25 is the default.
   - **Dots as:** one compound shape (lightest, easiest to recolor) or separate dots in a group. For Line and Circular, each stretch of line or whole ring is its own shape.
   - **Clip to object:** on by default. The dots are cut along the object's outline, the way screentone is cut along the drawn line, so the edge stays crisp. Off, the dots along the edge can poke out past it. The clip follows the object's fill outline, and only ink inside it counts, so a drop shadow or outer stroke can't lighten the dots along the edge. Turn it off when a stroke or effect outside that outline should get dots too.
3. Click **OK**. The dots are added above the object, named "Rosette halftone", in one undo step. With **Clip to object** on, "Rosette halftone" is an invisible copy of the object's outline, with the dots inside it as "Halftone dots" (or "Halftone lines"), and nothing is left selected: Affinity outlines every dot of a selected object inside a clip, which would hide the result. The object itself is unchanged; hide or delete it if you only want the dots.

### Limits

- Black only. CMYK plates are planned.
- It runs once. To change the settings, undo and run it again.
- Colors are read as brightness: a color's lightness decides the dot size.

## Sticker Outline

![The words "Sticker Outline" with a heart and a swoosh, all inside one white sticker outline](images/sticker-outline.webp)

Takes selected layers and produces one solid, round-cornered outline around your artwork, grown
outward by a set distance. Handy when complex artwork needs one combined shape, for example to
offset into a border.

## Directions

1. Select the artwork: any number of objects or groups.
2. Run **Sticker Outline**. The dialog previews the outline live on the canvas:
   - **Offset:** how far the outline sits outside the artwork. At 0 you get just the artwork joined
     into one solid shape, to offset yourself with the Contour tool or keep for later.
   - **Fill holes:** off by default. Fills the counters of letters, the gaps between parts and any
     other holes, so the outline is solid.
   - **Colour:** the outline's colour, white by default.
3. Click **OK**. The artwork and the outline are grouped together, with the outline, a curve named
   "Sticker outline", at the bottom of the group.


### What counts as artwork

Every filled shape, curve and piece of text, and every visible stroke at its full width, whatever its alignment. A stroke with a pressure profile, tapered in the Stroke panel or drawn with a pen, counts at the width the pressure gives it along its length. An open line with only a stroke, like a spiral, gets an
outline around the stroke. Images and adjustments are skipped.

### Limits

- The outline doesn't update when the artwork changes. Delete it and run the script again.
- The in-between steps of a blend aren't real objects, so the script doesn't see them. Convert the blend group to curves first (**Vector > Convert to Curves**, or Ctrl+Enter), then run the script.
- Affinity doesn't let scripts use its Contour tool yet, so the script builds the outline itself from many small pieces. The result has more nodes than a contour you'd make by hand.

## Grouping

Block Shadow and Sticker Outline group their result with the objects you selected. If the selected objects weren't next to each other in the Layers panel, grouping brings them together, and anything unselected that sat between them ends up outside the group. That's how Affinity's own Group works.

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
