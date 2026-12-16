// Load the local browser build only when the owner requests a workbook.
import './vendor/exceljs-4.4.0.min.js';

export async function workbook(rows,labels) {
  const book = new window.ExcelJS.Workbook();
  const sheet = book.addWorksheet('Registrations', {
    views:[{state:'frozen',xSplit:1,ySplit:1,showGridLines:false}]
  });
  const headers = ['Email','Email verification','Account status','Registration',
    'Form submitted (UTC)','Registration confirmed (UTC)','Account created (UTC)',...labels,'Firebase user ID'];
  sheet.columns = headers.map((header,i)=>({header,width: i===0 ? 42 : i<7 ? 25 : Math.max(24,Math.min(42,header.length+5))}));
  const fill = argb => ({type:'pattern',pattern:'solid',fgColor:{argb}});
  const header = sheet.getRow(1);
  header.height = 54;
  header.eachCell(c=>{
    c.font = {name:'Calibri',size:11,bold:true,color:{argb:'FFFFFFFF'}};
    c.fill = fill('FF002548');
    c.alignment = {vertical:'middle',wrapText:true};
  });
  for (const r of rows) {
    // Strings are XLSX text cells, including values starting with formula characters.
    const values = [r.email,r.verification,r.state,r.registration,r.created,r.confirmed,r.joined,...r.answers,r.uid];
    const record = sheet.addRow(values.map(v=>v==null || v instanceof Date || typeof v==='number' ? v : String(v)));
    let lines=1;
    record.eachCell({includeEmpty:true}, (cell,i)=>{
      if (record.number%2===0) cell.fill = fill('FFF0F5FB');
      cell.font = {name:'Calibri',size:10,color:{argb:'FF0B1F3A'}};
      cell.alignment = {vertical:'middle',wrapText:true};
      if (cell.value instanceof Date) cell.numFmt = 'yyyy-mm-dd hh:mm:ss';
      if (typeof cell.value === 'string') {
        const width = sheet.getColumn(i).width - 4;
        lines = Math.max(lines,cell.value.split('\n').reduce((n,s)=>n+Math.ceil(s.length/width),0));
      }
    });
    record.height = Math.min(405, 12 + lines*16);
    record.getCell(2).fill = fill(({Verified:'FFDCF5E7',Unverified:'FFFFE9BB',Unavailable:'FFE6E9EE'})[r.verification]);
  }
  sheet.autoFilter = {from:{row:1,column:1},to:{row:rows.length+1,column:headers.length}};
  return new Blob([await book.xlsx.writeBuffer()], {type:'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet'});
}
