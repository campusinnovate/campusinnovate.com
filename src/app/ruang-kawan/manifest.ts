import type { MetadataRoute } from 'next';

export default function manifest():MetadataRoute.Manifest{return{
  name:'Ruang Kawan · Campus Innovate',short_name:'Ruang Kawan',description:'Workspace internal Kawan Inovasi.',
  start_url:'/ruang-kawan/dashboard/',scope:'/ruang-kawan/',display:'standalone',background_color:'#f6f5f1',theme_color:'#04326a',
  icons:[{src:'/assets/brand/ruang-kawan-192.png',sizes:'192x192',type:'image/png',purpose:'any'},{src:'/assets/brand/ruang-kawan-512.png',sizes:'512x512',type:'image/png',purpose:'any'},{src:'/assets/brand/ruang-kawan.svg',sizes:'any',type:'image/svg+xml',purpose:'any'}],
};}
