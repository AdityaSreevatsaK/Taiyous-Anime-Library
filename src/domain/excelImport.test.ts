import { describe,expect,it } from 'vitest';
import { sheetToTable,validateWorkbookZip } from './excelImport';
describe('Excel import limits',()=>{
  it('normalises headers, numeric scores, dates, blanks and short rows',()=>{
    expect(sheetToTable([[' Title ','Rating','Date'],['Example',9,new Date('2020-01-01')],['Other'],[null,null,null]])).toEqual({headers:['Title','Rating','Date'],rows:[['Example','9','2020-01-01T00:00:00.000Z'],['Other','','']]});
  });
  it('rejects excessive dimensions and non-workbook files',async()=>{
    expect(()=>sheetToTable([Array(41).fill('x')])).toThrow();
    expect(()=>sheetToTable(Array.from({length:1002},()=>['x']))).toThrow();
    await expect(validateWorkbookZip(new Blob(['not an excel file']))).rejects.toThrow();
  });
});
