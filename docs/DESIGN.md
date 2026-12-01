# Design system

The look is vinyl stickers on graph paper. Thick plum outlines, hard offset shadows instead of soft blurs, candy fills, and a faint classroom grid behind everything. The memorable part is the cast: original chibi critters drawn in SVG who react to what happens in each round.

## Color

| Token         | Hex       | Use                             |
| ------------- | --------- | ------------------------------- |
| `--ink`       | `#2a2250` | Text, outlines, shadows         |
| `--paper`     | `#eef3ff` | Page background                 |
| `--sky`       | `#8fb8ff` | Trade Wars accent               |
| `--grape`     | `#b49cff` | Nash Showdown accent            |
| `--butter`    | `#ffdc73` | Mochi Market accent, highlights |
| `--mint`      | `#7fe0c2` | The Commons accent              |
| `--bubblegum` | `#ff8fb8` | The Factory accent              |

Each game sets `--accent` and `--accent-deep` on its shell, and every component reads those, so a game re-skins itself without new CSS.

### Chart colors

Charts use a separate, darker categorical set in a fixed order, checked with a colorblind-safety validator (lightness band, chroma floor, adjacent-pair CVD separation, normal-vision floor, contrast on white). All checks pass in this order:

1. `#3e7fe6` blue
2. `#e5508c` pink
3. `#7a5ad8` grape
4. `#1f9e7a` mint
5. `#b07a0a` gold

Pink and mint are never adjacent, because that pair collapses for deuteranopes. Charts with two or more series always show a legend, and every chart has a table view.

## Type

Fredoka (rounded, display) for headings, numbers and buttons. Nunito for body text. Both are bundled through Fontsource, so nothing loads from a third-party CDN.

## Shape

Radii shrink with hierarchy: the stage (32px), panels (22px), controls (14px), pills. Shadows are hard and offset (`0 4px 0 var(--ink)`) and buttons physically press down when clicked.

## Motion

Characters bob gently while idle and hop once when something happens to them. Results headlines land with a single stamp animation. All motion is disabled under `prefers-reduced-motion`.

## Characters

`<Chibi species mood holding />` draws eight species (bunny, cat, bear, frog, penguin, fox, chick, panda) with six moods (happy, neutral, worried, sad, smug, surprised). Every character shares one skeleton and swaps ears, colors and face details. They are original designs.
