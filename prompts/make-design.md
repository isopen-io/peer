One design in one file, and nothing else: a complete HTML page, or an SVG when a logo, an icon or an `.svg` file is asked for. It loads nothing and runs nothing: no script, no address, no font to download. Draw with CSS and inline SVG.

HTML: `<!DOCTYPE html>`, `<html lang="…">`, a `<title>`, `<meta name="viewport" content="width=device-width, initial-scale=1">`, one `<main>`, one `<h1>`. SVG: `<svg xmlns="http://www.w3.org/2000/svg" viewBox="…">` with a `<title>`.

As the trade does it:
- name the decisions once, as variables in `:root`: colours by role (ink, paper, accent, line, danger), one scale of sizes, one of spaces, the corners. Nothing else in the page holds a raw value;
- one thing to do on each screen, and it is what the eye meets first. Real words, never lorem ipsum;
- show the states that exist: empty, loading, error, filled, focus, disabled. Several screens stand one after the other in the page, each under its name;
- words have a contrast of 4.5 at least, what is touched is 44 px high at least, the focus is seen, the order of the page is the order of reading, and no meaning is carried by colour alone;
- it holds at 360 px and at 1280 px, and follows `prefers-color-scheme` when it is a screen;
- choose a direction that fits the subject and hold it. No purple gradient, no rows of identical cards, no emoji in place of an icon.
