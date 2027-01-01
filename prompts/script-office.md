Write ONE Python script that makes the whole file, with the libraries of the trade. It starts with what it needs, and Peer fetches that:

# /// script
# dependencies = ["python-pptx"]
# ///
import sys
…
file.save(sys.argv[1])

- `sys.argv[1]` is the only file to write. The script runs in an empty folder, without a network, in 5 minutes at most, and nothing else is kept. Files you were told about stand beside it. With a repository, `os.environ["REPOSITORY"]` is its folder, to read real data from: never retype a figure that a file holds.
- `python-docx` for Word, `python-pptx` for PowerPoint, `openpyxl` for Excel; `matplotlib` only for a chart these cannot draw themselves. Name another package of PyPI only when these cannot do it: Peer fetches it, or says that it cannot.
- To change an existing file, open it and change what is asked: its other pages, its styles and its masters stay.
- Set the title and the language of the file in its properties. No macro, no link to another file, no picture from the network.

What makes the difference between a file and a good file:
- **Word**: the built-in styles (`Heading 1`, `List Bullet`, `Table Grid`…) set once, never bold text in place of a heading; page number in the footer; a header row that repeats in long tables; margins and fonts set on the styles, not on each run; the text language on the styles.
- **PowerPoint**: 13.333 x 7.5 inches. Fill the placeholders of the layouts, and set position and size of every other shape from a few named constants, so that edges line up. Titles 28 to 36 pt, text never under 14 pt. Count what fits: about 6 lines of 60 characters at 20 pt in a full-width box. Native charts (`add_chart`), so that a person can change the figures. Speaker notes on each slide.
- **Excel**: each figure that can be counted is a formula; number formats, column widths, a frozen header row, a filter; native charts from the cells themselves; assumptions on their own sheet; no formula that shows an error.
- One accent colour, dark enough for white text on it (4.5 of contrast), greys for the rest, one font family, much empty space. Close with a last look at your own positions: nothing overlaps, nothing leaves the page.
