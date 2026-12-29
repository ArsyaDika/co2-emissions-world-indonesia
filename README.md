# World and Indonesia CO2 Emissions, 1990-2024

An interactive dashboard that asks four questions of the same data: what happened (descriptive), why (diagnostic), what could happen next (predictive) and what would it take to change course (prescriptive). It does not stop at the headline number: every change is broken down into the forces that cause it.

**Live demo:** _(added after publishing)_ · **Data:** Our World in Data CO2 and greenhouse gas emissions (release of 10 Nov 2026), limited to 1990-2024.

## What you can do
- **Plain-language guide:** every tab starts with a short "How to read this page" box and says which data it uses.
- **Overview:** key findings computed from the data, then up to four countries on 16 metrics (total, per person, per GDP, by fuel, greenhouse gases, energy, cumulative), as actual values or an index. Per-person rankings can exclude small populations, and every chart has a data table and CSV download.
- **Compare countries:** any country against the world or another country in one year: a scorecard, a trend chart, sector mix, greenhouse gases per person by sector and fuel mix.
- **Sectors (who emits):** a one-page layout with five views (stacked area with total line, ranking bars, waterfall, 100% mix bars and small panels per sector), plus greenhouse gases by activity (power and heat, industry, transport, buildings, leaks, industrial processes, farming, waste) with a waterfall between two years, a table of size, share and growth, a drill-down per sector (CO2 versus other gases) and a side-by-side check against the OWID series, because the two inventories disagree by a median of about 15%.
- **Drivers (math view):** a four-factor waterfall (population, GDP per person, energy per GDP, CO2 per unit of energy) that adds up exactly to the total change, each factor over time, the ten countries that moved the world total, change by fuel, and a decoupling list whose definition you can change.
- **Forecast:** naive, 10-year linear trend, damped Holt and their average (ensemble), with a 2030 projection, bands that widen by horizon, and a validation table showing how each method performed on data it had not seen.
- **Scenarios:** pick your own 2030 reduction target versus 2019 and see the yearly change needed compared with the recent trend; a driver model where you set the four forces yourself; and fuel levers (cut coal, oil or gas) with the gap to the target.
- **Indonesia:** fossil and land-use rank, fuel mix, what drove the rise since 2010, and a comparison with ASEAN or G20 peers.
- **Method and limits:** formulas, validation design and what the data cannot say.

## Key findings
- World CO2 reached 38.6 Gt in 2024, 4.3% above 2019.
- Indonesia rose from 25th (1990) to 7th (2024) in fossil CO2, or 6th when land use is included; coal went from 18% (2000) to 55% (2024) of its fossil CO2 and explains most of the increase since 2010.
- Between 2012 and 2022, Indonesia's CO2 rose from 518 to 752 Mt: GDP per person added 199 Mt and population 62 Mt, while energy efficiency removed 41 Mt and carbon intensity of energy added 14 Mt.
- Indonesia emitted 2.7 t of CO2 per person in 2022, 58% of the world average (4.7 t). Power and heat is the largest sector (32% of greenhouse gases in 2023) and added 199 of the 366 Mt rise since 2010 (Climate Watch).
- Forecast honesty: on held-out data the average of three methods missed by a median of 9.2%; choosing the best method per country did worse (10.6%), so the ensemble is the default.

## What this means
- **Power is the lever that matters most.** Power and heat made up 32% of Indonesia's greenhouse gases in 2023, and coal grew from 18% to 55% of its fossil CO2 between 2000 and 2024.
- **Efficiency alone will not be enough.** Income per person added 199 Mt (2012-2022) while less energy per GDP removed only 41 Mt, and the carbon content of energy rose; cleaner energy supply has to do the rest.
- **There is room to grow into.** Per-person emissions are 58% of the world average, so the energy choices made now decide how far they climb as incomes rise.
- **Plan with ranges, not single numbers.** Forecasts missed by a typical 9.2% on unseen years and the range widens to about ±27% six years ahead; global CO2 is still 4.3% above 2019.

