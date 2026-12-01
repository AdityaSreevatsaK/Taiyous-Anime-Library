// Synthetic, minimal two-sheet XLSX fixture; no real viewing history.
import { deflateRawSync } from 'node:zlib';
function crc32(buffer:Buffer){
  let c=0xffffffff;
  for(const byte of buffer){c^=byte;for(let i=0;i<8;i++)c=(c>>>1)^((c&1)?0xedb88320:0);}
  return (c^0xffffffff)>>>0;
}
function zip(files:Record<string,string>){
  const data:Buffer[]=[],central:Buffer[]=[];let offset=0;
  for(const [name,content] of Object.entries(files)){
    const n=Buffer.from(name),b=Buffer.from(content),packed=deflateRawSync(b),crc=crc32(b),local=Buffer.alloc(30),dir=Buffer.alloc(46);
    local.writeUInt32LE(0x04034b50,0);local.writeUInt16LE(20,4);local.writeUInt16LE(8,8);local.writeUInt32LE(crc,14);local.writeUInt32LE(packed.length,18);local.writeUInt32LE(b.length,22);local.writeUInt16LE(n.length,26);
    dir.writeUInt32LE(0x02014b50,0);dir.writeUInt16LE(20,4);dir.writeUInt16LE(20,6);dir.writeUInt16LE(8,10);dir.writeUInt32LE(crc,16);dir.writeUInt32LE(packed.length,20);dir.writeUInt32LE(b.length,24);dir.writeUInt16LE(n.length,28);dir.writeUInt32LE(offset,42);
    data.push(local,n,packed);central.push(dir,n);offset+=local.length+n.length+packed.length;
  }
  const dirs=Buffer.concat(central),end=Buffer.alloc(22);end.writeUInt32LE(0x06054b50,0);end.writeUInt16LE(Object.keys(files).length,8);end.writeUInt16LE(Object.keys(files).length,10);end.writeUInt32LE(dirs.length,12);end.writeUInt32LE(offset,16);
  return Buffer.concat([...data,dirs,end]);
}
const sheet=(title:string,rating:number)=>`<worksheet xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main"><sheetData><row r="1"><c r="A1" t="inlineStr"><is><t>Title</t></is></c><c r="B1" t="inlineStr"><is><t>Rating</t></is></c></row><row r="2"><c r="A2" t="inlineStr"><is><t>${title}</t></is></c><c r="B2" t="n"><v>${rating}</v></c></row></sheetData></worksheet>`;
export function sampleWorkbook(){
  return zip({
    '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Override PartName="/xl/workbook.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.sheet.main+xml"/><Override PartName="/xl/worksheets/sheet1.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/><Override PartName="/xl/worksheets/sheet2.xml" ContentType="application/vnd.openxmlformats-officedocument.spreadsheetml.worksheet+xml"/></Types>',
    '_rels/.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/officeDocument" Target="xl/workbook.xml"/></Relationships>',
    'xl/workbook.xml':'<workbook xmlns="http://schemas.openxmlformats.org/spreadsheetml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="First" sheetId="1" r:id="rId1"/><sheet name="Second" sheetId="2" r:id="rId2"/></sheets></workbook>',
    'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Type="http://schemas.openxmlformats.org/officeDocument/2006/relationships/worksheet" Target="worksheets/sheet2.xml"/></Relationships>',
    'xl/worksheets/sheet1.xml':sheet('First fictional anime',7),
    'xl/worksheets/sheet2.xml':sheet('Second fictional anime',9),
  });
}

export function personalWorkbook(){
 const ns='http://schemas.openxmlformats.org/spreadsheetml/2006/main';
 const headers=['Sl. No','Name','','Rewatch Value','Ending','Personal Opinion','Koi Content','Status'];
 const row=(n:number,values:string[],yellow=false)=>'<row r="'+n+'">'+values.map((value,i)=>'<c r="'+String.fromCharCode(65+i)+n+'" t="inlineStr"'+(yellow&&i===1?' s="1"':'')+'><is><t>'+value+'</t></is></c>').join('')+'</row>';
 const sheet=(rows:string[])=>'<worksheet xmlns="'+ns+'"><sheetData>'+row(1,headers)+rows.join('')+'</sheetData></worksheet>';
 return zip({
 '[Content_Types].xml':'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"/>',
 'xl/workbook.xml':'<workbook xmlns="'+ns+'" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships"><sheets><sheet name="First" sheetId="1" r:id="rId1"/><sheet name="Second" sheetId="2" r:id="rId2"/></sheets></workbook>',
 'xl/_rels/workbook.xml.rels':'<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Target="worksheets/sheet1.xml"/><Relationship Id="rId2" Target="worksheets/sheet2.xml"/></Relationships>',
 'xl/styles.xml':'<styleSheet xmlns="'+ns+'"><fills count="2"><fill><patternFill patternType="none"/></fill><fill><patternFill patternType="solid"><fgColor rgb="FFFFFF00"/></patternFill></fill></fills><cellXfs count="2"><xf fillId="0"/><xf fillId="1"/></cellXfs></styleSheet>',
 'xl/worksheets/sheet1.xml':sheet([row(3,['1','Fictional Arc','','Yes','','','Yup','Completed'],true),row(4,['2','','','','','','',''])]),
 'xl/worksheets/sheet2.xml':sheet([row(3,['1','FICTIONAL ARC','','','Safe','Synthetic note','Nope','Started']),row(4,['2','Other fictional arc','','','','','Idk',''])])
 });
}
