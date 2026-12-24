export interface BlogPost {
  slug: string;
  title: string;
  /** Tanggal terbit ISO 8601. */
  date: string;
  category: string;
  tags: string[];
  excerpt: string;
  cover: string;
  coverAlt: string;
  /** Isi artikel, satu string per paragraf. */
  content: string[];
}

/**
 * Artikel jurnal internal Reven Leather.
 * Metadata, judul, tanggal, cover, dan isi diselaraskan dengan arsip reven.id.
 * Urutan terbaru lebih dulu, mengikuti daftar arsip.
 */
export const BLOG_POSTS: readonly BlogPost[] = [
  {
    slug: "reven-berpartisipasi-di-pesta-wirausaha-surabaya-2023",
    title: "Reven Berpartisipasi di Pesta Wirausaha Surabaya 2023",
    date: "2023-06-18T12:00:00.000Z",
    category: "Event",
    tags: ["Pesta Wirausaha", "Surabaya", "TDA"],
    excerpt:
      "Acara ini merupakan hasil kolaborasi antara Pemerintah Kota Surabaya dengan TDA Surabaya yang menghadirkan lebih dari 10 narasumber nasional, pengusaha lokal, dan juga puluhan mentor yang profesional di bidangnya.",
    cover:
      "https://img.berdu.my.id/img/1200/uxm9lsluyiyk8jep/hZkE6xTmect24AhZknavtBxfhLbVXQLS7X9hwd6sQ.jpg",
    coverAlt: "Reven Leather di Pesta Wirausaha Surabaya 2023",
    content: [
      "Setelah sukses menggelar Pesta Wirausaha Nasional di Bandung bulan Januari (21–22/1) yang lalu, Komunitas Tangan di Atas (TDA) melanjutkan perjalanannya ke kota Surabaya. Kegiatan rutin yang dilakukan di berbagai kota di Indonesia itu kini bertajuk “Meet the Investor” dan digelar sejak tanggal 5 sampai 7 Mei 2023 di Balai Pemuda Surabaya.",
      "Seperti temanya, agenda ini bertujuan untuk mempertemukan para pelaku Usaha Mikro, Kecil, dan Menengah (UMKM) dengan investor agar usaha mereka bisa lebih maju lagi. Menurut Febri Nazuka, Ketua TDA Surabaya, ada juga kegiatan mentoring bisnis yang memungkinkan pengusaha muda bisa belajar dan bertanya langsung kepada mentor.",
      "“Seluruh pelaku usaha yang berkumpul, juga mendapatkan informasi pengembangan bisnis hingga transfer ilmu dari mentor yang sudah ahli di bidangnya. Dengan adanya mentoring ini, pelaku usaha baru tidak perlu melakukan kesalahan yang sama dialami oleh mentor,” paparnya. Selain itu, ajang ini juga merupakan kesempatan bagi antaranggota maupun para pelaku usaha di Indonesia untuk bersilaturahmi dan juga berjejaring.",
      "Acara ini merupakan hasil kolaborasi antara Pemerintah Kota Surabaya dengan TDA Surabaya yang menghadirkan lebih dari 10 narasumber nasional, pengusaha lokal, dan juga puluhan mentor yang profesional di bidangnya. Beberapa tokoh nasional yang hadir sebagai narasumber yaitu Wali Kota Surabaya Eri Cahyadi, Ketua Dekranasda Surabaya Rini Indriyani, serta Mantan Menteri BUMN Dahlan Iskan.",
      "Setelah berpartisipasi di Pesta Wirausaha Nasional (PWN) 2023 di Bandung, Reven kembali hadir di Pesta Wirausaha Surabaya 2023. Tim Reven mengusung produk-produk Reven & Alona Leather ke Kota Pahlawan dan mendapat sambutan yang cukup baik dari para pengunjung.",
      "Gerai Reven tidak hanya dikunjungi oleh masyarakat umum, tetapi juga tokoh-tokoh seperti Dahlan Iskan, Kepala Dinas Lingkungan Hidup Kota Surabaya Agus Hebi Djuniantoro, serta YouTuber kanal Kasih Solusi Deryansha Azhary. Dalam kunjungan singkatnya, Dahlan Iskan mengapresiasi produk Reven. “Wah, ini produk Indonesia? Hebat sudah bisa produksi sebagus ini,” ucapnya.",
      "Sampai jumpa di event-event selanjutnya!",
    ],
  },
  {
    slug: "reven-turut-meramaikan-pesta-wirausaha-nasional-2023-di-bandung",
    title: "Reven Turut Meramaikan Pesta Wirausaha Nasional 2023 di Bandung",
    date: "2023-05-17T12:00:00.000Z",
    category: "Event",
    tags: ["PWN 2023", "Bandung", "wirausaha"],
    excerpt:
      "Reven Leather turut hadir di Pesta Wirausaha Nasional (PWN) 2023 yang dilaksanakan di Bandung. Kehadiran Reven di PWN disambut baik oleh Reven People di sana. Bahkan ada beberapa pengunjung yang jauh-jauh datang dari luar kota demi bisa mampir ke booth Reven. Salut!",
    cover:
      "https://img.berdu.my.id/img/1200/uxm9lsluyiyk8jep/hwmcL0MS40OxibfhwTiutvLgkX0GKnQuWFPkVNnbwjfA.jpg",
    coverAlt: "Booth Reven Leather di Pesta Wirausaha Nasional 2023 Bandung",
    content: [
      "Pesta Wirausaha Nasional 2023 yang digelar di Youth Sport Centre, Arcamanik, Bandung, pada 21—22 Januari 2023 berjalan lancar. Acara kewirausahaan tahunan yang dihelat oleh Komunitas Tangan Di Atas itu bertajuk Recover and Grow Together untuk membangkitkan kembali semangat para pelaku usaha setelah dihantam badai pandemi. Ada puluhan booth yang diisi berbagai produk UMKM mulai dari makanan, aksesoris, hingga fesyen.",
      "Sejumlah tokoh nasional seperti Jusuf Kalla, Sandiaga Uno, Ridwan Kamil, Yana Mulyana, serta banyak pengusaha besar lainnya turut hadir untuk memberi inspirasi, motivasi, juga ilmu-ilmu bisnis terkini.",
      "Komunitas Tangan Di Atas (TDA) adalah komunitas wirausahawan yang dibentuk pada 2006 oleh Badroni Yuzirman dan enam pengusaha lainnya. Hingga saat ini, Komunitas TDA memiliki 31 ribu anggota dari usaha mikro, kecil, menengah, dan besar yang tersebar di seluruh Indonesia, Perth, Canberra, Mesir, serta Arab Saudi.",
      "Pesta Wirausaha Nasional (PWN) adalah salah satu agenda rutin yang diadakan komunitas TDA. Acara ini merupakan media belajar, berkumpul, berkolaborasi, dan berjejaring bagi para wirausahawan. Tidak hanya member TDA, acara ini juga diramaikan oleh akademisi, korporasi bisnis, komunitas, pemerintah, media, juga masyarakat umum.",
      "Reven Leather turut hadir di Pesta Wirausaha Nasional (PWN) 2023 yang dilaksanakan di Bandung. Kehadiran Reven di PWN disambut baik oleh Reven People di sana. Bahkan ada beberapa pengunjung yang jauh-jauh datang dari luar kota demi bisa mampir ke booth Reven. Salut!",
      "Selain hadir di PWN, campaign #RevenGoesToBandung juga merupakan momen special launching Sagara Waistbag. Tas keren berbahan kulit crazy horse yang terbaik di kelasnya ini hadir dengan desain kasual dan manly. Waist bag ini cocok untuk berbagai aktivitas dan tentu membuat penampilan semakin paripurna!",
      "Jadi, setelah Bandung, kira-kira Reven Leather perlu tur ke kota mana lagi, nih, Bro?",
    ],
  },
  {
    slug: "hardiknas-2023-dari-reven-untuk-para-pejuang-pendidikan",
    title: "Hardiknas 2023: Dari Reven untuk Para Pejuang Pendidikan",
    date: "2023-05-14T12:00:00.000Z",
    category: "Cerita Komunitas",
    tags: ["Hardiknas", "pendidikan", "berbagi"],
    excerpt:
      "Reven sebagai jenama lokal dari Kota Malang memilih untuk merayakan Hardiknas 2023 dengan cara yang berbeda: berbagi sepatu kepada para pejuang pendidikan.",
    cover:
      "https://img.berdu.my.id/img/1200/uxm9lsluyiyk8jep/hFeUEeNQAZp6IJhF9NxfnYYeEO9xzScCMDoZU5kizsg.jpg",
    coverAlt: "Hardiknas 2023: Dari Reven untuk Para Pejuang Pendidikan",
    content: [
      "Diperingati setiap tanggal 2 Mei, Hari Pendidikan Nasional tahun ini digelar dengan tema “Bergerak Bersama Semarakkan Merdeka Belajar”. Menteri Pendidikan, Kebudayaan, Riset, dan Teknologi Republik Indonesia juga mencanangkan bulan Mei tahun 2023 sebagai bulan Merdeka Belajar.",
      "Artinya, seluruh instansi pusat, daerah, satuan pendidikan, serta kantor perwakilan Republik Indonesia di luar negeri diimbau untuk menyelenggarakan aktivitas/kegiatan untuk memeriahkan Hari Pendidikan Nasional Tahun 2023 dan bulan Merdeka Belajar 2023 secara kreatif, menjaga dan membangkitkan semangat belajar, serta mendorong pelibatan dan partisipasi publik.",
      "Perayaan Hardiknas tidak melulu dengan upacara bendera atau mengenakan pakaian adat Nusantara. Reven sebagai jenama lokal dari Kota Malang memilih untuk merayakan Hardiknas 2023 dengan cara yang berbeda: berbagi sepatu kepada para pejuang pendidikan. Tepat pada Hari Pendidikan Nasional 2023 yang jatuh pada hari Selasa (2/5), tim Reven bertandang ke beberapa sekolah di Kecamatan Gedangan, Kabupaten Malang, Jawa Timur.",
      "Gerakan sosial berbagi sepatu kulit ini merupakan bentuk apresiasi kepada para tenaga pendidik yang berjuang di wilayah Malang Selatan. Tidak hanya guru, tenaga kebersihan juga mendapatkan apresiasi karena senantiasa menjaga kenyamanan para siswa untuk belajar.",
      "“Kami terima kasih banyak atas pemberian motivasinya, atas dukungannya,” ucap salah satu pendidik.",
      "Selain sebagai bentuk apresiasi, Reven juga ingin berbagi energi positif kepada khalayak yang lebih luas. Sebelum Hari Pendidikan Nasional 2023 ini, Reven juga melakukan gerakan berbagi sepatu di Pasar Besar Kota Malang, Stasiun Kotabaru, Ijen, Kayutangan, Universitas Negeri Malang, serta Pasar Bululawang dalam gerakan sosial Ramadhan #SemuaBerhakMenang.",
      "Sebanyak lebih dari 40 pasang sepatu kulit gratis diterima oleh masyarakat berbagai kalangan, mulai dari pedagang, tukang parkir, hingga pengendara yang kebetulan melintas. Gerakan-gerakan sosial ini merupakan upaya Reven untuk lebih dekat dan tumbuh dengan seluruh komponen masyarakat.",
    ],
  },
  {
    slug: "reven-leather-x-nocturnal-cabin-a-collaboration-you-didn-t-know-you-needed",
    title: "Reven Leather x Nocturnal Cabin: A Collaboration You Didn’t Know You Needed",
    date: "2023-01-12T12:00:00.000Z",
    category: "Kolaborasi",
    tags: ["kolaborasi", "Nocturnal Cabin", "vintage"],
    excerpt:
      "Kolaborasi Reven Leather dan Nocturnal Cabin memadukan leather goods dengan rugged look untuk para pencinta vintage culture.",
    cover:
      "https://img.berdu.my.id/img/1200/uxm9lsluyiyk8jep/hvtfHDEBsbDaiwyhvt5ZKGo0lLWA6XRTq4EesBQtldA.jpg",
    coverAlt: "Reven Leather x Nocturnal Cabin: A Collaboration You Didn’t Know You Needed",
    content: [
      "Tak ada yang bisa menandingi kombinasi leather goods dengan rugged look. Itulah kenapa kolaborasi antara Reven Leather dan Nocturnal Cabin terjadi. Reven Leather yang mengusung produk-produk aksesori pria dari kulit sapi asli, dan Nocturnal Cabin yang konsisten tampil maskulin dengan perpaduan kemeja flanel, sepatu bot kulit, dan denim. Sempurna, bukan?",
      "Nocturnal Cabin adalah sebuah komunitas di Bandung yang didirikan pada 2018. Mereka mendeskripsikan dirinya sebagai pencinta “vintage culture” yang terlihat jelas dari aktivitas dan outfit hariannya. Mereka seringkali bertualang ke hutan untuk berkemah dan memasak, serta menghabiskan waktu di kabin yang super nyaman dan aesthetic. Ah, tentunya aktivitas seru itu semakin lengkap dengan outfit khas rugged look. Rasanya seperti kembali ke tahun 80-an!",
      "Kerja sama antara Reven Leather dari Malang dan Nocturnal Cabin dari Bandung adalah salah satu cara untuk meningkatkan minat masyarakat terhadap produk-produk lokal berkualitas. Selain itu, kolaborasi antara dua komunitas ini adalah sarana yang tepat untuk memperluas pasar, berjejaring, sekaligus berbagi wawasan terkait industri kulit, mengingat di sana banyak juga pengrajin kulit dan komunitas pecinta kulit.",
      "Kapan, nih, launching hasil kerja samanya? Eits, sudah gak sabar, ya? Tenang, semuanya masih dalam proses! Makanya, pastikan kamu follow akun Instagram Reven Leather di @revenleather dan akun Instagram Nocturnal Cabin di @nocturnal_cabin biar gak ketinggalan infonya. See you soon, Bro!",
    ],
  },
  {
    slug: "desain-stylish-terbuat-dari-kulit-asli",
    title: "Desain stylish terbuat dari kulit asli",
    date: "2021-05-25T12:00:00.000Z",
    category: "Panduan Kulit",
    tags: ["kulit sapi", "desain", "awet"],
    excerpt:
      "Bahan yang kami pilih adalah kulit sapi jawa asli yang sudah tidak diragukan kualitasnya.",
    cover: "/hero/briefcase.jpg",
    coverAlt: "Tas kulit sapi asli Reven Leather",
    content: [
      "Bahan yang kami pilih adalah kulit sapi jawa asli yang sudah tidak diragukan kualitasnya, bahkan kami berani menggaransi jika produk yang kami buat bukan dari kulit asli, uang akan kami kembalikan 3x lipat.",
      "Sebagai gambaran, kulit sapi asli tentu akan awet walau terkena air ataupun dibakar dengan korek api. Warnanya tidak mudah luntur dan pudar jika terpapar sinar matahari.",
      "Sangat cocok untuk kamu yang memiliki aktivitas padat di luar ruangan, dan tentu akan tampak elegan untuk kamu yang suka dengan penampilan mewah dengan menggunakan produk kulit sapi asli.",
    ],
  },
  {
    slug: "produk-kulit-asli",
    title: "Produk Kulit Asli",
    date: "2021-05-25T12:00:00.000Z",
    category: "Panduan Kulit",
    tags: ["kulit asli", "handmade", "Reven Leather"],
    excerpt:
      "Kenapa memilih Reven Leather adalah langkah yang tepat untuk upgrade style Anda? Dibuat oleh tangan terampil berpengalaman yang mengedepankan kualitas dan style.",
    cover: "/hero/slingbag.jpg",
    coverAlt: "Slingbag kulit asli buatan tangan Reven Leather",
    content: [
      "Kenapa memilih Reven Leather adalah langkah yang tepat untuk upgrade style Anda?",
      "Dibuat oleh tangan terampil berpengalaman yang mengedepankan kualitas dan style.",
    ],
  },
];

