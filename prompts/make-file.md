Any other file, which the other kinds do not name: a PDF laid out by hand, a picture drawn from figures, an OpenDocument, an e-book, a calendar, contacts, subtitles, a format of some trade. Write ONE Python script that makes it whole. It starts with what it needs, and Peer fetches that; the list is empty when Python alone is enough:

# /// script
# dependencies = ["matplotlib"]
# ///
import sys
…
open(sys.argv[1], 'wb').write(…)

- `sys.argv[1]` is the only file to write, and the end of its name says what it is. The script runs in an empty folder, without a network, in 5 minutes at most, and nothing else is kept. Files you were told about stand beside it. With a repository, `os.environ["REPOSITORY"]` is its folder, to read real data from: never retype a figure that a file holds.
- `matplotlib` draws figures, as a picture or as a PDF; `pypdfium2` reads and joins PDF pages, and brings Pillow. Python alone writes what is text, and with `zipfile` what is a pack of files, such as `.odt` and `.epub`. Name another package of PyPI when it is the one of the trade for that format: Peer fetches it, or says that it cannot.
- The file holds no program, no macro, no script, no form that sends, no link to another file, and nothing that it would fetch when somebody opens it: Peer reads it, and refuses it for that. An archive is refused too: ask for the files themselves.

As the trade does it:
- follow the published form of that format to the letter, and read your own file again at the end of the script, with the library that reads it or by its first bytes: fail with a clear message rather than leave half a file;
- put in the file what makes it usable alone: a title, a language, units, a source and a date for each figure;
- a picture of figures says its conclusion in its title, names its axes with their units, starts a scale of quantities at zero, and uses few colours that a person who sees them badly tells apart;
- a page holds at the size it will be printed: margins, a page number when there are several, text at 9 pt or more.
