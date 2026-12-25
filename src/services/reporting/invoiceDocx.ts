import { SLOGAN } from '@/domain/brand';
import {strToU8,zipSync} from 'fflate';
import type {InvoiceDocument} from '@/domain/invoiceDocument';
import {formatCurrency} from '@/utils/format';

const DARK='14532D',GREEN='1E7934',SOFT='E7F3E7',MUTED='5C6C62',LINE='CDDBD0';
// Word menolak berkas yang memuat karakter kendali, jadi karakter itu dibuang.
const esc=(s:string)=>[...s].filter(c=>c>=' '||c==='\t').join('').replace(/&/g,'&amp;').replace(/</g,'&lt;').replace(/>/g,'&gt;').replace(/"/g,'&quot;');
type Style={bold?:boolean;color?:string;size?:number;align?:'left'|'right'|'center';after?:number;keep?:boolean};
const run=(text:string,s:Style)=>text.split('\n').map((t,i)=>`<w:r><w:rPr>${s.bold?'<w:b/>':''}<w:color w:val="${s.color??'172B21'}"/><w:sz w:val="${(s.size??10)*2}"/></w:rPr>${i?'<w:br/>':''}<w:t xml:space="preserve">${esc(t)}</w:t></w:r>`).join('');
const p=(text:string,s:Style={})=>`<w:p><w:pPr>${s.keep?'<w:keepNext/>':''}<w:spacing w:before="0" w:after="${s.after??60}"/><w:jc w:val="${s.align??'left'}"/></w:pPr>${run(text,s)}</w:p>`;
const cell=(inner:string,width:number,o:{fill?:string;span?:number}={})=>`<w:tc><w:tcPr><w:tcW w:w="${width}" w:type="dxa"/>${o.span?`<w:gridSpan w:val="${o.span}"/>`:''}${o.fill?`<w:shd w:val="clear" w:color="auto" w:fill="${o.fill}"/>`:''}<w:vAlign w:val="center"/></w:tcPr>${inner}</w:tc>`;
const row=(cells:string,header=false)=>`<w:tr><w:trPr><w:cantSplit/>${header?'<w:tblHeader/>':''}</w:trPr>${cells}</w:tr>`;
const table=(widths:number[],rows:string,lines=true,indent=0)=>{const edge=(n:string)=>`<w:${n} w:val="${lines?'single':'nil'}" w:sz="4" w:space="0" w:color="${LINE}"/>`;
 return `<w:tbl><w:tblPr><w:tblW w:w="${widths.reduce((a,b)=>a+b,0)}" w:type="dxa"/><w:tblInd w:w="${indent}" w:type="dxa"/><w:tblBorders>${['top','left','bottom','right','insideH','insideV'].map(edge).join('')}</w:tblBorders><w:tblLayout w:type="fixed"/><w:tblCellMar><w:top w:w="60" w:type="dxa"/><w:left w:w="100" w:type="dxa"/><w:bottom w:w="60" w:type="dxa"/><w:right w:w="100" w:type="dxa"/></w:tblCellMar></w:tblPr><w:tblGrid>${widths.map(w=>`<w:gridCol w:w="${w}"/>`).join('')}</w:tblGrid>${rows}</w:tbl>`;};
const image=(cx:number,cy:number)=>`<w:p><w:pPr><w:spacing w:after="0"/><w:jc w:val="right"/></w:pPr><w:r><w:drawing><wp:inline distT="0" distB="0" distL="0" distR="0"><wp:extent cx="${cx}" cy="${cy}"/><wp:docPr id="1" name="Logo" descr="Logo Pagi Farm"/><a:graphic xmlns:a="http://schemas.openxmlformats.org/drawingml/2006/main"><a:graphicData uri="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:pic xmlns:pic="http://schemas.openxmlformats.org/drawingml/2006/picture"><pic:nvPicPr><pic:cNvPr id="1" name="logo.png"/><pic:cNvPicPr/></pic:nvPicPr><pic:blipFill><a:blip r:embed="rId1"/><a:stretch><a:fillRect/></a:stretch></pic:blipFill><pic:spPr><a:xfrm><a:off x="0" y="0"/><a:ext cx="${cx}" cy="${cy}"/></a:xfrm><a:prstGeom prst="rect"><a:avLst/></a:prstGeom></pic:spPr></pic:pic></a:graphicData></a:graphic></wp:inline></w:drawing></w:r></w:p>`;
const FULL=10206; // lebar isi A4 dengan tepi 15 mm
/** Berkas Word dari model yang sama dengan PDF, supaya angkanya tidak pernah berbeda. */
export function renderInvoiceDocx(m:InvoiceDocument,logo?:string):Uint8Array{
 const W=[600,3906,1500,1000,1500,1700],head=['No','Item','Satuan','Qty','Harga','Subtotal'],at=(i:number)=>i>=3?'right' as const:i===0?'center' as const:'left' as const;
 let no=0;const band=(text:string,align:'left'|'right')=>row(cell(p(text,{bold:true,color:DARK,align,after:0}),FULL,{fill:SOFT,span:6}));
 const body=m.sections.flatMap(s=>[...(s.heading?[band(s.heading,'left')]:[]),...s.rows.map(r=>row([String(++no),r.detail?r.name+'\n'+r.detail:r.name,r.unit,r.quantity,r.unitPrice,r.subtotal].map((t,i)=>cell(p(t,{align:at(i),after:0}),W[i])).join(''))),...(s.subtotalIdr!==undefined?[band('Total pesanan '+formatCurrency(s.subtotalIdr),'right')]:[])]).join('');
 const facts=(title:string,rows:[string,string][])=>p(title,{bold:true,color:GREEN,size:9})+rows.map(([k,v])=>p(k+': '+v,{size:9.5,after:30})).join('');
 const left=[m.dueLabel,...m.paymentLines,...m.notes].filter(Boolean);
 const xml=[
  table([7800,2406],row(cell(p(m.category,{bold:true,color:DARK,size:18})+p(m.title,{bold:true,color:GREEN,size:12})+p('No. '+m.number,{color:MUTED,after:0}),7800)+cell(logo?image(1008000,1076400):p(''),2406)),false),
  p('',{after:80}),...(m.inactive?[p('FAKTUR TIDAK AKTIF: '+m.statusLabel,{bold:true,color:'A02319'})]:[]),
  table([5103,5103],row(cell(facts('Ditagihkan kepada',m.billedTo),5103)+cell(facts('Data invoice',[...m.meta,['Status bayar',m.statusLabel]]),5103)),false),p('',{after:80}),
  table(W,row(head.map((t,i)=>cell(p(t,{bold:true,color:'FFFFFF',align:at(i),after:0}),W[i],{fill:DARK})).join(''),true)+(body||row(cell(p('Rincian item tidak tersedia untuk faktur ini.',{color:MUTED,align:'center',after:0}),FULL,{span:6})))),p('',{after:80}),
  table([2900,2300],m.totals.map(t=>row([t.label,formatCurrency(t.amountIdr)].map((x,i)=>cell(p(x,{bold:t.emphasis,color:t.emphasis?DARK:undefined,align:i?'right':'left',after:0,keep:true}),i?2300:2900,{fill:t.emphasis?SOFT:undefined})).join(''))).join(''),false,FULL-5200),p('',{after:80}),
  ...(m.benefits.length?[p('Fasilitas yang didapat',{bold:true,color:GREEN,size:9}),...m.benefits.map(b=>p('✓ '+b,{size:9.5,after:30})),p('',{after:60})]:[]),
  table([6400,3806],row(cell(left.length?p('DETAIL PEMBAYARAN',{bold:true,color:GREEN,size:9})+left.map(t=>p(t,{size:9.5,after:30})).join(''):p(''),6400)+cell(p('Hormat kami,',{after:1100})+p(m.signer,{bold:true,after:0}),3806)),false),
 ].join('');
 const NS='xmlns:w="http://schemas.openxmlformats.org/wordprocessingml/2006/main" xmlns:r="http://schemas.openxmlformats.org/officeDocument/2006/relationships" xmlns:wp="http://schemas.openxmlformats.org/drawingml/2006/wordprocessingDrawing"',DECL='<?xml version="1.0" encoding="UTF-8" standalone="yes"?>',REL='http://schemas.openxmlformats.org/officeDocument/2006/relationships';
 const files:Record<string,Uint8Array>={
  '[Content_Types].xml':strToU8(DECL+'<Types xmlns="http://schemas.openxmlformats.org/package/2006/content-types"><Default Extension="rels" ContentType="application/vnd.openxmlformats-package.relationships+xml"/><Default Extension="xml" ContentType="application/xml"/><Default Extension="png" ContentType="image/png"/><Override PartName="/word/document.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.document.main+xml"/><Override PartName="/word/styles.xml" ContentType="application/vnd.openxmlformats-officedocument.wordprocessingml.styles+xml"/></Types>'),
  '_rels/.rels':strToU8(`${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId1" Type="${REL}/officeDocument" Target="word/document.xml"/></Relationships>`),
  'word/_rels/document.xml.rels':strToU8(`${DECL}<Relationships xmlns="http://schemas.openxmlformats.org/package/2006/relationships"><Relationship Id="rId2" Type="${REL}/styles" Target="styles.xml"/>${logo?`<Relationship Id="rId1" Type="${REL}/image" Target="media/logo.png"/>`:''}</Relationships>`),
  'word/styles.xml':strToU8(`${DECL}<w:styles ${NS}><w:docDefaults><w:rPrDefault><w:rPr><w:rFonts w:ascii="Arial" w:hAnsi="Arial" w:cs="Arial"/><w:sz w:val="20"/><w:lang w:val="id-ID"/></w:rPr></w:rPrDefault></w:docDefaults><w:style w:type="paragraph" w:default="1" w:styleId="Normal"><w:name w:val="Normal"/></w:style></w:styles>`),
  'word/document.xml':strToU8(`${DECL}<w:document ${NS}><w:body>${xml}${p('',{after:120})}${p(SLOGAN,{color:GREEN,size:9,align:'center',after:0})}<w:sectPr><w:pgSz w:w="11906" w:h="16838"/><w:pgMar w:top="850" w:right="850" w:bottom="850" w:left="850" w:header="400" w:footer="400" w:gutter="0"/></w:sectPr></w:body></w:document>`),
 };
 if(logo)files['word/media/logo.png']=Uint8Array.from(atob(logo.slice(logo.indexOf(',')+1)),c=>c.charCodeAt(0));
 return zipSync(files);
}