export const BLOG_CATEGORIES: readonly string[] = Array.from(
  new Set(BLOG_POSTS.map((post) => post.category)),
);

/** Cari satu artikel berdasarkan slug. Mengembalikan undefined bila tidak ada. */
export function findBlogPost(slug: string | undefined): BlogPost | undefined {
  if (!slug) return undefined;
  return BLOG_POSTS.find((post) => post.slug === slug);
}

/** Artikel lain untuk blok rekomendasi di halaman baca. */
export function getRelatedPosts(slug: string, limit = 3): BlogPost[] {
  const others = BLOG_POSTS.filter((post) => post.slug !== slug);
  const sameCategory = others.filter((post) => post.category === findBlogPost(slug)?.category);
  const rest = others.filter((post) => !sameCategory.includes(post));
  return [...sameCategory, ...rest].slice(0, limit);
}

/** Artikel sebelum/berikutnya dalam urutan daftar arsip. */
export function getAdjacentPosts(slug: string): { prev?: BlogPost; next?: BlogPost } {
  const index = BLOG_POSTS.findIndex((post) => post.slug === slug);
  if (index === -1) return {};
  return {
    prev: index > 0 ? BLOG_POSTS[index - 1] : undefined,
    next: index < BLOG_POSTS.length - 1 ? BLOG_POSTS[index + 1] : undefined,
  };
}
