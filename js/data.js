"use strict";
window.Sirah = window.Sirah || {};
    /* =====================================================================
       0. STRUKTUR DATA SIAP-HOSTING (DEFAULT_MATERI + opsional ./materi.json)
       Jika dibuka lewat http/https, skrip mencoba mengambil ./materi.json.
       Jika dibuka offline lewat file://, 0 fetch dipanggil (0 error konsol).
       ===================================================================== */
    const DEFAULT_MATERI = {
      meta: {
        title: "Jejak Sirah — Rihlah 3D",
        subtitle: "Museum Virtual & Rihlah 3D — 100% Offline",
        version: "2.0"
      },
      outfits: [
        { id: "salaf",   nama: "Santri Salaf",      hat: "peci",    hatCol: [0.10, 0.09, 0.09], top: [0.95, 0.93, 0.89], bot: [0.11, 0.36, 0.25], sash: null,               prop: null,      swatch: "#1c5c40", desc: "Baju putih, sarung hijau tua, peci hitam." },
        { id: "ustadz",  nama: "Ustadz / Kyai",     hat: "imamah",  hatCol: [0.96, 0.94, 0.89], top: [0.92, 0.87, 0.76], bot: [0.86, 0.80, 0.68], sash: [0.18, 0.42, 0.28], prop: "staff",   swatch: "#e6dac2", desc: "Jubah krem, sorban putih-hijau, tongkat." },
        { id: "gaul",    nama: "Santri Gaul",       hat: "peci",    hatCol: [0.22, 0.24, 0.28], top: [0.43, 0.52, 0.44], bot: [0.20, 0.22, 0.27], sash: [0.36, 0.44, 0.54], prop: null,      swatch: "#6e8570", desc: "Jaket sage santai, sarung motif gelap." },
        { id: "musafir", nama: "Musafir Sirah",     hat: "kufiyah", hatCol: [0.82, 0.69, 0.51], top: [0.64, 0.47, 0.32], bot: [0.54, 0.39, 0.26], sash: [0.72, 0.33, 0.22], prop: "bag",     swatch: "#a37852", desc: "Jubah cokelat pasir, syal terakota, tas." },
        { id: "kece",    nama: "Santri Ngaji Kece", hat: "peci",    hatCol: [0.14, 0.16, 0.24], top: [0.15, 0.22, 0.36], bot: [0.44, 0.26, 0.16], sash: [0.78, 0.60, 0.28], prop: "book",    swatch: "#26385c", desc: "Koko navy, sarung cokelat sogan, kitab." },
        { id: "malam",   nama: "Penjelajah Malam",  hat: "imamah",  hatCol: [0.84, 0.68, 0.34], top: [0.13, 0.18, 0.32], bot: [0.10, 0.14, 0.25], sash: [0.84, 0.68, 0.34], prop: "lantern", swatch: "#212e52", desc: "Jubah biru malam, lentera saku, sorban emas." }
      ],
      monuments: [
        {
          id: "kabah", nama: "Ka'bah & Masjidil Haram", short: "Ka'bah", arab: "مَكَّةُ الْمُكَرَّمَةُ",
          x: -10, z: 32, r: 12.5, labelH: 8.6,
          meta: "Tahun Gajah (571 M) · Kiblat & Al-Amin",
          teaser: "Lembah suci kelahiran Nabi ﷺ serta kisah peletakan Hajar Aswad.",
          cerita: "Di lembah suci Makkah inilah Baitullah Ka'bah berdiri. Sejak muda Nabi Muhammad ﷺ dikenal jujur dan amanah hingga masyarakat Quraisy memberinya gelar Al-Amin, terutama ketika beliau mendamaikan sengketa peletakan Hajar Aswad dengan selembar kain.",
          ibrah: "“Kejujuran dan akhlak mulia adalah cahaya sebelum datangnya dakwah lisan; itulah teladan utama Al-Amin.”"
        },
        {
          id: "maulid", nama: "Maulid Nabi (Rumah Bani Hasyim)", short: "Maulid Nabi", arab: "مَوْلِدُ النَّبِيِّ",
          x: 12, z: 42, r: 10.5, labelH: 6.8,
          meta: "Rabiul Awal · Kelahiran Cahaya Dunia",
          teaser: "Rumah adobe hangat Bani Hasyim tempat kelahiran Rasulullah ﷺ.",
          cerita: "Pada hari Senin di bulan Rabiul Awal Tahun Gajah (tanggalnya diperselisihkan: 12 menurut Ibnu Ishaq, 9 menurut Nurul Yaqin dan Ar-Rahiq al-Makhtum), lahirlah Nabi Muhammad ﷺ di rumah Bani Hasyim dari pasangan mulia Abdullah dan Siti Aminah. Kakek beliau Abdul Muththalib dengan penuh syukur memberinya nama Muhammad, yang berarti insan terpuji.",
          ibrah: "“Kelahiran Nabi ﷺ membawa rahmat bagi seluruh alam—mari kita syukuri dengan meneladani akhlaknya setiap hari.”"
        },
        {
          id: "bani_saad", nama: "Kampung Bani Sa'ad", short: "Bani Sa'ad", arab: "بَنُو سَعْدٍ",
          x: 42, z: 22, r: 11.5, labelH: 6.5,
          meta: "Usia 0 – 4 Tahun · Asuhan Halimah As-Sa'diyah",
          teaser: "Oase hijau berudara bersih tempat masa kecil Nabi ﷺ diasuh.",
          cerita: "Bayi Muhammad ﷺ disusukan di pedalaman Bani Sa'ad bersama ibu susu Halimah As-Sa'diyah. Sejak kedatangan beliau, keluarga Halimah merasakan keberkahan melimpah: oase terasa sejuk, ternak kembali gemuk, dan rumah mereka diliputi ketenangan.",
          ibrah: "“Lingkungan yang sehat membentuk kefasihan tutur, ketangguhan fisik, serta keluhuran budi sejak dini.”"
        },
        {
          id: "abwa", nama: "Al-Abwa'", short: "Al-Abwa'", arab: "الْأَبْوَاءُ",
          x: -22, z: -8, r: 9.8, labelH: 5.8,
          meta: "Usia 6 Tahun · Wafatnya Ibunda Siti Aminah",
          teaser: "Kompleks batu pasir hangat tempat peristirahatan ibunda Nabi.",
          cerita: "Pada usia 6 tahun, ibunda Siti Aminah mengajak Nabi kecil berziarah ke makam ayahanda Abdullah di Madinah. Dalam perjalanan pulang, rombongan singgah di Al-Abwa'. Di sinilah ibunda tercinta wafat, dan pengasuhan dilanjutkan oleh kakek Abdul Muththalib.",
          ibrah: "“Kesabaran dalam kehilangan menempa keteguhan hati Rasulullah ﷺ sejak usia belia.”"
        },
        {
          id: "bushra", nama: "Kota Bushra (Syam)", short: "Kota Bushra", arab: "بُصْرَى — الشَّامُ",
          x: -4, z: -72, r: 11.5, labelH: 8.8,
          meta: "Usia 9–12 Tahun · Pertemuan Pendeta Buhaira",
          teaser: "Gerbang batu kapur hangat di utara tempat kafilah Abu Thalib singgah.",
          cerita: "Nabi kecil diajak pamannya Abu Thalib berdagang menuju negeri Syam. Saat kafilah berhenti di Kota Bushra, seorang rahib bernama Buhaira memperhatikan tanda kenabian dan naungan awan yang mengikuti rombongan, lalu menjamu mereka dengan penuh hormat.",
          ibrah: "“Tanda-tanda kebenaran akan selalu dikenali oleh hati yang tulus mencari ilmu.”"
        },
        {
          id: "gua_hira", nama: "Gua Hira (Jabal Nur)", short: "Gua Hira", arab: "غَارُ حِرَاءَ",
          x: 56, z: -18, r: 12.5, labelH: 15.8,
          meta: "Usia 40 Tahun · Turunnya Wahyu Pertama",
          teaser: "Bukit batu berlapis tempat seruan ‘Iqra’ pertama bergema.",
          cerita: "Menjelang usia 40 tahun, Nabi ﷺ gemar menyepi untuk beribadah dan merenung (tahannuts) di Gua Hira di puncak Jabal Nur. Pada malam penuh cahaya di bulan Ramadhan, Malaikat Jibril membawa wahyu pertama: surah Al-Alaq ayat 1–5 yang diawali perintah ‘Iqra’ (Bacalah!).",
          ibrah: "“Peradaban Islam dimulai dengan cahaya ilmu, membaca dengan nama Allah, dan merenungi kebesaran-Nya.”"
        },
        {
          id: "darul_arqam", nama: "Darul Arqam", short: "Darul Arqam", arab: "دَارُ الْأَرْقَمِ",
          x: -36, z: 46, r: 10.2, labelH: 6.8,
          meta: "Dakwah Sirriyah · Madrasah Pertama Islam",
          teaser: "Rumah krem pasir di Makkah tempat pembinaan sahabat awal.",
          cerita: "Di dekat Bukit Shafa berdiri Darul Arqam bin Abil Arqam, rumah sederhana yang menjadi pusat pembinaan iman, ilmu, dan persaudaraan para sahabat awal pada masa dakwah sirriyah sebelum Islam tersebar luas.",
          ibrah: "“Keteguhan komunitas lahir dari ruang belajar yang tenang, tulus, dan penuh kasih sayang.”"
        },
        {
          id: "gua_tsur", nama: "Gua Tsur", short: "Gua Tsur", arab: "غَارُ ثَوْرٍ",
          x: -16, z: 82, r: 10.8, labelH: 11.4,
          meta: "Peristiwa Hijrah · Perlindungan di Selatan Makkah",
          teaser: "Formasi batu cadas hangat di selatan tempat persinggahan hijrah.",
          cerita: "Ketika memulai perjalanan hijrah menuju Madinah, Rasulullah ﷺ bersama sahabat Abu Bakar Ash-Shiddiq berlindung tiga hari di ceruk Gua Tsur di selatan Makkah. Dengan tawakal penuh dan pertolongan Allah, keduanya melanjutkan perjalanan dengan selamat.",
          ibrah: "“Ikhtiar terbaik selalu berjalan seiring dengan tawakal yang tenang kepada Allah Ta'ala.”"
        }
      ],
      npcs: [
        {
          id: "n_kabah", nama: "Saudagar Makkah", peran: "Warga Masjidil Haram", x: -18, z: 39, outfit: "salaf", nextId: "maulid",
          topik: {
            peristiwa: "“Di pelataran Ka'bah inilah Nabi ﷺ mendamaikan para pemimpin Quraisy saat meletakkan Hajar Aswad. Beliau digelar Al-Amin karena tidak pernah berdusta.”",
            ibrah: "“Kejujuran dan amanah lebih berharga daripada perhiasan. Mari mulai setiap langkah belajar dari hati yang jujur.”",
            arah: "“Berjalanlah sedikit ke timur laut menuju Rumah Bani Hasyim (Maulid Nabi).”"
          },
          salam: "“Assalamu'alaikum, santri! Selamat datang di halaman Ka'bah. Topik apa yang ingin engkau tanyakan?”"
        },
        {
          id: "n_maulid", nama: "Sesepuh Bani Hasyim", peran: "Penjaga Rumah Bani Hasyim", x: 18, z: 47, outfit: "ustadz", nextId: "bani_saad",
          topik: {
            peristiwa: "“Pada hari Senin di bulan Rabiul Awal Tahun Gajah, rumah sederhana ini dipenuhi syukur atas kelahiran cucu Abdul Muththalib yang diberi nama Muhammad.”",
            ibrah: "“Mensyukuri kelahiran Nabi ﷺ bukan hanya di lisan, tetapi dengan meneladani kelembutan dan adab beliau setiap hari.”",
            arah: "“Lanjutkan ke timur, sedikit ke selatan, melewati arah Thaif menuju Kampung Bani Sa'ad.”"
          },
          salam: "“Marhaban, nak! Dari rumah sederhana inilah cahaya rahmat bagi seluruh alam bermula.”"
        },
        {
          id: "n_bsaad", nama: "Penggembala Oase", peran: "Warga Bani Sa'ad", x: 35, z: 27, outfit: "musafir", nextId: "gua_hira",
          topik: {
            peristiwa: "“Saat ibu Halimah As-Sa'diyah membawa bayi Muhammad ﷺ pulang ke oase ini, ternak yang semula kurus kembali subur dan lembah terasa damai.”",
            ibrah: "“Lingkungan yang baik membentuk kefasihan bahasa, kejernihan hati, dan ketangguhan jiwa sejak belia.”",
            arah: "“Kembalilah ke barat laut. Di timur laut Makkah, Gua Hira menunggu di Jabal Nur.”"
          },
          salam: "“Angin oase Bani Sa'ad sejuk sekali hari ini. Silakan berbincang sebentar di dekat kemah kami.”"
        },
        {
          id: "n_abwa", nama: "Musafir Abwa'", peran: "Pengelana Jalur Utara", x: -16, z: -3, outfit: "musafir", nextId: "bushra",
          topik: {
            peristiwa: "“Di bukit pasir hening Al-Abwa' ini ibunda Siti Aminah wafat saat Nabi ﷺ baru berusia enam tahun dalam perjalanan pulang berziarah.”",
            ibrah: "“Berbakti kepada orang tua dan sabar menghadapi kehilangan adalah bekal jiwa yang menguatkan langkah seumur hidup.”",
            arah: "“Ikuti jalur ke utara lewat Badar, Madinah, Khaibar, dan Tabuk sampai Bushra.”"
          },
          salam: "“Assalamu'alaikum. Di lembah Al-Abwa' yang tenang ini setiap musafir biasanya berhenti sejenak untuk berdoa.”"
        },
        {
          id: "n_bushra", nama: "Penjaga Kafilah", peran: "Pengawal Negeri Syam", x: 3, z: -64, outfit: "gaul", nextId: "gua_hira",
          topik: {
            peristiwa: "“Saat kafilah Abu Thalib singgah di Kota Bushra, Pendeta Buhaira melihat tanda kenabian dan menjamu rombongan dengan penuh hormat.”",
            ibrah: "“Sejak belia Nabi ﷺ terbiasa bekerja keras, menemani paman berdagang, dan bersikap santun kepada siapa saja.”",
            arah: "“Kembalilah jauh ke selatan menuju Makkah untuk melihat Gua Hira.”"
          },
          salam: "“Perjalanan jauh dari Makkah sampai Syam akhirnya terbayar! Selamat datang di Kota Bushra.”"
        },
        {
          id: "n_hira", nama: "Pendaki Jabal Nur", peran: "Pencari Ketenangan", x: 47, z: -10, outfit: "ustadz", nextId: "darul_arqam",
          topik: {
            peristiwa: "“Di ceruk Gua Hira di puncak batu ini Malaikat Jibril menyampaikan wahyu pertama: surah Al-Alaq ayat 1–5 yang diawali seruan ‘Iqra’.”",
            ibrah: "“Membaca dengan nama Allah berarti belajar ilmu dunia dan akhirat dengan hati rendah hati serta penuh rasa syukur.”",
            arah: "“Turunlah ke selatan menuju Darul Arqam, dekat bukit Shafa.”"
          },
          salam: "“Mendaki pelan saja, nak. Dari lereng Jabal Nur ini suara kota berganti hening yang menenangkan.”"
        },
        {
          id: "n_arqam", nama: "Pelajar Darul Arqam", peran: "Sahabat Awal", x: -29, z: 42, outfit: "kece", nextId: "gua_tsur",
          topik: {
            peristiwa: "“Pada masa dakwah sirriyah, rumah sederhana ini menjadi tempat kami berkumpul mempelajari Al-Qur'an dan menguatkan iman.”",
            ibrah: "“Ilmu tumbuh subur bukan karena gedung megah, melainkan karena niat tulus, adab kepada guru, dan kebersamaan.”",
            arah: "“Di selatan Makkah berdiri Gua Tsur, saksi awal perjalanan hijrah.”"
          },
          salam: "“Marhaban! Darul Arqam adalah ruang belajar pertama yang hangat bagi para sahabat awal.”"
        },
        {
          id: "n_tsur", nama: "Penunjuk Hijrah", peran: "Warga Selatan Makkah", x: -9, z: 75, outfit: "malam", nextId: "kabah",
          topik: {
            peristiwa: "“Rasulullah ﷺ dan sahabat Abu Bakar berlindung tiga hari di Gua Tsur saat memulai hijrah demi mengelabui pengejar.”",
            ibrah: "“Tawakal selalu berjalan beriringan dengan ikhtiar yang direncanakan tenang dan matang.”",
            arah: "“Untuk kembali, berjalanlah ke utara menuju Ka'bah dan Masjidil Haram.”"
          },
          salam: "“Salam damai! Formasi batu cadas hangat di belakangku ini adalah Gua Tsur.”"
        }
      ],
      scrolls: [
        { x: 0,   z: 36,  kat: "Nasab",     judul: "Silsilah Mulia",        isi: "Ayahanda Nabi bernama Abdullah bin Abdul Muththalib, dan ibundanya adalah Aminah binti Wahb." },
        { x: 26,  z: 32,  kat: "Sifat",     judul: "Gelar Al-Amin",         isi: "Sebelum diangkat menjadi Rasul, seluruh kabilah Quraisy memercayai kejujuran dan amanah beliau." },
        { x: 34,  z: 14,  kat: "Kronologi", judul: "Masa Bani Sa'ad",       isi: "Udara bersih pedalaman Bani Sa'ad membentuk kefasihan bahasa Arab yang murni dan indah." },
        { x: 46,  z: 4,   kat: "Ibrah",     judul: "Makna Tahannuts",       isi: "Menyepi untuk merenung dan beribadah menjernihkan hati sebelum memikul amanah kenabian." },
        { x: -24, z: 38,  kat: "Ibrah",     judul: "Hilful Fudhul",         isi: "Nabi ﷺ ikut serta dalam perjanjian Hilful Fudhul untuk membela masyarakat yang terzalimi." },
        { x: -16, z: 16,  kat: "Kronologi", judul: "Asuhan Abu Thalib",     isi: "Sepeninggal kakek Abdul Muththalib, paman Abu Thalib merawat dan selalu membela Nabi ﷺ." },
        { x: -10, z: -26, kat: "Geografi",  judul: "Jalur Makkah–Syam",     isi: "Jalur kafilah utara menghubungkan Makkah, Al-Abwa', dan kota dagang Syam melalui lembah pasir." },
        { x: -46, z: -22, kat: "Geografi",  judul: "Laut Merah (Qulzum)",   isi: "Di tepi barat Hijaz terbentang Laut Merah tempat kapal dagang tradisional berlayar." },
        { x: 18,  z: -12, kat: "Nasab",     judul: "Khadijah Al-Kubra",     isi: "Siti Khadijah adalah wanita mulia pertama yang beriman dan selalu menenangkan hati Nabi ﷺ." },
        { x: 18,  z: -48, kat: "Kronologi", judul: "Dagang ke Syam",        isi: "Kejujuran Nabi ﷺ membawa dagangan Siti Khadijah ke Syam menghasilkan keberkahan berlimpah." },
        { x: -24, z: 62,  kat: "Sifat",     judul: "Sahabat Abu Bakar",     isi: "Abu Bakar Ash-Shiddiq senantiasa setia menemani Rasulullah ﷺ dalam suka maupun duka hijrah." },
        { x: 4,   z: 66,  kat: "Ibrah",     judul: "Cahaya Ilmu",           isi: "Setiap langkah mempelajari Sirah adalah ungkapan rindu dan jalan menuju akhlak yang mulia." }
      ],
      roads: [
        [-10, 32, 12, 42], [12, 42, 42, 22], [42, 22, 56, -18],
        [-10, 32, -36, 46], [-36, 46, -16, 82], [-10, 32, 12, 10],
        [12, 10, -22, -8], [-22, -8, -12, -40], [-12, -40, -4, -72], [56, -18, 12, 10]
      ]
    };


      /* Active materi (can be silently overridden by ./materi.json on http/https) */
      let MATERI = DEFAULT_MATERI;
      const STORAGE_KEY = "jejak_sirah_v2_offline";
      const WORLD_MIN = -880;
      const WORLD_MAX = 880;

      const clamp = (v, a, b) => (v < a ? a : v > b ? b : v);
      const lerp = (a, b, t) => a + (b - a) * t;
      const smoothstep = (e0, e1, x) => {
        const t = clamp((x - e0) / (e1 - e0), 0, 1);
        return t * t * (3 - 2 * t);
      };

      /* ===== GEOGRAFI & ENSIKLOPEDIA ===== */
      const KITAB={N:"Khulashah Nurul Yaqin",H:"As-Sirah an-Nabawiyah (Ibnu Hisyam)",R:"Ar-Rahiq al-Makhtum (al-Mubarakfuri)",S:"Thabaqat Ibni Sa'ad",T:"Tarikh ath-Thabari"};
      const kitab=c=>[...c].map(k=>KITAB[k]);
      const RAD=Math.PI/180;
      function latLonToWorld(lat,lon){
        const dx=(lon-39.82563)*Math.cos(21.42664*RAD), dz=-(lat-21.42664), r=Math.hypot(dx,dz);
        if(!r) return [0,0];
        const k=252*Math.pow(r,0.4)/r; /* radius non-linear: dekat Makkah direnggangkan */
        return [dx*k,dz*k];
      }
      /* id|lat|lon|geserX|geserZ|kawasan|tanya|jawab|kitab */
      const OLD={kabah:[-10,32],maulid:[12,42],bani_saad:[42,22],abwa:[-22,-8],bushra:[-4,-72],gua_hira:[56,-18],darul_arqam:[-36,46],gua_tsur:[-16,82]};
      `kabah|21.42664|39.82563|0|0|Hijaz|Siapa yang meletakkan kembali Hajar Aswad saat Quraisy berselisih?|Nabi Muhammad ﷺ, dengan hamparan kain.|NHR
maulid|21.4252|39.8298|22|-12|Hijaz|Tahun apa Nabi ﷺ lahir?|Tahun Gajah.|NHRS
bani_saad|20.97|40.80|0|0|Hijaz|Siapa ibu susu Nabi ﷺ?|Halimah As-Sa'diyah.|NHRS
abwa|23.1093|39.0943|0|0|Hijaz|Siapa yang wafat di Al-Abwa'?|Ibunda Aminah.|NHS
bushra|32.518|36.482|0|0|Syam|Siapa rahib yang ditemui di Bushra?|Buhaira.|HST
gua_hira|21.4575|39.8592|0|0|Hijaz|Ayat apa yang pertama turun?|Al-'Alaq ayat 1–5.|NHRT
darul_arqam|21.4230|39.8280|20|8|Hijaz|Untuk apa Darul Arqam dipakai?|Tempat pembinaan sahabat awal.|NR
gua_tsur|21.3772|39.8497|0|0|Hijaz|Siapa yang menemani Nabi ﷺ di Gua Tsur?|Abu Bakar Ash-Shiddiq.|NHR`.split("\n").forEach(l=>{
        const [id,lat,lon,ox,oz,region,q,a,k]=l.split("|"), m=MATERI.monuments.find(v=>v.id===id), p=latLonToWorld(+lat,+lon);
        Object.assign(m,{title:m.nama,type:"monumen",region,lat:+lat,lon:+lon,x:p[0]+2.25*ox,z:p[1]+2.25*oz,qa:{q,a},lesson:m.ibrah,sources:kitab(k),summary:m.cerita.split(/(?<=\.) /).slice(0,3).join(" ")});
      });
      /* id|nama|lat|lon|geserX|geserZ|kawasan|bentuk|ringkasan|tanya|jawab|hikmah|kitab */
      `thaif|Thaif|21.2703|40.4158|0|0|Hijaz|t|Nabi ﷺ berdakwah ke Thaif pada tahun ke-10 kenabian, tetapi ditolak dan disakiti. Beliau tetap mendoakan kebaikan bagi keturunan mereka.|Apa balasan Nabi ﷺ atas penolakan Thaif?|Mendoakan hidayah, bukan kebinasaan.|Sabar dan kasih sayang mengalahkan dendam.|NHR
qudaid|Qudaid|22.38|39.13|0|0|Hijaz|o|Qudaid berada di jalur hijrah dan dikenal dengan kemah Ummu Ma'bad. Riwayat menuturkan keberkahan pada kambingnya yang kurus saat Nabi ﷺ singgah.|Di kemah siapa Nabi ﷺ singgah?|Ummu Ma'bad.|Keramahan kepada musafir membawa kebaikan.|RS
badar|Badar|23.780|38.791|0|0|Hijaz|h|Perang Badar terjadi pada 17 Ramadhan 2 H. Pasukan Muslim yang jauh lebih sedikit meraih kemenangan atas Quraisy.|Kapan Perang Badar terjadi?|Ramadhan 2 H.|Keteguhan, musyawarah, dan doa.|NHRT
quba|Quba|24.4393|39.6173|-10|48|Hijaz|o|Saat tiba dalam hijrah, Nabi ﷺ singgah di Quba dan membangun masjid. Masjid Quba dikenal sebagai masjid yang didirikan atas dasar takwa.|Apa yang dibangun Nabi ﷺ di Quba?|Masjid Quba.|Mulailah pembangunan dari ibadah.|NHR
madinah|Madinah (Masjid Nabawi)|24.4672|39.6111|0|0|Hijaz|m|Di Madinah Nabi ﷺ membangun Masjid Nabawi sebagai pusat ibadah dan ilmu. Beliau mempersaudarakan Muhajirin dan Anshar.|Siapa yang dipersaudarakan?|Muhajirin dan Anshar.|Masyarakat kuat dibangun dengan persaudaraan.|NHRS
uhud|Uhud|24.503|39.612|22|-46|Hijaz|h|Perang Uhud terjadi pada Syawal 3 H. Sebagian pemanah meninggalkan posisinya sehingga pasukan Muslim terpukul.|Apa pelajaran dari pasukan pemanah?|Jangan meninggalkan amanah.|Disiplin dan ketaatan menjaga barisan.|NHRT
khandaq|Khandaq|24.478|39.595|-50|-10|Hijaz|m|Pada 5 H kaum Muslimin menggali parit atas usul Salman al-Farisi. Pasukan sekutu gagal menembus Madinah.|Siapa pengusul parit?|Salman al-Farisi.|Terbuka pada gagasan yang baik.|NHRT
hudaibiyah|Hudaibiyah|21.44|39.63|0|0|Hijaz|o|Pada 6 H disepakati Perjanjian Hudaibiyah antara Nabi ﷺ dan Quraisy. Perdamaian itu membuka jalan dakwah yang luas.|Tahun berapa perjanjian dibuat?|6 H.|Perdamaian bisa menjadi kemenangan.|NHRT
khaibar|Khaibar|25.70|39.29|-10|-36|Hijaz|o|Khaibar adalah oasis berbenteng di utara Madinah yang ditaklukkan pada 7 H. Penduduknya kemudian mengelola kebun dengan sistem bagi hasil.|Apa hasil utama oasis Khaibar?|Kurma.|Perjanjian yang adil menjaga kehidupan.|NHRT
hijr|Al-Hijr (Mada'in Shalih)|26.79|37.95|-14|-28|Koridor Syam|s|Al-Hijr dikenal sebagai negeri kaum Tsamud. Dalam perjalanan Tabuk, Nabi ﷺ mengingatkan para sahabat saat melewatinya.|Kaum apa yang tinggal di Al-Hijr?|Tsamud.|Ambil ibrah dari umat terdahulu.|HRT
tabuk|Tabuk|28.38|36.57|-6|-30|Koridor Syam|m|Pada 9 H Nabi ﷺ memimpin pasukan ke Tabuk dalam masa yang berat. Tidak terjadi pertempuran besar, dan beberapa perjanjian disepakati.|Tahun berapa ekspedisi Tabuk?|9 H.|Kesungguhan diuji saat keadaan sulit.|NHRT
yamamah|Yamamah (Najd)|24.17|47.31|-34|10|Najd|o|Yamamah adalah wilayah pertanian di Najd. Tokohnya, Tsumamah bin Utsal, masuk Islam setelah diperlakukan baik oleh Nabi ﷺ.|Siapa tokoh Yamamah yang masuk Islam?|Tsumamah bin Utsal.|Akhlak baik membuka hati.|HRS
hajar|Al-Hasa / Hajar|25.38|49.59|0|0|Bahrain Kuno|o|Hajar termasuk kawasan Bahrain kuno. Utusan Abdul Qais datang menemui Nabi ﷺ, dan penguasanya, al-Mundzir bin Sawa, menerima surat dakwah.|Siapa penerima surat Nabi ﷺ di Bahrain?|Al-Mundzir bin Sawa.|Dakwah disampaikan dengan hikmah.|RST
sanaa|Sana'a|15.3547|44.2066|0|0|Yaman|t|Sana'a adalah kota utama Yaman. Penguasanya, Badzan, masuk Islam, dan kemudian Nabi ﷺ mengutus para pengajar ke negeri Yaman.|Siapa penguasa Yaman yang masuk Islam?|Badzan.|Ilmu perlu diantarkan dengan kelembutan.|HST`.split("\n").forEach(l=>{
        const [id,nama,lat,lon,ox,oz,region,shape,sum,q,a,les,k]=l.split("|"), p=latLonToWorld(+lat,+lon);
        MATERI.monuments.push({id,nama,title:nama,short:nama.split(" (")[0],arab:"",type:"monumen",region,shape,lat:+lat,lon:+lon,x:p[0]+2.25*ox,z:p[1]+2.25*oz,r:10,labelH:8,meta:region,teaser:sum.split(". ")[0]+".",cerita:sum,summary:sum,qa:{q,a},ibrah:les,lesson:les,sources:kitab(k)});
      });
      /* [lat,lon] searah jarum jam; daratan utara & Persia menyatu agar tak ada celah */
      const ARABIA_POLYGON=[[31.5,32.5],[33.5,35.4],[36.5,36],[39,36],[39,66],[25.2,66],[25.2,61.6],[25.7,57.8],[27.1,56.3],[26.8,54],[27.8,52],[29,50.9],[30.3,49.2],[30,48.1],[28.5,48.8],[26.8,50.3],[25.6,51.0],[25.2,51.6],[25.0,52.3],[25.0,53.2],[25.1,54.0],[25.4,54.8],[25.7,55.5],[26.0,56.0],[26.3,56.4],[24.8,56.9],[23.7,58.6],[22.4,59.9],[20.5,59],[18.8,57.9],[16.8,54.6],[15.5,52.0],[14.9,50.4],[14.3,48.8],[13.6,47.1],[13.0,45.5],[12.7,44.6],[12.6,43.8],[13.5,42.9],[15,42.5],[16.5,42.3],[18.2,41.3],[20,40],[21.4,38.9],[22.8,38.6],[24,37.6],[26,36.1],[28,34.4],[29.2,33.3],[30.2,32.5]];
      const AFRICA_POLYGON=[[31.4,32.1],[29.8,32],[27,33.2],[24,35.2],[20,37],[18,38.4],[15,39.8],[12.3,42.2],[11,42.8],[11,51.2],[8,50],[8,26],[31.4,26]];
      const LANDS=[ARABIA_POLYGON,AFRICA_POLYGON].map(c=>{const out=[];c.forEach((a,i)=>{const b=c[(i+1)%c.length];for(let k=0;k<20;k++)out.push(latLonToWorld(a[0]+(b[0]-a[0])*k/20,a[1]+(b[1]-a[1])*k/20));});return out;});
      const byId=id=>MATERI.monuments.find(m=>m.id===id);
      function shift(x,z){
        let best,bd=1e9;
        for(const id in OLD){const d=Math.hypot(x-OLD[id][0],z-OLD[id][1]); if(d<bd){bd=d;best=id;}}
        const m=byId(best); return [x+m.x-OLD[best][0], z+m.z-OLD[best][1]];
      }
      const move=o=>{[o.x,o.z]=shift(o.x,o.z);};
      /* anchor|tambahan ringkasan|tanya|jawab|hikmah|kitab  (urut sama dengan scrolls lama) */
      `maulid|Beliau berasal dari Bani Hasyim, kabilah Quraisy yang terpandang.|Siapa ayah Nabi ﷺ?|Abdullah.|Kenali sejarah keluarga Nabi.|NHS
kabah|Gelar itu tampak dalam peristiwa Hajar Aswad.|Apa arti Al-Amin?|Yang terpercaya.|Jaga amanah.|NHR
bani_saad|Beliau diasuh di sana oleh keluarga Halimah.|Di mana Nabi ﷺ disusui?|Bani Sa'ad.|Lingkungan membentuk karakter.|HS
gua_hira|Kebiasaan ini berlangsung sebelum wahyu pertama.|Di mana Nabi ﷺ bertahannuts?|Gua Hira.|Luangkan waktu merenung.|HR
kabah|Perjanjian ini disepakati di rumah Abdullah bin Jud'an.|Apa tujuan Hilful Fudhul?|Membela yang terzalimi.|Bela keadilan.|HRS
kabah|Abu Thalib juga mengajaknya berdagang ke Syam.|Siapa paman pengasuh Nabi ﷺ?|Abu Thalib.|Rawatlah keluarga.|NHS
abwa|Quraisy melakukan perjalanan dagang musim panas ke Syam.|Ke mana kafilah musim panas?|Syam.|Usaha perlu ketekunan.|HR
abwa|Jalur pesisirnya juga dipakai kafilah dagang.|Di sisi mana Laut Merah dari Hijaz?|Barat.|Pahami geografi sejarah.|R
kabah|Beliau mendukung dakwah dengan jiwa dan hartanya.|Siapa wanita pertama yang beriman?|Khadijah.|Dukung kebaikan.|NHR
bushra|Maisarah, pembantu Khadijah, menyertai perjalanan itu.|Siapa yang menyertai Nabi ﷺ?|Maisarah.|Jujur dalam berdagang.|NHS
gua_tsur|Beliau menyertai hijrah hingga Madinah.|Apa gelar Abu Bakar?|Ash-Shiddiq.|Setia kawan.|NHR
gua_tsur|Wahyu pertama pun diawali perintah membaca.|Apa perintah pertama?|Iqra'.|Cintai ilmu.|NR`.split("\n").forEach((l,i)=>{
        const [an,more,q,a,les,k]=l.split("|"), sc=MATERI.scrolls[i], m=byId(an); move(sc);
        Object.assign(sc,{id:"g"+(i+1),title:sc.judul,type:"gulungan",region:m.region,lat:m.lat,lon:m.lon,summary:sc.isi+" "+more,qa:{q,a},lesson:les,sources:kitab(k)});
      });
      function isInsideLand(x,z){
        return LANDS.some(L=>{let c=false;for(let n=0,p=L.length-1;n<L.length;p=n++){const [ax,az]=L[p],[bx,bz]=L[n];if((az>z)!==(bz>z)&&x<ax+(bx-ax)*(z-az)/(bz-az))c=!c;}return c;});
      }
      MATERI.npcs.forEach(move);
      const at=(lat,lon)=>{const p=latLonToWorld(lat,lon);return {x:p[0],z:p[1]};};
      const node=v=>v.includes(":")?at(...v.split(":").map(Number)):byId(v);
      const link=["kabah thaif bani_saad","kabah qudaid abwa quba madinah","madinah khaibar hijr tabuk bushra","kabah yamamah hajar","thaif 19.2:42.3 17.5:43.6 sanaa","abwa badar madinah","kabah gua_hira","kabah gua_tsur","kabah hudaibiyah","kabah maulid","kabah darul_arqam","madinah uhud","madinah khandaq"]
        .flatMap(r=>{const n=r.split(" ").map(node);return n.slice(1).map((b,i)=>[n[i],b]);});
      MATERI.roads=link.map(([a,b])=>[a.x,a.z,b.x,b.z]);
