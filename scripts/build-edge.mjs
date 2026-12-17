import {build} from 'esbuild';
await build({entryPoints:['server/api.mjs'],bundle:true,platform:'neutral',format:'esm',target:'es2022',minify:true,external:['npm:*'],mainFields:['module','main'],define:{'import.meta.env.VITE_DATA_MODE':'"supabase"'},tsconfig:'tsconfig.app.json',outfile:'supabase/functions/pagifarm-api/index.js'});
