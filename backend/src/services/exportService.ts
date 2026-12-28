import ExcelJS from 'exceljs';
import PDFDocument from 'pdfkit';
import { Response } from 'express';

export interface TableColumn {
  header: string;
  key: string;
  width?: number;
}

export async function sendExcelReport(
  res: Response,
  filename: string,
  sheetName: string,
  columns: TableColumn[],
  rows: Record<string, any>[]
): Promise<void> {
  const wb = new ExcelJS.Workbook();
  wb.creator = process.env.AGENCY_NAME || 'FEMS';
  wb.created = new Date();

  const ws = wb.addWorksheet(sheetName.slice(0, 31));
  ws.columns = columns.map((c) => ({
    header: c.header,
    key: c.key,
    width: c.width || 22,
  }));

  const headerRow = ws.getRow(1);
  headerRow.font = { bold: true, color: { argb: 'FFFFFFFF' } };
  headerRow.fill = {
    type: 'pattern',
    pattern: 'solid',
    fgColor: { argb: 'FF1E40AF' },
  };
  headerRow.alignment = { vertical: 'middle', horizontal: 'left' };
  headerRow.height = 24;

  for (const row of rows) {
    ws.addRow(row);
  }

  res.setHeader(
    'Content-Type',
    'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'
  );
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  await wb.xlsx.write(res);
  res.end();
}

