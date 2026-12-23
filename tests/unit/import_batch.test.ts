import {test,expect} from 'vitest';
import {zipSync,strToU8} from 'fflate';
import {readTable} from '@/features/import/readFile';
import {validateBatch} from '@/domain/importBatch';
test('CSV mapping, quotes, duplicate and invalid customer',()=>{
 const rows=readTable(strToU8('kategori,nama,kontak,telepon,termin_hari\nRETAIL,"A, B",,0812,12'),false,'customers');
 expect(rows[0]).toEqual(['A, B','RETAIL','','0812','12']);
 expect(validateBatch('customers',[...rows,...rows],[],[]).map(v=>!!v.error)).toEqual([false,true]);
 expect(validateBatch('customers',rows,[{name:'a, b'}],[])[0].error).toMatch(/Duplikat/);
});
test('xlsx text, numeric, formulas and extra sheets',()=>{
 const row=(v:string[],i:number)=>'<row>'+v.map((s,j)=>'<c r="'+String.fromCharCode(65+j)+i+'" t="inlineStr"><is><t>'+s+'</t></is></c>').join('')+'</row>';
 const grid='<worksheet><sheetData>'+row(['kode','nama','zona','tipe','kapasitas'],1)+row(['A1','Area','A','NFT','40'],2)+'</sheetData></worksheet>';
 const pack=(g:string)=>zipSync({'xl/worksheets/sheet1.xml':new Uint8Array(strToU8(g))});
 const rows=readTable(pack(grid),true,'areas');expect(validateBatch('areas',rows,[],[])[0].error).toBe('');
 expect(()=>readTable(pack(grid.replace('<is>','<f>1</f><is>')),true,'areas')).toThrow(/rumus/);
 expect(()=>readTable(zipSync({'xl/worksheets/sheet1.xml':new Uint8Array(strToU8(grid)),'xl/worksheets/sheet2.xml':new Uint8Array(strToU8(grid))}),true,'areas')).toThrow(/satu lembar/);
});
