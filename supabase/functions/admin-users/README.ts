// Supabase Edge Function Template: admin-users
// Digunakan untuk membuat akun karyawan / reset sandi secara aman di sisi server.
// JANGAN PERNAH meletakkan SUPABASE_SERVICE_ROLE_KEY di kode frontend (VITE_*).
//
// Deployment (hanya setelah review keamanan):
//   supabase functions deploy admin-users
//
// Environment variables server-side:
//   SUPABASE_URL
//   SUPABASE_ANON_KEY
//   SUPABASE_SERVICE_ROLE_KEY

export const ADMIN_USERS_CONTRACT = {
  route: '/functions/v1/admin-users',
  allowedCallerRole: 'OWNER',
  actions: ['create_user', 'deactivate_user', 'assign_role', 'send_password_reset'],
  securityNotes: [
    'Verifikasi JWT pemanggil menggunakan SUPABASE_ANON_KEY dan cek role OWNER di staff_profiles.',
    'Cegah penurunan peran / penonaktifan pemilik aktif terakhir.',
    'Catat setiap mutasi pengguna ke tabel audit_logs.',
    'Jangan mengembalikan kata sandi plaintext atau token internal.',
  ],
};