export function sendPdfTableReport(
  res: Response,
  filename: string,
  title: string,
  subtitle: string,
  columns: TableColumn[],
  rows: Record<string, any>[]
): void {
  const doc = new PDFDocument({ margin: 36, size: 'A4', layout: 'landscape' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader('Content-Disposition', `attachment; filename="${filename}"`);
  doc.pipe(res);

  const agency = process.env.AGENCY_NAME || 'Foreign Employment Agency Management System';

  doc.fillColor('#1E3A8A').fontSize(16).font('Helvetica-Bold').text(agency);
  doc.fillColor('#0F172A').fontSize(13).font('Helvetica-Bold').text(title, { paragraphGap: 2 });
  doc
    .fillColor('#64748B')
    .fontSize(9)
    .font('Helvetica')
    .text(`${subtitle} | Generated: ${new Date().toLocaleString()}`);
  doc.moveDown(0.8);

  const pageWidth = doc.page.width - 72;
  const colWidth = pageWidth / Math.max(columns.length, 1);

  const drawHeader = () => {
    const y = doc.y;
    doc.rect(36, y, pageWidth, 20).fill('#1E40AF');
    doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(8);
    columns.forEach((col, i) => {
      doc.text(col.header, 40 + i * colWidth, y + 6, {
        width: colWidth - 6,
        ellipsis: true,
        lineBreak: false,
      });
    });
    doc.y = y + 24;
  };

  drawHeader();

  doc.font('Helvetica').fontSize(8);
  rows.forEach((row, idx) => {
    if (doc.y > doc.page.height - 60) {
      doc.addPage();
      drawHeader();
      doc.font('Helvetica').fontSize(8);
    }
    const y = doc.y;
    if (idx % 2 === 1) {
      doc.rect(36, y - 2, pageWidth, 18).fill('#F8FAFC');
    }
    doc.fillColor('#0F172A');
    columns.forEach((col, i) => {
      const val = row[col.key] !== undefined && row[col.key] !== null ? String(row[col.key]) : '-';
      doc.text(val, 40 + i * colWidth, y + 2, {
        width: colWidth - 6,
        ellipsis: true,
        lineBreak: false,
      });
    });
    doc.y = y + 18;
  });

  if (rows.length === 0) {
    doc.fillColor('#64748B').fontSize(10).text('No records matched the selected criteria.', 40, doc.y + 10);
  }

  doc.end();
}

export function sendReceiptPdf(
  res: Response,
  receipt: {
    receiptNumber: string;
    documentType: 'RECEIPT' | 'INVOICE';
    applicantName: string;
    applicantRef: string;
    nicNumber: string;
    destinationCountry: string;
    paymentDate: string;
    amount: number;
    currency: string;
    paymentMethod: string;
    transactionReference?: string;
    milestone?: string;
    collectedByName: string;
    approvedMaxCharge: number;
    totalPayable: number;
    amountPaidToDate: number;
    outstandingBalance: number;
    notes?: string;
  }
): void {
  const doc = new PDFDocument({ margin: 48, size: 'A4' });
  res.setHeader('Content-Type', 'application/pdf');
  res.setHeader(
    'Content-Disposition',
    `attachment; filename="${receipt.receiptNumber}.pdf"`
  );
  doc.pipe(res);

  const agency = process.env.AGENCY_NAME || 'Bright Angle Foreign Employment Agency';

  // Header Banner
  doc.rect(0, 0, doc.page.width, 96).fill('#1E3A8A');
  doc.fillColor('#FFFFFF').font('Helvetica-Bold').fontSize(18).text(agency, 48, 28);
  doc
    .fillColor('#BFDBFE')
    .font('Helvetica')
    .fontSize(10)
    .text('Internal Foreign Employment Agency Management System (FEMS)', 48, 52);
  doc
    .fillColor('#FFFFFF')
    .font('Helvetica-Bold')
    .fontSize(16)
    .text(`OFFICIAL ${receipt.documentType}`, 400, 32, { align: 'right', width: 150 });
  doc
    .fillColor('#DBEAFE')
    .font('Helvetica')
    .fontSize(10)
    .text(receipt.receiptNumber, 400, 54, { align: 'right', width: 150 });

  doc.y = 120;
  doc.fillColor('#0F172A').font('Helvetica-Bold').fontSize(11).text('Applicant & Transaction Details');
  doc.moveDown(0.5);

  const rows: Array<[string, string]> = [
    ['Applicant Reference', receipt.applicantRef],
    ['Applicant Full Name', receipt.applicantName],
    ['NIC Number', receipt.nicNumber],
    ['Destination Country', receipt.destinationCountry],
    ['Payment / Issue Date', new Date(receipt.paymentDate).toLocaleDateString()],
    ['Payment Method', receipt.paymentMethod.toUpperCase()],
    ['Transaction Reference', receipt.transactionReference || '-'],
    ['Milestone / Description', receipt.milestone || 'Recruitment Fee Payment'],
    ['Collected / Issued By', receipt.collectedByName],
  ];

  doc.font('Helvetica').fontSize(10);
  rows.forEach(([label, value]) => {
    const y = doc.y;
    doc.fillColor('#475569').text(label, 48, y, { width: 180 });
    doc.fillColor('#0F172A').font('Helvetica-Bold').text(value, 240, y);
    doc.font('Helvetica');
    doc.y = y + 20;
  });

  doc.moveDown(1);
  const boxY = doc.y;
  doc.rect(48, boxY, 500, 122).fill('#F8FAFC').stroke('#CBD5E1');
  doc.fillColor('#1E3A8A').font('Helvetica-Bold').fontSize(11).text('Financial Summary', 64, boxY + 12);

  const summaryRows: Array<[string, string, boolean?]> = [
    ['Approved Maximum Fee (SLBFE / Job Order)', `${receipt.currency} ${receipt.approvedMaxCharge.toLocaleString()}`],
    ['Total Amount Payable', `${receipt.currency} ${receipt.totalPayable.toLocaleString()}`],
    ['This Payment Amount', `${receipt.currency} ${receipt.amount.toLocaleString()}`, true],
    ['Total Paid to Date', `${receipt.currency} ${receipt.amountPaidToDate.toLocaleString()}`],
    ['Outstanding Balance', `${receipt.currency} ${receipt.outstandingBalance.toLocaleString()}`, true],
  ];

  let sy = boxY + 34;
  summaryRows.forEach(([label, val, bold]) => {
    doc.fillColor('#334155').font(bold ? 'Helvetica-Bold' : 'Helvetica').fontSize(10).text(label, 64, sy);
    doc.fillColor(bold ? '#1E3A8A' : '#0F172A').text(val, 350, sy, { align: 'right', width: 180 });
    sy += 17;
  });

  if (receipt.notes) {
    doc.y = boxY + 140;
    doc.fillColor('#475569').font('Helvetica-Bold').fontSize(9).text('Notes:');
    doc.font('Helvetica').text(receipt.notes);
  }

  doc
    .fillColor('#94A3B8')
    .font('Helvetica')
    .fontSize(8)
    .text(
      'This is a system-generated financial document from FEMS. Immutable audit record maintained.',
      48,
      doc.page.height - 60,
      { align: 'center', width: 500 }
    );

  doc.end();
}
