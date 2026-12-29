import type {WorkRow} from '@/domain/worktables';
import type {NoteColor} from '@/domain/notebook';
import {readCard} from '@/domain/noteCard';

const colors:Record<NoteColor,string>={putih:'transparent',kuning:'#F9DD46',hijau:'#3E9B4F',biru:'#3F7FC4',merah:'#D0574E'};
export const noteTint=(color:unknown)=>({background:'color-mix(in oklab, '+(colors[color as NoteColor]??'transparent')+' 18%, var(--pf-surface))'});

export function noteItem(row: WorkRow) {
  const data=readCard(String(row.values.body));
  const name=String(row.values.title)||data.body.split('\n')[0].replace(/^\[( |x)\] ?/,'')||data.links[0]?.name||'Catatan';
  return {row,data,name};
}
