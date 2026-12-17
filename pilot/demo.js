const today = '2026-12-17'
const data = {
  areas:['A1','A2','A3','B1','B2','B3','B4','C1','C2'].map(code=>({code,zone:code[0]})),
  cycles:[
    ['01','A1','Pakcoy','12-05',18400,0,[['12-04',8100],['12-05',9700]]],
    ['02','B1','Selada','12-10',23000,0,[['12-11',20000]]],
    ['03','B2','Bayam hijau','12-16',15400,98,[['12-16',5200]]],
    ['04','A2','Kangkung','12-17',13800,156,[]],
    ['05','B3','Pakcoy','12-19',22100,170,[]],
    ['06','C1','Selada','12-24',26300,205,[]],
    ['07','A3','Bayam merah','12-30',9800,138,[]],
    ['08','C2','Pakcoy',null,null,110,[]]
  ].map(([id,area,crop,day,grams,remaining,entries])=>({
    id:'T'+id,area,crop,date:day && '2026-'+day,grams,remaining,active:remaining>0,
    harvests:entries.map(([day,grams])=>({date:'2026-'+day,grams}))
  })),
  issues:[{area:'B2',title:'Aliran air tersumbat',closed:false},{area:'C2',title:'Periksa kondisi daun',closed:false},{area:'A1',title:'Ganti selang',closed:true}]
}
if (typeof module !== 'undefined') module.exports = {data,today}