## Method and honest limits
- Four-factor LMDI decomposition; the effects sum to the total change (covered by unit tests).
- Validation uses five rolling forecast origins. Methods are chosen on 2006-2012 only and scored on a held-out origin (2018, forecasting 2019-2024, which includes the 2020 shock). Bands are the 80th percentile of past errors at each horizon.
- GDP ends in 2022, so driver and decoupling analysis stop there. Continental aggregates are excluded. Decoupling counts depend on the definition (24 to 75 of 121 countries for 2012-2022).
- Land-use CO2 is volatile, so rankings that include it can change a lot between years.
- The 2030 target on the Scenarios tab is a number you choose, not an official goal. National pledge percentages come from Climate Action Tracker (absolute levels are its own conversion) and use different accounting (for example Indonesia's NDC implies about 742 Mt for 2010 versus about 607 Mt in OWID), so they are not compared directly. The two inventories (OWID and Climate Watch) differ by a median of about 14-16% for countries with data in both; the cause is not verified, so each figure carries its source.
- The Drivers tab is accounting, not proof of cause: more people does not emit CO2 by itself. Use the Sectors tab for the activities that emit.
- Sector data (Climate Watch, 1990-2023) and OWID (to 2024) are different inventories; they are never mixed in one calculation and growth rates are quoted with their source. Land-use series are not redistributed (FAO allows republication only on request).
- Tested in Chromium only. The interface is available in English and Indonesian (EN/ID switch); numbers keep a decimal point in both.

## Sources and licences
- Our World in Data, CO2 and greenhouse gas emissions dataset (github.com/owid/co2-data).
- Climate Watch. 2026. GHG Emissions. Washington, DC: World Resources Institute, CC BY 4.0. Agriculture: FAO 2025, FAOSTAT Emissions Database. Fuel combustion: GHG Emissions from Fuel Combustion, OECD/IEA, 2025. Climate Watch and its partners do not endorse this project.
- Climate Action Tracker (Indonesia targets page) for the pledge percentages (31.89% unconditional, 43.20% conditional) and its own absolute 2030 levels excluding land use. The official Enhanced NDC could not be opened from the build environment (the UNFCCC site blocks automated requests), so cite the NDC document directly for anything beyond the percentages.

## Run it locally
```
npm test                                   # unit tests for the calculations
python etl/build_data.py <owid-co2-data.csv> site/data
python etl/build_sectors.py <climate-watch-historical_emissions.csv> site/data
node scripts/export.mjs                    # copies site/ to dist/ and scans for leaks
BASE_URL=http://localhost:8000/index.html node tests/smoke.mjs   # browser smoke test (needs playwright)
```
Serve `site/` with any static server, for example `python -m http.server`. A GitHub Actions workflow runs the tests on every push.

------------------

# Emisi CO2 Dunia dan Indonesia, 1990-2024

Dasbor interaktif yang mengajukan empat pertanyaan pada data yang sama: apa yang terjadi (deskriptif), mengapa (diagnostik), apa yang mungkin terjadi (prediktif), dan apa yang perlu dilakukan agar arahnya berubah (preskriptif). Dasbor ini tidak berhenti pada angka akhir: setiap perubahan diuraikan menjadi kekuatan penyebabnya.

**Demo:** _(ditambahkan setelah dipublikasikan)_ · **Data:** Our World in Data, emisi CO2 dan gas rumah kaca (rilis 10 Nov 2026), dibatasi 1990-2024.

## Yang bisa dilakukan
- **Panduan bahasa awam:** setiap tab dibuka dengan kotak singkat "How to read this page" dan menyebut data yang dipakai.
- **Overview:** temuan kunci yang dihitung dari data, lalu hingga empat negara pada 16 metrik (total, per orang, per PDB, per bahan bakar, gas rumah kaca, energi, kumulatif), sebagai nilai aktual atau indeks. Peringkat per orang bisa mengecualikan penduduk kecil, dan setiap grafik punya tabel data serta unduhan CSV.
- **Compare countries:** negara mana pun dibandingkan dengan dunia atau negara lain pada satu tahun: kartu skor, grafik tren, bauran sektor, gas rumah kaca per orang per sektor, dan bauran bahan bakar.
- **Sectors (siapa yang mengemisi):** tata letak satu halaman dengan lima tampilan (area bertumpuk dengan garis total, batang peringkat, air terjun, batang bauran 100%, dan panel kecil per sektor), ditambah gas rumah kaca per aktivitas (listrik dan panas, industri, transportasi, bangunan, kebocoran, proses industri, pertanian, sampah) dengan grafik air terjun antar dua tahun, tabel ukuran, bagian dan pertumbuhan, rincian per sektor (CO2 versus gas lain), dan pembandingan dengan seri OWID, karena dua inventaris itu berselisih median sekitar 15%.
- **Drivers (tampilan matematika):** grafik air terjun empat faktor (populasi, PDB per orang, energi per PDB, CO2 per energi) yang dijumlahkan persis sama dengan total perubahan, tiap faktor dari waktu ke waktu, sepuluh negara yang menggerakkan total dunia, perubahan per bahan bakar, dan daftar decoupling dengan definisi yang bisa diatur.
- **Forecast:** naif, tren linear 10 tahun, damped Holt, dan rata-ratanya (ensemble), dengan proyeksi 2030, pita galat yang melebar menurut horizon, dan tabel validasi pada data yang belum pernah dilihat metodenya.
- **Skenario:** pilih sendiri target pengurangan 2030 dibanding 2019 dan lihat perubahan per tahun yang dibutuhkan dibanding tren terkini; model pendorong tempat Anda mengatur empat faktor sendiri; dan tuas bahan bakar (pangkas batu bara, minyak atau gas) beserta selisih ke target.
- **Indonesia:** peringkat fosil dan dengan alih guna lahan, bauran bahan bakar, pendorong kenaikan sejak 2010, dan perbandingan dengan ASEAN atau G20.
- **Method and limits:** rumus, desain validasi, dan hal yang tidak bisa dijawab data.

## Temuan utama
- CO2 dunia mencapai 38,6 Gt pada 2024, 4,3% di atas 2019.
- Indonesia naik dari peringkat 25 (1990) ke 7 (2024) untuk CO2 fosil, atau 6 jika alih guna lahan dihitung; porsi batubara naik dari 18% (2000) ke 55% (2024) dan menjelaskan sebagian besar kenaikan sejak 2010.
- Pada 2012-2022 CO2 Indonesia naik dari 518 ke 752 Mt: PDB per orang menambah 199 Mt dan populasi 62 Mt, sedangkan efisiensi energi mengurangi 41 Mt dan intensitas karbon energi menambah 14 Mt.
- Pada 2022 Indonesia mengemisikan 2,7 t CO2 per orang, 58% dari rata-rata dunia (4,7 t). Listrik dan panas adalah sektor terbesar (32% gas rumah kaca pada 2023) dan menambah 199 dari kenaikan 366 Mt sejak 2010 (Climate Watch).
- Kejujuran prakiraan: pada data uji, rata-rata tiga metode meleset dengan median 9,2%; memilih metode terbaik per negara justru lebih buruk (10,6%), sehingga ensemble menjadi bawaan.

## Apa artinya
- **Pembangkit listrik adalah tuas yang paling menentukan.** Listrik dan panas menyumbang 32% gas rumah kaca Indonesia pada 2023, dan batu bara naik dari 18% menjadi 55% CO2 fosilnya antara 2000 dan 2024.
- **Efisiensi saja tidak akan cukup.** Pendapatan per orang menambah 199 Mt (2012-2022) sementara energi per PDB yang lebih hemat hanya mengurangi 41 Mt, dan kandungan karbon energi naik; pasokan energi yang lebih bersih harus mengerjakan sisanya.
- **Masih ada ruang untuk tumbuh.** Emisi per orang 58% dari rata-rata dunia, sehingga pilihan energi sekarang menentukan seberapa jauh angkanya naik saat pendapatan meningkat.
- **Rencanakan dengan rentang, bukan angka tunggal.** Prakiraan meleset sekitar 9,2% pada tahun yang belum pernah dilihat dan rentangnya melebar hingga sekitar ±27% enam tahun ke depan; CO2 global masih 4,3% di atas 2019.

## Metode dan batasan
- Dekomposisi LMDI empat faktor; efeknya berjumlah sama dengan total perubahan (diuji lewat tes unit).
- Validasi memakai lima titik awal prakiraan bergulir. Metode dipilih hanya dari 2006-2012 dan dinilai pada titik awal yang disisihkan (2018, memprakirakan 2019-2024, termasuk guncangan 2020). Pita adalah persentil ke-80 galat masa lalu pada tiap horizon.
- PDB berakhir pada 2022, sehingga analisis pendorong dan decoupling berhenti di sana. Agregat benua dikeluarkan. Jumlah negara decoupling bergantung pada definisi (24 sampai 75 dari 121 negara untuk 2012-2022).
- CO2 alih guna lahan sangat berayun, sehingga peringkat yang memasukkannya bisa berubah banyak antar tahun.
- Target 2030 di tab Skenario adalah angka yang Anda pilih, bukan tujuan resmi. Persentase janji nasional berasal dari Climate Action Tracker (level absolut adalah konversinya sendiri) dan memakai perhitungan berbeda (NDC Indonesia menyiratkan sekitar 742 Mt untuk 2010, dibanding sekitar 607 Mt di OWID), sehingga tidak dibandingkan langsung. Dua inventaris (OWID dan Climate Watch) berbeda median sekitar 14-16% untuk negara yang ada di keduanya; penyebabnya belum diverifikasi, jadi setiap angka mencantumkan sumbernya.
- Tab Drivers adalah hitungan pembukuan, bukan bukti sebab-akibat: lebih banyak orang tidak menghasilkan CO2 dengan sendirinya. Pakai tab Sectors untuk aktivitas yang mengemisi.
- Data sektor (Climate Watch, 1990-2023) dan OWID (sampai 2024) adalah inventaris berbeda; keduanya tidak dicampur dalam satu perhitungan dan angka pertumbuhan disebut bersama sumbernya. Seri alih guna lahan tidak disebarkan ulang (FAO hanya mengizinkan lewat permintaan).
- Baru diuji di Chromium. Antarmuka tersedia dalam bahasa Inggris dan Indonesia (tombol EN/ID); angka tetap memakai titik desimal di kedua bahasa.

## Sumber dan lisensi
- Our World in Data, dataset emisi CO2 dan gas rumah kaca (github.com/owid/co2-data).
- Climate Watch. 2026. GHG Emissions. Washington, DC: World Resources Institute, CC BY 4.0. Pertanian: FAO 2025, FAOSTAT Emissions Database. Pembakaran bahan bakar: GHG Emissions from Fuel Combustion, OECD/IEA, 2025. Climate Watch dan mitranya tidak mendukung proyek ini.
- Climate Action Tracker (halaman target Indonesia) untuk persentase janji (31,89% tanpa syarat, 43,20% bersyarat) dan level absolut 2030 tanpa lahan versi CAT sendiri. NDC Tambahan resmi tidak dapat dibuka dari lingkungan build (situs UNFCCC memblokir permintaan otomatis), jadi kutip dokumen NDC langsung untuk hal di luar persentase.

## Menjalankan secara lokal
```
npm test
python etl/build_data.py <owid-co2-data.csv> site/data
node scripts/export.mjs
BASE_URL=http://localhost:8000/index.html node tests/smoke.mjs
```
Sajikan `site/` dengan server statis apa pun, misalnya `python -m http.server`. Alur GitHub Actions menjalankan tes pada setiap push.
