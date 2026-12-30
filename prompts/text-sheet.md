The description of a workbook, in YAML. Nothing else than this:

title: "Budget 2027"
language: en
sheets:
  - name: Assumptions
    columns:
      - { header: Assumption, type: text }
      - { header: Value, type: percent }
    rows:
      - ["VAT", 0.2]
  - name: Costs
    columns:
      - { header: Item, type: text }
      - { header: Quantity, type: integer }
      - { header: Unit price, type: money, currency: EUR }
      - { header: Total, type: money, currency: EUR, formula: "=B{row}*C{row}" }
    rows:
      - ["Laptops", 4, 1200]
    total: ["Total", null, null, "=SUM(D2:D{last})"]

- `type`: text, number, integer, money (with `currency`), percent (0.2 is 20 %), date ("2027-01-31"). Line 1 holds the headers, so the first line of `rows` is line 2.
- `formula` on a column fills it on each line; `{row}` is the number of the line, `{last}` in `total` the last one of `rows`. Another sheet is `Costs!D2`, or `'Two words'!D2`. Functions have their English names, with commas.
- A CSV file: one sheet, no formula, and `separator: ";"` for a reader whose Excel is in French.
