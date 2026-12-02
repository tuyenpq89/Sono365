/* Browser export module. ExcelJS 4.4.0 is loaded only when exporting. */
(function (root) {
  'use strict';
  let libraryPromise;
  function loadLibrary() {
    if (root.ExcelJS) return Promise.resolve(root.ExcelJS);
    if (!libraryPromise) libraryPromise = new Promise((resolve, reject) => {
      const script = document.createElement('script');
      script.src = 'https://cdn.jsdelivr.net/npm/exceljs@4.4.0/dist/exceljs.min.js';
      script.onload = () => root.ExcelJS ? resolve(root.ExcelJS) : reject(new Error('ExcelJS unavailable'));
      script.onerror = () => reject(new Error('ExcelJS download failed'));
      document.head.appendChild(script);
    }).catch(error => { libraryPromise = null; throw error; });
    return libraryPromise;
  }
  const amount = value => Number.isFinite(Number(value)) ? Number(value) : 0;
  const text = value => value === undefined || value === null ? '' : String(value);
  const excelDate = value => /^\d{4}-\d{2}-\d{2}$/.test(value || '') && !Number.isNaN(Date.parse(value)) ? new Date(value + 'T00:00:00Z') : text(value);
  async function normalizeImage(value) {
    if (!/^data:image\//.test(value || '')) return null;
    const type = value.match(/^data:image\/(png|jpeg|jpg|gif);base64,/i);
    if (type) return { base64: value, extension: type[1].toLowerCase().replace('jpg', 'jpeg') };
    if (typeof document === 'undefined') throw new Error('Unsupported proof image format');
    const image = new Image(); image.src = value;
    await image.decode();
    const canvas = document.createElement('canvas');
    canvas.width = image.naturalWidth; canvas.height = image.naturalHeight;
    canvas.getContext('2d').drawImage(image, 0, 0);
    return { base64: canvas.toDataURL('image/png'), extension: 'png' };
  }
  async function build(ExcelJS, data) {
    const english = data.language === 'en';
    const L = (vi, en) => english ? en : vi;
    const debts = data.debts || [], contacts = data.contacts || [];
    const remaining = data.getRemaining || (d => Math.max(0, amount(d.principal) - amount(d.paidAmount)));
    const status = data.getStatus || (d => remaining(d) <= 0 ? 'paid' : d.dueDate && d.dueDate < data.today ? 'overdue' : 'active');
    const statusLabel = d => ({ paid:L('Đã tất toán','Settled'),overdue:L('Quá hạn','Overdue'),upcoming:L('Sắp đến hạn','Due soon'),active:L('Đang theo dõi','Active') }[status(d)] || text(status(d)));
    const typeLabel = d => d.type === 'receivable' ? L('Phải thu','Receivable') : L('Phải trả','Payable');
    const wb = new ExcelJS.Workbook(); wb.creator = 'SoNo365'; wb.created = new Date();
    wb.calcProperties.fullCalcOnLoad = true;
    const summary = wb.addWorksheet(L('Tong hop','Summary'));
    const ledger = wb.addWorksheet(L('So cong no','Debt ledger'));
    const payments = wb.addWorksheet(L('Lich su thu tra','Payments'));
    const addressBook = wb.addWorksheet(L('Danh ba','Contacts'));
    const proofs = wb.addWorksheet(L('Bang chung','Proofs'));
    const moneyFormat = '#,##0;[Red](#,##0);0';
    function title(sheet, label, count) {
      sheet.getColumn(1).width = 2;
      sheet.mergeCells(2, 2, 2, count + 1);
      sheet.getCell('B2').value = label;
      sheet.getCell('B2').font = { name:'Calibri', size:14, bold:true, color:{argb:'FF1D4ED8'} };
      sheet.getCell('B3').value = data.shopName || 'SoNo365';
      sheet.getCell('B4').value = L('Ngày xuất: ','Export date: ') + data.today + L(' · Đơn vị tiền: VND',' · Currency: VND');
      sheet.views = [{ state:'frozen', ySplit:6, xSplit:0 }];
      sheet.pageSetup = { paperSize:9, orientation:'landscape',fitToPage:true,fitToWidth:1,fitToHeight:0,printTitlesRow:'1:6' };
    }
    function table(sheet, label, headers, rows, widths) {
      title(sheet, label, headers.length);
      sheet.getRow(6).values = [null, ...headers];
      rows.forEach(values => sheet.addRow([null, ...values]));
      const end = Math.max(6, 6 + rows.length);
      sheet.autoFilter = { from:{row:6,column:2}, to:{row:end,column:headers.length+1} };
      headers.forEach((_,i) => sheet.getColumn(i+2).width = widths[i] || 20);
      sheet.eachRow((row, index) => {
        row.height = index === 6 ? 32 : index > 6 ? 30 : 22;
        row.eachCell((cell, column) => {
          if (index > 4 && column > 1) {
            cell.font = {name:'Calibri',size:10,bold:index===6,color:{argb:index===6?'FFFFFFFF':'FF0F172A'}};
            cell.alignment = {vertical:'middle',wrapText:true};
            if (index === 6 || index % 2 === 0) cell.fill = {type:'pattern',pattern:'solid',fgColor:{argb:index===6?'FF1D4ED8':'FFF1F5F9'}};
          }
        });
      });
      sheet.pageSetup.printArea = `B2:${sheet.getColumn(headers.length+1).letter}${end}`;
    }
    const evidence = [];
    const ledgerRows = debts.map((d,i) => {
      if (d.proofImage || d.proof_path) evidence.push({ kind:L('Khoản nợ','Debt'), debtId:d.id, recordId:d.id, name:d.partyName, date:d.startDate, image:d.proofImage || d.proof_path });
      return [i+1,text(d.id),typeLabel(d),text(d.partyName),text(d.phone),text(d.category),amount(d.principal),amount(d.paidAmount),amount(remaining(d)),amount(d.interestRate)/100,amount(d.minPayment),excelDate(d.startDate),excelDate(d.dueDate),statusLabel(d),text(d.note),d.bookmarked?L('Có','Yes'):L('Không','No'),(d.payments||[]).length,(d.proofImage||d.proof_path)?L('Xem tab Bằng chứng','See Proofs sheet'):''];
    });
    table(ledger,L('SỔ CÔNG NỢ ĐẦY ĐỦ','COMPLETE DEBT LEDGER'),[
      L('STT','No.'),'ID',L('Loại','Type'),L('Đối tác','Partner'),L('Số điện thoại','Phone number'),L('Phân nhóm','Category'),L('Nợ gốc (VND)','Principal (VND)'),L('Đã thu/trả (VND)','Paid / Collected (VND)'),L('Còn lại (VND)','Outstanding (VND)'),L('Lãi suất/năm','Annual interest rate'),L('Trả tối thiểu/tháng (VND)','Monthly minimum (VND)'),L('Ngày phát sinh','Start date'),L('Hạn thanh toán','Due date'),L('Trạng thái','Status'),L('Ghi chú','Notes'),L('Ghim','Bookmarked'),L('Số giao dịch','Transaction count'),L('Bằng chứng','Proof')
    ],ledgerRows,[8,28,16,30,20,22,22,22,22,18,25,16,16,20,55,14,16,28]);
    [8,9,10,12].forEach(c => ledger.getColumn(c).numFmt = moneyFormat);
    ledger.getColumn(11).numFmt = '0.00%'; [13,14].forEach(c => ledger.getColumn(c).numFmt='dd/mm/yyyy');
    [3,6].forEach(c => ledger.getColumn(c).numFmt='@');
    const ledgerEnd = 6 + debts.length;
    const totalRow=ledger.getRow(ledgerEnd+2); totalRow.getCell(2).value=L('TỔNG CỘNG','TOTAL');
    [8,9,10,12].forEach(c => {
      const letter=ledger.getColumn(c).letter;
      totalRow.getCell(c).value={formula:debts.length?`SUM(${letter}7:${letter}${ledgerEnd})`:'0',result:ledgerRows.reduce((sum,row)=>sum+amount(row[c-2]),0)};
      if (!debts.length) totalRow.getCell(c).value = 0;
      totalRow.getCell(c).numFmt=moneyFormat; totalRow.getCell(c).font={name:'Calibri',size:10,bold:true};
    });
    const paymentRows=[];
    debts.forEach(d => (d.payments||[]).forEach(p => {
      paymentRows.push([text(p.id),text(d.id),text(d.partyName),text(d.phone),typeLabel(d),excelDate(p.date),amount(p.amount),text(p.method),text(p.note),(p.proofImage||p.proof_path)?L('Xem tab Bằng chứng','See Proofs sheet'):'']);
      if (p.proofImage || p.proof_path) evidence.push({kind:L('Giao dịch','Payment'),debtId:d.id,recordId:p.id,name:d.partyName,date:p.date,image:p.proofImage||p.proof_path});
    }));
    table(payments,L('LỊCH SỬ THU / TRẢ','PAYMENT HISTORY'),['ID',L('ID khoản nợ','Debt ID'),L('Đối tác','Partner'),L('Số điện thoại','Phone number'),L('Loại','Type'),L('Ngày giao dịch','Date'),L('Số tiền (VND)','Amount (VND)'),L('Phương thức','Method'),L('Ghi chú','Notes'),L('Bằng chứng','Proof')],paymentRows,[28,28,30,20,16,18,22,22,55,28]);
    payments.getColumn(5).numFmt='@';payments.getColumn(7).numFmt='dd/mm/yyyy';payments.getColumn(8).numFmt=moneyFormat;
    table(addressBook,L('DANH BẠ','CONTACTS'),['ID',L('Tên liên hệ','Contact name'),L('Số điện thoại','Phone number'),L('Phân nhóm','Category')],contacts.map(c=>[text(c.id),text(c.name),text(c.phone),text(c.category)]),[28,36,22,26]);addressBook.getColumn(4).numFmt='@';
    table(proofs,L('ẢNH VÀ BẰNG CHỨNG','IMAGES AND PROOFS'),[L('Loại','Type'),L('ID khoản nợ','Debt ID'),L('ID bản ghi','Record ID'),L('Đối tác','Partner'),L('Ngày','Date'),L('Ảnh / Đường dẫn','Image / Path')],evidence.map(p=>[p.kind,text(p.debtId),text(p.recordId),text(p.name),excelDate(p.date),/^data:image\//.test(p.image)?'':text(p.image)]),[18,28,28,30,18,60]);
    proofs.getColumn(6).numFmt='dd/mm/yyyy';
    for (let i=0;i<evidence.length;i++) {
      const image = await normalizeImage(evidence[i].image);
      if (!image) continue;
      const imageId=wb.addImage(image); const row=i+7;
      proofs.getRow(row).height=120;
      proofs.addImage(imageId,{tl:{col:6.05,row:row-1+.05},ext:{width:240,height:145},editAs:'oneCell'});
    }
    const rec=debts.filter(d=>d.type==='receivable').reduce((sum,d)=>sum+amount(remaining(d)),0);
    const pay=debts.filter(d=>d.type==='payable').reduce((sum,d)=>sum+amount(remaining(d)),0);
    const ledgerRange=(col)=>`'${ledger.name}'!${col}7:${col}${Math.max(7,ledgerEnd)}`;
    const recName=typeLabel({type:'receivable'}),payName=typeLabel({type:'payable'});
    const summaryRows=[
      [L('Số khoản công nợ','Debt count'),debts.length],
      [L('Tổng phải thu (VND)','Total receivables (VND)'),{formula:`SUMIF(${ledgerRange('D')},"${recName}",${ledgerRange('J')})`,result:rec}],
      [L('Tổng phải trả (VND)','Total payables (VND)'),{formula:`SUMIF(${ledgerRange('D')},"${payName}",${ledgerRange('J')})`,result:pay}],
      [L('Vị thế nợ ròng (VND)','Net debt position (VND)'),{formula:'C8-C9',result:rec-pay}],
      [L('Tổng giao dịch','Transaction count'),paymentRows.length],
      [L('Số liên hệ','Contact count'),contacts.length],
      [L('Số ảnh / bằng chứng','Image / Proof count'),evidence.length],
      [L('Phạm vi','Scope'),L('Toàn bộ dữ liệu, gồm khoản đã tất toán; không áp dụng bộ lọc màn hình.','All data including settled debts; screen filters are not applied.')],
      [L('Lưu ý lãi','Interest note'),L('Số dư xuất theo sổ; lãi suất là thông tin, không cộng lãi dự phóng vào số dư.','Balances follow the ledger; forecast interest is not added to outstanding balances.')]
    ];
    if (!debts.length) [1,2,3].forEach(i => summaryRows[i][1] = 0);
    table(summary,L('TỔNG HỢP CÔNG NỢ','DEBT SUMMARY'),[L('Chỉ tiêu','Metric'),L('Giá trị','Value')],summaryRows,[40,95]);
    [8,9,10].forEach(r => summary.getCell(r,3).numFmt=moneyFormat);
    summary.getRow(14).height=42;summary.getRow(15).height=42;
    wb.views=[{activeTab:0}];
    return wb;
  }
  async function toBuffer(data) {
    const ExcelJS = await loadLibrary();
    const wb = await build(ExcelJS, data);
    return wb.xlsx.writeBuffer();
  }
  async function download(data) {
    const buffer = await toBuffer(data);
    const blob=new Blob([buffer],{type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
    const url=URL.createObjectURL(blob);const a=document.createElement('a');a.href=url;a.download=`SoNo365_CongNo_${data.today}.xlsx`;document.body.appendChild(a);a.click();a.remove();setTimeout(()=>URL.revokeObjectURL(url),30000);
  }
  const api={build,toBuffer,download};
  if (typeof module !== 'undefined' && module.exports) module.exports=api;
  else root.SoNoExcel=api;
})(typeof window !== 'undefined' ? window : globalThis);
