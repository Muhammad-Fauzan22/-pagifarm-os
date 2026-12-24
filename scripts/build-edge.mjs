import {build} from 'esbuild';
await build({entryPoints:['server/api.mjs'],bundle:true,platform:'neutral',format:'esm',target:'es2022',minify:true,external:['npm:*'],mainFields:['module','main'],define:{'import.meta.env.VITE_DATA_MODE':'"supabase"','import.meta.env.VITE_SERVER_READY':'"19"'},tsconfig:'tsconfig.app.json',outfile:'supabase/functions/pagifarm-api/index.js'});
await build({entryPoints:['server/website.mjs'],bundle:true,minify:true,charset:'utf8',platform:'neutral',format:'esm',target:'es2022',external:['npm:*'],tsconfig:'tsconfig.app.json',outfile:'supabase/functions/pagifarm-website/index.js',
 plugins:[{name:'zod-npm',setup(b){b.onResolve({filter:/^zod$/},()=>({path:'npm:zod@4.6.7',external:true}));}}]});
await build({entryPoints:['server/push.mjs'],bundle:true,minify:true,charset:'utf8',platform:'neutral',format:'esm',target:'es2022',external:['npm:*'],outfile:'supabase/functions/pagifarm-push/index.js'});
