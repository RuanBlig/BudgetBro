import { jsPDF } from 'jspdf';
import autoTable from 'jspdf-autotable';
import { summarise, debtRisk, childrenOf, rollUp, topLevel } from './calc';
import { zar, pct } from './format';
import { BUDGET_TYPE_LABEL, MONTHS } from './templates';
import type { FullBudget } from './types';

const EMERALD_DEEP: [number, number, number] = [2, 44, 34];
const EMERALD: [number, number, number] = [5, 150, 105];
const GOLD: [number, number, number] = [245, 166, 35];

export function exportBudgetPdf(b: FullBudget) {
  const doc = new jsPDF({ unit: 'pt', format: 'a4' });
  const W = doc.internal.pageSize.getWidth();
  const planned = summarise(b.sections, b.items, 'planned');
  const risk = debtRisk(planned);

  doc.setFillColor(...EMERALD_DEEP);
  doc.rect(0, 0, W, 86, 'F');
  doc.setTextColor(255, 255, 255);
  doc.setFont('helvetica', 'bold');
  doc.setFontSize(22);
  doc.text('Budget', 40, 46);
  doc.setTextColor(...GOLD);
  doc.text('Bro', 40 + doc.getTextWidth('Budget'), 46);
  doc.setTextColor(255, 255, 255);
  doc.setFontSize(10);
  doc.setFont('helvetica', 'normal');
  doc.text(`${b.name}  |  ${BUDGET_TYPE_LABEL[b.type]}  |  ${MONTHS[b.month - 1]} ${b.year}`, 40, 68);
  doc.text(`Generated ${new Date().toLocaleDateString('en-ZA')}`, W - 40, 68, { align: 'right' });

  autoTable(doc, {
    startY: 106,
    head: [['Summary', 'Amount']],
    body: [
      ['Income', zar(planned.income)],
      ['Expenses (incl. debt)', zar(planned.expenses)],
      ['Savings & planning', zar(planned.savings)],
      ['Remaining / disposable', zar(planned.remaining)],
      ['Debt-to-income', `${pct(risk.ratio)} (${risk.level})`],
      ['Giving target', `${b.givingPercent}% = ${zar((planned.income * b.givingPercent) / 100)}`],
    ],
    theme: 'grid',
    headStyles: { fillColor: EMERALD },
    styles: { fontSize: 9 },
    columnStyles: { 1: { halign: 'right' } },
  });

  for (const group of ['business', 'personal'] as const) {
    const sections = b.sections.filter((s) => s.group === group);
    if (!sections.length) continue;
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(13);
    doc.setTextColor(...EMERALD_DEEP);
    doc.text(group === 'business' ? 'Business' : 'Personal', 40, y);
    for (const s of sections) {
      const all = rollUp(b.items.filter((i) => i.sectionId === s.id));
      const items = topLevel(all).sort((x, y) => x.order - y.order).flatMap((i) => [i, ...childrenOf(all, i.id).map((c) => ({ ...c, name: `      ${c.name}` }))]);
      const totalP = topLevel(all).reduce((t, i) => t + i.planned, 0);
      autoTable(doc, {
        startY: (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + (s === sections[0] ? 34 : 12),
        head: [[s.name, 'Amount']],
        body: [
          ...items.map((i) => [`${i.name}${i.flagged ? ' [flagged]' : ''}`, zar(i.planned)]),
          [{ content: 'Total', styles: { fontStyle: 'bold' } }, { content: zar(totalP), styles: { fontStyle: 'bold' } }],
        ],
        theme: 'striped',
        headStyles: { fillColor: EMERALD_DEEP },
        styles: { fontSize: 9 },
        columnStyles: { 1: { halign: 'right', cellWidth: 110 } },
      });
    }
  }

  if (b.notes) {
    const y = (doc as unknown as { lastAutoTable: { finalY: number } }).lastAutoTable.finalY + 24;
    doc.setFont('helvetica', 'bold');
    doc.setFontSize(11);
    doc.setTextColor(26, 26, 26);
    doc.text('Notes', 40, y);
    doc.setFont('helvetica', 'normal');
    doc.setFontSize(9);
    doc.text(doc.splitTextToSize(b.notes, W - 80), 40, y + 14);
  }

  const pages = doc.getNumberOfPages();
  for (let p = 1; p <= pages; p++) {
    doc.setPage(p);
    doc.setFontSize(8);
    doc.setTextColor(120, 120, 120);
    doc.text('BudgetBro is a budgeting tool, not a registered financial advisor.', 40, doc.internal.pageSize.getHeight() - 20);
    doc.text(`Page ${p} of ${pages}`, W - 40, doc.internal.pageSize.getHeight() - 20, { align: 'right' });
  }

  doc.save(`${safeName(b.name)}-${b.year}-${String(b.month).padStart(2, '0')}.pdf`);
}

export function exportBudgetJson(b: FullBudget) {
  const { sections, items, ...budget } = b;
  const data = { app: 'BudgetBro', version: 1, exportedAt: new Date().toISOString(), budget, sections, items };
  const blob = new Blob([JSON.stringify(data, null, 2)], { type: 'application/json' });
  const a = document.createElement('a');
  a.href = URL.createObjectURL(blob);
  a.download = `${safeName(b.name)}-backup.json`;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 1000);
}

const safeName = (s: string) => s.replace(/[^a-z0-9]+/gi, '-').replace(/^-|-$/g, '').toLowerCase() || 'budget';
