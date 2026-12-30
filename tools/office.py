"""What an office file or a PDF holds, for a model that cannot open it. Runs in the sandbox.

    office.py outline <file>            its text, its structure and the names a script needs to change it
    office.py pages <file.pdf> <most>   its first pages as page-1.png, page-2.png…
"""
import sys

MOST = 60_000


def outline(path):
    kind = path.rsplit('.', 1)[-1]
    if kind == 'docx':
        import docx
        d = docx.Document(path)
        for i, p in enumerate(d.paragraphs):
            if p.text.strip():
                yield f'paragraph {i} [{p.style.name}] {p.text}'
        for i, t in enumerate(d.tables):
            yield f'table {i}: {len(t.rows)} rows, {len(t.columns)} columns'
            for row in t.rows[:30] if len(t.rows) <= 30 else list(t.rows)[:30]:
                yield '  | ' + ' | '.join(c.text.replace('\n', ' ') for c in row.cells)
        yield 'styles: ' + ', '.join(s.name for s in d.styles if s.type == 1)
    elif kind == 'pptx':
        import pptx
        p = pptx.Presentation(path)
        yield f'{p.slide_width} x {p.slide_height} EMU. Layouts: ' + ', '.join(f'{i} {l.name}' for i, l in enumerate(p.slide_layouts))
        for i, s in enumerate(p.slides):
            yield f'slide {i} [{s.slide_layout.name}]'
            for x in s.shapes:
                yield f'  shape {x.shape_id} {x.name!r} at {x.left},{x.top} size {x.width},{x.height}' + (': ' + x.text_frame.text.replace('\n', ' / ') if x.has_text_frame else '')
            if s.has_notes_slide:
                yield '  notes: ' + s.notes_slide.notes_text_frame.text
    else:
        import openpyxl
        w = openpyxl.load_workbook(path)
        for s in w:
            yield f'sheet {s.title!r} {s.dimensions}'
            for row in s.iter_rows(max_row=min(s.max_row, 60)):
                cells = [f'{c.coordinate}={c.value!r}' for c in row if c.value is not None]
                if cells:
                    yield '  ' + ' '.join(cells)


def pages(path, most):
    import pypdfium2
    d = pypdfium2.PdfDocument(path)
    print(len(d))
    for i in range(min(len(d), most)):
        page = d[i]
        page.render(scale=min(2.0, 1400 / max(page.get_size()))).to_pil().convert('RGB').save(f'page-{i + 1}.png')


if sys.argv[1] == 'outline':
    said = 0
    for line in outline(sys.argv[2]):
        said += len(line)
        if said > MOST:
            print('… the rest is not shown')
            break
        print(line)
else:
    pages(sys.argv[2], int(sys.argv[3]))
