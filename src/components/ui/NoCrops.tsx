import {useCanVisit} from '@/app/router/useVisit';
import {MissingData} from './MissingData';
/** Pilihan sayuran kosong karena menu Komoditas belum diisi. */
export function NoCrops(){
 const may=useCanVisit()('/komoditas');
 return <MissingData text={may?'Belum ada komoditas, jadi sayurannya belum bisa dipilih.':'Belum ada komoditas. Minta pengelola kebun mengisinya di menu Komoditas.'} to={may?'/komoditas':undefined} label="Tambah di menu Komoditas"/>;
}
