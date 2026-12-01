export type LegalSection = {
  heading: string;
  paragraphs: string[];
};

export type LegalContent = {
  title: string;
  updated: string;
  intro: string;
  sections: LegalSection[];
};

export function legalContentFor(
  content: Record<"en" | "id", LegalContent>,
  locale: string,
): LegalContent {
  return locale === "id" ? content.id : content.en;
}

export const privacyContent: Record<"en" | "id", LegalContent> = {
  en: {
    title: "Privacy Policy",
    updated: "Last updated: 1 December 2026",
    intro:
      "Ergane is a human resources information system (HRIS) template. This policy explains what data Ergane collects when you use it, and what happens to that data.",
    sections: [
      {
        heading: "What Ergane is",
        paragraphs: [
          "Ergane is a portfolio and learning project: a reusable HRIS template, not a commercial service. It ships with a demo company, PT Contoh Sejahtera, whose people and records are fictional. Do not enter real personal data about other people unless you have their permission and a real reason to do so.",
        ],
      },
      {
        heading: "Data we collect",
        paragraphs: [
          "When you sign in with Google, Google shares your name, email address, and profile picture with Ergane. Company administrators may also enter employee information: names, email addresses, job titles, departments, attendance records, leave requests, and payroll figures. Ergane also stores small technical preferences on your device: your language, your theme choice, and a session cookie that keeps you signed in.",
        ],
      },
      {
        heading: "How we use it",
        paragraphs: [
          "Your Google account information is used only to sign you in and to check that your email is registered with a company using Ergane. Employee information is used only for the HR features of the app: attendance, leave, payroll, and recruitment. Ergane does not use your data for advertising, and it does not sell your data.",
        ],
      },
      {
        heading: "Google Sign-In",
        paragraphs: [
          "Sign-in is handled by Google. Ergane never sees or stores your Google password. You can revoke Ergane's access to your Google account at any time from your Google account settings; revoking access signs you out of Ergane.",
        ],
      },
      {
        heading: "Where your data lives",
        paragraphs: [
          "Ergane is hosted on Vercel and its database runs on Neon (PostgreSQL) in Singapore. Your data stays in that database and is not copied anywhere else, except for the service providers needed to run the app: hosting, the database, and Google Sign-In.",
        ],
      },
      {
        heading: "Cookies",
        paragraphs: [
          "Ergane uses a session cookie to keep you signed in (it expires after 7 days without use), a cookie for your language preference, and local storage for your theme preference. It does not use advertising or tracking cookies.",
        ],
      },
      {
        heading: "Sharing and disclosure",
        paragraphs: [
          "Ergane does not share your data with third parties except the providers listed above, and except when required by law. Demo data can be wiped by an administrator using the confirm-first demo reset, which deletes the demo company and everything in it.",
        ],
      },
      {
        heading: "Your choices and deletion",
        paragraphs: [
          "If you want your account or your data deleted, ask your company administrator, or contact us at the address below. Deleting a company removes its employees, users, invitations, and records.",
        ],
      },
      {
        heading: "Children",
        paragraphs: [
          "Ergane is a workplace tool and is not intended for children.",
        ],
      },
      {
        heading: "Changes to this policy",
        paragraphs: [
          "This policy may change as Ergane grows. The date at the top shows the latest version; continued use of Ergane after a change means you accept the new policy.",
        ],
      },
      {
        heading: "Contact",
        paragraphs: [
          "Questions about this policy: alzamakbar2510@gmail.com.",
        ],
      },
    ],
  },
  id: {
    title: "Kebijakan Privasi",
    updated: "Terakhir diperbarui: 1 Desember 2026",
    intro:
      "Ergane adalah template sistem informasi sumber daya manusia (HRIS). Kebijakan ini menjelaskan data apa yang dikumpulkan Ergane saat Anda menggunakannya, dan apa yang terjadi dengan data tersebut.",
    sections: [
      {
        heading: "Tentang Ergane",
        paragraphs: [
          "Ergane adalah proyek portofolio dan pembelajaran: template HRIS yang dapat dipakai ulang, bukan layanan komersial. Ergane dilengkapi perusahaan demo, PT Contoh Sejahtera, yang orang dan datanya bersifat fiktif. Jangan memasukkan data pribadi orang lain kecuali Anda memiliki izin dan alasan yang jelas.",
        ],
      },
      {
        heading: "Data yang kami kumpulkan",
        paragraphs: [
          "Saat Anda masuk dengan Google, Google membagikan nama, alamat email, dan foto profil Anda kepada Ergane. Administrator perusahaan juga dapat memasukkan data karyawan: nama, alamat email, jabatan, departemen, catatan kehadiran, pengajuan cuti, dan angka penggajian. Ergane juga menyimpan preferensi teknis kecil di perangkat Anda: bahasa, pilihan tema, dan cookie sesi yang membuat Anda tetap masuk.",
        ],
      },
      {
        heading: "Cara kami menggunakan data",
        paragraphs: [
          "Informasi akun Google Anda hanya digunakan untuk masuk dan memeriksa bahwa email Anda terdaftar di perusahaan yang memakai Ergane. Data karyawan hanya digunakan untuk fitur HR di aplikasi: kehadiran, cuti, penggajian, dan rekrutmen. Ergane tidak menggunakan data Anda untuk iklan, dan tidak menjual data Anda.",
        ],
      },
      {
        heading: "Masuk dengan Google",
        paragraphs: [
          "Proses masuk ditangani oleh Google. Ergane tidak pernah melihat atau menyimpan kata sandi Google Anda. Anda dapat mencabut akses Ergane ke akun Google Anda kapan saja dari pengaturan akun Google; pencabutan akses akan mengeluarkan Anda dari Ergane.",
        ],
      },
      {
        heading: "Tempat data disimpan",
        paragraphs: [
          "Ergane di-hosting di Vercel dan databasenya berjalan di Neon (PostgreSQL) di Singapura. Data Anda tetap berada di database tersebut dan tidak disalin ke tempat lain, kecuali kepada penyedia layanan yang dibutuhkan untuk menjalankan aplikasi: hosting, database, dan Google Sign-In.",
        ],
      },
      {
        heading: "Cookie",
        paragraphs: [
          "Ergane memakai cookie sesi agar Anda tetap masuk (berlaku 7 hari tanpa aktivitas), cookie untuk preferensi bahasa, dan penyimpanan lokal untuk preferensi tema. Ergane tidak memakai cookie iklan atau pelacak.",
        ],
      },
      {
        heading: "Pembagian dan pengungkapan",
        paragraphs: [
          "Ergane tidak membagikan data Anda kepada pihak ketiga kecuali penyedia layanan di atas, dan kecuali bila diwajibkan oleh hukum. Data demo dapat dihapus oleh administrator melalui reset demo, yang menghapus perusahaan demo beserta seluruh isinya.",
        ],
      },
      {
        heading: "Pilihan dan penghapusan data",
        paragraphs: [
          "Jika Anda ingin akun atau data Anda dihapus, mintalah kepada administrator perusahaan Anda, atau hubungi kami di alamat di bawah. Menghapus sebuah perusahaan juga menghapus karyawan, pengguna, undangan, dan catatannya.",
        ],
      },
      {
        heading: "Anak-anak",
        paragraphs: [
          "Ergane adalah alat untuk tempat kerja dan tidak ditujukan untuk anak-anak.",
        ],
      },
      {
        heading: "Perubahan kebijakan",
        paragraphs: [
          "Kebijakan ini dapat berubah seiring berkembangnya Ergane. Tanggal di atas menunjukkan versi terbaru; terus menggunakan Ergane setelah perubahan berarti Anda menerima kebijakan baru.",
        ],
      },
      {
        heading: "Kontak",
        paragraphs: [
          "Pertanyaan tentang kebijakan ini: alzamakbar2510@gmail.com.",
        ],
      },
    ],
  },
};

