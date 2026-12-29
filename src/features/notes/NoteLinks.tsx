import { ExternalLink, Paperclip, Plus, X } from 'lucide-react';
import { Button, Input } from '@/components/ui';
import { webLink, type Attachment } from '@/domain/noteCard';

export function NoteLinks({links}: {links: Attachment[]}) {
  if (!links.length) return null;
  return <ul aria-label="Lampiran" className="mt-2 space-y-1">
    {links.map(({name,url},i) => {
      const target = webLink(url);
      if (!target) return null;
      return <li key={i}>
        <a className="flex min-h-10 items-center gap-2 rounded-input border border-line bg-surface px-2 py-1.5 text-sm text-forest hover:underline"
           href={target.href} target="_blank" rel="noopener noreferrer" title={url} draggable={false}>
          <Paperclip size={15} className="shrink-0"/>
          <span className="min-w-0 flex-1 [overflow-wrap:anywhere]">
            {name || target.hostname}
            <span className="block truncate text-xs text-ink-secondary">{name ? target.hostname : target.pathname + target.search}</span>
          </span>
          <ExternalLink size={14} className="shrink-0"/>
        </a>
      </li>;
    })}
  </ul>;
}

export function LinkEditor({links, change}: {links: Attachment[]; change: (links: Attachment[]) => void}) {
  const update = (index:number, patch:Partial<Attachment>) =>
    change(links.map((item,i) => i === index ? {...item,...patch} : item));
  return <fieldset className="min-w-0 space-y-2">
    <legend className="text-sm font-semibold text-ink">Lampiran</legend>
    {links.map(({url,name},i) => <div key={i} className="space-y-2 rounded-input border border-line bg-surface-subtle p-3">
      <div className="flex items-end gap-1">
        <Input label={'Tautan '+(i+1)} inputMode="url" autoCapitalize="none" autoCorrect="off" spellCheck={false}
          placeholder="https://…" value={url} onChange={e=>update(i,{url:e.target.value})}/>
        <Button size="sm" variant="ghost" aria-label={'Lepas lampiran '+(i+1)} onClick={()=>change(links.filter((_,j)=>j!==i))}><X size={16}/></Button>
      </div>
      <Input label={'Nama lampiran '+(i+1)+' (opsional)'} maxLength={100} placeholder="Misalnya, foto kondisi tanaman"
        value={name} onChange={e=>update(i,{name:e.target.value})}/>
    </div>)}
    <Button variant="outline" size="sm" onClick={()=>change([...links,{url:'',name:''}])}>
      {links.length?<Plus size={15}/>:<Paperclip size={15}/>} Tambah tautan
    </Button>
    <p className="text-xs text-ink-secondary">Tempel tautan foto, dokumen, atau halaman web. Izin akses file tetap diatur di sumbernya.</p>
  </fieldset>;
}
