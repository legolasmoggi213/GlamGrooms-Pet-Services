(() => {
  const buttons = [...document.querySelectorAll('[data-report-type]')];
  const downloadAllButton = document.querySelector('[data-report-all]');
  const paymentFilter = document.getElementById('report-payment-method');
  const startDateFilter = document.getElementById('report-start-date');
  const endDateFilter = document.getElementById('report-end-date');
  const message = document.getElementById('report-message');
  const reportWidths = {
    grooming: [22, 30, 24, 50, 40, 20, 28, 25, 30],
    hotel: [24, 30, 25, 32, 31, 31, 20, 24, 28, 28],
    walkin: [24, 30, 23, 50, 24, 25, 25, 25, 20, 27],
  };
  const reportHeaders = {
    grooming: ['Appointment ID', 'CUSTOMER', 'PET', 'SERVICES APPLIED', 'CHECK IN TIME', 'STATUS', 'PAYMENT TYPE', 'PAYMENT STATUS', 'PAYMENT TOTAL'],
    hotel: ['Reservation ID', 'Customer', 'Pet(s)', 'Room(s)', 'Check-in', 'Check-out', 'Status', 'Payment', 'Payment status', 'Amount (PHP)'],
    walkin: ['Transaction ID', 'Customer', 'Pet', 'Sale/items', 'Payment', 'Payment status', 'Amount (PHP)', 'Cash tendered', 'Change', 'Date'],
  };
  const titles = { grooming: 'Grooming', hotel: 'Hotel', walkin: 'Walk-in' };
  const reportTypes = ['grooming', 'hotel', 'walkin'];
  const paymentIndexes = { grooming: 6, hotel: 7, walkin: 4 };
  const amountIndexes = { grooming: 8, hotel: 9, walkin: 6 };

  const setMessage = (text, isError = false) => {
    if (!message) return;
    message.textContent = text;
    message.className = `reports-note${isError ? ' text-error' : ''}`;
  };

  const addPageHeading = (pdf, title, subtitle) => {
    const pageWidth = pdf.internal.pageSize.getWidth();
    pdf.setFillColor(32, 45, 50);
    pdf.rect(0, 0, pageWidth, 28, 'F');
    pdf.setTextColor(255, 255, 255);
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(17);
    pdf.text(title, 12, 12);
    pdf.setFont('helvetica', 'normal');
    pdf.setFontSize(8);
    pdf.setTextColor(238, 234, 220);
    pdf.text(subtitle, 12, 20);
    pdf.setTextColor(37, 50, 56);
    return 34;
  };

  const drawHeaderRow = (pdf, headers, widths, y) => {
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(7);
    pdf.setFillColor(32, 45, 50);
    pdf.setDrawColor(207, 211, 205);
    const headerLines = widths.map((width, index) => pdf.splitTextToSize(String(headers[index]), width - 4));
    const headerHeight = Math.max(12, ...headerLines.map((lines) => lines.length * 3.5 + 5));
    let x = 12;
    headerLines.forEach((lines, index) => {
      pdf.setFillColor(32, 45, 50);
      pdf.rect(x, y, widths[index], headerHeight, 'FD');
      pdf.setTextColor(255, 255, 255);
      pdf.text(lines, x + 2, y + 3.5, { lineHeightFactor: 1.05 });
      x += widths[index];
    });
    return y + headerHeight;
  };

  const drawRows = (pdf, report, type, y, subtitle) => {
    const widths = reportWidths[type];
    const pageHeight = pdf.internal.pageSize.getHeight();
    let rows = report.rows;
    if (!rows.length) rows = [['No records match the selected filters.', ...Array(report.headers.length - 1).fill('')]];

    rows.forEach((row, rowIndex) => {
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      const cellLines = row.map((value, index) => {
        const lines = pdf.splitTextToSize(String(value == null || value === '' ? '—' : value), widths[index] - 4);
        if (lines.length > 4) {
          lines.length = 4;
          lines[3] = `${String(lines[3]).slice(0, 3)}...`;
        }
        return lines;
      });
      const rowHeight = Math.max(8, ...cellLines.map((lines) => lines.length * 3.2 + 3));
      if (y + rowHeight > pageHeight - 14) {
        pdf.addPage();
        y = addPageHeading(pdf, report.title, subtitle);
        y = drawHeaderRow(pdf, report.headers, widths, y);
      }

      let x = 12;
      pdf.setDrawColor(220, 223, 218);
      row.forEach((_, index) => {
        if (rowIndex % 2 === 0) {
          pdf.setFillColor(250, 249, 245);
          pdf.rect(x, y, widths[index], rowHeight, 'F');
        }
        pdf.rect(x, y, widths[index], rowHeight, 'S');
        pdf.setTextColor(37, 50, 56);
        pdf.text(cellLines[index], x + 2, y + 4, { lineHeightFactor: 1.1 });
        x += widths[index];
      });
      y += rowHeight;
    });
    return y;
  };

  const addPageNumbers = (pdf) => {
    const totalPages = pdf.getNumberOfPages();
    for (let page = 1; page <= totalPages; page += 1) {
      pdf.setPage(page);
      const pageWidth = pdf.internal.pageSize.getWidth();
      const pageHeight = pdf.internal.pageSize.getHeight();
      pdf.setDrawColor(220, 223, 218);
      pdf.line(12, pageHeight - 9, pageWidth - 12, pageHeight - 9);
      pdf.setFont('helvetica', 'normal');
      pdf.setFontSize(7);
      pdf.setTextColor(102, 115, 122);
      pdf.text(`Glam Grooms Pet Spa & Hotel | Page ${page} of ${totalPages}`, 12, pageHeight - 5);
    }
  };

  const drawPaymentSummary = (pdf, y, counts, totals, title, subtitle) => {
    const pageHeight = pdf.internal.pageSize.getHeight();
    if (y + 8 > pageHeight - 14) {
      pdf.addPage();
      y = addPageHeading(pdf, title, subtitle);
    }
    const totalRecords = counts.CASH + counts['ONLINE PAYMENT'];
    pdf.setFont('helvetica', 'bold');
    pdf.setFontSize(8);
    pdf.setTextColor(37, 50, 56);
    pdf.text(
      `Records: ${totalRecords} | CASH: ${counts.CASH} (PHP ${totals.CASH.toFixed(2)}) | ONLINE PAYMENT: ${counts['ONLINE PAYMENT']} (PHP ${totals['ONLINE PAYMENT'].toFixed(2)})`,
      12,
      y + 3,
    );
  };

  const drawCombinedSummary = (pdf, reports, subtitle) => {
    let y = addPageHeading(pdf, 'Sales Summary', subtitle);
    const pageWidth = pdf.internal.pageSize.getWidth();
    const widths = [pageWidth - 24 - 3 * 58, 58, 58, 58];
    const headers = ['Category', 'Cash', 'Online Payment', 'Total'];
    const rows = reports.map((report) => {
      const summary = report.paymentSummary || { cash: 0, online: 0 };
      const cash = Number(summary.cash) || 0;
      const online = Number(summary.online) || 0;
      return [titles[report.type], cash, online, cash + online];
    });
    const grandTotal = rows.reduce((sum, row) => sum + row[3], 0);
    rows.push(['Total',
      rows.reduce((sum, row) => sum + row[1], 0),
      rows.reduce((sum, row) => sum + row[2], 0),
      grandTotal,
    ]);
    y = drawHeaderRow(pdf, headers, widths, y);
    rows.forEach((row, rowIndex) => {
      const rowHeight = 11;
      let x = 12;
      pdf.setFont('helvetica', rowIndex === rows.length - 1 ? 'bold' : 'normal');
      pdf.setFontSize(9);
      pdf.setDrawColor(220, 223, 218);
      row.forEach((value, cellIndex) => {
        if (rowIndex === rows.length - 1) pdf.setFillColor(234, 232, 220);
        else if (rowIndex % 2 === 0) pdf.setFillColor(250, 249, 245);
        if (rowIndex === rows.length - 1 || rowIndex % 2 === 0) pdf.rect(x, y, widths[cellIndex], rowHeight, 'F');
        pdf.rect(x, y, widths[cellIndex], rowHeight, 'S');
        pdf.setTextColor(37, 50, 56);
        const text = cellIndex === 0 ? value : `PHP ${Number(value).toLocaleString('en-PH', { minimumFractionDigits: 2, maximumFractionDigits: 2 })}`;
        pdf.text(text, x + 3, y + 7);
        x += widths[cellIndex];
      });
      y += rowHeight;
    });
  };

  const downloadReports = async (types, button) => {
    if (!window.jspdf || !window.jspdf.jsPDF) {
      setMessage('PDF export is unavailable. Check your connection, refresh, and try again.', true);
      return;
    }

    const filter = paymentFilter ? paymentFilter.value : 'all';
    const startDate = startDateFilter ? startDateFilter.value : '';
    const endDate = endDateFilter ? endDateFilter.value : '';
    if (startDate && endDate && startDate > endDate) {
      setMessage('The From date must be on or before the To date.', true);
      endDateFilter.focus();
      return;
    }
    const paymentLabel = filter === 'gcash' ? 'Online payments' : filter === 'cash' ? 'Cash only' : 'All payment methods';
    const dateRangeLabel = startDate || endDate
      ? `${startDate || 'Any date'} to ${endDate || 'Any date'}`
      : 'All dates';
    const isCombined = types.length > 1;
    button.disabled = true;
    setMessage(`Preparing ${isCombined ? 'all reports' : `the ${titles[types[0]]} report`} PDF...`);
    try {
      const { jsPDF } = window.jspdf;
      const subtitle = `${dateRangeLabel} | ${paymentLabel} | Generated ${new Date().toLocaleString()}`;
      const reports = [];
      let reportCount = 0;
      for (const type of types) {
        const query = new URLSearchParams({ type, paymentMethod: filter });
        if (startDate) query.set('startDate', startDate);
        if (endDate) query.set('endDate', endDate);
        const response = await fetch(`/api/v1/admin/reports?${query}`, {
          credentials: 'include',
          cache: 'no-store',
        });
        const report = await response.json();
        if (!response.ok) throw new Error(report.error || `Report request failed (${response.status}).`);
        const headers = reportHeaders[type].map((fallback, index) => String(report.headers?.[index] || fallback));
        reports.push({ ...report, headers, type });
        reportCount += report.rows.length;
      }
      const pdf = new jsPDF('l', 'mm', 'a4');
      if (isCombined) drawCombinedSummary(pdf, reports, subtitle);
      for (const [index, report] of reports.entries()) {
        if (isCombined || index > 0) pdf.addPage();
        const type = report.type;
        const headers = report.headers;
        let y = addPageHeading(pdf, report.title, subtitle);
        y = drawHeaderRow(pdf, headers, reportWidths[type], y);
        y = drawRows(pdf, { ...report, headers }, type, y, subtitle);

        const methodIndex = paymentIndexes[type];
        const amountIndex = amountIndexes[type];
        const totals = { CASH: 0, 'ONLINE PAYMENT': 0 };
        const counts = { CASH: 0, 'ONLINE PAYMENT': 0 };
        report.rows.forEach((row) => {
          const method = row[methodIndex];
          if (!Object.prototype.hasOwnProperty.call(totals, method)) return;
          totals[method] += Number(row[amountIndex]) || 0;
          counts[method] += 1;
        });
        drawPaymentSummary(pdf, y + 2, counts, totals, report.title, subtitle);
      }
      addPageNumbers(pdf);

      const date = new Date().toISOString().slice(0, 10);
      const rangeSuffix = startDate || endDate ? `-${startDate || 'any'}-to-${endDate || 'any'}` : '';
      const filenameFilter = filter === 'gcash' ? 'online' : filter;
      const reportName = isCombined ? 'all' : types[0];
      pdf.save(`${reportName}-report-${filenameFilter}-payments${rangeSuffix || `-${date}`}.pdf`);
      setMessage(`${isCombined ? 'All reports' : titles[types[0]]} PDF downloaded (${reportCount} ${reportCount === 1 ? 'record' : 'records'}).`);
    } catch (error) {
      setMessage(error.message || 'Unable to download the PDF.', true);
    } finally {
      button.disabled = false;
    }
  };

  buttons.forEach((button) => {
    button.addEventListener('click', () => downloadReports([button.dataset.reportType], button));
  });
  downloadAllButton?.addEventListener('click', () => downloadReports(reportTypes, downloadAllButton));

  document.addEventListener('DOMContentLoaded', () => {
    const params = new URLSearchParams(window.location.search);
    const type = params.get('type');
    const filter = params.get('paymentMethod');
    const startDate = params.get('startDate');
    const endDate = params.get('endDate');
    if (filter && paymentFilter && ['all', 'cash', 'gcash'].includes(filter)) paymentFilter.value = filter;
    if (startDate && startDateFilter) startDateFilter.value = startDate;
    if (endDate && endDateFilter) endDateFilter.value = endDate;
    if (params.get('download') !== '1' || !type) return;
    if (type === 'all') {
      downloadAllButton?.click();
      return;
    }
    const button = buttons.find((item) => item.dataset.reportType === type);
    if (button) button.click();
  });
})();
