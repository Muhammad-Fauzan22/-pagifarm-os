const test=require('node:test'), assert=require('node:assert/strict'), fn=require('./model.js')
const row={area:'01',active:true,remaining:8,date:'2028-02-29',grams:750,id:'A',harvests:[{date:'2028-02-08',grams:44},{date:'2028-03-01',grams:10}]}
const data={areas:[{zone:'utara',code:'01'}],cycles:[row],issues:[]}
const run=(patch={},day='2028-02-29')=>fn({...data,cycles:[{...row,...patch}]},'utara',day)
test('Tanggal kabisat dan alokasi minggu',()=>assert.deepEqual(run().weeks,[[0,0],[0,44],[0,0],[0,0],[750,0]]))
test('Target bulan lalu, aktual bulan ini',()=>assert.equal(run({},'2028-03-01').actual,10))
test('Tanggal null tetap menyumbang aktual',()=>assert.equal(run({date:null}).actual,44))
test('Bobot null tidak masuk antrean',()=>assert.deepEqual(run({grams:null}).queue,[]))
test('Siklus tutup tidak menyumbang populasi',()=>assert.equal(run({active:false}).plants,0))
test('Jadwal bulan depan tetap terlihat',()=>assert.deepEqual(run({},'2028-01-30').queue,['A']))
test('Area tanpa siklus',()=>assert.equal(fn({...data,cycles:[]},'*','2028-02-29').areas,1))
test('Isolasi area di luar master',()=>assert.equal(run({area:'lain'}).actual,0))