export const termsContent: Record<"en" | "id", LegalContent> = {
  en: {
    title: "Terms of Service",
    updated: "Last updated: 1 December 2026",
    intro:
      "These terms govern your use of Ergane. By signing in, you agree to them.",
    sections: [
      {
        heading: "What Ergane is",
        paragraphs: [
          "Ergane is a portfolio and learning project: a reusable HRIS template provided as-is. Features may change or break without notice, and the demo company and its data are fictional.",
        ],
      },
      {
        heading: "Accounts",
        paragraphs: [
          "Sign-in is by Google account only; there are no passwords stored in Ergane. You can only sign in if your email is registered with a company using Ergane, or if you hold a valid invitation. A company administrator can deactivate your account at any time, which blocks future sign-ins. You are responsible for keeping your Google account secure.",
        ],
      },
      {
        heading: "Acceptable use",
        paragraphs: [
          "Use Ergane lawfully and only for its intended purpose: managing your company's HR data. Do not try to access other companies' data, interfere with the service, or enter real personal data about other people without their permission.",
        ],
      },
      {
        heading: "Your content",
        paragraphs: [
          "Data entered into Ergane belongs to the company that entered it. That company is responsible for the accuracy and legality of its data.",
        ],
      },
      {
        heading: "Demo data",
        paragraphs: [
          "The demo company is fictional and can be reset at any time, which permanently deletes it and everything in it. Do not rely on demo data; it is there to try the product.",
        ],
      },
      {
        heading: "Availability",
        paragraphs: [
          "Ergane runs on free-tier hosting and comes with no uptime guarantee. It may be unavailable during maintenance or when the hosting provider has problems.",
        ],
      },
      {
        heading: "Liability",
        paragraphs: [
          "Ergane is provided as-is, without warranties of any kind. To the extent permitted by law, we are not liable for data loss, downtime, or any damages from using the app.",
        ],
      },
      {
        heading: "Changes to these terms",
        paragraphs: [
          "These terms may change as Ergane grows. Continued use after a change means you accept the new terms.",
        ],
      },
      {
        heading: "Governing law and contact",
        paragraphs: [
          "These terms are governed by the laws of Indonesia. Questions: alzamakbar2510@gmail.com.",
        ],
      },
    ],
  },
  id: {
    title: "Syarat Layanan",
    updated: "Terakhir diperbarui: 1 Desember 2026",
    intro:
      "Syarat ini mengatur penggunaan Ergane. Dengan masuk, Anda menyetujuinya.",
    sections: [
      {
        heading: "Tentang Ergane",
        paragraphs: [
          "Ergane adalah proyek portofolio dan pembelajaran: template HRIS yang dapat dipakai ulang dan disediakan apa adanya. Fitur dapat berubah atau rusak tanpa pemberitahuan, dan perusahaan demo beserta datanya bersifat fiktif.",
        ],
      },
      {
        heading: "Akun",
        paragraphs: [
          "Masuk hanya menggunakan akun Google; tidak ada kata sandi yang disimpan di Ergane. Anda hanya dapat masuk jika email Anda terdaftar di perusahaan yang memakai Ergane, atau jika Anda memegang undangan yang masih berlaku. Administrator perusahaan dapat menonaktifkan akun Anda kapan saja, yang memblokir masuk berikutnya. Anda bertanggung jawab menjaga keamanan akun Google Anda.",
        ],
      },
      {
        heading: "Penggunaan yang dapat diterima",
        paragraphs: [
          "Gunakan Ergane secara sah dan hanya untuk tujuan yang dimaksudkan: mengelola data HR perusahaan Anda. Jangan mencoba mengakses data perusahaan lain, mengganggu layanan, atau memasukkan data pribadi orang lain tanpa izin mereka.",
        ],
      },
      {
        heading: "Konten Anda",
        paragraphs: [
          "Data yang dimasukkan ke Ergane adalah milik perusahaan yang memasukkannya. Perusahaan tersebut bertanggung jawab atas keakuratan dan keabsahan datanya.",
        ],
      },
      {
        heading: "Data demo",
        paragraphs: [
          "Perusahaan demo bersifat fiktif dan dapat direset kapan saja, yang menghapusnya secara permanen beserta seluruh isinya. Jangan mengandalkan data demo; data itu ada untuk mencoba produk.",
        ],
      },
      {
        heading: "Ketersediaan",
        paragraphs: [
          "Ergane berjalan di hosting gratis dan tidak memberikan jaminan waktu aktif. Layanan dapat tidak tersedia saat pemeliharaan atau saat penyedia hosting bermasalah.",
        ],
      },
      {
        heading: "Tanggung jawab",
        paragraphs: [
          "Ergane disediakan apa adanya, tanpa jaminan apa pun. Sejauh diizinkan oleh hukum, kami tidak bertanggung jawab atas kehilangan data, waktu tidak aktif, atau kerugian apa pun akibat penggunaan aplikasi ini.",
        ],
      },
      {
        heading: "Perubahan syarat",
        paragraphs: [
          "Syarat ini dapat berubah seiring berkembangnya Ergane. Terus menggunakan layanan setelah perubahan berarti Anda menerima syarat yang baru.",
        ],
      },
      {
        heading: "Hukum yang berlaku dan kontak",
        paragraphs: [
          "Syarat ini diatur oleh hukum Indonesia. Pertanyaan: alzamakbar2510@gmail.com.",
        ],
      },
    ],
  },
};
