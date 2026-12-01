import type { PrintPageValue } from './printPageTypes';

type DealPrintPageValue = Extract<PrintPageValue, { kind: 'deal-document' }>;

const appendText = (parent: HTMLElement, tag: keyof HTMLElementTagNameMap, text: string): void => {
  const element = parent.ownerDocument.createElement(tag);
  element.textContent = text;
  parent.append(element);
};

export const dealPrintStyles = `
  @page { size: 210mm 297mm; margin: 15mm; }
  * { box-sizing: border-box; }
  html, body { margin: 0; }
  body { background: gainsboro; color: black; font: 10pt/1.35 system-ui, sans-serif; }
  article { background: white; width: 210mm; min-height: 297mm; margin: 3mm auto; padding: 15mm; overflow-wrap: anywhere; }
  header { display: grid; grid-template-columns: minmax(0, 1fr) auto; align-items: start; gap: 1mm 5mm; }
  header h1, header p { grid-column: 1; }
  header img { grid-area: 1 / 2 / span 4; display: block; }
  h1, h2, h3, p, dl, dd { margin: 0; }
  h1 { font-size: 19pt; line-height: 1.15; }
  h2 { font-size: 12pt; margin-block-end: 2mm; break-after: avoid; }
  h3 { font-size: 10pt; break-after: avoid; }
  section { border-top: thin solid gray; margin-block-start: 4mm; padding-block-start: 3mm; }
  table { border-collapse: collapse; width: 100%; }
  thead { display: table-header-group; }
  tr { break-inside: avoid; }
  th, td { padding: 1.5mm 1mm; border-bottom: thin solid silver; text-align: end; vertical-align: top; }
  th:first-child, td:first-child { width: 44%; min-width: 20mm; text-align: start; }
  th, td:not(:first-child) { overflow-wrap: normal; }
  td { font-variant-numeric: tabular-nums; }
  .groups { display: grid; grid-template-columns: repeat(auto-fit, minmax(70mm, 1fr)); gap: 3mm 6mm; }
  .group { break-inside: avoid; }
  .group p, dt { color: dimgray; }
  dl { display: grid; gap: 0.6mm; margin-block-start: 1mm; }
  dl div { display: grid; grid-template-columns: minmax(0, 11fr) minmax(0, 14fr); gap: 2mm; }
  dd { font-variant-numeric: tabular-nums; }
  @media screen and (max-width: 210mm) {
    article { width: 100%; min-height: 0; margin: 0; padding: 4mm; }
    .groups { grid-template-columns: 1fr; }
  }
  @media screen and (max-width: 110mm) {
    article { padding-inline: 3mm; }
    h1 { font-size: 16pt; }
    header img { max-width: 18mm; }
    table { font-size: 9pt; }
    th, td { padding-inline: 0.75mm; }
    th:first-child, td:first-child { width: auto; }
  }
  @media screen {
    .table-scroll { overflow-x: auto; }
  }
  @media print {
    body { background: white; }
    article { width: auto; min-height: 0; margin: 0; padding: 0; break-after: page; }
    article:last-child { break-after: auto; }
    header { break-inside: avoid; }
  }
`;

export const appendDealPrintContent = (article: HTMLElement, header: HTMLElement, page: DealPrintPageValue): void => {
  const document = article.ownerDocument;
  for (const metadata of page.metadata) {
    appendText(header, 'p', metadata);
  }

  const positions = document.createElement('section');
  appendText(positions, 'h2', page.table.heading);
  const scroll = document.createElement('div');
  scroll.className = 'table-scroll';
  scroll.tabIndex = 0;
  scroll.setAttribute('aria-label', page.table.heading);
  scroll.setAttribute('role', 'region');
  const table = document.createElement('table');
  const titles = table.createTHead().insertRow();
  for (const column of page.table.columns) {
    appendText(titles, 'th', column);
  }
  const body = table.createTBody();
  for (const row of page.table.rows) {
    const position = body.insertRow();
    for (const cell of row) {
      appendText(position, 'td', cell);
    }
  }
  scroll.append(table);
  positions.append(scroll);
  article.append(positions);

  for (const { groups, heading } of page.sections) {
    const section = document.createElement('section');
    appendText(section, 'h2', heading);
    const entries = document.createElement('div');
    entries.className = 'groups';
    for (const { caption, facts, heading: groupHeading } of groups) {
      const group = document.createElement('div');
      group.className = 'group';
      if (groupHeading !== undefined) {
        appendText(group, 'h3', groupHeading);
      }
      if (caption !== undefined) {
        appendText(group, 'p', caption);
      }
      const list = document.createElement('dl');
      for (const { label, value } of facts) {
        const entry = document.createElement('div');
        appendText(entry, 'dt', label);
        appendText(entry, 'dd', value);
        list.append(entry);
      }
      group.append(list);
      entries.append(group);
    }
    section.append(entries);
    article.append(section);
  }
};
